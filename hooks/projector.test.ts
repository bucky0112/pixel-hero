import type { ImageSource } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { createProjector } from './projector'
import type { ProjectorPorts } from './projector'

const PICTURE = { rgba: Uint8Array.of(1, 2, 3, 255), width: 1, height: 1 }

// The engine's side, faked: what was written and sent is kept to look at.
function fake(over: Partial<ProjectorPorts> = {}) {
  const written: string[] = []
  const sent: ImageSource[] = []
  const ports: ProjectorPorts = {
    folder: async () => '/tmp/hero',
    now: async () => 0,
    write: async path => {
      written.push(path)
    },
    remove: async () => {},
    blit: async source => {
      sent.push(source)

      return {}
    },
    ...over,
  }

  return { ports, written, sent }
}

test('frames go to the terminal by file, two files taking turns', async () => {
  const { ports, written, sent } = fake()
  const projector = createProjector(ports)
  await projector.show(PICTURE)
  await projector.show(PICTURE)
  await projector.show(PICTURE)

  expect(written).toEqual([
    '/tmp/hero/frame-1.rgba',
    '/tmp/hero/frame-0.rgba',
    '/tmp/hero/frame-1.rgba',
  ])
  const first = { file: '/tmp/hero/frame-1.rgba', format: 'rgba', width: 1, height: 1 }
  // The same path the third time: its generation tells the terminal to reread.
  expect(sent[0]).toEqual({ ...first, generation: 1 })
  expect(sent[2]).toEqual({ ...first, generation: 3 })
  expect(projector.stats.via).toBe('file')
  expect(projector.stats.shown).toBe(3)
})

test('where files cannot be written, frames go as bytes from then on', async () => {
  let writes = 0
  const { ports, sent } = fake({
    write: async () => {
      writes++
      throw new Error('EACCES')
    },
  })
  const projector = createProjector(ports)
  await projector.show(PICTURE)
  await projector.show(PICTURE)

  expect(writes).toBe(1)
  expect(sent).toEqual([
    { rgba: 'AQID/w==', width: 1, height: 1 },
    { rgba: 'AQID/w==', width: 1, height: 1 },
  ])
  expect(projector.stats.via).toBe('bytes')
  expect(projector.stats.fileError).toBe('EACCES')
})

const kinds = (sent: ImageSource[]) => sent.map(source => ('file' in source ? 'file' : 'bytes'))

test('a file refused once is tried again: the terminal may only have been asked', async () => {
  const { ports, sent } = fake()
  let asked = false
  ports.blit = async source => {
    sent.push(source)
    if ('file' in source && !asked) {
      asked = true

      return { deny: 'the terminal has not yet said whether it reads files; asked now, blit again' }
    }

    return {}
  }
  const projector = createProjector(ports)
  await projector.show(PICTURE)
  await projector.show(PICTURE)
  await projector.show(PICTURE)

  // The refused frame still shows, as bytes; files carry on from the next.
  expect(kinds(sent)).toEqual(['file', 'bytes', 'file', 'file'])
  expect(projector.stats.via).toBe('file')
  expect(projector.stats.fileError).toBeUndefined()
})

test('a terminal that keeps refusing files gets bytes after three in a row', async () => {
  const { ports, written, sent } = fake()
  ports.blit = async source => {
    sent.push(source)

    return 'file' in source ? { deny: 'cannot read' } : {}
  }
  const projector = createProjector(ports)
  for (let i = 0; i < 5; i++) await projector.show(PICTURE)

  expect(written.length).toBe(3)
  expect(kinds(sent)).toEqual(['file', 'bytes', 'file', 'bytes', 'file', 'bytes', 'bytes', 'bytes'])
  expect(projector.stats.fileError).toBe('the terminal refused the file: cannot read')
})

test('a closed pane refuses both: show says so, and files are not given up', async () => {
  const { ports } = fake({ blit: async () => ({ deny: 'not mounted' }) })
  const projector = createProjector(ports)

  expect(await projector.show(PICTURE)).toBe(false)
  expect(projector.stats.fileError).toBeUndefined()
  ports.blit = async () => ({})
  expect(await projector.show(PICTURE)).toBe(true)
  expect(projector.stats.via).toBe('file')
})

test('a frame that arrives while one is on its way is dropped, not queued', async () => {
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  const { ports } = fake({
    blit: async () => {
      await held

      return {}
    },
  })
  const projector = createProjector(ports)
  const first = projector.show(PICTURE)
  await projector.show(PICTURE)
  release()
  await first

  expect(projector.stats.shown).toBe(1)
  expect(projector.stats.skipped).toBe(1)
})
