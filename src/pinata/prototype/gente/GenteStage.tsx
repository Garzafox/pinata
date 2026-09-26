// PROTOTYPE — throwaway look test (see ./gente.ts): one candidate human per variant on a plain stage, or all of them in a
// row. Copied from ../humano/HumanoStage.tsx.
// ?variant=viejito|pinatero|chinelo|curandera|alebrijero|calavera|quijote|sancho|luchador|mariposa (← / →, or the bar)
// ?view=front|threequarter|side|face|torso|legs|back|withfox|lineup|heads (Don Quijote's head options side by side)
// ?head=A|B|C|D|E Don Quijote's head option (↑ / ↓, or the second bar; see ./quijote/heads/index.ts)
// ?clip=idle|walk|wave|hands|special (the character's own clip; also in the animation panel) · ?freeze=1 holds a
// relaxed standing pose (screenshots).
// ?wire=1 starts in the panel's mesh-only view.
// Same lights as the piñata stages, plus a small room reflection for the glossy paint and the tin.
import { useEffect, useMemo } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useNavigate } from '@tanstack/react-router'
import * as THREE from 'three'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { flapMesh, type OutlineFlapSettings } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { useBaked } from '../paper/bake'
import { FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import sw from '../Switcher.module.css'
import { CLIPS, FROZEN, type HumanoClip, applyPose, eyesAt } from '../humano/pose'
import { type Gente, type GenteVariant, VARIANTS } from './gente'
import { MOTIONS, PAINTS } from './looks'
import { RefModel } from './RefModel'
import { HEAD_KEYS, HEAD_NAMES, type HeadKey } from './quijote/heads'
import s from './Gente.module.css'

export type GenteView = 'front' | 'threequarter' | 'side' | 'face' | 'torso' | 'legs' | 'back' | 'withfox' | 'lineup' | 'heads' | 'compare'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
}

// framed taller than the humano's: the chinelo's plumes and the other toppers stand well above the mask
const VIEWS: Record<GenteView, ViewConfig> = {
  front: { bg: '#f4efe6', cam: [5.3, 1.3, 0], target: [0, 1.15, 0], fov: 30 },
  threequarter: { bg: '#f4efe6', cam: [3.9, 1.9, -3.55], target: [0, 1.15, 0], fov: 30 },
  side: { bg: '#f4efe6', cam: [0.05, 1.25, 5.3], target: [0.03, 1.15, 0], fov: 30 },
  back: { bg: '#f4efe6', cam: [-4.15, 1.75, 3.0], target: [0, 1.15, 0], fov: 30 },
  face: { bg: '#f4efe6', cam: [1.55, 1.72, -0.95], target: [0.06, 1.56, 0], fov: 30 },
  torso: { bg: '#f4efe6', cam: [1.9, 1.25, -1.3], target: [0.05, 0.98, 0], fov: 30 },
  legs: { bg: '#f4efe6', cam: [1.2, 0.5, -1.7], target: [0.03, 0.25, 0], fov: 30 },
  withfox: { bg: '#8ec9f0', cam: [-0.55, 1.1, -6.2], target: [-0.55, 0.85, 0], fov: 30 },
  // Don Quijote's heads in a row (his figure stands 1.12 tall: the heads at ~1.78)
  heads: { bg: '#f4efe6', cam: [7.6, 2.2, -0.8], target: [0, 1.9, 0], fov: 26 },
  // Don Quijote beside the user's reference model (dev only, see ./RefModel.tsx)
  compare: { bg: '#f4efe6', cam: [6.2, 1.35, -0.2], target: [0, 1.1, -0.2], fov: 30 },
  lineup: { bg: '#f4efe6', cam: [11.2, 1.7, -1.4], target: [0, 1.0, 0], fov: 32 },
}

