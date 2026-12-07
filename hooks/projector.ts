// Gets a painted frame onto a mounted Image.
//
// Sent as bytes, a frame is hundreds of kilobytes down the terminal's own
// channel, and the picture blinks while they arrive. So a frame is written to
// a file and the terminal is told its path, which it reads itself. Two files
// take turns, so the one on screen is never the one being written.

import type { ImageSource } from 'claude-code'

import { toBase64 } from './paint'
import type { Picture } from './paint'

export type ProjectorStats = {
  via: 'none' | 'file' | 'bytes'
  shown: number
  skipped: number // dropped because the frame before was still on its way
  denied: number
  lastDeny?: string
  fileError?: string // why files were given up, if they were
  writeMs: number
  blitMs: number
}

// What the projector needs of the engine, handed in by the hooks module: `$`
// itself is only ever called where a hook holds it.
export type ProjectorPorts = {
  folder: () => Promise<string> // where the frame files go, an absolute path
  now: () => Promise<number>
  write: (path: string, base64: string) => Promise<void>
  remove: (path: string) => Promise<void>
  blit: (source: ImageSource) => Promise<{ deny?: string }>
}

// A terminal's first answer to a file can be "asked, blit again": only a run
// of refusals this long means it does not read files here.
const FILE_STRIKES = 3

export function createProjector(ports: ProjectorPorts) {
  const stats: ProjectorStats = {
    via: 'none',
    shown: 0,
    skipped: 0,
    denied: 0,
    writeMs: 0,
    blitMs: 0,
  }
  let folder: string | undefined
  let side = 0
  let generation = 0
  let canUseFiles = true
  let strikes = 0 // files refused in a row, each then shown as bytes
  let isBusy = false

  async function toFile(base64: string, picture: Picture): Promise<ImageSource> {
    folder ??= await ports.folder()
    side = 1 - side
    const file = `${folder}/frame-${side}.rgba`
    const startedAt = await ports.now()
    await ports.write(file, base64)
    stats.writeMs = (await ports.now()) - startedAt
    generation += 1

    return { file, format: 'rgba', width: picture.width, height: picture.height, generation }
  }

  async function blit(source: ImageSource): Promise<boolean> {
    const startedAt = await ports.now()
    const { deny } = await ports.blit(source)
    stats.blitMs = (await ports.now()) - startedAt
    if (deny === undefined) {
      stats.shown += 1

      return true
    }
    // Usual while the pane is closed or drawn as blocks.
    stats.denied += 1
    stats.lastDeny = deny

    return false
  }

  /**
   * Shows the frame, or drops it while the one before is still on its way.
   * Answers false when nothing took it: no Image is mounted to show it on.
   */
  async function show(picture: Picture): Promise<boolean> {
    if (isBusy) {
      stats.skipped += 1

      return true
    }
    isBusy = true
    try {
      const base64 = toBase64(picture.rgba)
      const bytes: ImageSource = { rgba: base64, width: picture.width, height: picture.height }
      if (canUseFiles) {
        try {
          stats.via = 'file'
          if (await blit(await toFile(base64, picture))) {
            strikes = 0

            return true
          }
        } catch (error) {
          canUseFiles = false
          stats.fileError = error instanceof Error ? error.message : String(error)
        }
      }
      // The frame still shows, as bytes. A file the terminal refused where it
      // takes bytes was at fault itself: enough of those and files are given up.
      const refusal = stats.lastDeny
      if (!(await blit(bytes))) return false
      if (!canUseFiles) {
        stats.via = 'bytes'
      } else if (++strikes >= FILE_STRIKES) {
        canUseFiles = false
        stats.via = 'bytes'
        stats.fileError = `the terminal refused the file: ${refusal ?? ''}`
      }

      return true
    } finally {
      isBusy = false
    }
  }

  /** Removes the frame files; best effort, they may never have been written. */
  async function cleanUp(): Promise<void> {
    if (folder === undefined) return
    for (const one of [0, 1]) await ports.remove(`${folder}/frame-${one}.rgba`).catch(() => {})
  }

  return { show, cleanUp, stats }
}
