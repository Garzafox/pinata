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
