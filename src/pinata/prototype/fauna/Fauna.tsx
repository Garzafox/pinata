// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position, and the gardener is moved by what the piñatas shove; each piñata is its kind's
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows its level and what it's doing, and under it a heart meter of
// its trust while you hold food near it or it's selected (decision 53), and a health bar while it's in a fight, marked
// at its daze line (decision 117). Hit, it squashes and holds still for the hit-stop; dazed, stars circle its head.
// During the wind-up of a move, a red "!" shows above the piñata. Each phase of the move plays its own clip.
// The pickups and the food on the ground are ../parque/PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { isFood } from '../mundo/items'
import type { Hideable } from '../paper/hidden'
import { fadeTiles } from '../paper/tileFade'
import type { Intent } from './brain.ts'
import { CatchMark } from './CatchMark'
import { KINDS } from './kinds.ts'
import { usePinataLod } from './lod'
import { WildModel } from './models'
import { MOVES, phaseOf } from './moves.ts'
import { DROOP_RAD, HEAD, HEAVE, HEAVE_RATE, SWAY_RAD, SWAY_RATE, TiredSigns } from './Tired'
import { usePrecompile } from './precompile'
import type { PinataKey } from './pinatas.ts'
import type { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

/** m from the camera beyond which a wild piñata isn't drawn (its models switch off frustum culling, so they'd all draw) */
export const FAR = 60
/** m past FAR (and the view grown by 1.5× + 2 m round a piñata) in which one not shown still poses, so its pose is current when it shows */
export const WARM = 8
const frustum = new THREE.Frustum()
const m4 = new THREE.Matrix4()
const ball = new THREE.Sphere()
const wide = new THREE.Sphere()
const at = new THREE.Vector3()

/** within this many metres of the gardener, holding food shows a piñata's heart meter */
const HEARTS_NEAR = 12
/** s a label stays mounted after it last had something to show, so one that flickers in and out of sight isn't rebuilt each time */
export const LABEL_HOLD = 1
/** s since it was last hurt that it still counts as in a fight (its health bar shows) */
const IN_FIGHT = 10
const TIRED_CLIP_SPEED_SHARE = 0.55

/** nothing under this object is ever hit by a ray: a skinned piñata's raycast skins every vertex (tens of ms a ray) */
export const NO_RAY = () => false

const sphere = new THREE.Sphere()
const hitAt = new THREE.Vector3()
const hit = new THREE.Vector3()

/** one sphere of a tap target: where it is over where the piñata stands (x ahead, y up, z to the side, m) and its radius */
type TapBall = readonly [x: number, y: number, z: number, r: number]

/**
 * Where a tap on each kind lands: a few spheres fitted to its model over a dozen poses of its idle, walk and alert (the
 * venado's doe and buck both), seen from eight sides, the ground shadow and the ajolote's hidden worm left out and the
 * instanced pieces (gills, flaps) taken where each instance sits, so its head, ears, tail, gills or wings are in it where
 * one sphere would miss them. Not the kind's HITBOX (hurt.ts): that is the body
 * the bat meets, small by design, and for the monarca it sits above the model (the model hovers 0 to 0.9 m up, the
 * HITBOX at 0.9), where a tap target has to be the shape that is drawn. They are looser than the model where it
 * moves (ears, wings, a tail), but a tap on the ground beside a piñata still walks; legs below the knee, antler tines and a
 * lowered head are left out.
 */
const TAP: Record<PinataKey, readonly TapBall[]> = {
  conejo: [[0, 0.56, 0, 0.43], [0.24, 1.12, 0, 0.25], [0.16, 0.24, 0, 0.25], [0.4, 0.64, 0.08, 0.25], [0.16, 1.36, -0.32, 0.13], [0.32, 1.36, 0.24, 0.13]],
  gallo: [[-0.16, 0.56, 0, 0.38], [-0.64, 0.4, -0.08, 0.2], [0.32, 0.88, 0.08, 0.2], [-0.64, 0.72, 0, 0.1], [0, 0.16, 0.08, 0.1]],
  venado: [[-0.08, 0.96, -0.08, 0.5], [0.88, 1.76, 0, 0.33], [0.64, 1.28, 0, 0.25], [0.48, 0.64, 0, 0.2], [-0.64, 1.28, 0, 0.2], [-0.48, 0.56, 0.08, 0.2], [0.56, 1.04, 0, 0.2], [-0.56, 0.96, 0, 0.2]],
  monarca: [[0, 0.72, -0.08, 0.33], [0.16, 0.96, 0.32, 0.13], [0.16, 0.96, -0.32, 0.1], [0.24, 0.48, 0, 0.1]],
  cerdo: [[0.48, 0.32, 0.16, 0.43], [-0.4, 0.56, -0.08, 0.25], [-0.32, 0.24, 0, 0.2], [0.08, 0.56, -0.16, 0.13], [0.72, 0.56, -0.24, 0.13], [-0.08, 0.56, 0.16, 0.1]],
  ajolote: [[0.16, 0.24, 0, 0.33], [-0.4, 0.16, 0, 0.2], [-0.8, 0.16, 0, 0.13], [0.48, 0.24, 0, 0.2], [0.16, 0.4, 0.32, 0.13], [0.16, 0.4, -0.32, 0.13]],
  tortuga: [[0, 0.32, 0, 0.43], [0.64, 0.32, -0.08, 0.2], [-0.48, 0.24, 0, 0.2], [-0.32, 0.24, 0.24, 0.2]],
}

/**
 * A piñata's tap target, one invisible object in place of its model: the click handler sits here, not on the group,
 * because R3F raycasts a handler's whole subtree on pointerdown, pointerup and click and a SkinnedMesh skins every
 * vertex for each ray (79 ms for the conejo). It is the kind's TAP spheres (above) times its size, tested one by one
 * with the nearest hit kept, in the group's frame so they turn with its yaw. A group with its own raycast, not a mesh:
 * nothing to draw, so no geometry, and no material for a compile to make a program of. Rays ignore `visible`, so it
 * answers only while `owner` (the group that is switched off when the piñata is out of sight) is shown.
 */
export function TapProxy({ kind, scale, owner, onClick }: { kind: PinataKey; scale: number; owner: React.RefObject<THREE.Object3D | null>; onClick: (e: ThreeEvent<MouseEvent>) => void }) {
  const balls = TAP[kind]
  const raycast = useMemo(
    () =>
      function (this: THREE.Object3D, rc: THREE.Raycaster, hits: THREE.Intersection[]) {
        if (!owner.current?.visible) return
        let nearest = Infinity
        for (const [x, y, z, r] of balls) {
          sphere.set(hitAt.set(x * scale, y * scale, z * scale).applyMatrix4(this.matrixWorld), r * scale)
          if (!rc.ray.intersectSphere(sphere, hitAt)) continue
          const distance = rc.ray.origin.distanceTo(hitAt)
          if (distance < nearest && distance >= rc.near && distance <= rc.far) {
            nearest = distance
            hit.copy(hitAt)
          }
        }
        if (nearest < Infinity) hits.push({ distance: nearest, point: hit.clone(), object: this })
      },
    [balls, scale, owner],
  )
  return <group raycast={raycast} onClick={onClick} />
}

/** a five-pointed paper star, flat, for a dazed piñata's halo */
function starShape(r: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const d = i % 2 ? r * 0.45 : r
    if (i) s.lineTo(Math.cos(a) * d, Math.sin(a) * d)
    else s.moveTo(Math.cos(a) * d, Math.sin(a) * d)
  }
  return new THREE.ShapeGeometry(s)
}
const UP = new THREE.Vector3(0, 1, 0)
const STAR_ORBIT = 0.45
const STAR = starShape(0.11)
const STAR_EDGE = starShape(0.15)
const STAR_INK = new THREE.MeshBasicMaterial({ color: '#1b2a3d', side: THREE.DoubleSide })
const STAR_PAPER = new THREE.MeshStandardMaterial({ color: '#f2c94c', emissive: '#6b4f00', side: THREE.DoubleSide, roughness: 0.8 })

