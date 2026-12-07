// `guard`: a fight held while the session waits on the person.
export type HeroMode = 'walk' | 'battle' | 'guard' | 'victory'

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
      // The frame the last guard began at.
      held: number
      // Which monster the fight opened on: the frame it began at.
      opens: number
      // The frame a tool last failed at, if one has.
      hurtAt: number | null
      // What the session waits on while on guard, as `session.state` names it.
      waitingFor: string
      style: HeroStyle
    }
  }
}
