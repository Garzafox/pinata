// PROTOTYPE — el zorro on a plain stage (?variant=AA|AB|CA|CB the four kept pairings, AB and CB the kits, each baked
// on its own, also picked in the panel, which swaps the model in the running canvas; ?view=side|threequarter|front|
// withfox|family, ?clip=walk|idle|eat|pounce, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z
// and ?target=x,y,z: any camera; ";" separates too, for the shoot script), with the animation panel. Same paper, lights
// and eye as the other piñatas so they read as one world; `withfox` stands it next to the old fox (../pretztail) for
// scale; `family` stands the adult beside its kit (AA with AB, CA with CB). A kit's views are framed for its size.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
// The eat clip's paper mouse is a small prop (a few flat-shaded pieces, merged per material), shown only for that clip,
// placed under where the mouth bites (worked out on the rig).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame, useThree } from '@react-three/fiber'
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
  ADULT_OF,
  BARE_REGIONS,
  BITES,
  BONE_PARENT,
  BONES,
  FROZEN,
  HEAD_BONE,
  KIT_OF,
  MESH_SIMPLIFY,
  REGIONS,
  type Zorro,
  type ZorroAmount,
  type ZorroPose,
  type ZorroVariant,
  applyPose,
  blinkAt,
  eatPose,
  idlePose,
  pouncePose,
  reachBy,
  walkPose,
  zorroInk,
  zorroIris,
  zorroColors,
  zorroPaper,
  zorroScale,
} from './zorro'
import s from './Zorro.module.css'

export type ZorroView = 'side' | 'threequarter' | 'front' | 'withfox' | 'family'

interface Place {
  pos: V3
  yaw: number
}
interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the zorro stands (world) and its heading (rad about y; 0 = muzzle toward +x); the adult, in `family` */
  zorro: Place
  /** `family`: where the kit stands beside it */
  kit?: Place
  /** the old fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the zorro's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * A predator's eye: small, a cool amber iris with an upright oval pupil, a slim dark rim, a level upper lid in the face's
 * colour a little down over it (the kit's further: narrow, not cute), turned up out of sight to blink. Half the
 * segments, front halves only, merged.
 */
