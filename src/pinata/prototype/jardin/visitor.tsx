// PROTOTYPE — the first attract loop: a monarca that notices your garden, visits, says what it wants, and moves in.
//   away       nowhere to be seen; it comes as soon as one cempasúchil is in bloom (and it hasn't just left)
//   visiting   flutters in from beyond the plot and hops between the blooms (and the tree), a bubble over it listing
//              its wants; it stays half a minute, and if they're still not all met it flies off, to try again later
//   resident   all its wants met while it was here: a burst of papel-picado confetti, and from then on it lives in the
//              garden, flitting between flowers and roosting in the tree
// The state lives in a ref the frame loop drives; `onPhase` tells the page when it changes.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { MonarcaPinata } from '../monarca/MonarcaStage'
import s from './Jardin.module.css'

export type Phase = 'away' | 'visiting' | 'leaving' | 'resident'
export interface Perch {
  p: THREE.Vector3
  kind: 'flower' | 'tree'
}
export interface Wants {
  blooms: number
  water: number
  trees: number
}
export const WANTED = { blooms: 3, water: 1, trees: 1 }
export const wantsMet = (w: Wants) => w.blooms >= WANTED.blooms && w.water >= WANTED.water && w.trees >= WANTED.trees

const VISIT_S = 30
const RETRY_S = 12
const SPEED = 1.8

export function Monarca({
  perches,
  wants,
  phase,
  onPhase,
  onMoveIn,
  track,
}: {
  perches: () => Perch[]
  wants: Wants
  phase: Phase
  onPhase: (p: Phase) => void
  onMoveIn: (at: THREE.Vector3) => void
  /** where it is, for the crepe to part under it (x, z, radius, strength) */
  track: THREE.Vector4
}) {
  const group = useRef<THREE.Group>(null)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: 0, clip: 'flutter', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [])
  const st = useRef({
    phase: 'away' as Phase,
    pos: new THREE.Vector3(0, 6, -24),
    target: null as THREE.Vector3 | null,
    perched: 0,
    visitLeft: 0,
    cooldown: 2,
    yaw: 0,
    t: 0,
  })
  const wantsRef = useRef(wants)
  wantsRef.current = wants

  const exit = () => {
    const a = Math.random() * Math.PI * 2
    return new THREE.Vector3(Math.cos(a) * 26, 7, Math.sin(a) * 26)
  }
  const nextPerch = (from: THREE.Vector3 | null) => {
    const all = perches()
    const pick = all.filter((q) => !from || q.p.distanceToSquared(from) > 0.01)
    const list = pick.length ? pick : all
    return list.length ? list[Math.floor(Math.random() * list.length)]!.p.clone() : null
  }
  const set = (p: Phase) => {
    st.current.phase = p
    onPhase(p)
  }

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    const g = group.current
    const m = st.current
    if (!g) return
    m.t += dt
    const flowers = perches().filter((q) => q.kind === 'flower')

    if (m.phase === 'away') {
      g.visible = false
      track.w = 0
      m.cooldown -= dt
      if (m.cooldown <= 0 && flowers.length) {
        const a = Math.random() * Math.PI * 2
        m.pos.set(Math.cos(a) * 24, 6, Math.sin(a) * 24)
        m.target = nextPerch(null)
        m.visitLeft = VISIT_S
        set('visiting')
      }
      return
    }
    g.visible = true

    if (m.phase === 'visiting') {
      if (wantsMet(wantsRef.current)) {
        onMoveIn(m.pos.clone())
        set('resident')
      } else {
        m.visitLeft -= dt
        if (m.visitLeft <= 0 || !flowers.length) {
          m.target = exit()
          m.perched = 0
          set('leaving')
        }
      }
    }

    // a perch that's gone (the pot removed, the tree dug up): choose again
    if (m.target && m.phase !== 'leaving' && !perches().some((q) => q.p.distanceToSquared(m.target!) < 0.01)) {
      m.target = nextPerch(null)
      m.perched = 0
    }

    if (m.perched > 0) {
      m.perched -= dt
      anim.clip = 'perch'
      if (m.perched <= 0) m.target = nextPerch(m.pos)
    } else if (m.target) {
      anim.clip = 'flutter'
      const d = m.target.clone().sub(m.pos)
      const dist = d.length()
      if (dist < 0.08) {
        if (m.phase === 'leaving') {
          m.cooldown = RETRY_S
          set('away')
          return
        }
        m.pos.copy(m.target)
        m.perched = 3 + Math.random() * 4
      } else {
        const step = Math.min(dist, SPEED * dt)
        m.pos.addScaledVector(d.normalize(), step)
        const want = Math.atan2(-d.z, d.x)
        let turn = want - m.yaw
        turn = Math.atan2(Math.sin(turn), Math.cos(turn))
        m.yaw += turn * Math.min(1, dt * 5)
      }
    } else {
      // nowhere to perch: hover over the middle of the plot
      m.target = nextPerch(null) ?? new THREE.Vector3(0, 1.6, 0)
    }
    // a lazy bob while flying
    const bob = m.perched > 0 ? 0 : Math.sin(m.t * 5) * 0.08
    g.position.set(m.pos.x, m.pos.y + bob, m.pos.z)
    g.rotation.y = m.yaw
    track.set(m.pos.x, m.pos.z, 0.5, m.pos.y < 0.9 ? 1 : 0)
  })

  const w = wants
  return (
    <group ref={group} visible={false}>
      <MonarcaPinata at={ORIGIN} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
      {(phase === 'visiting' || phase === 'resident') && (
        <Html position={[0, 1.2, 0]} center distanceFactor={14} zIndexRange={[5, 0]}>
          <div className={s.bubble}>
            {phase === 'resident' ? (
              <strong>Vive aquí ♥</strong>
            ) : (
              <>
                <strong>Monarca quiere…</strong>
                <span data-met={w.blooms >= WANTED.blooms}>
                  {w.blooms >= WANTED.blooms ? '✓' : '○'} {WANTED.blooms} cempasúchil en flor ({Math.min(w.blooms, WANTED.blooms)}/{WANTED.blooms})
                </span>
                <span data-met={w.water >= WANTED.water}>
                  {w.water >= WANTED.water ? '✓' : '○'} agua para beber ({w.water.toFixed(1)}/{WANTED.water} m²)
                </span>
                <span data-met={w.trees >= WANTED.trees}>{w.trees >= WANTED.trees ? '✓' : '○'} un árbol para dormir</span>
              </>
            )}
          </div>
        </Html>
      )}
    </group>
  )
}
const ORIGIN: [number, number, number] = [0, 0, 0]
const EYE: [number, number, number] = [6, 5, 9]

