// `guard`: a fight held while the session waits on the person.
export type HeroMode = 'walk' | 'battle' | 'guard' | 'victory'

// A tool's say over a fight: from wave `wave` on, the monsters are of `kind`,
// its place in the scene's list (slime, bat, ghost).
export type FoePick = { wave: number; kind: number }

// How the pane is drawn: a picture where the terminal shows them, or blocks
// of text anywhere.
export type HeroStyle = 'image' | 'blocks'

declare module 'claude-code' {
  interface PluginState {
    'pixel-hero': {
      mode: HeroMode
      frame: number
      // The frame the current mode began at; through a guard, the fight's.
      since: number
      // The frame the hero last stopped walking at.
      road: number
      // The frame the last guard began at.
      held: number
      // Which monster the fight opened on: the frame it began at.
      opens: number
      // What the tools have picked for the waves of this fight.
      picks: FoePick[]
      // How many subagents are at work, as many as are drawn.
      allies: number
      // The frame a tool last failed at, if one has.
      hurtAt: number | null
      // What the session waits on while on guard, as `session.state` names it.
      waitingFor: string
      style: HeroStyle
    }
  }
}