const LID_COVER: Record<ZorroVariant, number> = { AA: 0.3, AB: 0.36, CA: 0.28, CB: 0.36 }
const eyeStyle = (variant: ZorroVariant, scale: number, face: string, iris: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.84,
  pupil: 0.4,
  pupilAspect: 1.7,
  pupilLift: 0.016,
  lid: { color: face, cover: LID_COVER[variant], depth: 1, arch: 0.25, line: { color: '#18141a', width: 0.1 } },
  lowerLid: { color: face, cover: 0.12, depth: 1, arch: 0.25 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#141216', '#4a3c44'],
  rimTube: 0.0024,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: iris,
  slide: 0.4,
  converge: 0.3,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): the rest (its cover), and shut */
const LID_TURN = { open: 0, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only (few kept, see FLAP_KEEP in zorro.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.32,
  liftJitter: 0.08,
  spinJitter: 0.14,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.036, curl: 0.14, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.0

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a pale sage-cream the grey, peach and orange coats all read against */
const BG = '#e8e9dc'

const VIEWS: Record<ZorroView, ViewConfig> = {
  side: { bg: BG, cam: [-0.28, 0.8, 5.8], target: [-0.28, 0.63, 0], fov: 30, zorro: AT_ORIGIN, fox: null, headYaw: 0.1 },
  threequarter: { bg: BG, cam: [3.6, 1.9, -3.6], target: [-0.16, 0.66, 0], fov: 30, zorro: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: BG, cam: [6.1, 1.0, 0], target: [0, 0.72, 0], fov: 19, zorro: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#e4e3d6',
    cam: [-0.6, 1.3, -8.8],
    target: [-0.75, 0.7, -0.5],
    fov: 38,
    zorro: { pos: [1.35, 0, -0.5], yaw: 0 },
    fox: [-2.0, 0, -0.5],
    headYaw: -0.15,
  },
  family: {
    bg: BG,
    // from the side, a little ahead and above: the kit on the near side, in front of the adult's forelegs, both heads clear
    cam: [0.9, 1.5, 7.6],
    target: [0.05, 0.5, 0],
    fov: 28,
    zorro: { pos: [-0.25, 0, -0.45], yaw: 0 },
    kit: { pos: [0.7, 0, 0.45], yaw: 0 },
    fox: null,
    headYaw: 0.1,
  },
}

/** The views are the adults'; a kit's whole-body views are scaled about the ground under it by its size, `withfox`
 * keeps the fox's size (the pair framed between them, the fox behind the kit's smaller hindquarters); `family` frames
 * both, whatever the variant. */
function viewFor(view: ZorroView, variant: ZorroVariant): ViewConfig {
  const base = VIEWS[view]
  const k = zorroScale(variant)
  if (view === 'family' || k === 1) return base
  if (view === 'withfox') {
    const f = 0.35 + 0.65 * k
    const target: V3 = [base.target[0] + 0.7 * (1 - k), base.target[1] * f, base.target[2]]
    const cam: V3 = [target[0] + (base.cam[0] - base.target[0]) * f, base.cam[1] * f, base.target[2] + (base.cam[2] - base.target[2]) * f]
    const fox: V3 = [base.zorro.pos[0] - 1.6 * k - 1.1, 0, base.zorro.pos[2]]
    return { ...base, target, cam, fox }
  }
  // (the camera a little further back than the scale: a kit's big head and ears are taller for its size)
  const target = mulV(base.target, k)
  return { ...base, target, cam: addV(target, mulV(subV(base.cam, base.target), k * 1.12)) }
}
const mulV = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const addV = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const subV = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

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
function zorroSkin(zorro: Zorro, variant: ZorroVariant, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = zorro.eyes.map((e) => ({ p: e.p, r: 0.085 * zorro.eyeScale }))
    const p = stripPaper(zorro.tiles, strips, zorroPaper(variant, zorro.vox), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(zorro.tiles, tiles, zorroPaper(variant, zorro.vox), { bare: BARE, ink: zorroInk(variant), shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

// ── the paper mouse ─────────────────────────────────────────────────────────
/** the mouse's back (world height): where the front of the mouth bites */
const MOUSE_BACK = 0.085
/**
 * A small paper mouse for the eat clip, crouched on the ground under the bite point (`at`, world, rest): a grey egg of
 * a body, a head with round pink ears, a black eye bead, a pink nose and a thin curling tail; flat-shaded, two merged
 * meshes (fur and pink). Its back reaches the bite point's height where it can (it is never lifted off the ground).
 */
function paperMouse(at: V3) {
  const fur: THREE.BufferGeometry[] = []
  const pink: THREE.BufferGeometry[] = []
  const piece = (g: THREE.BufferGeometry, list: THREE.BufferGeometry[], color: string) => {
    g.deleteAttribute('uv')
    const c = new THREE.Color(color)
    const cc = new Float32Array(g.attributes.position!.count * 3)
    for (let k = 0; k < cc.length; k += 3) cc.set([c.r, c.g, c.b], k)
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3))
    list.push(g)
  }
  // the body: an egg, nose toward −x (facing the fox)
  const body = new THREE.SphereGeometry(0.06, 9, 6)
  body.scale(1.25, 0.8, 0.85)
  body.translate(0, 0.048, 0)
  piece(body, fur, '#8f8a92')
  const belly = new THREE.SphereGeometry(0.05, 8, 5)
  belly.scale(1.1, 0.5, 0.8)
  belly.translate(0, 0.03, 0)
  piece(belly, fur, '#d9d2cc')
  const head = new THREE.SphereGeometry(0.038, 8, 6)
  head.scale(1.3, 0.95, 0.95)
  head.translate(-0.075, 0.055, 0)
  piece(head, fur, '#9a959d')
  for (const side of [1, -1]) {
    const ear = new THREE.CylinderGeometry(0.022, 0.022, 0.006, 9)
    ear.rotateX(Math.PI / 2)
    ear.rotateY(-0.5 * side)
    ear.translate(-0.06, 0.092, 0.026 * side)
    piece(ear, pink, '#f0a0b4')
    const eye = new THREE.SphereGeometry(0.008, 6, 4)
    eye.translate(-0.1, 0.066, 0.02 * side)
    piece(eye, fur, '#141014')
  }
  const nose = new THREE.SphereGeometry(0.009, 6, 4)
  nose.translate(-0.124, 0.05, 0)
  piece(nose, pink, '#f08aa4')
  const tailPts = [new THREE.Vector3(0.07, 0.04, 0), new THREE.Vector3(0.14, 0.02, 0.02), new THREE.Vector3(0.2, 0.01, -0.03), new THREE.Vector3(0.25, 0.02, 0.0)]
  const tail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPts), 12, 0.006, 5)
  piece(tail, pink, '#e79aaa')
  const furGeo = mergeGeometries(fur)
  const pinkGeo = mergeGeometries(pink)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })
  const group = new THREE.Group()
  // the mouse's head under the bite point, a hair in front of it
  group.position.set(at[0] + 0.03, 0, at[2])
  group.add(new THREE.Mesh(furGeo, mat), new THREE.Mesh(pinkGeo, mat))
  const dispose = () => {
    furGeo.dispose()
    pinkGeo.dispose()
    mat.dispose()
  }
  return { group, dispose }
}

/** The animation panel: which clip, and how much of each motion. */
const ZORRO_ANIM: AnimSpec = {
  pinata: 'zorro',
  clips: [
    { key: 'walk', label: 'Trot' },
    { key: 'idle', label: 'Idle (sit, tail curl)' },
    { key: 'eat', label: 'Eat (paper mouse)' },
    { key: 'pounce', label: 'Mouse pounce' },
  ],
  duration: 12,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'pounce'] },
  ],
}

