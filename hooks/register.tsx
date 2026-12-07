import { atom, read, update } from 'claude-code'
import type { Register, StateDollar } from 'claude-code'

import type { FoePick, HeroMode, HeroStyle } from '../types'
import { TICK_MS, beginsAt, onStatus, onTick, startsFight } from './hero-state'
import { alliesOf, foeFor, withPick } from './lineup'
import { paintScene, toBase64 } from './paint'
import type { Picture } from './paint'
import { createProjector } from './projector'
import type { ProjectorStats } from './projector'
import { drawScene, fit, isBossAt, killsAt, nextWave, toRuns } from './scene'
import type { Moment } from './scene'

const PANE = 'pixel-hero'
const TITLE = 'Hero'
const VIEW = 'scene' // the Image's key, which a blit names
const ROLL_CALL = 4 // ticks between one count of the agents at work and the next

const mode = atom({ plugin: 'pixel-hero', key: 'mode' } as const, 'walk' as HeroMode)
const frame = atom({ plugin: 'pixel-hero', key: 'frame' } as const, 0)
const since = atom({ plugin: 'pixel-hero', key: 'since' } as const, 0)
const road = atom({ plugin: 'pixel-hero', key: 'road' } as const, 0)
const held = atom({ plugin: 'pixel-hero', key: 'held' } as const, 0)
const opens = atom({ plugin: 'pixel-hero', key: 'opens' } as const, 0)
const picks = atom({ plugin: 'pixel-hero', key: 'picks' } as const, [] as FoePick[])
const allies = atom({ plugin: 'pixel-hero', key: 'allies' } as const, 0)
const hurtAt = atom({ plugin: 'pixel-hero', key: 'hurtAt' } as const, null as number | null)
const waitingFor = atom({ plugin: 'pixel-hero', key: 'waitingFor' } as const, '')
const style = atom({ plugin: 'pixel-hero', key: 'style' } as const, 'blocks' as HeroStyle)

// The clock's last reading, for the picture: its render hook draws from here
// and not from the `frame` atom, which would redraw the whole pane each tick
// where a blit swaps only the picture. `columns` is 0 until a picture is drawn.
const live = { frame: 0, columns: 0, height: 0 }
// The projector of this load, made at session.start; its stats for /hero debug.
let stats: ProjectorStats | undefined
let cleanUp = async () => {}

const toSource = (picture: Picture) => ({
  rgba: toBase64(picture.rgba),
  width: picture.width,
  height: picture.height,
})

// Switches mode, noting the frame its clock starts from. `from` is the mode
// the switch was decided on: where the mode has moved on since, it is dropped,
// so the clock ending a victory cannot walk the hero out of a turn that began
// in the same instant.
async function enter($: StateDollar, next: HeroMode, from?: HeroMode) {
  const prev = await read($, mode)
  if (prev === next || (from !== undefined && prev !== from)) return
  const at = await read($, frame)
  const began = beginsAt(prev, next, at, await read($, since), await read($, held))
  if (prev === 'walk') await update($, road, () => at)
  if (next === 'guard') await update($, held, () => at)
  if (startsFight(prev, next)) {
    await update($, opens, () => at)
    await update($, picks, () => [])
  }
  await update($, since, () => began)
  await update($, mode, () => next)
}

// Has `tool` pick the next monster of the fight under way, if it picks one.
async function pick($: StateDollar, tool: string) {
  const kind = foeFor(tool)
  const now = await read($, mode)
  if (kind === undefined || (now !== 'battle' && now !== 'guard')) return
  // A guard's fight stands at the tick it was held on.
  const at = now === 'guard' ? await read($, held) : await read($, frame)
  const wave = nextWave(at - (await read($, since)))
  await update($, picks, was => withPick(was, wave, kind))
}

// What the scene shows beside the mode.
const momentOf = async ($: StateDollar): Promise<Moment> => ({
  held: await read($, held),
  road: await read($, road),
  opens: await read($, opens),
  picks: await read($, picks),
  allies: await read($, allies),
  hurtAt: (await read($, hurtAt)) ?? undefined,
})

