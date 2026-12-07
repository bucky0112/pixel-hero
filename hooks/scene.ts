// Pure drawing: sprites and scenes as color grids, then grids as text runs.
// Nothing here touches `$`, so it is tested on its own.

import type { FoePick, HeroMode } from '../types'
import { foeAt } from './lineup'

export const WIDTH = 40 // default width in pixels, one per text column
export const HEIGHT = 44 // pixels; two pixel rows make one text row
export const HORIZON = 14 // at the default height
const SPEED = 0.35 // road travelled per frame of walking

// The room a scene is drawn in: the horizon keeps its share of the height.
export type Stage = { width: number; height: number; horizon: number }

export function stageOf(width = WIDTH, height = HEIGHT): Stage {
  return { width, height, horizon: Math.round((height * HORIZON) / HEIGHT) }
}

/**
 * The scene's size in pixels for a pane's room in text cells, a row left for
 * the label. The scene is never bigger than the room: a small pane gets a
 * small scene, down to one too small to be worth drawing less of. Inline,
 * above the prompt, it stays short so the conversation keeps the screen.
 */
export function fit(columns: number, rows: number, placement: string): { width: number; height: number } {
  const within = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
  const isInline = placement === 'inline'

  return {
    width: within(columns, 12, isInline ? 64 : 120),
    height: within(rows - 1, 10, isInline ? 16 : 48) * 2,
  }
}

// One letter per color in the sprite strings; '.' is transparent.
export const PALETTE = {
  K: '#1a1a2e', // outline
  H: '#8a4b2a', // hair
  h: '#b06a3c', // hair, lit
  d: '#5f3019', // hair, strands
  N: '#5fbf4a', // the leaf
  n: '#3d8f33', // the leaf, shaded
  S: '#f1c27d', // skin
  s: '#c99a5b', // skin, shaded
  C: '#d9a521', // cape
  R: '#f0c54a', // cape, lit edge
  c: '#a87a12', // cape, folds and the hood's rim
  A: '#efe6cf', // sleeves
  a: '#4a3324', // shorts
  B: '#c0392b', // boots
  b: '#e25a45', // boots, lit
  W: '#dfe6ee', // spearhead
  w: '#9fb0c2', // spearhead, shaded
  T: '#a9773f', // spear shaft
  t: '#4a2f1b', // spear shaft, shaded
  X: '#fff6a0', // slash and sparkles
  L: '#9be89d', // slime, lit
  M: '#3fae49', // slime body
  D: '#1f6f2b', // slime, shaded
  E: '#ffffff', // eyes, gloss, cloud tops
  P: '#111111', // pupils, mouth
  Y: '#c8c8d0', // smoke
  y: '#8a8a99', // smoke, shaded
  O: '#c9d6ea', // cloud undersides
  U: '#6b3fa0', // bat
  u: '#9a6bd1', // bat, lit
  V: '#44286b', // bat, shaded
  r: '#e5484d', // bat eyes, ghost tongue, health
  F: '#e8ecf7', // ghost
  f: '#b4bcd6', // ghost, shaded
  G: '#4f7fd1', // shield
  g: '#35589c', // shield, shaded
  Z: '#2f9e8f', // an ally's hat and robe
  z: '#1f6f66', // an ally's hat and robe, shaded
  Q: '#ffd447', // a boss's crown
  q: '#c9962b', // a boss's crown, shaded
} as const

// Top of the sky down to the horizon, two pixel rows each.
export const SKY = ['#1f2d5e', '#27397a', '#30488f', '#3d5ba3', '#5072b5', '#6c8dc6', '#93b1da']
export const SUN = '#ffe9a8'
export const SUN_RIM = '#ffd36b'
export const PEAK_LIT = '#4a5d8f'
export const PEAK_SHADE = '#3a4a78'
export const SNOW = '#dfe8f5'
export const GRASS = '#3f8f3a'
const GRASS_DARK = '#357a31'
export const GRASS_LIT = '#57a84f'
const FLOWERS = ['#f2d94e', '#f0eef5']
const ROAD = '#8a7350'
const ROAD_DARK = '#7f6a49'
const ROAD_EDGE = '#6a5739'
const ROAD_LINE = '#d9c9a0'
const FLASH = '#ffffff'
export const HURT = '#ff8f8f' // the hero, struck
const STRUCK = 4 // ticks the hero stays red: a second, long enough to catch