/** The four kept pairings (the user's picks: a shape, then the colours it wears): the panel's names. */
export const ZORRO_VARIANTS: { key: ZorroVariant; label: string }[] = [
  { key: 'AA', label: 'AA · zorra gris' },
  { key: 'AB', label: 'AB · cachorro gris' },
  { key: 'CA', label: 'CA · zorro rojo, en gris' },
  { key: 'CB', label: 'CB · cachorro rojo' },
]

/** the clips; `k` the build's scale beside its adult (a kit's sit and leap are its own size) */
const CLIPS: Record<string, (t: number, headYaw: number, a: ZorroAmount | undefined, k: number) => ZorroPose> = {
  walk: walkPose,
  idle: idlePose,
  eat: (t, y, a) => eatPose(t, y, a),
  pounce: pouncePose,
}

export type ZorroMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  /** where this one stands */
  place: Place
  freeze: boolean
  at?: number
  variant: ZorroVariant
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

/** the last value that wasn't null (a new variant's model keeps the old one on show while it loads) */
function useKept<T>(v: T | null): T | null {
  const kept = useRef(v)
  if (v) kept.current = v
  return v ?? kept.current
}

function ZorroBody({ mesh, ...props }: BodyProps & { mesh: ZorroMesh }) {
  const baked = useBaked('zorro', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  const kept = useKept(baked ? { zorro: baked, variant: props.variant } : null)
  return kept ? <ZorroModel {...props} variant={kept.variant} zorro={kept.zorro} /> : null
}

function ZorroModel({ cfg, place, freeze, at, zorro, variant, paper, flaps, wire, look, tileLook, anim }: BodyProps & { zorro: Zorro }) {
  const eye = useMemo(() => eyeStyle(variant, zorro.eyeScale, hex(zorroColors(variant).back), zorroIris(variant)), [zorro, variant])
  const rig = useMemo(() => {
    const skin = zorroSkin(zorro, variant, paper, look, tileLook)
    const pv = zorro.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(zorro.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(zorro.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(zorro.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: zorro.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // the reach that brings the front of the mouth down to the mouse's back at the second bite (the rig posed there,
    // a scan over the reach's scale: longer legs reach further), and where the mouth is then: the mouse goes there
    const hp = pv[HEAD_BONE]!
    const biteAt = (k: number) => {
      applyPose(bones, eatPose(BITES[1]!, 0, undefined, reachBy(k)), zorro)
      group.updateMatrixWorld(true)
      return new THREE.Vector3(zorro.bite[0] - hp[0], zorro.bite[1] - hp[1], zorro.bite[2] - hp[2]).applyMatrix4(bones[HEAD_BONE]!.matrixWorld)
    }
    let reachK = 1
    let miss = Infinity
    for (let k = 0.3; k <= 2.0; k += 0.02) {
      const m = Math.abs(biteAt(k).y - MOUSE_BACK)
      if (m < miss) [miss, reachK] = [m, k]
    }
    const reach = reachBy(reachK)
    const bite = biteAt(reachK)
    applyPose(bones, FROZEN, zorro)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, bite: [bite.x, bite.y, bite.z] as V3, reach, dispose }
  }, [zorro, variant, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => zorro.body.dispose(), [zorro])

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...place.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), place.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg, place])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    zorro.eyes.forEach((e, i) => {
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

  const mouse = useMemo(() => paperMouse(rig.bite), [rig])
  useEffect(() => () => mouse.dispose(), [mouse])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: ZorroAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const a = freeze ? undefined : amount
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : clip === 'eat' ? eatPose(time, cfg.headYaw, a, rig.reach) : fn(time, cfg.headYaw, a, zorro.scale)
    applyPose(rig.bones, pose, zorro)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    mouse.group.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      const k = Math.max(0.4, 1 + (pose.bob * 2 - Math.max(0, pose.lift) * 1.2) / zorro.scale) * zorro.scale
      shadow.current.position.x = pose.fwd - 0.2 * zorro.scale
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={place.pos} rotation-y={place.yaw}>
      <primitive object={rig.group} />
      <primitive object={mouse.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          zorro.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.2, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.6, 0.8]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** A soft round shadow under the old fox. */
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

/** the old fox keeps its own silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, density: 700, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/** Moves the camera and its target to the view's when they change in the running canvas (a kit is framed for its
 * size; the canvas itself stays, so the model swaps in place). */
function Framing({ cam, target }: { cam: V3; target: V3 }) {
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  useEffect(() => {
    camera.position.set(...cam)
    camera.lookAt(...target)
    if (controls) {
      controls.target.set(...target)
      controls.update()
    }
  }, [cam, target, camera, controls])
  return null
}

export function ZorroStage({
  variant,
  onVariant,
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  wire = false,
  knobs,
  clip,
  at,
  cam,
  target,
}: {
  variant: ZorroVariant
  /** a variant picked in the panel's Variant menu (the route puts it in ?variant=) */
  onVariant: (v: ZorroVariant) => void
  view: ZorroView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: ZorroMesh
  wire?: boolean
  knobs?: string
  clip?: string
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[,;]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = viewFor(view, variant)
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, variant, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ options: ZORRO_VARIANTS, value: variant, onChange: (k) => onVariant(k as ZorroVariant) }), [variant, onVariant])
  const { controls: anim, panel } = useAnimControls(ZORRO_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const fat = cfg.fox ?? [0, 0, 0]
    const fcam: [number, number, number] = [cfg.cam[0] - fat[0], cfg.cam[1] - fat[1], cfg.cam[2] - fat[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: fcam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  const common = { cfg, freeze, at, paper, flaps: showFlaps, mesh, wire, look, tileLook, anim }
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        {cfg.kit ? (
          <>
            <ZorroBody {...common} variant={ADULT_OF[variant]} place={cfg.zorro} />
            <ZorroBody {...common} variant={KIT_OF[variant]} place={cfg.kit} />
          </>
        ) : (
          <ZorroBody {...common} variant={variant} place={cfg.zorro} />
        )}
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <FoxShadow />
          </group>
        )}
        <OrbitControls makeDefault target={cfg.target} enableDamping />
        <Framing cam={cfg.cam} target={cfg.target} />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
