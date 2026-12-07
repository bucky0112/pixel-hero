// How the hero's mode moves: pure, so it is tested without a clock.

import type { HeroMode } from '../types'

export const TICK_MS = 250
export const VICTORY_TICKS = 8 // two seconds of victory, then the road

type Status = 'busy' | 'waiting' | 'idle'

// Busy (a turn or a background agent runs) or waiting on the person mid-turn
// is a fight. Going idle out of a fight is a victory, which runs its course.
export function onStatus(prev: HeroMode, status: Status): HeroMode {
  if (status !== 'idle') return 'battle'
  if (prev === 'battle' || prev === 'victory') return 'victory'

  return 'walk'
}

// `ticksIn`: ticks since the current mode began.
export function onTick(mode: HeroMode, ticksIn: number): HeroMode {
  return mode === 'victory' && ticksIn >= VICTORY_TICKS ? 'walk' : mode
}
