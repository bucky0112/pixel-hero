import { expect, test } from 'claude-code/testing'

import {
  HEIGHT,
  HURT,
  PALETTE,
  WAVE,
  WIDTH,
  drawScene,
  fit,
  holdAt,
  isBossAt,
  killsAt,
  nextWave,
  sprite,
  toRuns,
} from './scene'

test('a sprite with uneven rows fails, naming the row', async () => {
  expect(() => sprite('bad', ['KK', 'K'])).toThrow(/bad.*row 1/)
})

test('every pixel of both scenes is painted', async () => {
  for (const mode of ['walk', 'battle', 'guard'] as const) {
    const grid = drawScene(mode, 0)

    expect(grid.length).toBe(HEIGHT)
    for (const row of grid) {
      expect(row.length).toBe(WIDTH)
      expect(row.every(color => typeof color === 'string' && color.length > 0)).toBe(true)
    }
  }
})

test('walking animates from one frame to the next', async () => {
  expect(drawScene('walk', 0)).not.toEqual(drawScene('walk', 1))
})

test('the slime shows up only in battle', async () => {
  const hasSlime = (mode: 'walk' | 'battle' | 'victory') =>
    drawScene(mode, 0).some(row => row.includes(PALETTE.M))

  expect(hasSlime('walk')).toBe(false)
  expect(hasSlime('battle')).toBe(true)
  expect(hasSlime('victory')).toBe(false)
})

test('the victory opens in smoke where the slime was, which then clears', async () => {
  const smoke = (tick: number) =>
    drawScene('victory', tick).flat().filter(color => color === PALETTE.Y).length

  expect(smoke(0)).toBeGreaterThan(smoke(2))
  expect(smoke(2)).toBeGreaterThan(0)
  expect(smoke(4)).toBe(0)
})

test('the victory sparkles twinkle from tick to tick', async () => {
  expect(drawScene('victory', 4)).not.toEqual(drawScene('victory', 5))
})

const count = (grid: string[][], color: string) =>
  grid.flat().filter(one => one === color).length

test('the hero is drawn in detail: hair in three tones, a lit cape', async () => {
  const grid = drawScene('walk', 1)

  for (const letter of ['H', 'h', 'd', 'C', 'R', 'c'] as const) {
    expect(count(grid, PALETTE[letter])).toBeGreaterThan(0)
  }
})

test('the walk is a four-frame cycle with a bob', async () => {
  const frames = [0, 1, 2, 3].map(frame => drawScene('walk', frame))
  // The topmost hair row moves down on a step and back up between steps.
  const top = (grid: string[][]) => grid.findIndex(row => row.includes(PALETTE.h))

  expect(top(frames[0]!)).toBe(top(frames[1]!) + 1)
  expect(top(frames[2]!)).toBe(top(frames[3]!) + 1)
  expect(frames[0]).not.toEqual(frames[2])
})

test('the scene takes the width it is given, the hero kept whole', async () => {
  const hair = count(drawScene('battle', 2), PALETTE.H)

  expect(hair).toBeGreaterThan(0)
  for (const width of [28, 40, 56]) {
    const grid = drawScene('battle', 2, width)

    expect(grid.every(row => row.length === width)).toBe(true)
    expect(count(grid, PALETTE.H)).toBe(hair)
  }
})

test('entering battle keeps the road where the walk left it', async () => {
  // Ground rows only: the hero and the slime differ, the far corner does not.
  const corner = (grid: string[][]) => grid.slice(20).map(row => row.slice(0, 4))

  expect(corner(drawScene('battle', 7, WIDTH, 7))).toEqual(corner(drawScene('walk', 7)))
})

test('a scene stays within a run budget the pane can draw', async () => {
  for (const mode of ['walk', 'battle', 'guard', 'victory'] as const) {
    for (const frame of [0, 1, 2, 3]) {
      const runs = toRuns(drawScene(mode, frame)).reduce((sum, line) => sum + line.length, 0)

      expect(runs).toBeLessThan(420)
    }
  }
})

test('runs fold two pixel rows into one text row of full width', async () => {
  const lines = toRuns(drawScene('walk', 0))

  expect(lines.length).toBe(HEIGHT / 2)
  for (const runs of lines) {
    expect(runs.reduce((sum, run) => sum + run.text.length, 0)).toBe(WIDTH)
    // Neighbours with the same colors are merged into one run.
    runs.slice(1).forEach((run, i) => {
      const prev = runs[i]
      expect(prev?.fg === run.fg && prev?.bg === run.bg).toBe(false)
    })
  }
})

