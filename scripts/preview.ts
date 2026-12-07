// Draws the README's pictures from the mod's own scenes, so they cannot drift
// from what the pane shows: `bun scripts/preview.ts` writes docs/preview.gif
// (a turn, cut short) and docs/states.png (one still of each state).
//
// The pictures are the blocks drawing, a square per pixel, as the pane is by
// default. Nothing here is loaded by the mod.

import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

import { TICK_MS, beginsAt } from '../hooks/hero-state'
import { WAVE, drawScene } from '../hooks/scene'
import type { Grid, Moment } from '../hooks/scene'
import type { HeroMode } from '../types'

const DOCS = new URL('../docs/', import.meta.url)
const WIDTH = 60 // the stage, in scene pixels: room for a boss at twice the size
const HEIGHT = 80
const ZOOM = 5 // image pixels per scene pixel

type Shot = { mode: HeroMode; frame: number; since: number; moment: Moment }
const draw = (shot: Shot) => drawScene(shot.mode, shot.frame, WIDTH, shot.since, HEIGHT, shot.moment)

// --- The story: a walk, a fight, a question, a long fight's boss, a win. ---

function story(): Shot[] {
  const shots: Shot[] = []
  let frame = 0
  let since = 0
  const moment: Moment = { opens: 0, road: 0, picks: [], allies: 0 }
  const roll = (mode: HeroMode, ticks: number, each?: (tick: number) => void) => {
    for (let i = 0; i < ticks; i++) {
      each?.(frame - since)
      shots.push({ mode, frame, since, moment: { ...moment } })
      frame++
    }
  }
  const turn = (prev: HeroMode, next: HeroMode) => {
    since = beginsAt(prev, next, frame, since, moment.held ?? 0)
  }

  roll('walk', 12)

  // A turn begins: a shell command, so a slime. Subagents join, a tool fails.
  moment.road = frame
  turn('walk', 'battle')
  roll('battle', WAVE, tick => {
    if (tick === 2) moment.picks = [{ wave: 1, kind: 1 }] // reading next: a bat
    if (tick === 6) moment.allies = 1
    if (tick === 10) moment.allies = 2
    if (tick === 12) moment.hurtAt = frame
  })
  roll('battle', 9)

  // Claude asks for something: the fight is held, then goes on.
  moment.held = frame
  turn('battle', 'guard')
  roll('guard', 8)
  turn('guard', 'battle')
  roll('battle', 8)

  // Cut to late in a long turn: writing files, so a ghost, and a boss by now.
  moment.picks = [{ wave: 0, kind: 2 }]
  moment.allies = 3
  since = frame - (WAVE * 5 - 3)
  roll('battle', WAVE)

  turn('battle', 'victory')
  roll('victory', 8)
  roll('walk', 6)

  return shots
}

// One still of each state, left to right.
const STILLS: Shot[] = [
  { mode: 'walk', frame: 1, since: 0, moment: {} },
  { mode: 'battle', frame: 4, since: 0, moment: { opens: 0, allies: 2 } },
  { mode: 'guard', frame: 9, since: 0, moment: { opens: 1, held: 8, allies: 1 } },
  { mode: 'battle', frame: WAVE * 5 + 8, since: 0, moment: { picks: [{ wave: 0, kind: 2 }], allies: 3 } },
  { mode: 'victory', frame: 4, since: 0, moment: {} },
]

// --- Colors: every picture is flat color, few enough to index exactly. ---

