import { expect, test } from 'claude-code/testing'

import { alliesOf, foeAt, foeFor, withPick } from './lineup'

test('the shell is a slime, reading a bat, writing a ghost', async () => {
  expect(foeFor('Bash')).toBe(0)
  for (const tool of ['Read', 'Grep', 'Glob', 'WebFetch', 'WebSearch']) expect(foeFor(tool)).toBe(1)
  for (const tool of ['Edit', 'Write', 'NotebookEdit']) expect(foeFor(tool)).toBe(2)
  // Any other tool picks no monster.
  expect(foeFor('Agent')).toBeUndefined()
  expect(foeFor('mcp__some__tool')).toBeUndefined()
})

test('before any tool has picked, the monsters take turns from the opener', async () => {
  expect([0, 1, 2, 3].map(wave => foeAt([], wave, 1))).toEqual([1, 2, 3, 4])
})

test('a pick holds from its wave on, until another', async () => {
  const picks = [
    { wave: 1, kind: 2 },
    { wave: 4, kind: 0 },
  ]
  expect(foeAt(picks, 0, 1)).toBe(1)
  expect([1, 2, 3].map(wave => foeAt(picks, wave, 1))).toEqual([2, 2, 2])
  expect([4, 9].map(wave => foeAt(picks, wave, 1))).toEqual([0, 0])
})

test('the last tool before a wave is the one that picks it', async () => {
  const picks = withPick(withPick([], 1, 0), 1, 2)
  expect(picks).toEqual([{ wave: 1, kind: 2 }])
})

test('only the picks still to be drawn are kept', async () => {
  let picks = withPick([], 1, 0)
  for (let wave = 2; wave < 40; wave++) picks = withPick(picks, wave, wave % 3)

  expect(picks.length).toBe(3)
  // The wave on stage, the one dropping in, and the one after.
  expect(picks.map(pick => pick.wave)).toEqual([37, 38, 39])
})

test('each subagent at work is an ally, three at most', async () => {
  const agents = (...statuses: string[]) => statuses.map(status => ({ status }))

  expect(alliesOf([])).toBe(0)
  expect(alliesOf(agents('running', 'idle', 'running', 'completed'))).toBe(2)
  expect(alliesOf(agents('running', 'running', 'running', 'running', 'running'))).toBe(3)
})
