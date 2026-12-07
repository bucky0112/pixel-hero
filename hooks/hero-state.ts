// How the hero's mode moves: pure, so it is tested without a clock.

import type { HeroMode } from '../types'
import { holdAt } from './scene'

export const TICK_MS = 250
export const VICTORY_TICKS = 8 // two seconds of victory, then the road

type Status = 'busy' | 'waiting' | 'idle'

// Busy (a turn or a background agent runs) is a fight; waiting on the person
// is a guard, the fight held. Going idle out of either is a victory, which
// runs its course.
export function onStatus(prev: HeroMode, status: Status): HeroMode {
  if (status === 'busy') return 'battle'
  if (status === 'waiting') return 'guard'

  return prev === 'walk' ? 'walk' : 'victory'
}

// The frame `next`'s clock starts from, as it follows `prev` at `frame`.
// `since` and `held` are when `prev` and the last guard began. A guard keeps
// the fight's clock, stopped, and the fight picks it up again: the monster
// met before the question is the one fought after it.
export function beginsAt(prev: HeroMode, next: HeroMode, frame: number, since: number, held: number): number {
  if (prev === 'battle' && next === 'guard') return frame - holdAt(frame - since)
  if (prev === 'guard' && next === 'battle') return since + (frame - held)

  return frame
}

// Whether `next`, following `prev`, is a fight from its start: any fight or
// guard but the two halves of a held one.
export function startsFight(prev: HeroMode, next: HeroMode): boolean {
  const isFight = (mode: HeroMode) => mode === 'battle' || mode === 'guard'

  return isFight(next) && !isFight(prev)
}

// `ticksIn`: ticks since the current mode began.
export function onTick(mode: HeroMode, ticksIn: number): HeroMode {
  return mode === 'victory' && ticksIn >= VICTORY_TICKS ? 'walk' : mode
}
