// PROTOTYPE — la foca (/prototype/foca) on a plain stage (?view=side|threequarter|front|back|withfox,
// ?clip=walk|idle|eat|bark, ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// One builder, rig, clips and panel for the six kept variants (?variant=AA|AB|AC|BA|BB|BC: a shape, then the colours
// it wears), each baked on its own; the panel's Variant menu swaps the model in place.
// Same paper, lights and eye as the fox, the burro and the lobo so they read as one world; `withfox` lies it next to
// the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps and the whiskers on or off (default: on, except with
// strips). ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full; ?wire=1 draws the triangles.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, type Rgb, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  type Foca,
  type FocaAmount,
  type FocaPose,
  type FocaVariant,
  FISH,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  REGIONS,
  applyPose,
  barkPose,
  blinkAt,
  eatPose,
  fishAt,
  focaInk,
  focaIris,
  focaLid,
  focaPaper,
  idlePose,
  walkPose,
} from './foca'
import s from './Foca.module.css'

export type FocaView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the seal lies (world) and its heading (rad about y; 0 = nose toward +x) */
  foca: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the claws (the nose, nostrils and mouth are ink: see focaInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * The seal's eye: big and dark (the iris fills it, a near-black ball round it, no white), a big pupil, a bright glint,
 * one slim dark rim lining the socket's lip; an upper lid in the coat's colour, tucked up out of sight at rest, that
 * comes down to blink.
 */
const eyeStyle = (scale: number, lid: string, iris: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.9,
  pupil: 0.66,
  ball: '#241a1c',
  lid: { color: lid, cover: 0.1, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2a2024', '#5a4c50'],
  rimTube: 0.0022,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: iris,
  glint: [0.3, 0.38],
  slide: 0.25,
  converge: 0.12,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest, tucked up; shut */
const LID_TURN = { open: -0.35, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the whiskers: thin long paper cards */
const WHISKER_LOOK: FlapLook = { width: 0.008, length: 0.15, curl: 0.12, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.0

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const GREEN = '#e1efd9'

const VIEWS: Record<FocaView, ViewConfig> = {
  side: { bg: '#dcebf6', cam: [-0.48, 1.05, 7.5], target: [-0.48, 0.92, 0], fov: 26, foca: AT_ORIGIN, fox: null, headYaw: -0.15 },
  threequarter: { bg: GREEN, cam: [4.3, 2.3, -4.4], target: [-0.25, 0.72, 0], fov: 28, foca: AT_ORIGIN, fox: null, headYaw: -0.25 },
  front: { bg: '#e6e2f4', cam: [10.5, 1.2, 0], target: [0, 0.85, 0], fov: 15, foca: AT_ORIGIN, fox: null, headYaw: 0 },
  back: { bg: '#f3e6d6', cam: [-6.4, 2.1, -2.2], target: [-0.3, 0.55, 0], fov: 30, foca: AT_ORIGIN, fox: null, headYaw: 0.16 },
  withfox: {
    bg: '#8ec9f0',
    // near eye level, so their heights compare honestly
    cam: [-0.7, 1.5, -11.2],
    target: [-0.9, 0.75, -0.5],
    fov: 40,
    foca: { pos: [1.15, 0, -0.5], yaw: 0 },
    // behind the seal's hind flippers, at the same depth, both facing the same way
    fox: [-2.95, 0, -0.5],
    headYaw: -0.2,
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

function focaSkin(foca: Foca, variant: FocaVariant, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = foca.eyes.map((e) => ({ p: e.p, r: 0.085 * foca.eyeScale }))
    const p = stripPaper(foca.tiles, strips, focaPaper(variant), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(foca.tiles, tiles, focaPaper(variant), { bare: BARE, ink: focaInk(variant), shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / barkPose). */
const ANIM: AnimSpec = {
  pinata: 'foca',
  clips: [
    { key: 'walk', label: 'Galumph (walk)' },
    { key: 'idle', label: 'Idle (look, scratch, roll)' },
    { key: 'eat', label: 'Eat (fish)' },
    { key: 'bark', label: 'Bark & clap' },
  ],
  duration: 10,
  channels: [
    { key: 'body', label: 'Body', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'flippers', label: 'Fore flippers', value: 1 },
    { key: 'tail', label: 'Hind flippers', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type Clip = (t: number, headYaw: number, a: FocaAmount | undefined, model: Foca) => FocaPose
const CLIPS: Record<string, Clip> = {
  walk: (t, y, a) => walkPose(t, y, a),
  idle: (t, y, a) => idlePose(t, y, a),
  eat: (t, y, a, m) => eatPose(t, y, a, m.reach),
  bark: (t, y, a) => barkPose(t, y, a),
}

/** The fish: a flat crepe-paper fish (the garza's: a marigold body, a rosa band and a forked tail), its length along
 * +x (the head at +x), its height along y, thin across z; about 0.27 long. */
function fishGeometry() {
  const sh = new THREE.Shape()
  sh.moveTo(0.08, 0)
  sh.bezierCurveTo(0.075, 0.026, 0.02, 0.03, -0.03, 0.02)
  sh.lineTo(-0.058, 0.008)
  sh.lineTo(-0.085, 0.03)
  sh.lineTo(-0.078, 0)
  sh.lineTo(-0.085, -0.03)
  sh.lineTo(-0.058, -0.008)
  sh.lineTo(-0.03, -0.02)
  sh.bezierCurveTo(0.02, -0.03, 0.075, -0.026, 0.08, 0)
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, curveSegments: 10 })
  g.translate(0, 0, -0.005)
  g.scale(1.6, 1.6, 1.3)
  const pos = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const marigold = new THREE.Color('#f4a81c')
  const rosa = new THREE.Color('#f26e9f')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / 1.6
    const c = x < -0.05 || (x > 0.0 && x < 0.018) ? rosa : marigold
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}
const _m = new THREE.Matrix4()
const _inv = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _s = new THREE.Vector3()
const X_AXIS = new THREE.Vector3(1, 0, 0)

export type FocaMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function FocaBody({ mesh, variant, ...props }: BodyProps & { mesh: FocaMesh; variant: FocaVariant }) {
  const foca = useBaked('foca', variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return foca ? <FocaModel {...props} foca={foca} variant={variant} /> : null
}

/** the teeth's ivory */
const IVORY = '#f2ead6'
/** the fish lies on its side on the grass, its middle this high */
const FISH_Y = 0.016

function FocaModel({ cfg, freeze, at, foca, variant, paper, flaps, wire, look, tileLook, anim }: BodyProps & { foca: Foca; variant: FocaVariant }) {
  const eye = useMemo(() => eyeStyle(foca.eyeScale, hex(focaLid(variant)), focaIris(variant)), [foca, variant])
  const rig = useMemo(() => {
    const skin = focaSkin(foca, variant, paper, look, tileLook)
    const pv = foca.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(foca.body, skin.material)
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
    const shells = skin.shells.map((m) => bound(foca.body, m))
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) shells.push(bound(foca.body, wireMaterial), bound(foca.jaw, wireMaterial))
    // the lower jaw (the same paper) and the teeth
    const jaw = bound(foca.jaw, skin.material)
    const teethMaterial = new THREE.MeshStandardMaterial({ color: IVORY, roughness: 0.5, metalness: 0 })
    const teeth = bound(foca.teeth, teethMaterial)
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone; the whiskers on the head
    const flapMeshes = flaps
      ? riggedFlaps([
          ...bones.map((_, i) => ({ flaps: foca.flaps[i]!, look: OUTLINE.look, parent: attach[i]! })),
          { flaps: foca.whiskers, look: WHISKER_LOOK, parent: attach[HEAD_BONE]! },
        ])
      : []
    // the fish (eat clip only), placed in the rig's group
    const fishMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
    const fish = new THREE.Mesh(fishGeometry(), fishMat)
    fish.matrixAutoUpdate = false
    fish.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, jaw, teeth, ...shells, ...flapMeshes, fish)
    // where the mouth is at the bite (the rig posed there once): the fish lies under it, crosswise, on its side
    applyPose(bones, eatPose(FISH.bite, 0, undefined, foca.reach), foca)
    group.updateMatrixWorld(true)
    const headAt = new THREE.Matrix4().copy(attach[HEAD_BONE]!.matrixWorld)
    const grip = new THREE.Vector3(...foca.bite).applyMatrix4(headAt)
    const ground = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)).setPosition(grip.x, FISH_Y, grip.z)
    // held: its place in the head's rest frame at the bite; tossed into the gape head first along the muzzle, upright
    const held = new THREE.Matrix4().copy(headAt).invert().multiply(ground)
    const p0 = new THREE.Vector3()
    const q0 = new THREE.Quaternion()
    held.decompose(p0, q0, new THREE.Vector3())
    const fwd = new THREE.Vector3(...foca.muzzle)
    const up = new THREE.Vector3(...foca.headUp)
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd.clone().negate(), up, fwd.clone().negate().cross(up)))
    applyPose(bones, FROZEN, foca)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      teethMaterial.dispose()
      fish.geometry.dispose()
      fishMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    const catchProps = { ground, p0, q0, q1, grip: new THREE.Vector3(...foca.bite), fwd, up }
    return { group, bones, fish, catchProps, headAttach: attach[HEAD_BONE]!, dispose }
  }, [foca, variant, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      foca.body.dispose()
      foca.jaw.dispose()
      foca.teeth.dispose()
    },
    [foca],
  )

  /** the fish at clip time t, in the rig group's space */
  const placeFish = (t: number, rate: number, visible: boolean) => {
    const c = rig.catchProps
    const f = fishAt(t, rate)
    rig.fish.visible = visible && f.shown
    if (!rig.fish.visible) return
    if (!f.held) {
      rig.fish.matrix.copy(c.ground)
      return
    }
    // tossed: up out of the mouth in an arc, turning head first (with a roll), back into the gape; then slid in
    const k = f.toss
    _p.copy(c.p0).lerp(c.grip, k).addScaledVector(c.up, 0.28 * Math.sin(Math.PI * k))
    _q.copy(c.q0).slerp(c.q1, k)
    _q2.setFromAxisAngle(X_AXIS, 2 * Math.PI * k)
    _q.multiply(_q2)
    _p.addScaledVector(c.fwd, -0.26 * f.slide)
    _s.setScalar(1 - 0.65 * f.slide)
    _m.compose(_p, _q, _s)
    _inv.copy(rig.group.matrixWorld).invert()
    rig.fish.matrix.multiplyMatrices(_inv, rig.headAttach.matrixWorld).multiply(_m)
  }

  // the camera in the seal's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.foca.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.foca.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head's curve: hidden, every frame, against the live camera
  // (its lid with it, on the eye's own test).
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    foca.eyes.forEach((e, i) => {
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

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: FocaAmount = { body: v.body ?? 1, head: v.head ?? 1, jaw: v.jaw ?? 1, flippers: v.flippers ?? 1, tail: v.tail ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the lying pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount, foca)
    applyPose(rig.bones, pose, foca)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    placeFish(time, freeze ? 1 : amount.rate, clip === 'eat' && !(freeze && at === undefined))
    if (shadow.current) {
      const k = 1 + pose.bob * 1.5
      shadow.current.scale.set(k, 1, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.foca.pos} rotation-y={cfg.foca.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs, another
          variant) would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          foca.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[foca.centre[0], 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[4.2, 1.35]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** A soft round shadow on the ground under the fox. */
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

/** The six kept variants (the user's picks: a shape, then the colours it wears): the panel's names. */
const FOCA_VARIANTS: { key: FocaVariant; label: string }[] = [
  { key: 'AA', label: 'Foca común, plateada (AA)' },
  { key: 'AB', label: 'Foca común, blanca y lila (AB)' },
  { key: 'AC', label: 'Foca común, caramelo (AC)' },
  { key: 'BA', label: 'Foquita, plateada (BA)' },
  { key: 'BB', label: 'Foquita, blanca y lila (BB)' },
  { key: 'BC', label: 'Foquita, caramelo (BC)' },
]

export function FocaStage({
  view,
  variant,
  onVariant,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  wire = false,
  knobs,
  clip,
  at,
  panel: showPanel = true,
}: {
  view: FocaView
  /** the kept variant: a shape (A harbor seal · B toy pup), then its colours (A silver · B harp pup · C caramel) */
  variant: FocaVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: FocaVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: FocaMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | bark) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the lying pose */
  at?: number
  /** the animation panel (off for walk strips) */
  panel?: boolean
}) {
  const cfg = VIEWS[view]
  const variants = useMemo<AnimVariants>(
    () => ({ options: FOCA_VARIANTS, value: variant, onChange: (k) => onVariant(k as FocaVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(ANIM, { hidden: freeze || !showPanel, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <FocaBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
