// PROTOTYPE — throwaway look test (see ./mariachi.ts): the mariachi on a plain stage. Copied from
// ../humano/HumanoStage.tsx. ?view=front|threequarter|side|face|torso|legs|back|top|withfox
// ?clip=idle|walk|wave|hands|play (also in the animation panel) · ?freeze=1 holds a relaxed standing pose (screenshots).
// ?wire=1 starts in the panel's mesh-only view · ?bare=1 leaves the instrument off (to see the suit).
// ?guitar=back starts with the guitar slung on the back (the panel's "Guitar on the back" switch); playing brings
// it round to the front. Either way the mariachi moves it by hand (./sling.ts).
// Same lights as the piñata stages, plus a small room reflection for the glossy paint and the tin.
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { riggedFlaps, type OutlineFlapSettings } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { useBaked } from '../paper/bake'
import { FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FROZEN, applyPose, eyesAt } from '../humano/pose'
import { humanVariants } from '../humano/humans'
import { type Mariachi, type MariachiVariant, VARIANTS } from './mariachi'
import { materialsFor } from './paint'
import { CLIP_KEYS, type MariachiClip, clipPose, singAt } from './pose'
import { type Sling, gripArms, guitarPlace, newSling, slingState, stepSling } from './sling'
import s from './Mariachi.module.css'

export type MariachiView = 'front' | 'threequarter' | 'side' | 'face' | 'torso' | 'legs' | 'back' | 'top' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
}

const VIEWS: Record<MariachiView, ViewConfig> = {
  front: { bg: '#f4efe6', cam: [5.0, 1.2, 0], target: [0, 1.05, 0], fov: 30 },
  threequarter: { bg: '#f4efe6', cam: [3.7, 1.75, -3.4], target: [0, 1.05, 0], fov: 30 },
  side: { bg: '#f4efe6', cam: [0.05, 1.1, 4.6], target: [0.03, 1.0, 0], fov: 30 },
  back: { bg: '#f4efe6', cam: [-3.6, 1.6, 2.6], target: [0, 1.0, 0], fov: 30 },
  top: { bg: '#f4efe6', cam: [2.2, 4.4, -1.4], target: [0.03, 1.1, 0], fov: 30 },
  face: { bg: '#f4efe6', cam: [1.75, 1.78, -1.05], target: [0.06, 1.62, 0], fov: 30 },
  torso: { bg: '#f4efe6', cam: [1.9, 1.25, -1.3], target: [0.05, 0.98, 0], fov: 30 },
  legs: { bg: '#f4efe6', cam: [1.2, 0.5, -1.7], target: [0.03, 0.25, 0], fov: 30 },
  withfox: { bg: '#8ec9f0', cam: [-0.55, 1.1, -6.2], target: [-0.55, 0.85, 0], fov: 30 },
}

/** in profile, a stride behind the human and at the same depth, so their sizes compare */
const FOX_AT: V3 = [-1.35, 0, 0]

/** Soft round shadow texture (radial falloff). */
function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,1)')
  grad.addColorStop(0.5, 'rgba(0,0,0,0.5)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/**
 * A small neutral room for glossy paint, tin and mirrors to reflect: grey walls and a few soft light panels, built here
 * from plain meshes (no HDR download, and no three/examples import for Vite to pre-bundle — an outdated pre-bundle
 * after a dev-server restart broke the whole route).
 */
function roomScene() {
  const scene = new THREE.Scene()
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: '#77777c', side: THREE.BackSide })))
  const panel = (color: string, strength: number, at: V3, w: number, h: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }))
    m.position.set(...at)
    m.lookAt(0, 0, 0)
    scene.add(m)
  }
  panel('#ffffff', 3, [0, 4.9, 0], 5, 5)
  panel('#fff3e0', 2, [4.9, 1, 0], 3, 4)
  panel('#e8f0ff', 1.5, [-4.9, 2, 2], 3, 3)
  panel('#ffffff', 1.2, [0, 1, 4.9], 4, 2)
  return scene
}

function useRoomEnv() {
  const gl = useThree((st) => st.gl)
  const env = useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const room = roomScene()
    const t = pm.fromScene(room, 0.04).texture
    pm.dispose()
    room.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        ;(o.material as THREE.Material).dispose()
      }
    })
    return t
  }, [gl])
  useEffect(() => () => env.dispose(), [env])
  return env
}