const LABEL: Record<HeroMode, string> = {
  walk: 'The hero walks on…',
  battle: '⚔ In battle!',
  guard: '⚑ Waiting on you',
  victory: '★ Victory!',
}
const ASKING = '⚑ Needs your permission'
const BOSS = '⚔ Boss fight!'
const COLOR: Partial<Record<HeroMode, string>> = { guard: '#6cc0ff', victory: '#e0b03a' }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'hero',
      description: 'Show the pixel hero pane',
    })
    void $.ui.open({ id: PANE, title: TITLE })
    const projector = createProjector({
      folder: async () => `/tmp/pixel-hero-${await $.session.id()}`,
      now: () => $.clock.now(),
      write: (path, base64) => $.fs.write(path, { base64 }),
      remove: path => $.fs.remove(path),
      blit: source => $.ui.blit({ requestId: PANE, key: VIEW, source }),
    })
    stats = projector.stats
    cleanUp = projector.cleanUp
    // Runs until the module reloads, where session.start starts a fresh one.
    $.clock.every(TICK_MS, () => {
      void (async () => {
        const now = await update($, frame, n => n + 1)
        const began = await read($, since)
        const was = await read($, mode)
        await enter($, onTick(was, now - began), was)
        live.frame = now
        if (now % ROLL_CALL === 0) {
          const present = alliesOf(await $.agent.list())
          if (present !== (await read($, allies))) await update($, allies, () => present)
        }
        if (live.columns === 0 || (await read($, style)) !== 'image') return
        const picture = paintScene(
          await read($, mode),
          now,
          live.columns,
          await read($, since),
          live.height,
          await momentOf($),
        )
        // Nothing mounted (the pane is closed): rest until it is drawn again.
        if (!(await projector.show(picture))) live.columns = 0
      })()
    })

    return next(e)
  })

  on('session.end', async (_, e, next) => {
    await cleanUp()

    return next(e)
  })

  // `/hero` opens the pane; `/hero image` and `/hero blocks` pick the drawing;
  // `/hero debug` says how the frames are reaching the terminal.
  on('command.run', { command: 'hero' }, async ($, e) => {
    const wanted = e.args.trim()
    if (wanted === 'debug') {
      if (!stats) return { text: 'The hero has not started yet.' }
      const lines = [
        `Drawn as ${await read($, style)}, frames sent by ${stats.via}`,
        `${stats.shown} frames shown, ${stats.skipped} skipped, ${stats.denied} refused`,
        `Last frame: ${stats.writeMs}ms to write, ${stats.blitMs}ms to send (a frame every ${TICK_MS}ms)`,
      ]
      if (stats.lastDeny) lines.push(`Last refusal: ${stats.lastDeny}`)
      if (stats.fileError) lines.push(`Files given up: ${stats.fileError}`)

      return { text: lines.join('\n') }
    }
    if (wanted !== '' && wanted !== 'image' && wanted !== 'blocks') {
      return { text: 'Usage: /hero, /hero image (a real picture), /hero blocks (half-block characters), /hero debug' }
    }
    if (wanted !== '') await update($, style, () => wanted)
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: wanted === '' ? 'The hero pane is open.' : `The hero pane now draws as ${wanted}.` }
  })

  on('session.state', async ($, e, next) => {
    await update($, waitingFor, () => e.waitingFor ?? '')
    await enter($, onStatus(await read($, mode), e.status))

    return next(e)
  })

  // Watches every tool call and changes none. The tool picks the monster of
  // the next wave, and a call that fails, or is refused, strikes the hero.
  // Should the watching itself fail, the call's own answer still goes on.
  on('tool.call', async ($, e, next) => {
    await pick($, e.tool)
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError === true) {
      const at = await read($, frame)
      await update($, hurtAt, () => at)
    }

    return ran
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const elements = $.ui.resolve(e)
    const { Box, Text } = elements
    const now = await read($, mode)
    const began = await read($, since)
    const moment = await momentOf($)
    const fought = (await read($, frame)) - began
    const words =
      now === 'guard' && (await read($, waitingFor)) === 'permission prompt'
        ? ASKING
        : now === 'battle' && isBossAt(fought)
          ? BOSS
          : LABEL[now]
    const { width, height } = fit(e.props.bodyColumns, e.props.scroll.bodyRows, e.props.placement)
    // A long fight counts the monsters felled so far.
    const felled = now === 'battle' ? killsAt(fought) : 0
    const label = (
      <Text dimColor={now === 'walk'} bold={now !== 'walk'} color={COLOR[now]}>
        {felled > 0 ? `${words} ${felled} felled` : words}
      </Text>
    )

    // A picture where the surface has them; the ticks then blit over it.
    if ('Image' in elements && (await read($, style)) === 'image') {
      const { Image } = elements
      live.columns = width
      live.height = height
      const picture = paintScene(now, live.frame, width, began, height, moment)

      return (
        <Box flexDirection="column">
          <Image key={VIEW} source={toSource(picture)} columns={width} rows={height / 2} alt={words} />
          {label}
        </Box>
      )
    }

    live.columns = 0
    const lines = toRuns(drawScene(now, await read($, frame), width, began, height, moment))

    return (
      <Box flexDirection="column">
        {lines.map(runs => (
          <Text wrap="clip">
            {runs.map(run => (
              <Text color={run.fg} backgroundColor={run.bg}>
                {run.text}
              </Text>
            ))}
          </Text>
        ))}
        {label}
      </Box>
    )
  })
}