type Letter = keyof typeof PALETTE
export type Sprite = { name: string; rows: readonly string[]; width: number }
export type Grid = string[][]

export function sprite(name: string, rows: readonly string[]): Sprite {
  const width = rows[0]?.length ?? 0
  rows.forEach((row, i) => {
    if (row.length !== width) {
      throw new Error(`sprite ${name}: row ${i} is ${row.length} wide, expected ${width}`)
    }
    for (const ch of row) {
      if (ch !== '.' && !(ch in PALETTE)) {
        throw new Error(`sprite ${name}: row ${i} has unknown color letter '${ch}'`)
      }
    }
  })

  return { name, rows, width }
}

// The hero, 20 x 24, seen from behind and lit from the upper left: a small
// round child of three heads' height, a leaf in the tousled hair, a short
// hooded cape, the hood hanging down the back to a point, a canteen at the hip.
const HEAD = [
  '..........KKK.......',
  '.........KNNnK......',
  '......KKKKnKKK......',
  '....KKhhhhHHHHKK....',
  '...KhhhhHHHHHHHHK...',
  '..KhhhHHHHHHHHHHHK..',
  '.KhhHHHHHHHHHHHHHHK.',
  '.KhHHHHHHHHHHHHHHHK.',
  '.KHHHHHHHHHHHHHHHdK.',
  '.KHHHdHHHHHHHHdHHdK.',
  'KKHdHHHdHHHHdHHHdHKK',
  '.KKHKKHHdHHdHHKKHKK.',
  '...K.KsSSSSSSsK.K...',
]
const SHOULDERS = ['....KKRRCCCCCCKK....', '...KRRcRRRRRRcCcK...', '..KARRcRRRRRRcCcAK..']
const TORSO = [...SHOULDERS, '..KARKKcRRRRcCCcAK..', '..KSKFFKcRRcCCCcSK..']
const HEM = ['...KKfFKCccCCCccK...', '...KKcCCcCCcCCcKK...']
const LEGS_STAND = [
  '.....KaaaK.KaaaK....',
  '.....KBBbK.KBBbK....',
  '.....KKKKK.KKKKK....',
]
// A step: one foot planted, the other lifted.
const LEGS_LEFT = [
  '.....KaaaK.KBBbK....',
  '.....KBBbK.KKKKK....',
  '.....KKKKK..........',
]
const LEGS_RIGHT = [
  '.....KBBbK.KaaaK....',
  '.....KKKKK.KBBbK....',
  '...........KKKKK....',
]

export const HERO_STAND = sprite('hero-stand', [...HEAD, ...TORSO, ...HEM, ...LEGS_STAND])
const HERO_LEFT = sprite('hero-left', [...HEAD, ...TORSO, ...HEM, ...LEGS_LEFT])
const HERO_RIGHT = sprite('hero-right', [...HEAD, ...TORSO, ...HEM, ...LEGS_RIGHT])

// Victory: the right arm flung up past the head, its hand swaying out and
// back. The arm is drawn in five columns added to the hero's right.
const RAISED = [
  '.KhHHHHHHHHHHHHHHHK.KAAK.',
  '.KHHHHHHHHHHHHHHHdK.KAAK.',
  '.KHHHdHHHHHHHHdHHdK.KAAK.',
  'KKHdHHHdHHHHdHHHdHKKKAAK.',
  '.KKHKKHHdHHdHHKKHKKKAAK..',
  '...K.KsSSSSSSsK.K.KAAK...',
  '....KKRRCCCCCCKKKAAK.....',
  '...KRRcRRRRRRcCcKAAK.....',
  '..KARRcRRRRRRcCcKKK......',
  '..KARKKcRRRRcCCcK........',
  '..KSKFFKcRRcCCCcK........',
]
const cheer = (name: string, hand: readonly string[]) =>
  sprite(name, [
    ...HEAD.slice(0, 4).map(row => `${row}.....`),
    ...HEAD.slice(4, 7).map((row, i) => row + (hand[i] ?? '.....')),
    ...RAISED,
    ...[...HEM, ...LEGS_STAND].map(row => `${row}.....`),
  ])
