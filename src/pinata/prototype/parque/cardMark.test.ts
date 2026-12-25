import assert from 'node:assert/strict'
import { test } from 'node:test'
import { edgeMark, markInsets } from './cardMark.ts'

const TAN = Math.tan((45 * Math.PI) / 360)
const desk = markInsets(1280, 800, false)
const mark = (x: number, y: number, z: number) => edgeMark({ x, y, z }, TAN, 1280, 800, desk)
const within = (m: { x: number; y: number }, w: number, h: number, i: typeof desk) => m.x >= i.left && m.x <= w - i.right && m.y >= i.top && m.y <= h - i.bottom

test('a card on the screen has no mark', () => {
  assert.equal(mark(0, 0, -20), null)
  assert.equal(mark(3, -2, -20), null)
})

test('a card off the screen has a mark on the edge of its side', () => {
  const right = mark(30, 0, -5)!
  assert.equal(right.x, 1280 - desk.right)
  assert.ok(Math.abs(right.angle) < 0.2)
  const left = mark(-30, 0, -5)!
  assert.equal(left.x, desk.left)
  assert.ok(within(right, 1280, 800, desk) && within(left, 1280, 800, desk))
})

test('a card behind the camera has its mark below, on the side it is', () => {
  const behind = mark(0.5, -1, 20)!
  assert.equal(behind.y, 800 - desk.bottom)
  assert.ok(mark(10, -1, 20)!.x > 640)
  assert.ok(mark(-10, -1, 20)!.x < 640)
  assert.ok(mark(0, 0, 20)!.y > 400)
})

const REACHES = 38
type Rect = [number, number, number, number]
const PHONE: [number, number, Rect[]][] = [
  [375, 812, [[14, 14, 86, 57], [233, 12, 363, 50], [22, 80, 50, 108], [335, 289, 356, 309], [299, 344, 355, 400], [28, 356, 140, 468], [0, 380, 26, 432], [299, 480, 355, 536], [295, 548, 359, 612], [13, 517, 363, 672], [62, 694, 268, 789]]],
  [812, 375, [[12, 10, 82, 46], [670, 12, 800, 50], [22, 80, 50, 108], [736, 57, 792, 113], [664, 115, 720, 171], [732, 121, 796, 185], [0, 162, 26, 214], [139, 108, 670, 235], [12, 251, 124, 363], [186, 257, 414, 353]]],
]

test('on a phone the mark stays clear of the joystick, the buttons and the panels, upright and on its side', () => {
  for (const [w, h, controls] of PHONE) {
    const i = markInsets(w, h, true)
    assert.ok(w - i.left - i.right > 100 && h - i.top - i.bottom >= 20)
    for (let a = 0; a < 6.28; a += 0.05) {
      const m = edgeMark({ x: Math.cos(a) * 30, y: Math.sin(a) * 30, z: -1 }, TAN, w, h, i)!
      assert.ok(within(m, w, h, i))
      for (const [x0, y0, x1, y1] of controls) {
        const d = Math.hypot(Math.max(x0 - m.x, 0, m.x - x1), Math.max(y0 - m.y, 0, m.y - y1))
        assert.ok(d >= REACHES, `${w}x${h}: the mark at ${m.x.toFixed()},${m.y.toFixed()} is over ${x0},${y0}`)
      }
    }
  }
})

test('with a mouse the mark stays clear of the hearts, the quick slots and the row', () => {
  const [x0, y0, x1, y1] = [439, 636, 841, 786]
  for (let a = 0; a < 6.28; a += 0.05) {
    const m = mark(Math.cos(a) * 30, Math.sin(a) * 30, -1)!
    assert.ok(Math.hypot(Math.max(x0 - m.x, 0, m.x - x1), Math.max(y0 - m.y, 0, m.y - y1)) >= REACHES)
  }
})