// ── confetti ───────────────────────────────────────────────────────────────────────────────────────────────────────

const PIECES = 220
const CONFETTI = ['#e8488a', '#f5c22b', '#22b3b0', '#f28c1b', '#8e5bd6', '#ffffff']

/** Papel-picado confetti: `burst(at)` throws a shower of paper squares that tumble down and fade. */
export function useConfetti() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.07), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), PIECES)
    const c = new THREE.Color()
    for (let i = 0; i < PIECES; i++) m.setColorAt(i, c.set(CONFETTI[i % CONFETTI.length]!))
    m.frustumCulled = false
    return m
  }, [])
  const parts = useMemo(
    () => Array.from({ length: PIECES }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), spin: new THREE.Vector3(), life: 0 })),
    [],
  )
  const burst = (at: THREE.Vector3) => {
    for (const q of parts) {
      q.p.copy(at).add(new THREE.Vector3(0, 0.4, 0))
      const a = Math.random() * Math.PI * 2
      const up = 2.5 + Math.random() * 3
      const out = 0.8 + Math.random() * 2.2
      q.v.set(Math.cos(a) * out, up, Math.sin(a) * out)
      q.spin.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5)
      q.life = 3 + Math.random() * 1.5
    }
  }
  return { burst, mesh, parts }
}
export type ConfettiHandle = ReturnType<typeof useConfetti>

export function Confetti({ c: { mesh, parts } }: { c: ConfettiHandle }) {
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const qn = useMemo(() => new THREE.Quaternion(), [])
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), [])
  const zero = useMemo(() => new THREE.Vector3(0, 0, 0), [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    parts.forEach((q, i) => {
      if (q.life > 0) {
        q.life -= dt
        q.v.y -= 4 * dt
        q.v.multiplyScalar(1 - 1.6 * dt)
        q.v.y = Math.max(q.v.y, -1.1) // paper flutters down slowly
        q.p.addScaledVector(q.v, dt)
        q.r.x += q.spin.x * dt
        q.r.y += q.spin.y * dt
        q.r.z += q.spin.z * dt
      }
      m4.compose(q.p, qn.setFromEuler(q.r), q.life > 0 ? one : zero)
      mesh.setMatrixAt(i, m4)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} raycast={() => null} />
}
