import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GESTURE_GAP_MS, type Gesture, SWIPE_TURN, type WheelSample, swipeAngles, wheelKind } from './wheel.ts'

const sample = (over: Partial<WheelSample>): WheelSample => ({ timeStamp: 1000, deltaMode: 0, deltaX: 0, deltaY: 0, ctrlKey: false, metaKey: false, ...over })
const pad = (deltaX: number, deltaY: number, timeStamp = 1000) => sample({ timeStamp, deltaX, deltaY, wheelDeltaY: -3 * deltaY })
const kinds = (events: WheelSample[]) => {
  let g: Gesture | null = null
  return events.map((e) => {
    const r = wheelKind(e, g)
    g = r.gesture
    return r.kind
  })
}

test('a two-finger swipe turns, in any direction', () => {
  for (const [x, y] of [[0, 1], [0, -3], [2, 0], [-7, 4]] as const) assert.deepEqual(kinds([pad(x, y)]), ['turn'], `${x},${y}`)
})

test('a fast vertical flick on a trackpad turns, though its step is large', () => {
  assert.deepEqual(kinds([pad(0, 64)]), ['turn'])
  assert.deepEqual(kinds([pad(0, -44)]), ['turn'])
})

test('a swipe turns where the browser gives no wheelDelta', () => {
  assert.deepEqual(kinds([sample({ deltaY: 2 })]), ['turn'])
})

test('a pinch zooms, also just after a swipe', () => {
  assert.deepEqual(kinds([sample({ deltaY: -1.5, ctrlKey: true })]), ['zoom'])
  assert.deepEqual(kinds([pad(0, 2), sample({ timeStamp: 1016, deltaY: 3.2, ctrlKey: true }), pad(0, 2, 1032)]), ['turn', 'zoom', 'turn'])
})

test('a mouse wheel zooms: a Mac notch, a Windows notch, a Linux notch, Firefox lines', () => {
  assert.deepEqual(kinds([sample({ deltaY: 4.000244140625, wheelDeltaY: -120 })]), ['zoom'])
  assert.deepEqual(kinds([sample({ deltaY: -100, wheelDeltaY: 120 })]), ['zoom'])
  assert.deepEqual(kinds([sample({ deltaY: 53, wheelDeltaY: -120 })]), ['zoom'])
  assert.deepEqual(kinds([sample({ deltaMode: 1, deltaY: 3 })]), ['zoom'])
  assert.deepEqual(kinds([sample({ deltaY: 66.6666 })]), ['zoom'])
})

test('a mouse wheel zooms in Safari, whose notch also has wheelDeltaY = -3 × deltaY', () => {
  assert.deepEqual(kinds([sample({ deltaY: 40, wheelDeltaY: -120 })]), ['zoom'])
  assert.deepEqual(kinds([sample({ deltaY: -80, wheelDeltaY: 240 })]), ['zoom'])
})

test('Ctrl or Cmd with any wheel zooms', () => {
  assert.deepEqual(kinds([sample({ deltaY: 3, metaKey: true })]), ['zoom'])
  assert.deepEqual(kinds([sample({ deltaY: 3, ctrlKey: true })]), ['zoom'])
})

test('a gesture and its momentum keep the first kind', () => {
  assert.deepEqual(kinds([pad(0, 2), pad(0, 120, 1016), pad(0, 1, 1032 + GESTURE_GAP_MS / 2)]), ['turn', 'turn', 'turn'])
  assert.deepEqual(kinds([sample({ deltaY: 100, wheelDeltaY: -120 }), pad(3, 2, 1050)]), ['zoom', 'zoom'])
})

test('after a pause the next event decides again', () => {
  assert.deepEqual(kinds([pad(0, 2), sample({ timeStamp: 1000 + GESTURE_GAP_MS + 1, deltaY: 100, wheelDeltaY: -120 })]), ['turn', 'zoom'])
})

test('a swipe turns the camera the way a drag in the same direction does', () => {
  const a = swipeAngles({ theta: 1, phi: 1 }, 10, -20, 0, 1.45)
  assert.equal(a.theta, 1 + 10 * SWIPE_TURN)
  assert.equal(a.phi, 1 - 20 * SWIPE_TURN)
})

test('a swipe stays in the polar limits', () => {
  assert.equal(swipeAngles({ theta: 0, phi: 1.4 }, 0, 500, 0, 1.45).phi, 1.45)
  assert.ok(swipeAngles({ theta: 0, phi: 0.1 }, 0, -500, 0, 1.45).phi > 0)
})
