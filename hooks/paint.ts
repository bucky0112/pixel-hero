// The scene as a picture: the same cast as the blocks (scene.ts), painted at
// UNIT image pixels per scene pixel. The backdrop is drawn smooth at that
// size; the sprites stay crisp pixel art, each of their pixels a UNIT square.

import type { HeroMode } from '../types'
import {
  CLOUD_SIZE,
  HEIGHT,
  PALETTE,
  PEAK_LIT,
  PEAK_SHADE,
  SKY,
  SNOW,
  SUN,
  SUN_RIM,
  WIDTH,
  cloudsAt,
  compose,
  groundAt,
  ridgeAt,
  stageOf,
  sunAt,
} from './scene'
import type { Moment, Stage } from './scene'

export const UNIT = 6

type RGB = readonly [number, number, number]
export type Picture = { rgba: Uint8Array; width: number; height: number }

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

// Standard padded base64, as an Image's `rgba` takes its bytes.
export function toBase64(bytes: Uint8Array): string {
  const parts: string[] = []
  let chunk = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0
    const b = bytes[i + 1] ?? 0
    const c = bytes[i + 2] ?? 0
    chunk += DIGITS[a >> 2]
    chunk += DIGITS[((a & 3) << 4) | (b >> 4)]
    chunk += i + 1 < bytes.length ? DIGITS[((b & 15) << 2) | (c >> 6)] : '='
    chunk += i + 2 < bytes.length ? DIGITS[c & 63] : '='
    // Joined in pieces: one long run of `+=` is slow on some engines.
    if (chunk.length >= 8192) {
      parts.push(chunk)
      chunk = ''
    }
  }
  parts.push(chunk)

  return parts.join('')
}

const parsed = new Map<string, RGB>()

function rgb(hex: string): RGB {
  let color = parsed.get(hex)
  if (!color) {
    const n = parseInt(hex.slice(1), 16)
    color = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    parsed.set(hex, color)
  }

  return color
}

const clamp = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)

function mix(a: RGB, b: RGB, t: number): RGB {
  const k = clamp(t)

  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}

const SKY_RGB = SKY.map(rgb)
const HAZE = rgb(SKY[SKY.length - 1] ?? SUN)
const WHITE = rgb(PALETTE.E)
const CLOUD_SHADE = rgb(PALETTE.O)
const BLACK: RGB = [0, 0, 0]

// The sky's bands blended into one another, top to horizon.
function gradient(fy: number, horizon: number): RGB {
  const t = clamp(fy / horizon) * (SKY_RGB.length - 1)
  const i = Math.floor(t)

  return mix(SKY_RGB[i] ?? HAZE, SKY_RGB[i + 1] ?? HAZE, t - i)
}

// A cloud is three soft-edged puffs on a flat base. Answers how much of the
// pixel it covers, 0 to 1.
const PUFFS = [
  { dx: 2.8, dy: 1.9, r: 1.6 },
  { dx: 5.2, dy: 1.5, r: 2.0 },
  { dx: 7.6, dy: 2.0, r: 1.5 },
]

function cloudCover(fx: number, fy: number, cloud: { x: number; y: number }): number {
  const base = cloud.y + CLOUD_SIZE.height
  if (fy > base || fx < cloud.x - 1 || fx > cloud.x + CLOUD_SIZE.width + 1) return 0
  let cover = 0
  for (const puff of PUFFS) {
    const d = Math.hypot(fx - (cloud.x + puff.dx), fy - (cloud.y + puff.dy))
    cover = Math.max(cover, clamp((puff.r - d) / 0.45))
  }

  // The flat base fades over its last third of a pixel.
  return cover * clamp((base - fy) / 0.35)
}

function skyPixel(fx: number, fy: number, stage: Stage): RGB {
  const { rise, isLit } = ridgeAt(fx, stage)
  const depth = fy - (stage.horizon - rise) // scene pixels below the ridge line
  if (depth >= 0) {
    // A ragged snow line on the two tall peaks; distance greys the rock.
    const snowLine = 1.3 + 0.45 * Math.sin(fx * 2.4)
    if (rise > 4.5 && depth < snowLine) return rgb(SNOW)

    return mix(rgb(isLit ? PEAK_LIT : PEAK_SHADE), HAZE, 0.18)
  }

  // A round sun in a glow that falls off with distance.
  const sun = sunAt(stage)
  const d = Math.hypot(fx - sun.x, fy - sun.y)
  if (d < 2.5) return mix(rgb(SUN), WHITE, clamp(1 - d / 2.5) * 0.6)
  const glow = clamp(1 - (d - 2.5) / 6)

  return mix(gradient(fy, stage.horizon), rgb(SUN_RIM), glow * glow * 0.75)
}