test('the scene takes the height it is given too, the hero kept whole', async () => {
  const hair = count(drawScene('walk', 1), PALETTE.H)
  const grid = drawScene('walk', 1, 60, 0, 60)

  expect(grid.length).toBe(60)
  expect(grid.every(row => row.length === 60)).toBe(true)
  expect(count(grid, PALETTE.H)).toBe(hair)
  // More room is more of both: sky above the horizon, ground below it.
  // Down the right edge, clear of the clouds: rows of the sky's top band.
  const sky = (one: string[][]) => one.filter(row => row.at(-1) === '#1f2d5e').length
  expect(sky(grid)).toBeGreaterThan(sky(drawScene('walk', 1)))
})

test('a docked pane is filled, less the label row; an inline one stays small', async () => {
  expect(fit(78, 31, 'dock')).toEqual({ width: 78, height: 60 })
  expect(fit(300, 100, 'full')).toEqual({ width: 120, height: 96 })
  expect(fit(100, 40, 'inline')).toEqual({ width: 64, height: 32 })
})

test('a small pane gets a small scene, never one bigger than its room', async () => {
  expect(fit(40, 20, 'dock')).toEqual({ width: 40, height: 38 })
  expect(fit(18, 13, 'dock')).toEqual({ width: 18, height: 24 })
  expect(fit(30, 9, 'inline')).toEqual({ width: 30, height: 20 })
  // Smaller than anything worth drawing: the least there is.
  expect(fit(5, 3, 'dock')).toEqual({ width: 12, height: 20 })
})

test('the hero is whole wherever there is room for one, and small scenes still draw', async () => {
  const hair = count(drawScene('battle', 0), PALETTE.H)

  expect(count(drawScene('battle', 0, 24, 0, 24), PALETTE.H)).toBe(hair)
  for (const mode of ['walk', 'battle', 'guard', 'victory'] as const) {
    for (const tick of [0, 6, 19, 22]) {
      const grid = drawScene(mode, tick, 12, 0, 20)

      expect(grid.length).toBe(20)
      expect(grid.every(row => row.length === 12 && row.every(color => color.startsWith('#')))).toBe(true)
    }
  }
})

// The leftmost column the hero's hair is seen in.
const heroLeft = (grid: string[][]) =>
  Math.min(...grid.flatMap(row => row.flatMap((color, x) => (color === PALETTE.H ? [x] : []))))

test('the hero springs aside from the monster\'s lunge, unhurt', async () => {
  const stood = heroLeft(drawScene('battle', 5))
  const lunge = drawScene('battle', 6)

  expect(heroLeft(lunge)).toBeGreaterThan(stood + 4)
  expect(count(lunge, HURT)).toBe(0)
  expect(heroLeft(drawScene('battle', 8))).toBe(stood)
})

test('the hero is struck when a tool fails, and never otherwise', async () => {
  for (let tick = 0; tick < WAVE * 2; tick++) expect(count(drawScene('battle', tick), HURT)).toBe(0)

  const struck = (frame: number) => count(drawScene('battle', frame, WIDTH, 0, HEIGHT, { hurtAt: 5 }), HURT)
  expect(struck(4)).toBe(0)
  expect(struck(5)).toBeGreaterThan(0)
  expect(struck(8)).toBeGreaterThan(0)
  expect(struck(9)).toBe(0)
  // On the road there is nothing to be struck by.
  expect(count(drawScene('walk', 5, WIDTH, 0, HEIGHT, { hurtAt: 5 }), HURT)).toBe(0)
})

test('a held fight stands at the start of its beat, or at the next monster', async () => {
  expect(holdAt(5)).toBe(0)
  expect(holdAt(10)).toBe(8)
  expect(holdAt(18)).toBe(16)
  // The monster already felled: the next one is met, fresh.
  expect(holdAt(19)).toBe(WAVE)
  expect(holdAt(WAVE + 3)).toBe(WAVE)
  expect(killsAt(holdAt(19))).toBe(killsAt(19))
})

test('the monster met before a question is the one fought after it', async () => {
  // The slime's green and the bat's purple are nobody else's colors.
  const has = (grid: string[][], letter: 'M' | 'U') => count(grid, PALETTE[letter]) > 0
  // A fight that opened on the bat at frame 100, held ten ticks in and taken
  // up thirty frames later: its clock has moved, its monster has not.
  const scenes = [
    drawScene('battle', 109, WIDTH, 100, HEIGHT, { opens: 1 }),
    drawScene('guard', 125, WIDTH, 102, HEIGHT, { opens: 1, held: 110 }),
    drawScene('battle', 141, WIDTH, 132, HEIGHT, { opens: 1 }),
  ]
  for (const grid of scenes) {
    expect(has(grid, 'U')).toBe(true)
    expect(has(grid, 'M')).toBe(false)
  }
})

