// PROTOTYPE — el oso on a plain stage (?view=side|threequarter|front|withfox,
// ?clip=walk|idle|eat|stand, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera; ";" separates too, for the shoot script), with the animation panel.
// Same paper, lights and eye as the fox and the vaca so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
// The eat clip's berry bush is a small paper prop (leaves and berry clusters, merged per material), shown only for that
// clip, its top cluster brought up to where the mouth bites (worked out on the rig) and stripped by the bites.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, flapMesh } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BITES,
  BONE_PARENT,
  BONES,
  EAT,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  type Oso,
  type OsoAmount,
  type OsoPose,
  REGIONS,
  applyPose,
  blinkAt,
  eatPose,
  idlePose,
  osoInk,
  osoPalette,
  osoPaper,
  standPose,
  walkPose,
} from './oso'
import s from './Oso.module.css'

export type OsoView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the oso stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  oso: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the oso's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the paw soles (the nose pad, nostrils, mouth and ear cups are ink: see osoInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * Small, dark, calm eyes (a cool predator's, not a cartoon's): a dark brown iris filling most of the eyeball, one slim
 * rim in a darker shade of the fur, looking ahead, with an upper lid in the fur's colour tucked up out of sight at rest
 * that comes down to blink. Half the segments, front halves only, merged.
 */
const eyeStyle = (scale: number, fur: string, rim: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.9,
  pupil: 0.5,
  lid: { color: fur, cover: 0.14, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: [rim, '#6a5560'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#3a2215',
  slide: 0.5,
  converge: 0.25,
  detail: 0.5,
  front: true,
})
/** the eyes' rims: a shade darker than the fur */
const RIM = '#14141e'
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a warm pale sage the dark paper reads against */
const SAGE = '#e5ead6'

const VIEWS: Record<OsoView, ViewConfig> = {
  side: { bg: SAGE, cam: [0.12, 0.9, 6.4], target: [0.12, 0.66, 0], fov: 30, oso: AT_ORIGIN, fox: null, headYaw: 0.1 },
  threequarter: { bg: SAGE, cam: [4.3, 2.2, -4.2], target: [0.2, 0.62, 0], fov: 30, oso: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: SAGE, cam: [7.6, 1.15, 0], target: [0, 0.66, 0], fov: 21, oso: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#e9e5d3',
    // near eye level, so their heights compare honestly
    cam: [-0.6, 1.4, -8.4],
    target: [-0.9, 0.75, -0.5],
    fov: 38,
    oso: { pos: [0.4, 0, -0.5], yaw: 0 },
    // beside the oso's hindquarters, at the same depth, both facing the same way
    fox: [-2.35, 0, -0.5],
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
function osoSkin(oso: Oso, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = oso.eyes.map((e) => ({ p: e.p, r: 0.085 * oso.eyeScale }))
    const p = stripPaper(oso.tiles, strips, osoPaper(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(oso.tiles, tiles, osoPaper(), { bare: BARE, ink: osoInk(), shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

// ── the berry bush ──────────────────────────────────────────────────────────
const LEAF_COLORS = ['#3a9a4a', '#2e8a42', '#5cb456', '#8cc84e']
const BERRY_COLORS = ['#5a1a4e', '#7a1f5c', '#b0205a', '#43163e']

/**
 * A small paper berry bush for the eat clip: a few stems from a clump on the ground, paper leaves along them, and
 * berry clusters; the top cluster `top` (world, rest) is the one the bear strips (its own mesh, so it can go). Leaves
 * in one mesh (vertex colours, flat, both faces), the berries in another, few segments.
 */
function berryBush(top: V3) {
  let seed = 11
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const base = new THREE.Vector3(top[0] + 0.1, 0, top[2])
  const tip = new THREE.Vector3(...top)
  const leafPos: number[] = []
  const leafCol: number[] = []
  const c = new THREE.Color()
  const quad = (p: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, len: number, wid: number, col: string) => {
    // a leaf: a pointed diamond, bent a little
    const a = p
    const m1 = p.clone().addScaledVector(dir, len * 0.45).addScaledVector(side, wid)
    const m2 = p.clone().addScaledVector(dir, len * 0.45).addScaledVector(side, -wid)
    const b = p.clone().addScaledVector(dir, len)
    c.set(col).multiplyScalar(0.9 + rand() * 0.18)
    for (const v of [a, m1, b, a, b, m2]) {
      leafPos.push(v.x, v.y, v.z)
      leafCol.push(c.r, c.g, c.b)
    }
  }
  // the stems: a main one up to the stripped cluster, and four more around it, shorter
  const stems: { from: THREE.Vector3; to: THREE.Vector3 }[] = [{ from: base, to: tip }]
  for (let i = 0; i < 4; i++) {
    const th = (i / 4) * Math.PI * 2 + 0.4
    const h = tip.y * (0.55 + rand() * 0.25)
    stems.push({ from: base.clone().add(new THREE.Vector3(Math.cos(th) * 0.04, 0, Math.sin(th) * 0.04)), to: new THREE.Vector3(base.x + Math.cos(th) * 0.2, h, base.z + Math.sin(th) * 0.22) })
  }
  const stemGeos: THREE.BufferGeometry[] = []
  const berries: THREE.BufferGeometry[] = []
  const eaten: THREE.BufferGeometry[] = []
  const cluster = (at: THREE.Vector3, n: number, into: THREE.BufferGeometry[]) => {
    for (let i = 0; i < n; i++) {
      const r = 0.018 + rand() * 0.008
      const g = new THREE.IcosahedronGeometry(r, 0)
      g.translate(at.x + (rand() - 0.5) * 0.08, at.y + (rand() - 0.5) * 0.07, at.z + (rand() - 0.5) * 0.08)
      const col = new THREE.Color(BERRY_COLORS[i % BERRY_COLORS.length]!)
      const cols = new Float32Array(g.attributes.position!.count * 3)
      for (let k = 0; k < cols.length; k += 3) cols.set([col.r, col.g, col.b], k)
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
      into.push(g)
    }
  }
  stems.forEach(({ from, to }, si) => {
    const dir = to.clone().sub(from)
    const len = dir.length()
    const g = new THREE.CylinderGeometry(0.008, 0.012, len, 5, 1, true)
    g.translate(0, len / 2, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()))
    g.translate(from.x, from.y, from.z)
    const cols = new Float32Array(g.attributes.position!.count * 3)
    const sc = new THREE.Color('#5a4128')
    for (let k = 0; k < cols.length; k += 3) cols.set([sc.r, sc.g, sc.b], k)
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    g.deleteAttribute('uv')
    stemGeos.push(g.toNonIndexed())
    // leaves along it, alternating sides, pointing up and out
    const nLeaves = si === 0 ? 7 : 5
    for (let i = 0; i < nLeaves; i++) {
      const k = 0.25 + (0.7 * i) / nLeaves
      const at = from.clone().lerp(to, k)
      const th = i * 2.4 + si
      const out = new THREE.Vector3(Math.cos(th), 0.55, Math.sin(th)).normalize()
      const side = new THREE.Vector3(-Math.sin(th), 0, Math.cos(th))
      quad(at, out, side, 0.11 + rand() * 0.04, 0.035, LEAF_COLORS[(i + si) % LEAF_COLORS.length]!)
    }
    if (si > 0) cluster(to, 6, berries)
  })
  cluster(tip, 9, eaten)
  const leafGeo = new THREE.BufferGeometry()
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(leafPos, 3))
  leafGeo.setAttribute('color', new THREE.Float32BufferAttribute(leafCol, 3))
  const leaves = mergeGeometries([leafGeo, ...stemGeos.map((g) => (g.deleteAttribute('normal'), g))])
  leaves.computeVertexNormals()
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, flatShading: true })
  const berryMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true })
  const strip = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => (g.deleteAttribute('uv'), g)))
  const group = new THREE.Group()
  const top_ = new THREE.Mesh(strip(eaten), berryMat)
  group.add(new THREE.Mesh(leaves, leafMat), new THREE.Mesh(strip(berries), berryMat), top_)
  const dispose = () => {
    group.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    leafMat.dispose()
    berryMat.dispose()
  }
  return { group, top: top_, dispose }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / standPose). */