function groundPixel(fx: number, fy: number, stage: Stage, travel: number): RGB {
  const near = (fy - stage.horizon) / (stage.height - stage.horizon)
  const far = 1 - near

  // The far ground fades into the haze of the horizon.
  return mix(rgb(groundAt(fx - 0.5, fy, stage, travel, 3)), HAZE, 0.5 * far * far * far)
}

/**
 * One frame of the pane as RGBA pixels, `columns * UNIT` wide and
 * `rows * UNIT` tall. `frame`, `since` and `moment` are as `compose` takes
 * them.
 */
export function paintScene(
  mode: HeroMode,
  frame: number,
  columns = WIDTH,
  since = 0,
  rows = HEIGHT,
  moment: Moment = {},
): Picture {
  const stage = stageOf(columns, rows)
  const cast = compose(mode, frame, columns, since, rows, moment)
  const width = columns * UNIT
  const height = rows * UNIT
  const rgba = new Uint8Array(width * height * 4)
  const clouds = cloudsAt(stage, cast.drift)

  const put = (px: number, py: number, color: RGB) => {
    const i = (py * width + px) * 4
    rgba[i] = color[0]
    rgba[i + 1] = color[1]
    rgba[i + 2] = color[2]
    rgba[i + 3] = 255
  }
  const get = (px: number, py: number): RGB => {
    const i = (py * width + px) * 4

    return [rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0]
  }

  // Backdrop: every image pixel asks the scene at its own centre.
  for (let py = 0; py < height; py++) {
    const fy = (py + 0.5) / UNIT
    for (let px = 0; px < width; px++) {
      const fx = (px + 0.5) / UNIT
      if (fy >= stage.horizon) {
        put(px, py, groundPixel(fx, fy, stage, cast.travel))
        continue
      }
      let color = skyPixel(fx, fy, stage)
      for (const cloud of clouds) {
        const cover = cloudCover(fx, fy, cloud)
        if (cover > 0) {
          // Lit from above: white tops, a blue-grey underside.
          const body = mix(WHITE, CLOUD_SHADE, (fy - cloud.y - 1.2) / 1.6)
          color = mix(color, body, cover * 0.95)
        }
      }
      put(px, py, color)
    }
  }

  // Shadows: soft ovals that darken the ground toward their middle.
  for (const one of cast.shadows) {
    const cy = one.y + 1
    const tall = 1.5
    for (let py = Math.floor((cy - tall) * UNIT); py < (cy + tall) * UNIT; py++) {
      if (py < stage.horizon * UNIT || py >= height) continue
      for (let px = Math.floor((one.cx - one.half) * UNIT); px < (one.cx + one.half) * UNIT; px++) {
        if (px < 0 || px >= width) continue
        const dx = ((px + 0.5) / UNIT - one.cx) / one.half
        const dy = ((py + 0.5) / UNIT - cy) / tall
        const inside = 1 - (dx * dx + dy * dy)
        if (inside > 0) put(px, py, mix(get(px, py), BLACK, 0.42 * clamp(inside * 2.2)))
      }
    }
  }

  // The cast, back to front: each sprite pixel a crisp square.
  for (const one of cast.stamps) {
    const size = (one.scale ?? 1) * UNIT
    one.sprite.rows.forEach((row, sy) => {
      for (let sx = 0; sx < row.length; sx++) {
        const ch = row[sx] as keyof typeof PALETTE | '.'
        if (ch === '.') continue
        // A tint repaints all but the outline, for a hit flash.
        const color = rgb(one.tint && ch !== 'K' ? one.tint : PALETTE[ch])
        const left = one.x * UNIT + sx * size
        const top = one.y * UNIT + sy * size
        for (let py = Math.max(0, top); py < Math.min(height, top + size); py++) {
          for (let px = Math.max(0, left); px < Math.min(width, left + size); px++) {
            put(px, py, color)
          }
        }
      }
    })
  }

  return { rgba, width, height }
}