const HERO_CHEER = [
  cheer('hero-cheer-in', ['.KK..', 'KSSK.', 'KSSK.']),
  cheer('hero-cheer-out', ['..KK.', '.KSSK', '.KSSK']),
]

// The spear upright, as it is held and as it stands planted: the head on top.
const SPEAR = sprite('spear', [
  '.W.',
  'WWw',
  'WWw',
  '.w.',
  ...Array.from({ length: 12 }, () => 'tT.'),
])
// Raised on the left arm while the hero waits to be answered.
const SHIELD = sprite('shield', [
  '..KKKKK..',
  '.KGGGGGK.',
  'KGGGWGGgK',
  'KGGGWGGgK',
  'KGWWWWWgK',
  'KGGGWGGgK',
  'KGGGWGGgK',
  '.KGGWGgK.',
  '..KgggK..',
  '...KKK...',
])
// An ally, a subagent at work: a small mage seen from behind, half the
// hero's height, a pointed hat over a tuft of hair.
const ALLY = sprite('ally', [
  '....KK....',
  '...KZzK...',
  '..KZZZzK..',
  '..KZZZzK..',
  '.KZZZZZzK.',
  'KZZZZZZZzK',
  'KKKKKKKKKK',
  '..KhHHdK..',
  '.KZZZZZzK.',
  '.KZZZZZzK.',
  'KZZZZZZZzK',
  'KZZZZZZzzK',
  '.KKKKKKKK.',
])
// Where each ally stands, from the hero's top-left: left, right, then one
// further up the road. Listed front to back.
const POSTS = [
  [-15, 10],
  [24, 10],
  [-12, -4],
] as const
// Slung across the back for the road, the head over the right shoulder.
export const SPEAR_BACK = sprite('spear-back', [
  '..........WW',
  '.........WWw',
  '........tWw.',
  '.......tT...',
  '......tT....',
  '.....tT.....',
  '....tT......',
  '...tT.......',
  '..tT........',
  '.tT.........',
  'tT..........',
  't...........',
])

const SLIME = sprite('slime', [
  '........KKKKKKKK........',
  '......KKLLLLLLLLKK......',
  '....KKLLLLLLLLLLMMKK....',
  '...KLLEELLLLLLMMMMMMK...',
  '..KLLEELLLLMMMMMMMMMMK..',
  '.KLLLLLLMMMMMMMMMMMMMMK.',
  '.KLLMMMMMMMMMMMMMMMMMMK.',
  'KLLMMEEEMMMMMMEEEMMMMMMK',
  'KLMMMEPPMMMMMMEPPMMMMMDK',
  'KLMMMEPPMMMMMMEPPMMMMMDK',
  'KMMMMMMMMMMMMMMMMMMMMDDK',
  'KMMMMMMMPMMMMPMMMMMMMDDK',
  'KMMMMMMMMPPPPMMMMMMMDDDK',
  'KDMMMMMMMMMMMMMMMMMDDDDK',
  '.KDDDMMMMMMMMMMMMDDDDDK.',
  '..KKKKKKKKKKKKKKKKKKKK..',
])

// Wings raised, then beaten down: the bat's two frames.
const BAT_UP = sprite('bat-up', [
  '.KK..................KK.',
  'KVVK................KVVK',
  'KVUVK..............KVUVK',
  'KVUUVK...K....K...KVUUVK',
  'KVUUUVK.KuK..KuK.KVUUUVK',
  'KVUUUUVKKuuKKuuKKVUUUUVK',
  '.KVUUUUUuuuuuuuuUUUUUVK.',
  '.KVUUUUuurruurruuUUUUVK.',
  '..KVUUUuurruurruuUUUVK..',
  '..KVVUUuuuuuuuuuuUUVVK..',
  '...KKVUuuEKuuKEuuUVKK...',
  '.....KKVUuuuuuuUVKK.....',
  '.......KKVUuuUVKK.......',
  '.........KKVVKK.........',
  '...........KK...........',
  '........................',
])
const BAT_DOWN = sprite('bat-down', [
  '........................',
  '........................',
  '.........K....K.........',
  '........KuK..KuK........',
  '..KKKKKKKuuKKuuKKKKKKK..',
  '.KVUUUUUuuuuuuuuUUUUUVK.',
  'KVUUUUUuurruurruuUUUUUVK',
  'KVUUUUUuurruurruuUUUUUVK',
  'KVUUVUUuuuuuuuuuuUUVUUVK',
  'KVUVKVUuuEKuuKEuuUVKVUVK',
  'KVVK.KVUuuuuuuuuUVK.KVVK',
  'KVK...KKVUuuuuUVKK...KVK',
  '.K......KKVUUVKK......K.',
  '..........KKKK..........',
  '........................',
  '........................',
])

