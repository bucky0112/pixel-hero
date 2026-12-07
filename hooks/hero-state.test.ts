import { expect, test } from 'claude-code/testing'

import { VICTORY_TICKS, beginsAt, onStatus, onTick, startsFight } from './hero-state'

test('work starts a fight and waiting on the person a guard, from any mode', async () => {
  for (const prev of ['walk', 'battle', 'guard', 'victory'] as const) {
    expect(onStatus(prev, 'busy')).toBe('battle')
    expect(onStatus(prev, 'waiting')).toBe('guard')
  }
})

test('going idle after a fight is a victory; idle otherwise walks on', async () => {
  expect(onStatus('battle', 'idle')).toBe('victory')
  expect(onStatus('guard', 'idle')).toBe('victory')
  expect(onStatus('walk', 'idle')).toBe('walk')
  expect(onStatus('victory', 'idle')).toBe('victory')
})

test('the victory lasts VICTORY_TICKS, then the hero walks on', async () => {
  expect(onTick('victory', VICTORY_TICKS - 1)).toBe('victory')
  expect(onTick('victory', VICTORY_TICKS)).toBe('walk')
  expect(onTick('battle', 999)).toBe('battle')
  expect(onTick('guard', 999)).toBe('guard')
  expect(onTick('walk', 999)).toBe('walk')
})

test('a fight held for a guard goes on from where it stopped', async () => {
  // Ten ticks into a fight begun at frame 100, the person is asked: the fight
  // holds at the start of that beat, the eighth tick.
  const held = beginsAt('battle', 'guard', 110, 100, 0)
  expect(110 - held).toBe(8)
  // Answered thirty frames on, the fight is still eight ticks old.
  expect(140 - beginsAt('guard', 'battle', 140, held, 110)).toBe(8)
})

test('any other change of mode starts its clock at the frame it happens', async () => {
  expect(beginsAt('walk', 'battle', 50, 3, 0)).toBe(50)
  expect(beginsAt('walk', 'guard', 50, 3, 0)).toBe(50)
  expect(beginsAt('guard', 'victory', 50, 3, 20)).toBe(50)
  expect(beginsAt('victory', 'battle', 50, 3, 0)).toBe(50)
})

test('a fight is new unless it is one held and taken up again', async () => {
  expect(startsFight('walk', 'battle')).toBe(true)
  expect(startsFight('victory', 'battle')).toBe(true)
  expect(startsFight('walk', 'guard')).toBe(true)
  expect(startsFight('battle', 'guard')).toBe(false)
  expect(startsFight('guard', 'battle')).toBe(false)
  expect(startsFight('battle', 'victory')).toBe(false)
  expect(startsFight('victory', 'walk')).toBe(false)
})
