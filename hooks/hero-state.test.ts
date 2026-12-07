import { expect, test } from 'claude-code/testing'

import { VICTORY_TICKS, onStatus, onTick } from './hero-state'

test('work starts a fight, from any mode', async () => {
  for (const prev of ['walk', 'battle', 'victory'] as const) {
    expect(onStatus(prev, 'busy')).toBe('battle')
    expect(onStatus(prev, 'waiting')).toBe('battle')
  }
})

test('going idle after a fight is a victory; idle otherwise walks on', async () => {
  expect(onStatus('battle', 'idle')).toBe('victory')
  expect(onStatus('walk', 'idle')).toBe('walk')
  expect(onStatus('victory', 'idle')).toBe('victory')
})

test('the victory lasts VICTORY_TICKS, then the hero walks on', async () => {
  expect(onTick('victory', VICTORY_TICKS - 1)).toBe('victory')
  expect(onTick('victory', VICTORY_TICKS)).toBe('walk')
  expect(onTick('battle', 999)).toBe('battle')
  expect(onTick('walk', 999)).toBe('walk')
})