const GHOST = sprite('ghost', [
  '........KKKKKKKK........',
  '......KKFFFFFFFFKK......',
  '.....KFFFFFFFFFFFfK.....',
  '....KFFFFFFFFFFFFFfK....',
  '....KFFPPFFFFFFPPFfK....',
  '....KFFPPFFFFFFPPFfK....',
  '.KK.KFFPPFFFFFFPPFfK.KK.',
  'KFFKKFFFFFFFFFFFFFfKKFfK',
  'KFFFFFFFFFPPPPFFFFFFFFfK',
  '.KKFFFFFFFPrrPFFFFFFfKK.',
  '...KFFFFFFFPPFFFFFFfK...',
  '...KFFFFFFFFFFFFFFffK...',
  '...KFFFFFFFFFFFFFfffK...',
  '...KFFFfKKFFFfKKFFffK...',
  '....KKKK..KKKK..KKKK....',
  '........................',
])

// Who the hero meets, one after another. `shade`: half its shadow's width;
// `brow`: the row its head tops at, where a crown sits.
type Monster = { frames: readonly Sprite[]; isBobbing: boolean; shade: number; brow: number }
const SLIME_KIND: Monster = { frames: [SLIME], isBobbing: true, shade: 11, brow: 0 }
const MONSTERS: readonly Monster[] = [
  SLIME_KIND,
  { frames: [BAT_UP, BAT_DOWN], isBobbing: false, shade: 7, brow: 3 },
  { frames: [GHOST], isBobbing: true, shade: 8, brow: 0 },
]
const TALL = SLIME.rows.length // every monster's height

// What a boss wears.
const CROWN = sprite('crown', ['Q..Q..Q', 'QqQQQqQ', 'QQQrQQQ', 'KKKKKKK'])
// A long fight: the monsters after this many are bosses.
const BOSS_AFTER = 5
// The least stage a boss is drawn at twice the size on: narrower, its sides
// are cut; shorter, its crown is as it rears back from a strike.
const GIANT_ROOM = { width: 56, height: 76 }

// The monster's health, drawn in the corner: `left` of three pips still red.
const HITS = 3
const HEALTH = [0, 1, 2, 3].map(left => {
  const pips = `K${[0, 1, 2].map(i => (i < left ? 'rrr' : 'PPP')).join('K')}K`

  return sprite(`health-${left}`, ['KKKKKKKKKKKKK', pips, pips, 'KKKKKKKKKKKKK'])
})

// A fight is waves of WAVE ticks, a monster each. In a wave the hero strikes
// on the third tick of every BEAT and the monster lunges back on the seventh;
// the third strike fells it, and the next monster drops in as the wave ends.
export const WAVE = 24
const BEAT = 8
const DODGE = 7 // pixels the hero springs aside
const FELLED = 18 // the tick of a wave the third strike lands on
const ENTERS = 21 // the tick the next monster starts to drop in
// Where each strike of a wave bursts, in the monster's own pixels.
const BURSTS = [
  [17, 1],
  [3, 5],
  [10, 2],
] as const

/** How many monsters have fallen `tick` ticks into a fight. */
export function killsAt(tick: number): number {
  return Math.floor(tick / WAVE) + (tick % WAVE > FELLED ? 1 : 0)
}

/**
 * Whether a boss is on stage `tick` ticks into a fight: from the tick the
 * first one starts to drop in.
 */
export function isBossAt(tick: number): boolean {
  return nextWave(tick) > BOSS_AFTER
}

/** The first wave whose monster is not on stage `tick` ticks into a fight. */
export function nextWave(tick: number): number {
  return Math.floor(tick / WAVE) + (tick % WAVE >= ENTERS ? 2 : 1)
}

/**
 * The tick a fight stopped at `tick` is held at: the start of its beat, the
 * monster at rest, or the next monster where this one has already fallen.
 */