const BANG = (() => {
  const stroke = new THREE.BoxGeometry(0.05, 0.2, 0.02)
  stroke.translate(0, 0.16, 0)
  const dot = new THREE.BoxGeometry(0.05, 0.05, 0.02)
  return { stroke, dot, paper: new THREE.MeshStandardMaterial({ color: '#e5484d', emissive: '#5a0d10', side: THREE.DoubleSide, roughness: 0.8 }) }
})()

function Bang({ wild, at }: { wild: Wild; at: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame(({ camera, clock }) => {
    const b = g.current
    if (!b) return
    const m = wild.move
    b.visible = !!m && phaseOf(MOVES[m.key], m.t) === 'wind'
    if (!b.visible) return
    b.quaternion.copy(camera.quaternion)
    b.position.y = at + Math.abs(Math.sin(clock.elapsedTime * 12)) * 0.06
  })
  return (
    <group ref={g} position={[0, at, 0]} visible={false}>
      <mesh geometry={BANG.stroke} material={BANG.paper} />
      <mesh geometry={BANG.dot} material={BANG.paper} />
    </group>
  )
}

/** three stars circling over a dazed piñata's head */
function Stars({ wild }: { wild: Wild }) {
  const g = useRef<THREE.Group>(null)
  const { ahead, up } = HEAD[wild.kind]
  useFrame(({ camera, clock }) => {
    const s = g.current
    if (!s) return
    s.visible = wild.dazed > 0
    if (!s.visible) return
    s.children.forEach((star, i) => {
      const a = clock.elapsedTime * 3 + (i * Math.PI * 2) / 3
      star.position.set(Math.cos(a) * STAR_ORBIT, Math.sin(i * 2) * 0.05, Math.sin(a) * STAR_ORBIT)
      star.quaternion.setFromAxisAngle(UP, -wild.yaw).multiply(camera.quaternion)
    })
  })
  return (
    <group ref={g} position={[ahead, up + 0.2, 0]} visible={false}>
      {[0, 1, 2].map((i) => (
        <group key={i}>
          <mesh geometry={STAR_EDGE} material={STAR_INK} position={[0, 0, -0.004]} />
          <mesh geometry={STAR} material={STAR_PAPER} />
        </group>
      ))}
    </group>
  )
}

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }

