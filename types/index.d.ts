export type HeroMode = 'walk' | 'battle' | 'victory'

// How the pane is drawn: a picture where the terminal shows them, or blocks
// of text anywhere.
export type HeroStyle = 'image' | 'blocks'

declare module 'claude-code' {
  interface PluginState {
    // `since`: the frame the current mode began at.
    'pixel-hero': { mode: HeroMode; frame: number; since: number; style: HeroStyle }
  }
}
