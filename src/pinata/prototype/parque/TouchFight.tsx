// PROTOTYPE — a phone's fight controls (docs/pinata-logic-and-behaviour.md, decision 97): the joystick bottom left above
// the day panel, and the dodge and eat buttons above the swing button (Hands.tsx). Shown only on a touch screen.
// The listeners are on the elements, not React's: the camera's orbit listens on the document while a finger is on the
// canvas, and React delegates there too, so only an element's own stopPropagation keeps a thumb here from turning the
// camera. They press on pointerdown, because a second finger makes no click.
import { useEffect, useRef } from 'react'
import { type Stick, knobAt, stickFrom } from '../mundo/stick'
import s from './TouchFight.module.css'

export function TouchFight({
  onStick,
  onDodge,
  onEat,
  canEat,
}: {
  /** the joystick's push; null once it's let go */
  onStick: (stick: Stick | null) => void
  onDodge: () => void
  onEat: () => void
  /** there is food in hand */
  canEat: boolean
}) {
  return (
    <>
      <Joystick onStick={onStick} />
      <Thumb at="dodge" label="Dodge" icon="🌀" onPress={onDodge} />
      {canEat && <Thumb at="eat" label="Eat" icon="😋" onPress={onEat} />}
    </>
  )
}

/** listens on `el` and keeps its pointer events from the document; returns the removal */
function listen(el: HTMLElement, on: Partial<Record<'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'lostpointercapture', (e: PointerEvent) => void>>) {
  const off = new AbortController()
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    el.addEventListener(
      type,
      (e) => {
        e.stopPropagation()
        on[type]?.(e)
      },
      { signal: off.signal },
    )
  }
  return () => off.abort()
}

function Joystick({ onStick }: { onStick: (stick: Stick | null) => void }) {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLSpanElement>(null)
  const push = useRef(onStick)
  useEffect(() => void (push.current = onStick))
  useEffect(() => {
    const el = base.current!
    let held: { id: number; x: number; y: number } | null = null
    const move = (e: PointerEvent) => {
      if (e.pointerId !== held?.id) return
      const dx = e.clientX - held.x
      const dy = e.clientY - held.y
      const at = knobAt(dx, dy)
      knob.current!.style.transform = `translate(${at.x}px, ${at.y}px)`
      push.current(stickFrom(dx, dy))
    }
    const letGo = () => {
      if (!held) return
      held = null
      knob.current!.style.transform = ''
      push.current(null)
    }
    const end = (e: PointerEvent) => void (e.pointerId === held?.id && letGo())
    const off = listen(el, {
      pointerdown: (e) => {
        e.preventDefault()
        if (held) return
        const r = el.getBoundingClientRect()
        held = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 }
        el.setPointerCapture(e.pointerId)
        move(e)
      },
      pointermove: move,
      pointerup: end,
      pointercancel: end,
      lostpointercapture: end,
    })
    addEventListener('blur', letGo)
    return () => {
      removeEventListener('blur', letGo)
      off()
      letGo()
    }
  }, [])
  return (
    <div ref={base} className={s.stick} role="application" aria-label="Walk">
      <span ref={knob} />
    </div>
  )
}

function Thumb({ at, label, icon, onPress }: { at: 'dodge' | 'eat'; label: string; icon: string; onPress: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const press = useRef(onPress)
  useEffect(() => void (press.current = onPress))
  useEffect(
    () =>
      listen(button.current!, {
        pointerdown: (e) => {
          e.preventDefault()
          press.current()
        },
      }),
    [],
  )
  return (
    <button ref={button} type="button" className={s.thumb} data-at={at} aria-label={label}>
      {icon}
    </button>
  )
}