test('a tool picks the next monster not yet on stage', async () => {
  expect(nextWave(0)).toBe(1)
  expect(nextWave(20)).toBe(1)
  // The second monster is already dropping in: the pick is for the third.
  expect(nextWave(21)).toBe(2)
  expect(nextWave(WAVE + 3)).toBe(2)
})

test('the monster a tool picked is the one the wave brings', async () => {
  const has = (grid: string[][], letter: 'M' | 'U') => count(grid, PALETTE[letter]) > 0
  // Opening on the slime, the second wave would bring the bat: an edit made
  // it a ghost, and a shell command the wave after a slime again.
  const picks = [
    { wave: 1, kind: 2 },
    { wave: 2, kind: 0 },
  ]
  const at = (tick: number) => drawScene('battle', tick, WIDTH, 0, HEIGHT, { opens: 0, picks })

  expect(has(at(0), 'M')).toBe(true)
  expect(has(at(WAVE), 'M') || has(at(WAVE), 'U')).toBe(false)
  expect(has(drawScene('battle', WAVE, WIDTH, 0, HEIGHT, { opens: 0 }), 'U')).toBe(true)
  // Dropping in at the end of the second wave, and there through the third.
  expect(has(at(WAVE * 2 - 1), 'M')).toBe(true)
  expect(has(at(WAVE * 2), 'M')).toBe(true)
})

test('allies stand by the hero in a fight, as many as there are', async () => {
  const robes = (mode: 'walk' | 'battle' | 'guard', allies: number) =>
    count(drawScene(mode, 8, 60, 0, HEIGHT, { allies, held: 8 }), PALETTE.Z)

  expect(robes('battle', 0)).toBe(0)
  expect(robes('battle', 1)).toBeGreaterThan(0)
  expect(robes('battle', 2)).toBe(robes('battle', 1) * 2)
  expect(robes('battle', 3)).toBe(robes('battle', 1) * 3)
  expect(robes('guard', 2)).toBe(robes('battle', 2))
  // Nobody is at work on the road.
  expect(robes('walk', 2)).toBe(0)
  // The hero is all there beside them, cape and all.
  const cape = (allies: number) => count(drawScene('battle', 8, 60, 0, HEIGHT, { allies }), PALETTE.C)
  expect(cape(3)).toBe(cape(0))
})

test('after five monsters the ones that come are bosses, crowned', async () => {
  expect(isBossAt(WAVE * 5 - 4)).toBe(false)
  // From the tick the first boss starts to drop in: the crown is on stage.
  expect(isBossAt(WAVE * 5 - 3)).toBe(true)
  expect(isBossAt(WAVE * 5)).toBe(true)
  expect(isBossAt(WAVE * 9 + 3)).toBe(true)

  const crown = (tick: number) => count(drawScene('battle', tick), PALETTE.Q)
  expect(crown(0)).toBe(0)
  expect(crown(WAVE * 4)).toBe(0)
  expect(crown(WAVE * 5)).toBeGreaterThan(0)
  // The first boss is crowned as it drops in, where the sky is tall enough
  // to see it come.
  expect(count(drawScene('battle', WAVE * 5 - 1, WIDTH, 0, 80), PALETTE.Q)).toBeGreaterThan(0)
})

test('a boss is twice the size where the stage has room for one', async () => {
  // Slimes throughout, so the same sprite is counted.
  const picks = [{ wave: 0, kind: 0 }]
  const slime = (tick: number, width: number, height: number) =>
    count(drawScene('battle', tick, width, 0, height, { picks }), PALETTE.M)

  expect(slime(WAVE * 5, 80, 80)).toBe(slime(0, 80, 80) * 4)
  // On the least stage that takes a giant, the crown is whole even as the
  // boss rears back from a strike.
  const crown = (tick: number) => count(drawScene('battle', tick, 56, 0, 76, { picks }), PALETTE.Q)
  expect(crown(WAVE * 5 + 3)).toBe(crown(WAVE * 5))
  // Too narrow, or too short: a boss by its crown alone.
  expect(slime(WAVE * 5, WIDTH, HEIGHT)).toBe(slime(0, WIDTH, HEIGHT))
  expect(slime(WAVE * 5, 80, HEIGHT)).toBe(slime(0, 80, HEIGHT))
  expect(slime(WAVE * 5, WIDTH, 80)).toBe(slime(0, WIDTH, 80))
})

