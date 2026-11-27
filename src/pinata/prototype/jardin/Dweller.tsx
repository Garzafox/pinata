// PROTOTYPE — a piñata living in the park's garden, or visiting it (docs/pinata-logic-and-behaviour.md, decisions 62,
// 75, 79 and 83). A resident appears where it was sent from (the gardener's feet) and goes about its places (wander.ts);
// asleep, it goes to a spot of its own and stays there until morning. A visitor comes in over the plot's edge, goes
// about the same way, and when `leaving` heads back out and says it's gone. Over it, a small chip: a resident's mood
// (and, near it or selected, the wants it lacks), a visitor's wants. It tells the page where it is (`where`), for E.
import { useEffect, useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { FAR, LABEL_HOLD, NO_RAY, TapProxy, WARM } from '../fauna/Fauna'
import type { Sex } from '../fauna/kinds'
import { usePinataLod } from '../fauna/lod'
import { PINATAS, type PinataKey } from '../fauna/pinatas'
import { usePrecompile } from '../fauna/precompile'
import type { Mood } from '../mundo/dwellers'
import type { Hideable } from '../paper/hidden'
import { fadeTiles } from '../paper/tileFade'
import type { Facts } from './facts'
import type { GardenerState } from './gardener'
import { DWELLERS, type Want, met } from './species'
import type { Heightfield } from './terrain'
import { edgeOf } from './visitors'
import { newWalker, wander, wanderWorld } from './wander'
import s from './Jardin.module.css'

/** how near the gardener must be to see a resident's missing wants (m) */
const NEAR = 3
const frustum = new THREE.Frustum()
const m4 = new THREE.Matrix4()
const ball = new THREE.Sphere()
const wide = new THREE.Sphere()
const at = new THREE.Vector3()
const FACE: Record<Mood, string> = { feliz: '😊', bien: '🙂', triste: '😢' }

/**
 * A button over the canvas whose presses stay off the scene: R3F listens on the canvas's parent, which a click inside
 * <Html> bubbles up to, so the ground behind would take it as a tap to walk there. The press is stopped at the button
 * (natively, before it bubbles) and handled there. A callback ref, as <Html> mounts its button in a root of its own,
 * after this component's effects have run.
 */
function useChipPress(onPress: () => void) {
  const press = useRef(onPress)
  press.current = onPress
  return useMemo(() => {
    const stop = (e: Event) => e.stopPropagation()
    const click = (e: Event) => {
      e.stopPropagation()
      press.current()
    }
    let el: HTMLButtonElement | null = null
    return (next: HTMLButtonElement | null) => {
      el?.removeEventListener('pointerdown', stop)
      el?.removeEventListener('pointerup', stop)
      el?.removeEventListener('click', click)
      el = next
      el?.addEventListener('pointerdown', stop)
      el?.addEventListener('pointerup', stop)
      el?.addEventListener('click', click)
    }
  }, [])
}

export function Dweller({
  id,
  kind,
  sex,
  role,
  from,
  leaving = false,
  asleep = false,
  mood = 'feliz',
  facts,
  field,
  blocked,
  ground,
  gardener,
  selected = false,
  where,
  onSelect,
  onGone,
}: {
  id: number
  kind: PinataKey
  sex: Sex
  role: 'resident' | 'visitor'
  /** where it appears (a visitor with none comes in over the edge; a resident with none, at one of its places in the plot, or the middle) */
  from?: THREE.Vector3
  /** a visitor heading out */
  leaving?: boolean
  asleep?: boolean
  mood?: Mood
  facts: React.RefObject<Facts | null>
  field: Heightfield
  blocked: (x: number, z: number) => boolean
  /** the ground off the plot (the park's) */
  ground: (x: number, z: number) => number
  gardener: GardenerState
  selected?: boolean
  /** where each is, by id, kept up to date for the page */
  where: Map<number, THREE.Vector3>
  onSelect: () => void
  onGone?: () => void
}) {
  const species = DWELLERS[kind]
  const info = PINATAS[kind]
  const group = useRef<THREE.Group>(null)
  const anim = useMemo<Hideable>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: species.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [species])
  const world = useMemo(() => wanderWorld(species, field, blocked, facts, ground), [species, field, blocked, facts, ground])
  const m = useMemo(() => {
    const w = newWalker()
    w.pos.copy(from ?? (role === 'visitor' ? edgeOf(species, world.groundY) : (world.haunt()?.p ?? new THREE.Vector3())))
    return w
    // where it starts is decided once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const home = useRef<THREE.Vector3 | null>(null)
  const out = useRef<THREE.Vector3 | null>(null)
  const [near, setNear] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // the chip (drei's Html: a DOM element and, in dev, a React root of its own, placed again every frame) exists only
  // while it is seen, and a second after
  const [html, setHtml] = useState(false)
  const lastSeen = useRef(-Infinity)
  const mounted = useRef(false)
  // its level by distance; its programs are made while it's hidden (its tile paper patched for the levels first, tileFade),
  // so the first one of a kind shows without a hitch
  const model = useRef<THREE.Group>(null)
  usePinataLod(model, kind, anim)
  const ready = usePrecompile(model, fadeTiles)
  useEffect(() => () => void where.delete(id), [where, id])

  useFrame(({ camera, clock }, raw) => {
    const dt = Math.min(raw, 0.1)
    const g = group.current
    if (!g) return
    if (leaving) {
      // back out the way it came
      if (!out.current) {
        out.current = edgeOf(species, world.groundY)
        m.target = out.current
        m.clip = null
        m.wait = 0
      }
    } else if (asleep) {
      // to its spot for the night, and still there till morning
      if (!home.current) {
        home.current = world.haunt()?.p ?? m.pos.clone()
        m.target = home.current
        m.clip = null
        m.wait = 0
      }
    } else if (home.current) {
      home.current = null
      m.wait = 0
      m.target = null
    }
    const w = wander(m, dt, world, leaving)
    if (w.arrived && leaving) return onGone?.()
    if (w.arrived && asleep) m.wait = Infinity
    g.position.set(m.pos.x, w.y, m.pos.z)
    g.rotation.y = m.yaw
    where.set(id, m.pos)
    // off-screen or far: not drawn, chip included (drei's Html doesn't follow its parent's visibility), and not animated;
    // it still goes about, so `where` (and E) stay right
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    ball.set(at.set(m.pos.x, w.y + (species.chipAt * info.scale) / 2, m.pos.z), species.chipAt * info.scale)
    // the model's frame runs before this one or after it, by when it loaded, and has acted on last frame's `hidden`
    // either way by now: one that skipped its pose isn't shown until it has been posed; the pose is kept up in a wider
    // ring than the one shown
    const posed = !anim.hidden
    const dist = camera.position.distanceTo(g.position)
    anim.hidden = !(dist <= FAR + WARM && frustum.intersectsSphere(wide.set(ball.center, ball.radius * 1.5 + 2)))
    const seen = posed && dist <= FAR && frustum.intersectsSphere(ball) && ready()
    g.visible = seen
    if (box.current) box.current.style.display = seen ? '' : 'none'
    anim.playing = seen
    if (seen) lastSeen.current = clock.elapsedTime
    const keep = clock.elapsedTime - lastSeen.current < LABEL_HOLD
    if (keep !== mounted.current) {
      mounted.current = keep
      setHtml(keep)
    }
    if (!anim.hidden) anim.clip = w.clip
    if (!seen) return
    const close = Math.hypot(gardener.pos.x - m.pos.x, gardener.pos.z - m.pos.z) < NEAR
    if (close !== near) setNear(close)
  })

  const chip = useChipPress(onSelect)
  const f = facts.current
  const lacking: Want[] = f ? species.wants.filter((w) => !met(w, f)) : []
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect()
  }
  return (
    <group ref={group}>
      <TapProxy kind={kind} scale={info.scale} owner={group} onClick={pick} />
      <group ref={model} scale={info.scale} raycast={NO_RAY}>
        <species.Model anim={anim} sex={sex} />
      </group>
      {html && (
        <Html ref={box} position={[0, species.chipAt * info.scale, 0]} center zIndexRange={[5, 0]}>
          <button ref={chip} type="button" className={s.chip2} aria-label={`${info.name}: ${role === 'visitor' ? 'what it wants' : 'how it is'}`}>
            {role === 'visitor' ? (
              f &&
              species.wants.map((w) => (
                <span key={w.label} className={s.want} data-met={met(w, f)}>
                  {w.icon}
                </span>
              ))
            ) : (
              <>
                <span>{asleep ? '💤' : FACE[mood]}</span>
                {(near || selected) &&
                  lacking.map((w) => (
                    <span key={w.label} className={s.want} data-met={false}>
                      {w.icon}
                    </span>
                  ))}
              </>
            )}
          </button>
        </Html>
      )}
    </group>
  )
}
