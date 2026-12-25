// PROTOTYPE — a phone's buttons, pressed while another finger holds the joystick (TouchFight.tsx).
// The listeners are on the element, not React's. OrbitControls listens on the document while a finger is on the canvas,
// and React's root is the document too. Only a stopPropagation on the element keeps this thumb from the camera.
// A press is the pointerdown, because some browsers do not send a click for a second finger
// (https://www.w3.org/TR/pointerevents3/#the-click-auxclick-and-contextmenu-events).
import { useCallback, useEffect, useRef } from 'react'

const TYPES = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture', 'click'] as const

/** listens on `el` and keeps its pointer events from the document; returns the removal */
export function listenContained(el: HTMLElement, on: Partial<Record<(typeof TYPES)[number], (e: PointerEvent) => void>>) {
  const off = new AbortController()
  for (const type of TYPES) {
    el.addEventListener(
      type,
      (e) => {
        if (type !== 'click') e.stopPropagation()
        on[type]?.(e as PointerEvent)
      },
      { signal: off.signal },
    )
  }
  return () => off.abort()
}

/** a button's ref: `down` on a press or a keyboard click, `up` on the release */
export function usePress(down: () => void, up?: () => void) {
  const on = useRef({ down, up })
  useEffect(() => void (on.current = { down, up }))
  return useCallback((el: HTMLButtonElement) => {
    const release = () => on.current.up?.()
    return listenContained(el, {
      pointerdown: (e) => {
        if (e.button !== 0) return
        e.preventDefault()
        on.current.down()
      },
      pointerup: release,
      pointercancel: release,
      pointerleave: release,
      click: (e) => {
        if (e.detail !== 0) return
        on.current.down()
        release()
      },
    })
  }, [])
}

const NO_TEXT = ['button', 'checkbox', 'color', 'radio', 'range', 'reset', 'submit']

/** whether the element with the focus takes the letters typed (a checkbox or a slider of the panels does not) */
export function typingIn(el: { tagName: string; type?: string } | null) {
  return el?.tagName === 'TEXTAREA' || (el?.tagName === 'INPUT' && !NO_TEXT.includes(el.type ?? ''))
}

const CONTROL = 'button, a[href], label, summary, input[type="checkbox"]'
/** how long after our click the browser's own click for the same press can still come (ms) */
const OWN_CLICK_MS = 500

type Page = EventTarget & { elementFromPoint: (x: number, y: number) => Node | null }

export function clickSecondFinger(page: Page) {
  const downs = new Map<number, HTMLElement>()
  let sent: { el: HTMLElement; at: number } | null = null
  const off = new AbortController()
  const on = (type: string, listener: (e: PointerEvent) => void, capture = false) =>
    page.addEventListener(type, listener as EventListener, { signal: off.signal, capture })
  on('pointerdown', (e) => {
    sent = null
    if (e.pointerType !== 'touch' || e.isPrimary) return
    const el = (e.target as Element).closest<HTMLElement>(CONTROL)
    if (el) downs.set(e.pointerId, el)
  })
  on('pointerup', (e) => {
    const el = downs.get(e.pointerId)
    downs.delete(e.pointerId)
    const under = el && page.elementFromPoint(e.clientX, e.clientY)
    if (!under || !el.contains(under)) return
    el.click()
    sent = { el, at: e.timeStamp }
  })
  on('pointercancel', (e) => void downs.delete(e.pointerId))
  on(
    'click',
    (e) => {
      if (!sent || !e.isTrusted || e.timeStamp - sent.at > OWN_CLICK_MS || !sent.el.contains(e.target as Node)) return
      sent = null
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    true,
  )
  return () => off.abort()
}