test('the road stays put through a guard and the fight after it', async () => {
  // The near ground, as far from the hero as the scene goes and under the
  // sparkles of a victory.
  const corner = (grid: string[][]) => grid.slice(30).map(row => row.slice(0, 4))
  // A walk that stopped at frame 100; the fight held ten ticks in, taken up
  // thirty frames later, and won. Its clock moves; the road does not.
  const road = corner(drawScene('walk', 100))
  const scenes = [
    drawScene('battle', 109, WIDTH, 100, HEIGHT, { road: 100 }),
    drawScene('guard', 125, WIDTH, 102, HEIGHT, { road: 100, held: 110 }),
    drawScene('battle', 141, WIDTH, 132, HEIGHT, { road: 100 }),
    drawScene('victory', 150, WIDTH, 150, HEIGHT, { road: 100 }),
  ]
  for (const grid of scenes) expect(corner(grid)).toEqual(road)
})

test('on guard the hero holds a shield and the fight stands still', async () => {
  // A fight begun at frame 0 and held at its eighth tick.
  const guard = (frame: number) => drawScene('guard', frame, WIDTH, 0, HEIGHT, { held: 8 })
  const top = (grid: string[][], color: string) => grid.findIndex(row => row.includes(color))
  const stood = guard(8)

  expect(count(stood, PALETTE.G)).toBeGreaterThan(0)
  expect(count(drawScene('battle', 8), PALETTE.G)).toBe(0)
  for (let frame = 9; frame < 8 + WAVE * 2; frame++) {
    const grid = guard(frame)
    // The same monster, as hurt as it was, hovering in place; the hero planted.
    expect(count(grid, PALETTE.r)).toBe(count(stood, PALETTE.r))
    expect(Math.abs(top(grid, PALETTE.M) - top(stood, PALETTE.M))).toBeLessThan(2)
    expect(heroLeft(grid)).toBe(heroLeft(stood))
    expect(count(grid, PALETTE.X)).toBe(0)
  }
  // It breathes all the same.
  expect(guard(8)).not.toEqual(guard(9))
})

test('the hero wears a leaf, a mustard cape and red boots', async () => {
  const grid = drawScene('walk', 1)

  expect(count(grid, '#5fbf4a')).toBeGreaterThan(0)
  expect(PALETTE.C).toBe('#d9a521')
  expect(PALETTE.B).toBe('#c0392b')
})

test('each hit takes a pip off the monster, and the third fells it', async () => {
  const pips = (tick: number) => count(drawScene('battle', tick), PALETTE.r)

  expect(pips(0)).toBeGreaterThan(pips(2))
  expect(pips(2)).toBeGreaterThan(pips(10))
  expect(pips(19)).toBe(0)
  expect(killsAt(18)).toBe(0)
  expect(killsAt(19)).toBe(1)
  expect(killsAt(WAVE + 19)).toBe(2)
})

test('a felled monster goes up in smoke and another kind takes its place', async () => {
  const has = (tick: number, letter: 'M' | 'U' | 'Y') =>
    count(drawScene('battle', tick), PALETTE[letter]) > 0

  expect(has(19, 'Y')).toBe(true)
  expect(has(19, 'M')).toBe(false)
  // The next wave: a bat where the slime was.
  expect(has(WAVE, 'U')).toBe(true)
  expect(has(WAVE, 'M')).toBe(false)
})

test('battles do not all open on the same monster', async () => {
  const slimes = [0, 1, 2].map(since => count(drawScene('battle', since, WIDTH, since), PALETTE.M) > 0)

  expect(slimes).toEqual([true, false, false])
})

test('the bat flaps', async () => {
  expect(drawScene('battle', WAVE)).not.toEqual(drawScene('battle', WAVE + 1))
})

test('the spear is on the hero\'s back while walking, in hand in a fight', async () => {
  // The hero is 20 wide, centred: the columns the spearhead is seen in.
  const left = (WIDTH - 20) / 2
  const blade = (mode: 'walk' | 'battle') =>
    drawScene(mode, 0).flatMap(row => row.flatMap((color, x) => (color === PALETTE.W ? [x - left] : [])))

  expect(blade('walk').length).toBeGreaterThan(0)
  expect(blade('walk').every(x => x >= 2 && x < 18)).toBe(true)
  expect(blade('battle').every(x => x >= 18)).toBe(true)
})

test('in victory a hand waves high, clear of the hair', async () => {
  const columns = (grid: string[][], color: string) =>
    grid.flatMap(row => row.flatMap((one, x) => (one === color ? [x] : [])))
  const hands = [4, 5].map(tick => {
    const grid = drawScene('victory', tick)

    return Math.max(...columns(grid, PALETTE.S)) - Math.max(...columns(grid, PALETTE.H))
  })

  expect(hands[0]).toBeGreaterThan(2)
  // It waves: a pixel further out on every other tick.
  expect(hands[1]).not.toBe(hands[0])
})
