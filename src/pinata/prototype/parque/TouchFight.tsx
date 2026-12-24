// PROTOTYPE — a phone's fight controls (docs/pinata-logic-and-behaviour.md, decision 97): the joystick at the bottom
// left (Park.tsx shows it with or without the game), and the dodge and eat buttons near the swing button (Hands.tsx
// shows them). Shown only on a touch screen.
import { useEffect, useRef } from 'react'
import { type Stick, knobAt, stickFrom } from '../mundo/stick'
import { listenContained, usePress } from './press'
import s from './TouchFight.module.css'

/** the thumb buttons of the fight: the dodge, and the eat button while there is food in the hand */
export function TouchFight({
  onDodge,
  onEat,
  canEat,
}: {
  onDodge: () => void
  onEat: () => void
  canEat: boolean
}) {
  return (
    <>
      <Thumb at="dodge" label="Dodge" icon="🌀" onPress={onDodge} />
      {canEat && <Thumb at="eat" label="Eat" icon="😋" onPress={onEat} />}
    </>
  )
}

/** the joystick: `onStick` gets its push, and null when the thumb releases it */
export function TouchStick({ onStick }: { onStick: (stick: Stick | null) => void }) {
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
    const off = listenContained(el, {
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
  return (
    <button ref={usePress(onPress)} type="button" className={s.thumb} data-at={at} aria-label={label}>
      {icon}
    </button>
  )
}