export function holdAt(tick: number): number {
  const t = tick % WAVE

  return t > FELLED ? tick - t + WAVE : tick - (t % BEAT)
}

// What is left of the slime: a puff, then wisps. Drawn at double size.
const PUFF = sprite('puff', [
  '..YY.YY.',
  '.YYYYYYy',
  'YYyYYYYY',
  '.YYYYyY.',
  '..yYYY..',
  '...YY...',
])
const WISPS = sprite('wisps', [
  '.Y....Y.',
  '...YY...',
  'Y.Y..Y.y',
  '..y.Y...',
  '.Y...Y..',
  '....Y...',
])
const STAR = sprite('star', ['..X..', '..X..', 'XXEXX', '..X..', '..X..'])
const GLINT = sprite('glint', ['.X.', 'XEX', '.X.'])
const CLOUD = sprite('cloud', ['...EEE....', '.EEEEEEE..', 'OEEEEEEEEO'])

type StampOptions = { scale?: number; tint?: string }

// Draws a sprite with its top-left at (x, y); what falls outside is cut.
function stamp(grid: Grid, s: Sprite, x: number, y: number, options: StampOptions = {}) {
  const { scale = 1, tint } = options
  s.rows.forEach((row, sy) => {
    for (let sx = 0; sx < row.length; sx++) {
      const ch = row[sx] as Letter | '.'
      if (ch === '.') continue
      // A tint repaints all but the outline, for a hit flash.
      const color = tint && ch !== 'K' ? tint : PALETTE[ch]
      for (let py = 0; py < scale; py++) {
        const line = grid[y + sy * scale + py]
        if (!line) continue
        for (let px = 0; px < scale; px++) {
          const gx = x + sx * scale + px
          if (gx >= 0 && gx < line.length) line[gx] = color
        }
      }
    }
  })
}

function darken(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const part = (shift: number) => Math.floor(((n >> shift) & 255) * 0.68) << shift

  return `#${(part(16) | part(8) | part(0)).toString(16).padStart(6, '0')}`
}

// A soft oval on the ground, two rows deep, centred on `cx`.
function shadow(grid: Grid, cx: number, y: number, half: number, horizon: number) {
  ;[half, half - 2].forEach((reach, dy) => {
    const line = grid[y + dy]
    if (!line || y + dy < horizon) return
    for (let x = Math.max(0, Math.ceil(cx - reach)); x < cx + reach; x++) {
      const color = line[x]
      if (color) line[x] = darken(color)
    }
  })
}

// Three peaks along the horizon, placed by a share of the width.
const PEAKS = [
  { at: 0.16, height: 6 },
  { at: 0.5, height: 8 },
  { at: 0.8, height: 5 },
]

// How high the mountains stand over the horizon at `cx`, and which face.
export function ridgeAt(cx: number, stage: Stage): { rise: number; isLit: boolean } {
  let rise = 0
  let isLit = false
  for (const peak of PEAKS) {
    const dx = cx - peak.at * stage.width
    // A taller sky has taller mountains.
    const here = (peak.height * stage.horizon) / HORIZON - Math.abs(dx) * 0.8
    if (here > rise) {
      rise = here
      isLit = dx < 0
    }
  }

  return { rise, isLit }
}

// The sun's centre: eight pixels in from the right, a third of the way down.
export function sunAt(stage: Stage): { x: number; y: number } {
  return { x: stage.width - 8, y: (4.5 * stage.horizon) / HORIZON }
}

function skyAt(x: number, y: number, stage: Stage): string {
  const { rise, isLit } = ridgeAt(x + 0.5, stage)
  const depth = y - (stage.horizon - rise) // pixels below the ridge line
  if (depth >= 0) {
    if (depth < 1.5 && rise > 4.5) return SNOW

    return isLit ? PEAK_LIT : PEAK_SHADE
  }

  const centre = sunAt(stage)
  const sun = (x + 0.5 - centre.x) ** 2 + (y + 0.5 - centre.y) ** 2
  if (sun < 6.5) return SUN
  if (sun < 10) return SUN_RIM

  return SKY[Math.min(SKY.length - 1, Math.floor((y * SKY.length) / stage.horizon))] ?? SUN
}