export function Fauna({
  sim,
  gardener,
  ground,
  walkable,
  selected,
  onSelect,
  labels,
}: {
  sim: FaunaSim
  gardener: { pos: THREE.Vector3 }
  /** the ground's height where a piñata stands */
  ground: (x: number, z: number) => number
  /** where the gardener may be shoved to */
  walkable: (x: number, z: number) => boolean
  selected: number | null
  onSelect: (id: number) => void
  labels: boolean
}) {
  const [version, setVersion] = useState(0)
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    sim.tick(dt, gardener.pos.x, gardener.pos.z)
    const p = gardener.pos
    if ((sim.push.x || sim.push.z) && walkable(p.x + sim.push.x, p.z + sim.push.z)) p.set(p.x + sim.push.x, p.y, p.z + sim.push.z)
    if (sim.version !== version) setVersion(sim.version)
  })
  return (
    <group userData={{ perf: 'fauna' }}>
      {sim.wilds.map((w) => (
        <WildView key={w.id} wild={w} sim={sim} gardener={gardener} ground={ground} selected={w.id === selected} onSelect={onSelect} label={labels} />
      ))}
    </group>
  )
}

function WildView({ wild, sim, gardener, ground, selected, onSelect, label }: { wild: Wild; sim: FaunaSim; gardener: { pos: THREE.Vector3 }; ground: (x: number, z: number) => number; selected: boolean; onSelect: (id: number) => void; label: boolean }) {
  const kind = KINDS[wild.kind]
  const group = useRef<THREE.Group>(null)
  const tag = useRef<HTMLSpanElement>(null)
  const hearts = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const life = useRef<HTMLSpanElement>(null)
  const lifeFill = useRef<HTMLSpanElement>(null)
  const body = useRef<THREE.Group>(null)
  const droop = useRef(0)
  const shown = useRef('')
  // the label (drei's Html: a DOM element and, in dev, a React root of its own, placed again every frame) exists only
  // while there is something on it, and a second after
  const [html, setHtml] = useState(false)
  const lastShown = useRef(-Infinity)
  const mounted = useRef(false)
  const anim = useMemo<Hideable>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  // its level by distance; the body group holds only the model (Stars and the label are shared)
  usePinataLod(body, wild.kind, anim)
  // the model's programs are made while it's hidden, its tile paper patched for the levels first (tileFade)
  const ready = usePrecompile(body, fadeTiles)
  useFrame(({ camera, clock }, dt) => {
    const g = group.current
    if (!g) return
    g.position.set(wild.x, ground(wild.x, wild.z), wild.z)
    // off-screen or far: not drawn, label included (drei's Html doesn't follow its parent's visibility)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    ball.set(at.set(wild.x, g.position.y + kind.labelAt / 2, wild.z), kind.labelAt)
    // the stage's frame runs before this one or after it, by when its model loaded, and has acted on last frame's
    // `hidden` either way by now: a model that skipped its pose isn't shown until it has been posed
    const posed = !anim.hidden
    const dist = camera.position.distanceTo(g.position)
    // the pose is kept up in a wider ring than the one shown, so it is current by the time the camera turns to it
    anim.hidden = !(dist <= FAR + WARM && frustum.intersectsSphere(wide.set(ball.center, ball.radius * 1.5 + 2)))
    const seen = posed && dist <= FAR && frustum.intersectsSphere(ball) && ready()
    g.visible = seen
    const showTag = seen && (label || selected)
    if (tag.current) tag.current.style.display = showTag ? '' : 'none'
    // the heart meter: its trust, while you hold food near it or it's selected
    const hand = sim.hand
    const holding = !!hand && hand !== 'bat' && isFood(hand) && Math.hypot(gardener.pos.x - wild.x, gardener.pos.z - wild.z) < HEARTS_NEAR
    const showHearts = seen && wild.trust > 0 && (selected || holding)
    if (hearts.current) hearts.current.style.display = showHearts ? '' : 'none'
    if (fill.current) fill.current.style.width = `${Math.min(100, wild.trust)}%`
    // in a fight: its health, red once under the daze line
    const health = wild.hp / wild.genes.body.health
    const showLife = seen && (wild.sinceHurt < IN_FIGHT || wild.dazed > 0)
    if (life.current) {
      life.current.style.display = showLife ? '' : 'none'
      life.current.toggleAttribute('data-low', health <= kind.catching.dazeAt)
    }
    if (lifeFill.current) lifeFill.current.style.width = `${Math.max(0, Math.min(100, health * 100))}%`
    if (showTag || showHearts || showLife) lastShown.current = clock.elapsedTime
    const keep = clock.elapsedTime - lastShown.current < LABEL_HOLD
    if (keep !== mounted.current) {
      mounted.current = keep
      setHtml(keep)
    }
    // what it plays is kept current while it poses, shown or not, so the first frame shown is the right one
    if (!anim.hidden) {
      const m = wild.move && MOVES[wild.move.key]
      const phase = m && wild.move ? phaseOf(m, wild.move.t) : null
      const clip = m && phase ? m.clips[phase] : null
      anim.clip = clip ? clip.clip : kind.clips[wild.state]
      anim.speed = wild.frozen > 0 ? 0 : clip ? clip.speed : wild.state === 'run' ? kind.runClipSpeed * (wild.tired ? TIRED_CLIP_SPEED_SHARE : 1) : 1
    }
    if (!seen) return
    g.rotation.y = wild.yaw
    const spent = wild.tired && wild.dazed <= 0
    droop.current += ((spent ? 1 : 0) - droop.current) * Math.min(1, dt * 5)
    const heave = Math.sin(clock.elapsedTime * HEAVE_RATE) * HEAVE * droop.current
    // hit: squashed and still for the hit-stop
    if (body.current) {
      body.current.rotation.z = -DROOP_RAD * droop.current
      body.current.rotation.x = Math.sin(clock.elapsedTime * SWAY_RATE) * SWAY_RAD * droop.current
      body.current.scale.set(wild.frozen > 0 ? 1.1 : 1, (wild.frozen > 0 ? 0.88 : 1) + heave, wild.frozen > 0 ? 1.1 : 1)
    }
    // a tame one says so
    const text = wild.dazed > 0 ? `Nv ${wild.level} · 💫 dazed` : `Nv ${wild.level} · ${INTENT_ICON[wild.intent]} ${wild.intent}${wild.tired ? ' · 😮‍💨 tired' : ''}${wild.trust >= TAME ? ' · 💞 tame' : ''}`
    if (tag.current && (text !== shown.current || !tag.current.textContent)) {
      shown.current = text
      tag.current.textContent = text
    }
  })
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect(wild.id)
  }
  return (
    <group ref={group}>
      <TapProxy kind={wild.kind} scale={kind.scale} owner={group} onClick={pick} />
      <group ref={body} raycast={NO_RAY}>
        <group scale={kind.scale}>
          <WildModel kind={wild.kind} sex={wild.sex} anim={anim} />
        </group>
      </group>
      <Stars wild={wild} />
      <TiredSigns wild={wild} />
      <CatchMark wild={wild} sim={sim} at={kind.labelAt + 0.9} />
      <Bang wild={wild} at={kind.labelAt + 0.2} />
      {html && (
        <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
          <span className={s.stack}>
            <span ref={tag} className={selected ? s.tagOn : s.tag} />
            <span ref={hearts} className={s.hearts} style={{ display: 'none' }}>
              <span ref={fill} />
            </span>
            <span ref={life} className={s.life} style={{ display: 'none' }}>
              <span ref={lifeFill} />
              <span className={s.dazeMark} style={{ left: `${kind.catching.dazeAt * 100}%` }} />
            </span>
          </span>
        </Html>
      )}
    </group>
  )
}