/** in the lineup, variants stand a stride apart along z */
const LINEUP_GAP = 0.82
const LINEUP_Z = VARIANTS.map((_, i) => ((VARIANTS.length - 1) / 2 - i) * LINEUP_GAP)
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
const GENTE_ANIM: AnimSpec = {
  pinata: 'gente',
  clips: [
    { key: 'special', label: 'Own clip (dance, cane…)' },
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
    { key: 'eyes', label: 'Eyes (painted)', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

export function GenteBody({ variant, head, anim, freeze, hide }: { variant: GenteVariant; head?: HeadKey; anim: AnimControls; freeze: boolean; hide?: RegExp }) {
  // only Don Quijote has head options; the others bake as before (same cache key)
  const h = useBaked('gente', ...((variant === 'quijote' && head ? [variant, head] : [variant]) as [GenteVariant, HeadKey?]))
  return h ? <GenteModel h={h} anim={anim} freeze={freeze} hide={hide} /> : null
}

function GenteModel({ h, anim, freeze, hide }: { h: Gente; anim: AnimControls; freeze: boolean; hide?: RegExp }) {
  const env = useRoomEnv()
  const group = useMemo(() => {
    const { mats, eyes } = PAINTS[h.variant](env, h.head)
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
      if (hide?.test(p.key)) continue
      const mat = mats[p.key]
      if (!mat) console.warn(`[gente/${h.variant}] no material for ${p.key}`)
      const m = new THREE.SkinnedMesh(p.geo, mat ?? new THREE.MeshNormalMaterial())
      m.bind(skeleton, new THREE.Matrix4())
      m.frustumCulled = false
      g.add(m)
    }
    // fringes ride their bone, placed in rest coordinates under an offset group
    const flaps = h.fringes.map((f) => {
      const m = flapMesh(f.flaps, f.look)
      const i = byName.get(f.bone)!
      const at = new THREE.Group()
      const pv = h.bones[i]!.pivot
      at.position.set(-pv[0], -pv[1], -pv[2])
      at.add(m)
      bones[i]!.add(at)
      return m
    })
    // a tall, short, round or small figure is the one adult kit scaled (see Motion.size); scaled after binding, or the
    // skeleton's inverse bind matrices would take the scale back out
    const size = MOTIONS[h.variant].size
    if (size) g.scale.set(...size)
    const dispose = () => {
      for (const m of Object.values(mats)) m.dispose()
      for (const f of flaps) {
        f.geometry.dispose()
        ;(f.material as THREE.Material).dispose()
      }
    }
    return { g, bones, rest, eyes, names: h.bones.map((b) => b.name), dispose }
  }, [h, env, hide])
  useEffect(() => () => group.dispose(), [group])
  useFrame((_, dt) => {
    advance(anim, dt)
    const v = anim.values
    // a long skirt or robe takes shorter steps, so the knees stay under it
    const motion = MOTIONS[h.variant]
    const stride = motion.stride
    const amounts = { arms: v.arms ?? 1, legs: (v.legs ?? 1) * stride, body: v.body ?? 1, head: v.head ?? 1, hands: v.hands ?? 1, rate: v.rate ?? 1 }
    const clip = (anim.clip in CLIPS ? anim.clip : 'idle') as HumanoClip
    const own = anim.clip === 'special' ? motion.special : null
    let pose = freeze ? (motion.stand ?? FROZEN) : own ? own.pose(anim.time, amounts) : CLIPS[clip](anim.time, amounts)
    // a hand holding a prop stays closed round it, whatever the clip does with the fingers
    const grip = motion.grip
    if (grip) pose = { ...pose, curl: { R: Math.max(pose.curl.R, grip.R ?? 0), L: Math.max(pose.curl.L, grip.L ?? 0) } }
    applyPose(group.bones, group.names, group.rest, pose, h.curl)
    if (group.eyes) {
      const e = freeze ? { look: [0, 0], blink: 0 } : eyesAt(anim.time, v.eyes ?? 1)
      group.eyes.look.set(e.look[0]!, e.look[1]!)
      group.eyes.blink.value = e.blink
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

function VariantBar({ variant, view, anim }: { variant: GenteVariant; view: GenteView; anim: AnimControls }) {
  const navigate = useNavigate()
  const i = VARIANTS.findIndex((v) => v.key === variant)
  const go = (d: number) => navigate({ to: '/prototype/gente', search: { variant: VARIANTS[(i + d + VARIANTS.length) % VARIANTS.length]!.key, view, clip: anim.clip in CLIPS || anim.clip === 'special' ? (anim.clip as HumanoClip | 'special') : undefined }, replace: true })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement | null)?.isContentEditable) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  if (!import.meta.env.DEV) return null
  return (
    <div className={sw.bar}>
      <button type="button" onClick={() => go(-1)} aria-label="Previous variant">
        ◀
      </button>
      <span>
        {variant} ({VARIANTS[i]!.name})
      </span>
      <button type="button" onClick={() => go(1)} aria-label="Next variant">
        ▶
      </button>
    </div>
  )
}

/** Don Quijote's head options: a second bar, ↑ / ↓ */
function HeadBar({ head, view, anim }: { head: HeadKey; view: GenteView; anim: AnimControls }) {
  const navigate = useNavigate()
  const i = HEAD_KEYS.indexOf(head)
  const go = (d: number) =>
    navigate({ to: '/prototype/gente', search: { variant: 'quijote', head: HEAD_KEYS[(i + d + HEAD_KEYS.length) % HEAD_KEYS.length]!, view, clip: anim.clip in CLIPS || anim.clip === 'special' ? (anim.clip as HumanoClip | 'special') : undefined }, replace: true })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement | null)?.isContentEditable) return
      if (e.key === 'ArrowUp') (e.preventDefault(), go(-1))
      if (e.key === 'ArrowDown') (e.preventDefault(), go(1))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  if (!import.meta.env.DEV) return null
  return (
    <div className={`${sw.bar} ${s.headBar}`}>
      <button type="button" onClick={() => go(-1)} aria-label="Previous head">
        ▲
      </button>
      <span>
        Head {head} ({HEAD_NAMES[head]})
      </span>
      <button type="button" onClick={() => go(1)} aria-label="Next head">
        ▼
      </button>
    </div>
  )
}

/** in the heads view, the options stand this far apart along z */
const HEADS_GAP = 0.9
/** the knight's lance and shield, left out of the heads view so they don't cross the faces */
const PROPS = /^(lance|pennant|tin|shield|grip)$/
/** view=compare: Don Quijote (his current ?head=) and the reference the user gave for his head, Gabriel Agreste
 * (docs/reference/humans/Ladybug_3D, dev only), stood the same height to the crown, a stride apart */
const COMPARE = { quijoteZ: 0.6, refZ: -1.0, height: 1.98 }

export function GenteStage({ variant, head = 'A', view, bar = true, freeze = false, clip, wire = false }: { variant: GenteVariant; head?: HeadKey; view: GenteView; bar?: boolean; freeze?: boolean; clip?: string; wire?: boolean }) {
  // one figure's views scale with its height (see Motion.size), so a kid's face view frames a kid's face; the lineup
  // and the fox comparison keep the scene's own scale
  const cfg = useMemo(() => {
    const c = VIEWS[view]
    const k = view === 'lineup' || view === 'withfox' || view === 'heads' || view === 'compare' ? 1 : (MOTIONS[variant].size?.[1] ?? 1)
    const sc = (p: V3): V3 => [p[0] * k, p[1] * k, p[2] * k]
    return k === 1 ? c : { ...c, cam: sc(c.cam), target: sc(c.target) }
  }, [view, variant])
  const { controls: anim, panel } = useAnimControls(GENTE_ANIM, { hidden: freeze || !bar, clip })
  // ?wire=1 starts in the panel's "mesh only" view
  anim.wire ||= wire
  const foxCfg = useMemo(() => {
    const cam: V3 = [cfg.cam[0] - FOX_AT[0], cfg.cam[1] - FOX_AT[1], cfg.cam[2] - FOX_AT[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, 'relief', undefined)
  }, [cfg])
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}:${cfg.cam.join()}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        {view === 'lineup' ? (
          VARIANTS.map((v, i) => (
            <group key={v.key} position={[0, 0, LINEUP_Z[i]!]}>
              <GenteBody variant={v.key} anim={anim} freeze={freeze} />
            </group>
          ))
        ) : view === 'compare' ? (
          <>
            <group position={[0, 0, COMPARE.quijoteZ]}>
              <GenteBody variant="quijote" head={head} anim={anim} freeze={freeze} hide={PROPS} />
            </group>
            <group position={[0, 0, COMPARE.refZ]}>
              <RefModel dir="Ladybug_3D/Gabriel Agreste" obj="Model.obj" height={COMPARE.height} />
            </group>
          </>
        ) : view === 'heads' ? (
          HEAD_KEYS.map((k, i) => (
            <group key={k} position={[0, 0, ((HEAD_KEYS.length - 1) / 2 - i) * HEADS_GAP]}>
              <GenteBody variant="quijote" head={k} anim={anim} freeze={freeze} hide={PROPS} />
            </group>
          ))
        ) : (
          <GenteBody variant={variant} head={head} anim={anim} freeze={freeze} />
        )}
        {view === 'withfox' && (
          <group position={FOX_AT}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper="relief" />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
      <div className={s.label}>
        {view === 'lineup'
          ? `${VARIANTS.map((v) => v.key).join(' · ')} (left → right from the front)`
          : view === 'compare'
            ? `Don Quijote (head ${head}) · Gabriel Agreste (the user's reference, docs/reference/humans/Ladybug_3D; dev only)`
            : view === 'heads'
            ? `Don Quijote's heads, left → right: ${HEAD_KEYS.map((k) => `${k} ${HEAD_NAMES[k]}`).join('  ·  ')}`
            : `${VARIANTS.find((v) => v.key === variant)!.name}${variant === 'quijote' ? ` · head ${head}` : ''}`}
      </div>
      {bar && view !== 'lineup' && view !== 'heads' && view !== 'compare' && <VariantBar variant={variant} view={view} anim={anim} />}
      {bar && (variant === 'quijote' || view === 'compare') && view !== 'lineup' && view !== 'heads' && <HeadBar head={head} view={view} anim={anim} />}
    </div>
  )
}