const OSO_ANIM: AnimSpec = {
  pinata: 'oso',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle (sniff)' },
    { key: 'eat', label: 'Eat berries' },
    { key: 'stand', label: 'Stand up' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'roll', label: 'Shoulder roll', value: 1, only: ['walk'] },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'stand'] },
  ],
}

const CLIPS: Record<string, (t: number, headYaw?: number, a?: OsoAmount) => OsoPose> = { walk: walkPose, idle: idlePose, eat: eatPose, stand: standPose }

export type OsoMesh = 'simple' | 'full'

function OsoBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: OsoMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const oso = useBaked('oso', OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return oso ? <OsoModel {...props} oso={oso} /> : null
}

function OsoModel({
  cfg,
  freeze,
  at,
  oso,
  paper,
  flaps,
  wire,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  oso: Oso
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eye = useMemo(() => eyeStyle(oso.eyeScale, hex(osoPalette().body), RIM), [oso])
  const rig = useMemo(() => {
    const skin = osoSkin(oso, paper, look, tileLook)
    const pv = oso.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(oso.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(oso.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(oso.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    const flapMeshes: THREE.InstancedMesh[] = []
    if (flaps)
      bones.forEach((_, i) => {
        const list = oso.flaps[i]!
        if (!list.length) return
        const m = flapMesh(list, OUTLINE.look)
        attach[i]!.add(m)
        flapMeshes.push(m)
      })
    const group = new THREE.Group()
    group.add(body, ...shells)
    // where the front of the mouth is at the second bite (the rig posed there once): the bush's top cluster goes there
    applyPose(bones, eatPose(BITES[1]!), oso)
    group.updateMatrixWorld(true)
    const hp = pv[HEAD_BONE]!
    const bite = new THREE.Vector3(oso.bite[0] - hp[0], oso.bite[1] - hp[1], oso.bite[2] - hp[2]).applyMatrix4(bones[HEAD_BONE]!.matrixWorld)
    applyPose(bones, FROZEN, oso)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, bite: [bite.x + 0.03, bite.y - 0.01, bite.z] as V3, dispose }
  }, [oso, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => oso.body.dispose(), [oso])

  // the camera in the oso's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.oso.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.oso.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    oso.eyes.forEach((e, i) => {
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

  const bush = useMemo(() => berryBush(rig.bite), [rig])
  useEffect(() => () => bush.dispose(), [bush])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: OsoAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, roll: v.roll ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, oso)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the bush only grows for the eat clip; its top cluster goes with the last bite and comes back for the next feed
    const eating = clip === 'eat' && !(freeze && at === undefined)
    bush.group.visible = eating
    if (eating) {
      const u = (time * (freeze ? 1 : amount.rate)) % EAT
      bush.top.visible = u < BITES[BITES.length - 1]! + 0.3
    }
    if (shadow.current) {
      const k = 1 + pose.bob * 2 - pose.rear * 0.15
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.oso.pos} rotation-y={cfg.oso.yaw}>
      <primitive object={rig.group} />
      <primitive object={bush.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          oso.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.1, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.0, 1.3]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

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

export function OsoStage({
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
  view: OsoView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: OsoMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | stand) */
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
  const { controls: anim, panel } = useAnimControls(OSO_ANIM, { hidden: freeze, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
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
        <OsoBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
