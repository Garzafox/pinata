import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clickSecondFinger, listenContained, typingIn } from './press.ts'

function control(isControl = true) {
  const el = {
    clicks: 0,
    closest: () => (isControl ? el : null),
    contains: (node: unknown) => node === el,
    click: () => void el.clicks++,
  }
  return el
}

function page() {
  const doc = Object.assign(new EventTarget(), { under: null as unknown, elementFromPoint: () => doc.under as Node | null })
  const off = clickSecondFinger(doc)
  const send = (type: string, target: unknown, over: Record<string, unknown> = {}) => {
    const e = new Event(type, { cancelable: true })
    const values = { target, pointerType: 'touch', isPrimary: false, pointerId: 2, clientX: 0, clientY: 0, ...over }
    for (const [key, value] of Object.entries(values)) Object.defineProperty(e, key, { value })
    doc.dispatchEvent(e)
    return e
  }
  const tap = (el: unknown, over: Record<string, unknown> = {}) => {
    doc.under = el
    send('pointerdown', el, over)
    send('pointerup', el, over)
  }
  return { doc, off, send, tap }
}

test('a tap by a second finger clicks the control once', () => {
  const { tap } = page()
  const button = control()
  tap(button)
  assert.equal(button.clicks, 1)
})

test('a first finger and a mouse are left to the browser click', () => {
  const { tap } = page()
  const button = control()
  tap(button, { isPrimary: true })
  tap(button, { pointerType: 'mouse' })
  assert.equal(button.clicks, 0)
})

test('a second finger that slides off, is cancelled or is not on a control does not click', () => {
  const { doc, send, tap } = page()
  const button = control()
  doc.under = control()
  send('pointerdown', button)
  send('pointerup', button)
  doc.under = button
  send('pointerdown', button)
  send('pointercancel', button)
  send('pointerup', button)
  const ground = control(false)
  tap(ground)
  assert.equal(button.clicks + ground.clicks, 0)
})

test('a browser that sends its own click for that press does not act twice', () => {
  const { send, tap } = page()
  const button = control()
  tap(button)
  assert.equal(send('click', button, { isTrusted: true }).defaultPrevented, true)
  tap(button)
  send('pointerdown', button, { isPrimary: true })
  assert.equal(send('click', button, { isTrusted: true }).defaultPrevented, false)
})

test('after the removal a second finger does nothing', () => {
  const { off, tap } = page()
  const button = control()
  off()
  tap(button)
  assert.equal(button.clicks, 0)
})

test('a button that listens for its own press keeps it from the page, so it is not clicked a second time', () => {
  const button = new EventTarget() as unknown as HTMLElement
  const off = listenContained(button, {})
  for (const type of ['pointerdown', 'pointerup']) {
    const e = new Event(type, { bubbles: true })
    button.dispatchEvent(e)
    assert.equal(e.cancelBubble, true)
  }
  off()
})

test('a focused checkbox, slider or list leaves the keys to the game; a text field takes them', () => {
  for (const type of ['checkbox', 'range']) assert.equal(typingIn({ tagName: 'INPUT', type }), false)
  assert.equal(typingIn({ tagName: 'SELECT', type: 'select-one' }), false)
  assert.equal(typingIn({ tagName: 'INPUT', type: 'text' }), true)
  assert.equal(typingIn({ tagName: 'TEXTAREA' }), true)
  assert.equal(typingIn(null), false)
})