/** The animation panel: which clip, and how much of each motion (see ./pose.ts). */
const MARIACHI_ANIM: AnimSpec = {
  pinata: 'mariachi',
  clips: [
    { key: 'play', label: 'Play' },
    { key: 'idle', label: 'Idle' },
    { key: 'walk', label: 'Walk' },
    { key: 'wave', label: 'Wave' },
    { key: 'hands', label: 'Joint check (hands)' },
  ],
  duration: 8,
  channels: [
    { key: 'arms', label: 'Arms', value: 1 },
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'body', label: 'Body', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'hands', label: 'Hands & fingers', value: 1 },
    { key: 'eyes', label: 'Eyes', value: 1 },
    { key: 'sing', label: 'Singing', value: 1, only: ['play'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
    // a switch: slung in front or on the back; playing always brings it round to the front
    { key: 'back', label: 'Guitar on the back', value: 0, toggle: true, locked: ['play'], lockedNote: 'Playing brings it to the front' },
  ],
}

const INSTRUMENT = /^inst/
const EASY = new THREE.Quaternion()
const EULER = new THREE.Euler()
/** each arm's upper arm, forearm and hand, as indices into the bones */
const ARM_BONES = (names: string[]) => ({
  R: ['upperarmR', 'forearmR', 'handR'].map((n) => names.indexOf(n)),
  L: ['upperarmL', 'forearmL', 'handL'].map((n) => names.indexOf(n)),
})

/** the mariachi, baked; `variant` is left from the look test's three (one now), for pages that list variants */
export function MariachiBody({ variant = 'A', anim, freeze, bare }: { variant?: MariachiVariant; anim: AnimControls; freeze: boolean; bare: boolean }) {
  const h = useBaked('mariachi', variant)
  return h ? <MariachiModel h={h} anim={anim} freeze={freeze} bare={bare} /> : null
}

function MariachiModel({ h, anim, freeze, bare }: { h: Mariachi; anim: AnimControls; freeze: boolean; bare: boolean }) {
  const env = useRoomEnv()
  const group = useMemo(() => {
    const { mats, eyes } = materialsFor(env)
    const g = new THREE.Group()
    // the bones, each at its pivot relative to its parent's, unrotated
    const byName = new Map(h.bones.map((b, i) => [b.name, i]))
    const bones = h.bones.map(() => new THREE.Bone())
    const rest = h.bones.map((b) => {
      const pp = b.parent ? h.bones[byName.get(b.parent)!]!.pivot : ([0, 0, 0] as V3)
      return new THREE.Vector3(b.pivot[0] - pp[0], b.pivot[1] - pp[1], b.pivot[2] - pp[2])
    })
    h.bones.forEach((b, i) => {
      bones[i]!.name = b.name
      bones[i]!.position.copy(rest[i]!)
      if (b.parent) bones[byName.get(b.parent)!]!.add(bones[i]!)
    })
    g.add(bones[0]!)
    g.updateMatrixWorld(true)
    const skeleton = new THREE.Skeleton(bones)
    for (const p of h.pieces) {
      if (bare && INSTRUMENT.test(p.key)) continue
      const mat = mats[p.key]
      if (!mat) console.warn(`[mariachi] no material for ${p.key}`)
      const m = new THREE.SkinnedMesh(p.geo, mat ?? new THREE.MeshNormalMaterial())
      m.name = p.key
      m.bind(skeleton, new THREE.Matrix4())
      m.frustumCulled = false
      g.add(m)
    }
    // fringes ride their bone, placed in rest coordinates under an offset group; every bone's in one mesh per look
    const flaps = riggedFlaps(
      h.fringes.map((f) => {
        const i = byName.get(f.bone)!
        const at = new THREE.Group()
        const pv = h.bones[i]!.pivot
        at.position.set(-pv[0], -pv[1], -pv[2])
        bones[i]!.add(at)
        return { flaps: f.flaps, look: f.look, parent: at }
      }),
    )
    if (flaps.length) g.add(...flaps)
    const dispose = () => {
      for (const m of Object.values(mats)) m.dispose()
      for (const f of flaps) {
        f.geometry.dispose()
        ;(f.material as THREE.Material).dispose()
      }
    }
    const guitar = h.bones.findIndex((b) => b.name === 'guitar')
    // the strap for each place of the guitar (see the strap in ./mariachi.ts)
    const straps = g.children.filter((o): o is THREE.SkinnedMesh => o instanceof THREE.SkinnedMesh && /^instStrap/.test(o.name))
    return { g, bones, rest, eyes, names: h.bones.map((b) => b.name), guitar, straps, sling: { now: null as Sling | null }, arms: ARM_BONES(h.bones.map((b) => b.name)), dispose }
  }, [h, env, bare])
  useEffect(() => () => group.dispose(), [group])
  useFrame((_, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amounts = { arms: v.arms ?? 1, legs: v.legs ?? 1, body: v.body ?? 1, head: v.head ?? 1, hands: v.hands ?? 1, rate: v.rate ?? 1 }
    const clip = (CLIP_KEYS as string[]).includes(anim.clip) ? (anim.clip as MariachiClip) : 'play'
    const sing = v.sing ?? 1
    let pose = freeze ? FROZEN : clipPose(clip, anim.time, amounts, sing)
    // the guitar goes between front (0) and back (1) by hand (see ./sling.ts): hands closing while they hold it
    let hold = { e: 0, right: 0, left: 0 }
    if (group.guitar >= 0) {
      const want = clip === 'play' && !freeze ? 0 : Math.round(v.back ?? 0)
      group.sling.now ??= newSling(want)
      stepSling(group.sling.now, want, anim.playing ? dt * anim.speed : 0, freeze)
      hold = slingState(group.sling.now)
      const mix = (a: number, w: number) => a + (0.8 - a) * w
      if (hold.right > 0 || hold.left > 0) pose = { ...pose, curl: { R: mix(pose.curl.R, hold.right), L: mix(pose.curl.L, hold.left) } }
    }
    applyPose(group.bones, group.names, group.rest, pose, h.curl)
    if (group.guitar >= 0) {
      const b = group.bones[group.guitar]!
      const place = guitarPlace(hold.e)
      b.quaternion.copy(place.q)
      b.position.copy(group.rest[group.guitar]!).add(place.lift)
      for (const st of group.straps) st.visible = (st.name === 'instStrapBack') === hold.e > 0.5
      // playing needs the guitar in front: until it gets there the arms stand easy (the idle clip's), not strumming air
      const away = clip === 'play' ? THREE.MathUtils.smoothstep(hold.e, 0.05, 0.4) : 0
      if (away > 0) {
        const easy = clipPose('idle', anim.time, amounts)
        for (const i of [...group.arms.R, ...group.arms.L]) {
          const r = easy.rot[group.names[i]!] ?? [0, 0, 0]
          group.bones[i]!.quaternion.slerp(EASY.setFromEuler(EULER.set(r[0], r[1], r[2])), away)
        }
      }
      // the arms leave the clip for the guitar, as much as they hold it
      if (hold.right > 0 || hold.left > 0) {
        const grip = gripArms(hold.e)
        for (const side of ['R', 'L'] as const) {
          const w = side === 'R' ? hold.right : hold.left
          if (w <= 0) continue
          const [upper, fore, hand] = group.arms[side].map((i) => group.bones[i]!)
          upper!.quaternion.slerp(grip[side].upper, w)
          fore!.quaternion.slerp(grip[side].fore, w)
          hand!.quaternion.slerp(grip[side].hand, w)
        }
      }
    }
    if (group.eyes) {
      const e = freeze ? { look: [0, 0], blink: 0 } : eyesAt(anim.time, v.eyes ?? 1)
      group.eyes.look.set(e.look[0]!, e.look[1]!)
      // singing, the eyes squeeze on the held notes
      const held = clip === 'play' && !freeze ? singAt(anim.time, amounts.rate).held * sing : 0
      group.eyes.blink.value = Math.max(e.blink, 0.3 * held)
    }
  })
  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  return (
    <group>
      <primitive object={group.g} />
      <mesh position={[0.02, 0.002, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.75, 0.8]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox's silhouette flaps, as on the other stages */
const FOX_OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.46,
  liftJitter: 0.12,
  spinJitter: 0.25,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

export function MariachiStage({ view, bar = true, freeze = false, clip, wire = false, bare = false, guitar }: { view: MariachiView; bar?: boolean; freeze?: boolean; clip?: string; wire?: boolean; bare?: boolean; guitar?: 'front' | 'back' }) {
  const cfg = VIEWS[view]
  // the panel's Variant picker lists every human (the mariachi is the only one on this page)
  const variants = humanVariants('mariachi:A', () => anim.clip)
  const { controls: anim, panel } = useAnimControls(MARIACHI_ANIM, { hidden: freeze || !bar, clip, variants })
  // ?wire=1 starts in the panel's "mesh only" view
  anim.wire ||= wire
  // ?guitar= sets where the guitar starts (the panel then moves it); set before the panel first reads the values
  const seenGuitar = useRef<string | undefined>(undefined)
  if (guitar && seenGuitar.current !== guitar) {
    anim.values.back = guitar === 'back' ? 1 : 0
    seenGuitar.current = guitar
  }
  const foxCfg = useMemo(() => {
    const cam: V3 = [cfg.cam[0] - FOX_AT[0], cfg.cam[1] - FOX_AT[1], cfg.cam[2] - FOX_AT[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, 'relief', undefined)
  }, [cfg])
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={view} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <MariachiBody anim={anim} freeze={freeze} bare={bare} />
        {view === 'withfox' && (
          <group position={FOX_AT}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper="relief" />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
      <div className={s.label}>Mariachi · {VARIANTS[0]!.name}</div>
    </div>
  )
}
