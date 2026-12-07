import { expect, test } from 'claude-code/testing'

import { UNIT, paintScene, toBase64 } from './paint'
import { HEIGHT, PALETTE, WIDTH, drawScene } from './scene'

const hex = (rgba: Uint8Array, i: number) =>
  `#${[rgba[i], rgba[i + 1], rgba[i + 2]].map(v => (v ?? 0).toString(16).padStart(2, '0')).join('')}`

function count(rgba: Uint8Array, color: string): number {
  let n = 0
  for (let i = 0; i < rgba.length; i += 4) if (hex(rgba, i) === color) n++

  return n
}

test('base64 pads as the standard does, at every length', async () => {
  const bytes = (text: string) => Uint8Array.from(text, ch => ch.charCodeAt(0))

  expect(toBase64(bytes(''))).toBe('')
  expect(toBase64(bytes('f'))).toBe('Zg==')
  expect(toBase64(bytes('fo'))).toBe('Zm8=')
  expect(toBase64(bytes('foo'))).toBe('Zm9v')
  expect(toBase64(bytes('foobar'))).toBe('Zm9vYmFy')
  expect(toBase64(Uint8Array.of(255, 254, 253))).toBe('//79')
})

test('a picture is UNIT image pixels per scene pixel, fully opaque', async () => {
  for (const columns of [28, WIDTH, 56]) {
    const { rgba, width, height } = paintScene('walk', 0, columns)

    expect(width).toBe(columns * UNIT)
    expect(height).toBe(HEIGHT * UNIT)
    expect(rgba.length).toBe(width * height * 4)
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] !== 255) throw new Error(`pixel ${(i - 3) / 4} is not opaque`)
    }
  }
})

test('the picture shows the same cast as the blocks, sprite pixel for sprite pixel', async () => {
  for (const [mode, frame] of [['walk', 0], ['battle', 1], ['guard', 1], ['battle', 120], ['victory', 5]] as const) {
    const blocks = drawScene(mode, frame).flat()
    const { rgba } = paintScene(mode, frame)

    for (const letter of ['H', 'C', 'W'] as const) {
      const inBlocks = blocks.filter(color => color === PALETTE[letter]).length
      expect(count(rgba, PALETTE[letter])).toBe(inBlocks * UNIT * UNIT)
    }
  }
})

test('the sky is a smooth gradient, not bands', async () => {
  const { rgba, width } = paintScene('walk', 0)
  const shades = new Set<string>()
  // Down the left edge of the sky, above the mountains.
  for (let y = 0; y < 6 * UNIT; y++) shades.add(hex(rgba, y * width * 4))

  expect(shades.size).toBeGreaterThan(12)
})

test('the picture animates and the clouds glide between frames', async () => {
  const a = paintScene('walk', 0).rgba
  const b = paintScene('walk', 1).rgba

  expect(a.some((value, i) => value !== b[i])).toBe(true)
  // Battle holds the road still, so one frame apart only sky and actors move:
  // the top rows differ because the clouds moved by less than a scene pixel.
  const top = (rgba: Uint8Array) => rgba.slice(0, WIDTH * UNIT * 4 * 4 * UNIT)
  expect(top(paintScene('battle', 4, WIDTH, 0).rgba)).not.toEqual(
    top(paintScene('battle', 5, WIDTH, 0).rgba),
  )
})
