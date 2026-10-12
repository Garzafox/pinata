// PROTOTYPE — el lobo on a plain stage (?variant=CA|CB|CC, the timber wolf in the gray, blue-grey or alebrije colours,
// also picked in the panel's Variant menu; ?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|howl, ?freeze=1, ?at=<s>: with freeze, the clip
// held at that time; ?cam=x,y,z and ?target=x,y,z: any camera; ";" separates too, for the shoot script), with the
// animation panel.
// Same paper, lights and eye as the fox and the xolo so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
// The eat clip's paper bone is a small prop (a shaft with knobbed ends, merged), shown only for that clip, lying on the
// ground under where the mouth bites (worked out on the rig).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BITES,
  BONE_PARENT,
  BONES,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  type Lobo,
  type LoboAmount,
  type LoboPose,
  type LoboVariant,
  MESH_SIMPLIFY,
  REGIONS,
  applyPose,
  blinkAt,
  eatPose,
  howlPose,
  idlePose,
  loboInk,
  loboPalette,
  loboPaper,
  walkPose,
} from './lobo'
import s from './Lobo.module.css'

export type LoboView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the wolf stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  lobo: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the wolf's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the nails (the nose pad, nostrils, mouth and ear cups are ink: see loboInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * A small cool eye: an amber iris, a slim dark rim, an upper lid in the face's colour a little down over the eye (a
 * level, watchful lid: a predator's, not a cute round eye) that comes down to blink. Half the segments, front halves
 * only, merged.
 */
const eyeStyle = (scale: number, skin: string, iris: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.86,
  pupil: 0.42,
  lid: { color: skin, cover: 0.24, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: [RIM, '#3a2c2a'],
  rimTube: 0.0024,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: iris,
  slide: 0.4,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
/** the eyes' rims: near black */
const RIM = '#14100f'
/** the upper lid's turn over the eye (rad): at rest (a little down, watchful), and shut */
const LID_TURN = { open: 0.05, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.34,
  liftJitter: 0.08,
  spinJitter: 0.14,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.036, curl: 0.14, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.0

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a cool sky-paper blue the grey wolf reads against */
const BG = '#e4e8e6'

const VIEWS: Record<LoboView, ViewConfig> = {
  side: { bg: BG, cam: [0.0, 1.15, 8.5], target: [0.0, 1.06, 0], fov: 30, lobo: AT_ORIGIN, fox: null, headYaw: 0.1 },
  threequarter: { bg: BG, cam: [5.35, 2.65, -5.2], target: [0.1, 1.04, 0], fov: 30, lobo: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: BG, cam: [9.5, 1.55, 0], target: [0, 1.12, 0], fov: 21, lobo: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#e6e5da',
    // near eye level, so their heights compare honestly
    cam: [-0.95, 1.55, -10.8],
    target: [-1.05, 0.95, -0.5],
    fov: 38,
    lobo: { pos: [0.85, 0, -0.5], yaw: 0 },
    // behind the wolf's hindquarters, at the same depth, both facing the same way
    fox: [-2.65, 0, -0.5],
    headYaw: -0.15,
  },
}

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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function loboSkin(lobo: Lobo, variant: LoboVariant, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = lobo.eyes.map((e) => ({ p: e.p, r: 0.085 * lobo.eyeScale }))
    const p = stripPaper(lobo.tiles, strips, loboPaper(variant), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(lobo.tiles, tiles, loboPaper(variant), { bare: BARE, ink: loboInk(variant), shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

// ── the bone ────────────────────────────────────────────────────────────────
const BONE_COLOR = '#f1e6cc'
const BONE_SHADE = '#d8c8a4'

/**
 * A paper bone for the eat clip: a shaft with two knobs at each end, low-poly and flat-shaded, lying on the ground
 * across the wolf's path under `at` (world, rest), where the front of the mouth bites.
 */
function paperBone(at: V3) {
  const parts: THREE.BufferGeometry[] = []
  const shaft = new THREE.CylinderGeometry(0.026, 0.026, 0.26, 8, 1)
  shaft.rotateX(Math.PI / 2)
  parts.push(shaft)
  for (const z of [-0.13, 0.13])
    for (const x of [-0.026, 0.026]) {
      const k = new THREE.IcosahedronGeometry(0.036, 1)
      k.translate(x, 0, z)
      parts.push(k)
    }
  for (const g of parts) g.deleteAttribute('uv')
  const geo = mergeGeometries(parts.map((g) => g.toNonIndexed()))
  const pos = geo.attributes.position!
  const cols = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i += 3) {
    c.set((i / 3) % 5 === 0 ? BONE_SHADE : BONE_COLOR)
    for (let k = 0; k < 3; k++) cols.set([c.r, c.g, c.b], (i + k) * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(at[0] + 0.02, 0.036, at[2])
  mesh.rotation.y = 0.35
  const dispose = () => {
    geo.dispose()
    mat.dispose()
    for (const g of parts) g.dispose()
  }
  return { group: mesh, dispose }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / howlPose). */
const LOBO_ANIM: AnimSpec = {
  pinata: 'lobo',
  clips: [
    { key: 'walk', label: 'Trot' },
    { key: 'idle', label: 'Idle (sniff)' },
    { key: 'eat', label: 'Eat (bone)' },
    { key: 'howl', label: 'Howl' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'howl'] },
  ],
}

type Clip = (t: number, headYaw: number, a: LoboAmount | undefined, lobo: Lobo) => LoboPose
const CLIPS: Record<string, Clip> = {
  walk: (t, y, a) => walkPose(t, y, a),
  idle: (t, y, a) => idlePose(t, y, a),
  eat: (t, y, a, l) => eatPose(t, y, a, l.reach),
  howl: (t, y, a) => howlPose(t, y, a),
}

export type LoboMesh = 'simple' | 'full'

interface ModelProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  variant: LoboVariant
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function LoboBody({ mesh, ...props }: ModelProps & { mesh: LoboMesh }) {
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const lobo = useBaked('lobo', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return lobo ? <LoboModel {...props} lobo={lobo} /> : null
}

function LoboModel({ cfg, freeze, at, lobo, variant, paper, flaps, look, tileLook, anim }: ModelProps & { lobo: Lobo }) {
  const pal = loboPalette(variant)
  const eye = useMemo(() => eyeStyle(lobo.eyeScale, hex(pal.colors.body), pal.iris), [lobo, pal])
  const rig = useMemo(() => {
    const skin = loboSkin(lobo, variant, paper, look, tileLook)
    const pv = lobo.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(lobo.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const bound = (geo: THREE.BufferGeometry, m: THREE.Material) => {
      const sm = new THREE.SkinnedMesh(geo, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    }
    const shells = skin.shells.map((m) => bound(lobo.body, m))
    // the lower jaw (the same paper), the corners' membranes and the teeth
    const jaw = bound(lobo.jaw, skin.material)
    const cheekMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
    const cheeks = bound(lobo.cheeks, cheekMaterial)
    const teethMaterial = new THREE.MeshStandardMaterial({ color: IVORY, roughness: 0.5, metalness: 0 })
    const teeth = bound(lobo.teeth, teethMaterial)
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: lobo.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, jaw, cheeks, teeth, ...shells, ...flapMeshes)
    // where the front of the lower lip is at the second bite (the rig posed there once): the bone lies under it
    applyPose(bones, eatPose(BITES[1]! - 0.3, 0, undefined, lobo.reach), lobo)
    group.updateMatrixWorld(true)
    const jp = pv[JAW_BONE]!
    const bite = new THREE.Vector3(lobo.bite[0] - jp[0], lobo.bite[1] - jp[1], lobo.bite[2] - jp[2]).applyMatrix4(bones[JAW_BONE]!.matrixWorld)
    applyPose(bones, FROZEN, lobo)
    const dispose = () => {
      skin.dispose()
      cheekMaterial.dispose()
      teethMaterial.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, bite: [bite.x, bite.y, bite.z] as V3, dispose }
  }, [lobo, variant, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      lobo.body.dispose()
      lobo.jaw.dispose()
      lobo.cheeks.dispose()
      lobo.teeth.dispose()
    },
    [lobo],
  )

  // the camera in the wolf's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.lobo.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.lobo.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    lobo.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const bone = useMemo(() => paperBone(rig.bite), [rig])
  useEffect(() => () => bone.dispose(), [bone])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: LoboAmount = { legs: v.legs ?? 1, head: v.head ?? 1, jaw: v.jaw ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount, lobo)
    applyPose(rig.bones, pose, lobo)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the bone only shows for the eat clip
    bone.group.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      const k = 1 + pose.bob * 1.5 + pose.rear * 0.1
      shadow.current.scale.set(k, 1, 1)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.lobo.pos} rotation-y={cfg.lobo.yaw}>
      <primitive object={rig.group} />
      <primitive object={bone.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs, another
          variant) would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          lobo.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.6, 0.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the teeth's ivory */
const IVORY = '#f2ead6'

/** A soft round shadow under the fox. */
function FoxShadow() {
  const tex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[-0.25, 0.003, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.9, 0.75]} />
      <meshBasicMaterial map={tex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
    </mesh>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/** The three kept variants (the user's picks: the timber wolf in each of the colours): the panel's names. */
export const LOBO_VARIANTS: { key: LoboVariant; label: string }[] = [
  { key: 'CA', label: 'Timber wolf · gray' },
  { key: 'CB', label: 'Timber wolf · blue-grey' },
  { key: 'CC', label: 'Timber wolf · alebrije' },
]

export function LoboStage({
  variant,
  onVariant,
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
  cam,
  target,
}: {
  variant: LoboVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: LoboVariant) => void
  view: LoboView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: LoboMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | howl) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[,;]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  // frozen (screenshots): no panel, the standing pose
  const variants = useMemo<AnimVariants>(
    () => ({ options: LOBO_VARIANTS, value: variant, onChange: (k) => onVariant(k as LoboVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(LOBO_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const fat = cfg.fox ?? [0, 0, 0]
    const fcam: [number, number, number] = [cfg.cam[0] - fat[0], cfg.cam[1] - fat[1], cfg.cam[2] - fat[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: fcam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <LoboBody
          variant={variant}
          cfg={cfg}
          freeze={freeze}
          at={at}
          paper={paper}
          flaps={showFlaps}
          mesh={mesh}
          look={look}
          tileLook={tileLook}
          anim={anim}
        />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <FoxShadow />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