function paletteOf(grids: readonly Grid[]): string[] {
  const colors = [...new Set(grids.flatMap(grid => grid.flat()))]
  if (colors.length > 256) throw new Error(`${colors.length} colors: a GIF holds 256`)

  return colors
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

// --- GIF: indexed frames, each a quarter second, looping. ---

function lzw(indices: Uint8Array): number[] {
  const CLEAR = 256
  const END = 257
  const out: number[] = []
  let table = new Map<number, number>()
  let next = END + 1
  let size = 9
  let held = 0
  let bits = 0
  const emit = (code: number) => {
    held |= code << bits
    bits += size
    while (bits >= 8) {
      out.push(held & 255)
      held >>>= 8
      bits -= 8
    }
  }

  emit(CLEAR)
  let prefix = indices[0] ?? 0
  for (let i = 1; i < indices.length; i++) {
    const byte = indices[i] ?? 0
    const key = (prefix << 8) | byte
    const known = table.get(key)
    if (known !== undefined) {
      prefix = known
      continue
    }
    emit(prefix)
    if (next < 4096) {
      table.set(key, next++)
      if (next > 1 << size && size < 12) size++
    } else {
      emit(CLEAR)
      table = new Map()
      next = END + 1
      size = 9
    }
    prefix = byte
  }
  emit(prefix)
  emit(END)
  if (bits > 0) out.push(held & 255)

  return out
}

function gif(grids: readonly Grid[], delayMs: number): Uint8Array {
  const palette = paletteOf(grids)
  const index = new Map(palette.map((color, i) => [color, i]))
  const width = WIDTH * ZOOM
  const height = HEIGHT * ZOOM
  const word = (n: number) => [n & 255, n >> 8]
  const bytes: number[] = [
    ...Buffer.from('GIF89a'),
    ...word(width),
    ...word(height),
    0xf7, // a global table of 256 colors
    0,
    0,
    ...Array.from({ length: 256 }, (_, i) => rgb(palette[i] ?? '#000000')).flat(),
    ...[0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0], // loop for ever
  ]

  for (const grid of grids) {
    const indices = new Uint8Array(width * height)
    for (let y = 0; y < height; y++) {
      const row = grid[Math.floor(y / ZOOM)] ?? []
      for (let x = 0; x < width; x++) indices[y * width + x] = index.get(row[Math.floor(x / ZOOM)] ?? '') ?? 0
    }
    const data = lzw(indices)
    bytes.push(0x21, 0xf9, 4, 0, ...word(delayMs / 10), 0, 0)
    bytes.push(0x2c, 0, 0, 0, 0, ...word(width), ...word(height), 0, 8)
    for (let i = 0; i < data.length; i += 255) {
      const block = data.slice(i, i + 255)
      bytes.push(block.length, ...block)
    }
    bytes.push(0)
  }
  bytes.push(0x3b)

  return Uint8Array.from(bytes)
}

// --- PNG: the stills side by side, a gap between them. ---

function png(grids: readonly Grid[]): Uint8Array {
  const GAP = 2 // scene pixels
  const width = (grids.length * WIDTH + (grids.length - 1) * GAP) * ZOOM
  const height = HEIGHT * ZOOM
  const raw = new Uint8Array((width * 4 + 1) * height) // transparent where nothing is drawn
  grids.forEach((grid, n) => {
    const left = n * (WIDTH + GAP) * ZOOM
    for (let y = 0; y < height; y++) {
      const row = grid[Math.floor(y / ZOOM)] ?? []
      for (let x = 0; x < WIDTH * ZOOM; x++) {
        const at = y * (width * 4 + 1) + 1 + (left + x) * 4
        raw.set([...rgb(row[Math.floor(x / ZOOM)] ?? '#000000'), 255], at)
      }
    }
  })

  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1

    return c >>> 0
  })
  const crc = (data: Uint8Array) => {
    let c = 0xffffffff
    for (const byte of data) c = (table[(c ^ byte) & 255] ?? 0) ^ (c >>> 8)

    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type: string, data: Uint8Array) => {
    const out = Buffer.alloc(12 + data.length)
    out.writeUInt32BE(data.length, 0)
    out.write(type, 4)
    out.set(data, 8)
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length)

    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8) // 8 bits a channel, RGBA

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ])
}

const frames = story().map(draw)
writeFileSync(new URL('preview.gif', DOCS), gif(frames, TICK_MS))
writeFileSync(new URL('states.png', DOCS), png(STILLS.map(draw)))
console.log(`docs/preview.gif: ${frames.length} frames; docs/states.png: ${STILLS.length} stills`)
