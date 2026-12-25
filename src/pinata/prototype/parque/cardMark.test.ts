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

test('on a phone the mark stays clear of the joystick and the buttons, upright and on its side', () => {
  for (const [w, h] of [[375, 812], [812, 375]] as const) {
    const i = markInsets(w, h, true)
    assert.ok(w - i.left - i.right > 100 && h - i.top - i.bottom > 100)
    for (let a = 0; a < 6.28; a += 0.2) {
      const m = edgeMark({ x: Math.cos(a) * 30, y: Math.sin(a) * 30, z: -1 }, TAN, w, h, i)!
      assert.ok(within(m, w, h, i))
    }
  }
  assert.ok(markInsets(375, 812, true).bottom >= 410)
  assert.ok(markInsets(812, 375, true).right >= 150)
})
