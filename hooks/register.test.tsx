import { expect, test } from 'claude-code/testing'

import { HURT } from './scene'

const PANE = {
  plugin: 'pixel-hero',
  component: 'Pane',
  requestId: 'pixel-hero',
  props: {
    title: 'Hero',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

test('the hero walks, fights while Claude works, guards while it waits, then wins', async ($, on) => {
  on('session.state', (_, e) => ({ status: e.status }))

  // Each status in turn, the label checked on every surface.
  const steps = [
    [{ status: 'idle' }, 'The hero walks on…'],
    [{ status: 'busy' }, '⚔ In battle!'],
    [{ status: 'waiting', waitingFor: 'permission prompt' }, '⚑ Needs your permission'],
    [{ status: 'busy' }, '⚔ In battle!'],
    [{ status: 'waiting', waitingFor: 'input needed' }, '⚑ Waiting on you'],
    // The turn ends: the fight is won.
    [{ status: 'idle' }, '★ Victory!'],
  ] as const

  for (const [state, label] of steps) {
    await $.session.state(state)
    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      expect((await ui.find({ type: 'Text', text: label }))?.text).toBe(label)
      await ui.unmount()
    }
  }
})

test('the pane is blocks until /hero image asks for a picture', async ($, on) => {
  on('command.register', () => ({ value: { command: 'hero' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  const blocks = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await blocks.find({ type: 'Image' })).toBeUndefined()
  await blocks.unmount()

  await $.command.run({
    command: 'hero',
    args: 'image',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 160 },
  })
  const picture = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await picture.find({ type: 'Image' }))?.props.columns).toBe(40)
  await picture.unmount()

  // The desktop has no Image: it draws blocks whatever the style.
  const desktop = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await desktop.find({ type: 'Text', text: 'The hero walks on…' }))?.text).toBe('The hero walks on…')
  await desktop.unmount()
})

test('a tool that fails strikes the hero, and its result goes on untouched', async ($, on) => {
  on('session.state', (_, e) => ({ status: e.status }))
  on('tool.call', (_, e) =>
    e.tool === 'Bash' && e.command === 'false' ? { result: {}, isError: true } : { result: {} },
  )
  const isStruck = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    const texts = await ui.findAll({ type: 'Text' })
    await ui.unmount()

    return texts.some(text => text.props.color === HURT)
  }

  await $.session.state({ status: 'busy' })
  expect((await $.tool.call({ tool: 'Bash', command: 'true' })).isError).not.toBe(true)
  expect(await isStruck()).toBe(false)

  expect((await $.tool.call({ tool: 'Bash', command: 'false' })).isError).toBe(true)
  expect(await isStruck()).toBe(true)
})