function hash(a: number, b: number): number {
  return (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0
}

// The road narrows toward the horizon. Stripes, tufts and flowers sit at
// fixed places along it, so they slide toward the viewer as `travel` grows.
// `fine` makes the tufts and flowers that many times smaller, for a drawing
// with more pixels than the blocks have.
export function groundAt(x: number, y: number, stage: Stage, travel: number, fine = 1): string {
  const { width } = stage
  const dy = y - stage.horizon
  const near = dy / (stage.height - 1 - stage.horizon) // 0 far .. 1 near
  const half = 1.5 + near * width * 0.32
  const along = 36 / (dy + 2) + travel
  const isBand = Math.floor(along) % 2 === 0
  const off = Math.abs(x + 0.5 - width / 2)

  if (off < half) {
    if (off > half - 1 - near) return ROAD_EDGE
    if (off < 0.6 + near * 1.4 && isBand) return ROAD_LINE

    return isBand ? ROAD : ROAD_DARK
  }

  // Too far off the pixels are smaller than a tuft and would only flicker.
  if (near > 0.3) {
    const across = Math.floor(((x + 0.5 - width / 2) / (dy + 2)) * 7 * fine)
    const spot = hash(Math.floor(along * 3 * fine), across)
    if (spot % 19 === 0) return FLOWERS[spot % 2] ?? GRASS_LIT
    if (spot % 6 === 0) return GRASS_LIT
  }

  return isBand ? GRASS : GRASS_DARK
}

// `drift` moves the clouds, a pixel every few frames, wrapping round.
function landscape(stage: Stage, travel: number, drift: number): Grid {
  const grid: Grid = []
  for (let y = 0; y < stage.height; y++) {
    const row: string[] = []
    for (let x = 0; x < stage.width; x++) {
      row.push(y < stage.horizon ? skyAt(x, y, stage) : groundAt(x, y, stage, travel))
    }
    grid.push(row)
  }

  for (const cloud of cloudsAt(stage, drift)) {
    stamp(grid, CLOUD, Math.floor(cloud.x), cloud.y)
  }

  return grid
}

// Where the two clouds' top-left corners are; each is CLOUD_SIZE.
export const CLOUD_SIZE = { width: CLOUD.width, height: CLOUD.rows.length }

export function cloudsAt(stage: Stage, drift: number): { x: number; y: number }[] {
  const span = stage.width + CLOUD.width
  const wrap = (x: number) => (((x % span) + span) % span) - CLOUD.width
  const down = (y: number) => Math.round((y * stage.horizon) / HORIZON)

  return [
    { x: wrap(10 - drift / 3), y: down(1) },
    { x: wrap(30 - drift / 5), y: down(6) },
  ]
}

export type Placed = { sprite: Sprite; x: number; y: number; scale?: number; tint?: string }

// Who is on stage in one frame and where, apart from how it is drawn: the
// blocks and the picture are two drawings of the same cast.
export type Cast = {
  travel: number // how far along the road the ground has moved
  drift: number // how far the clouds have moved
  shadows: { cx: number; y: number; half: number }[]
  stamps: Placed[] // back to front
}

// What a frame shows beside the mode: `held` is the frame a guard began at,
// `hurtAt` the frame a tool last failed at, `opens` which monster the fight
// opened on (the fight's first frame, where none is given).
export type Moment = {
  held?: number | undefined
  hurtAt?: number | undefined
  opens?: number | undefined
  // What the tools have picked for the waves of this fight.
  picks?: readonly FoePick[] | undefined
  // The frame the hero last stopped walking at: where the road stands
  // (the mode's first frame, where none is given).
  road?: number | undefined
  // How many allies stand by the hero in a fight.
  allies?: number | undefined
}

/**
 * The cast of one frame.
 *
 * `frame` counts up for the whole session; `since` is the frame the mode
 * began at. Walking moves the road by `frame`; a fight and its victory hold
 * it where the walk stopped, `moment.road`, and time themselves from `since`. A guard is
 * the fight as it stood at `moment.held`.
 */
export function compose(
  mode: HeroMode,
  frame: number,
  width = WIDTH,
  since = 0,
  height = HEIGHT,
  moment: Moment = {},
): Cast {
  const { horizon } = stageOf(width, height)
  const heroX = Math.floor((width - HERO_STAND.width) / 2)
  // The hero stands a pixel above the bottom edge, which a step's bob takes up.
  const heroY = height - HERO_STAND.rows.length - 1
  // The monster floats over the horizon, its shadow on the ground behind it.
  const monsterY = horizon - 12
  const middle = width / 2
  const center = (s: Sprite, scale = 1) => Math.floor((width - s.width * scale) / 2)
  const heroShadow = { cx: middle, y: heroY + 22, half: 9 }

  if (mode === 'walk') {
    // Left, upright, right, upright: the body dips a pixel on each step.
    const step = frame % 4
    const pose = step === 0 ? HERO_LEFT : step === 2 ? HERO_RIGHT : HERO_STAND
    const bob = step % 2 === 0 ? 1 : 0

    return {
      travel: frame * SPEED,
      drift: frame,
      shadows: [heroShadow],
      stamps: [
        { sprite: pose, x: heroX, y: heroY + bob },
        { sprite: SPEAR_BACK, x: heroX + 5, y: heroY + bob + 9 },
      ],
    }
  }

  const tick = frame - since
  // Offsets in the hero's own pixels, from its top-left.
  const at = (sprite: Sprite, sx: number, sy: number): Placed => ({
    sprite,
    x: heroX + sx,
    y: heroY + sy,
  })
  const cast: Cast = { travel: (moment.road ?? since) * SPEED, drift: frame, shadows: [heroShadow], stamps: [] }
  const smoke = (sprite: Sprite, y: number): Placed => ({ sprite, x: center(sprite, 2), y, scale: 2 })

  if (mode === 'battle' || mode === 'guard') {
    const isGuard = mode === 'guard'
    // On guard the fight stands at the tick it was held on, a beat's start.
    const fought = isGuard ? (moment.held ?? frame) - since : tick
    const wave = Math.floor(fought / WAVE)
    const t = fought % WAVE
    const beat = t % BEAT
    const round = Math.floor(t / BEAT)
    const isFighting = t <= FELLED
    // Each fight opens on a different monster, and each wave brings the next.
    const kind = (n: number) =>
      MONSTERS[foeAt(moment.picks ?? [], n, moment.opens ?? since) % MONSTERS.length] ?? SLIME_KIND
    const pose = (one: Monster) => one.frames[frame % one.frames.length] ?? SLIME
    let health = HITS
    // A boss wears a crown, and is twice the size where the stage has room.
    const isBoss = (n: number) => n >= BOSS_AFTER
    const isRoomy = width >= GIANT_ROOM.width && height >= GIANT_ROOM.height
    const sizeOf = (n: number) => (isBoss(n) && isRoomy ? 2 : 1)
    // A giant stands nearer: its feet lower on the road, its head a little
    // higher, the crown still under the top edge.
    const topOf = (size: number) => monsterY - (size - 1) * 4
    // Puts the monster of wave `n` on stage, `dy` off its place.
    const enter = (n: number, dy: number, tint?: string) => {
      const monster = kind(n)
      const size = sizeOf(n)
      const x = center(SLIME, size)
      const y = topOf(size) + dy
      cast.stamps.push({ sprite: pose(monster), x, y, scale: size, tint })
      if (isBoss(n)) {
        cast.stamps.push({ sprite: CROWN, x: center(CROWN, size), y: y + (monster.brow - 3) * size, scale: size })
      }

      return { x, y, size }
    }

    if (isFighting) {
      const monster = kind(wave)
      const size = sizeOf(wave)
      const top = topOf(size)
      // Knocked back by a strike, rearing up, lunging as far as the hero's
      // head, settling.
      const lunge = Math.max(4, heroY + 3 - TALL * size - top)
      const moves: Record<number, number> = { 3: -2, 5: -2, 6: lunge, 7: 2 }
      health = HITS - round - (beat >= 2 ? 1 : 0)
      cast.shadows.push({ cx: middle, y: top + TALL * size - 1, half: monster.shade * size })
      const isStruck = beat === 2 || beat === 3
      const dy = moves[beat] ?? (monster.isBobbing ? frame % 2 : 0)
      const { x, y } = enter(wave, dy, isStruck ? FLASH : undefined)
      // Two quick thrusts, a burst where each lands.
      const [bx, by] = BURSTS[(round + beat) % BURSTS.length] ?? BURSTS[0]
      if (isStruck) cast.stamps.push({ sprite: STAR, x: x + bx * size, y: y + by * size, scale: size })
    } else if (t < ENTERS) {
      health = 0
      cast.stamps.push(t === FELLED + 1 ? smoke(PUFF, monsterY + 2) : smoke(WISPS, monsterY))
    } else {
      // The next one drops in from above the sky.
      enter(wave + 1, -(WAVE - t) * 5 * sizeOf(wave + 1))
    }

    // The allies, the furthest first: each shifts its weight in its own time.
    POSTS.slice(0, moment.allies ?? 0)
      .map(([sx, sy], i) => at(ALLY, sx, sy + ((frame + i) % 2)))
      .reverse()
      .forEach(ally => {
        cast.shadows.push({ cx: ally.x + ALLY.width / 2, y: ally.y + ALLY.rows.length - 1, half: 5 })
        cast.stamps.push(ally)
      })

    // The hero springs aside from a lunge and steps back after it. What
    // strikes the hero is a tool that failed, and nothing else.
    const isLunge = isFighting && beat === 6
    const sinceHurt = moment.hurtAt === undefined ? STRUCK : frame - moment.hurtAt
    const isHurt = sinceHurt >= 0 && sinceHurt < STRUCK
    const aside = isLunge ? DODGE : isFighting && beat === 7 ? 3 : 0
    // A thrust is the spear driven up the road at the monster.
    const reach = beat === 2 ? 8 : beat === 3 ? 5 : 0
    // Over the monster, under the hero: in a small scene the hero's head is up here.
    cast.stamps.push({ sprite: HEALTH[health] ?? STAR, x: 1, y: 1 })
    const hero = cast.shadows[0]
    if (hero) hero.cx += aside
    // Struck, the hero is knocked a pixel back, toward us.
    cast.stamps.push({ ...at(HERO_STAND, aside, isHurt ? 1 : 0), tint: isHurt ? HURT : undefined })
    cast.stamps.push(at(SPEAR, 18 + aside, 6 - reach))
    if (isGuard) cast.stamps.push(at(SHIELD, -4, 12))

    return cast
  }

  // Victory: smoke where the monster was, the spear planted, the hero
  // jumping and waving in a ring of sparkles.
  if (tick < 2) cast.stamps.push(smoke(PUFF, monsterY + 2))
  else if (tick < 4) cast.stamps.push(smoke(WISPS, monsterY))
  const jump = tick % 2 === 0 ? -3 : 0
  cast.stamps.push(at(SPEAR, -5, 6), at(HERO_CHEER[tick % 2] ?? HERO_STAND, 0, jump))
  if (tick % 2 === 0) {
    cast.stamps.push(at(STAR, 25, -4), at(GLINT, -10, 3), at(GLINT, 8, -8))
  } else {
    cast.stamps.push(at(GLINT, 27, 1), at(STAR, -11, -1), at(GLINT, 12, -5))
  }

  return cast
}

// One frame of the pane as a grid of colors, a text column per pixel.
export function drawScene(
  mode: HeroMode,
  frame: number,
  width = WIDTH,
  since = 0,
  height = HEIGHT,
  moment: Moment = {},
): Grid {
  const stage = stageOf(width, height)
  const cast = compose(mode, frame, width, since, height, moment)
  const grid = landscape(stage, cast.travel, cast.drift)
  for (const one of cast.shadows) shadow(grid, one.cx, one.y, one.half, stage.horizon)
  for (const one of cast.stamps) stamp(grid, one.sprite, one.x, one.y, one)

  return grid
}

export type Run = { text: string; fg: string; bg: string }

// Each text cell is '▀': its foreground paints the upper pixel and its
// background the lower, so one text row carries two pixel rows.
export function toRuns(grid: Grid): Run[][] {
  const lines: Run[][] = []
  for (let y = 0; y < grid.length; y += 2) {
    const runs: Run[] = []
    const upper = grid[y] ?? []
    const lower = grid[y + 1] ?? upper
    for (let x = 0; x < upper.length; x++) {
      const fg = upper[x] ?? SUN
      const bg = lower[x] ?? fg
      const last = runs[runs.length - 1]
      if (last && last.fg === fg && last.bg === bg) last.text += '▀'
      else runs.push({ text: '▀', fg, bg })
    }
    lines.push(runs)
  }

  return lines
}
