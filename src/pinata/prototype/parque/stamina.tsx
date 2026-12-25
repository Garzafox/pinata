// PROTOTYPE — the gardener's stamina on screen (../mundo/stamina.ts): a ring beside its head that empties as it sprints
// and fills as it gets its breath back, amber when low and red while winded, gone once full; and on a touch screen the 🏃
// button, toggling the sprint (there's no Shift there).
import { useMemo, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Legs } from '../mundo/stamina'
import type { Water } from '../mundo/swim'
import { usePress } from './press'
import s from './Park.module.css'

/** the ring's place: this far over the gardener's feet (m), and this far right of its head (px) */
const HEAD = 2
const ASIDE = 40
const SWIM_HEAD_DROP = 1.1

/** each frame, the ring (a DOM element of the page's, `out`) put by the gardener's head and filled to its stamina */
export function StaminaProbe({ legs, gardener, out }: { legs: Legs; gardener: { pos: THREE.Vector3; water?: Water }; out: React.RefObject<HTMLDivElement | null> }) {
  const camera = useThree((st) => st.camera)
  const size = useThree((st) => st.size)
  const at = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const el = out.current
    if (!el) return
    const full = legs.stamina >= 1 && !legs.winded
    at.set(gardener.pos.x, gardener.pos.y + HEAD - (gardener.water === 'swim' ? SWIM_HEAD_DROP : 0), gardener.pos.z).project(camera)
    el.dataset.shown = String(!full && at.z < 1)
    el.dataset.state = legs.winded ? 'winded' : legs.stamina < 0.3 ? 'low' : 'ok'
    // the fill in 64ths, written only when it changes: each new value repaints the conic gradient (32nds show steps)
    const fill = (Math.round(legs.stamina * 64) / 64).toFixed(4)
    if (el.style.getPropertyValue('--fill') !== fill) el.style.setProperty('--fill', fill)
    el.style.left = `${((at.x + 1) / 2) * size.width + ASIDE}px`
    el.style.top = `${((1 - at.y) / 2) * size.height}px`
  })
  return null
}

/** the ring itself (StaminaProbe places and fills it) */
export function StaminaRing({ out }: { out: React.RefObject<HTMLDivElement | null> }) {
  return <div ref={out} className={s.stamina} data-shown="false" aria-hidden />
}

/** on a touch screen, the sprint: toggled on, it sprints whenever it walks, until it's winded */
export function SprintButton({ legs }: { legs: Legs }) {
  const [on, setOn] = useState(legs.latch)
  const press = usePress(() => {
    legs.latch = !legs.latch
    setOn(legs.latch)
  })
  return (
    <button ref={press} type="button" className={s.sprint} aria-pressed={on} aria-label="Sprint">
      🏃
    </button>
  )
}
