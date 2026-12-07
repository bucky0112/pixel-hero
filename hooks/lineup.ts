// Who a fight brings on, monsters and allies: pure, and apart from how any of
// them is drawn. A monster is its place in the scene's list: slime, bat, ghost.

import type { FoePick } from '../types'

const READS = new Set(['Read', 'Grep', 'Glob', 'WebFetch', 'WebSearch'])
const WRITES = new Set(['Edit', 'Write', 'NotebookEdit'])
// The wave on stage, the one dropping in, and the one after: all that a tool
// can still pick or a frame still draw.
const KEPT = 3

const ALLIES = 3 // as many as the stage has room for

/** How many allies stand by the hero: the agents at work, up to ALLIES. */
export function alliesOf(agents: readonly { status: string }[]): number {
  return Math.min(ALLIES, agents.filter(agent => agent.status === 'running').length)
}

/** The monster a tool's work is fought as, or none for a tool that picks none. */
export function foeFor(tool: string): number | undefined {
  if (tool === 'Bash') return 0
  if (READS.has(tool)) return 1
  if (WRITES.has(tool)) return 2

  return undefined
}

/** `picks` with `kind` picked for `wave`; a later pick for a wave replaces it. */
export function withPick(picks: readonly FoePick[], wave: number, kind: number): FoePick[] {
  return [...picks.filter(pick => pick.wave !== wave), { wave, kind }].slice(-KEPT)
}

/**
 * The monster of `wave`: the last one picked for it or a wave before it, and
 * until a tool has picked, each in turn from the one the fight `opens` on.
 * Not yet folded into the list's length.
 */
export function foeAt(picks: readonly FoePick[], wave: number, opens: number): number {
  const said = picks.filter(pick => pick.wave <= wave).at(-1)

  return said ? said.kind : opens + wave
}
