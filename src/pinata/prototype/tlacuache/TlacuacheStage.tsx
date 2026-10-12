// PROTOTYPE — el tlacuache (the real Virginia opossum in its real colours) on a plain stage
// (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|muerto, ?freeze=1, ?at=<s>: with freeze, the clip held at
// that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel. Same paper, lights and eye as
// the fox and the rata so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default) | full.
// The teeth are small cones in rows seated behind the lips (the upper row on the head, the lower on the jaw), the tongue
// a pink lobe on the jaw that slides out over the lower lip when it plays dead, the whiskers thin paper cards fanned from
// the snout, and the eat clip's paper fruit lies on the ground where the mouth comes down to it, shrinking at each bite.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, type Rgb, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EAT_BITE,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  REGIONS,
  TLACUACHE_PAPER,
  type TlacuacheAmount,
  type TlacuacheGait,
  type TlacuachePinata,
  type TlacuachePose,
  type Tooth,
  applyPose,
  blinkAt,
  eatPose,
  fruitLeft,
  idlePose,
  muertoPose,
  standing,
  walkPose,
} from './tlacuache'
import s from './Tlacuache.module.css'

export type TlacuacheView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where it stands (world) and its heading (rad about y; 0 = nose toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward its left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the soles (the nose pad, nostrils and mouth are ink) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`
const shade = (c: readonly number[], k: number) => hex(c.map((v) => v * k))

/**
 * Small dark eyes (a near-black iris filling them, a glint) with one slim rim in the smudge's darker colour, set flush
 * in their sockets; an upper lid in the smudge's colour tucked up out of sight at rest that comes down to blink.
 */
const eyeStyle = (scale: number, lid: Rgb, smudge: Rgb): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.95,
  pupil: 0.64,
  lid: { color: hex(lid), cover: 0.12, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: [shade(smudge, 0.35), shade(smudge, 0.6)],
  rimTube: 0.003,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#120a0c',
  slide: 0.3,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (few kept: the guard hairs on the back and the
 * cheeks). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.32,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.028, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = -0.05

/** a warm pale sand the greys, whites and cinnamons read against */
const SAND = '#e9e2d0'

/** the body's extent (tail tip … nose, the head top: from the build), for framing the views */
const FRAME = { minX: -1.78, maxX: 0.95, top: 0.71 }

function views(): Record<TlacuacheView, ViewConfig> {
  const f = FRAME
  const len = f.maxX - f.minX
  const cx = (f.minX + f.maxX) / 2
  // far enough that the whole body and tail fill ~85% of the 4:3 frame's width
  const d = Math.max(1.6, len * 1.6)
  const at = { pos: [0, 0, 0] as V3, yaw: 0 }
  return {
    side: { bg: SAND, cam: [cx, f.top * 0.6 + 0.08, d], target: [cx, f.top * 0.5, 0], fov: 30, at, fox: null, headYaw: 0 },
    threequarter: {
      bg: SAND,
      cam: [cx + d * 0.62, f.top * 0.6 + d * 0.32, d * 0.72],
      target: [cx + 0.05, f.top * 0.42, 0],
      fov: 30,
      at,
      fox: null,
      headYaw: 0.2,
    },
    front: { bg: '#e4eef2', cam: [f.maxX + 2.6, f.top * 0.7 + 0.12, 0], target: [f.maxX - 0.3, f.top * 0.5, 0], fov: 22, at, fox: null, headYaw: 0 },
    withfox: {
      bg: '#8ec9f0',
      // near the fox's eye level, so their heights compare honestly
      cam: [-0.7, 0.9, 7.6],
      target: [-0.7, 0.6, 0],
      fov: 34,
      // ahead of the fox (its nose at x = 2, inside the frame; the long tail reaching back under the fox's nose), both
      // at the same depth, facing the same way
      at: { pos: [2 - f.maxX, 0, 0.3], yaw: 0 },
      fox: [-1.7, 0, 0.3],
      headYaw: 0.2,
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / muertoPose). */
const ANIM: AnimSpec = {
  pinata: 'tlacuache',
  clips: [
    { key: 'walk', label: 'Amble' },
    { key: 'idle', label: 'Idle (sniff, tail curl)' },
    { key: 'eat', label: 'Eat a tuna' },
    { key: 'muerto', label: 'Play dead' },
  ],
  duration: EAT,
  channels: [
    { key: 'legs', label: 'Legs & feet', value: 1 },
    { key: 'body', label: 'Body', value: 1 },
    { key: 'head', label: 'Head & jaw', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'arms', label: 'Fore paws', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS: Record<string, (t: number, headYaw: number, a: TlacuacheAmount, g: TlacuacheGait) => TlacuachePose> = { walk: walkPose, idle: idlePose, eat: eatPose, muerto: muertoPose }
const FULL: TlacuacheAmount = { legs: 1, body: 1, head: 1, ears: 1, arms: 1, tail: 1, rate: 1 }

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
function skinOf(m: TlacuachePinata, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * m.eyeScale }))
    const p = stripPaper(m.tiles, strips, TLACUACHE_PAPER(m.colors), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(m.tiles, tiles, TLACUACHE_PAPER(m.colors), { bare: BARE, ink: m.ink, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** A row of teeth as one mesh: each a small cone from its root toward its tip. */
function teethMesh(teeth: Tooth[], material: THREE.Material) {
  const pos: number[] = []
  const nrm: number[] = []
  const idx: number[] = []
  const cone = new THREE.ConeGeometry(1, 1, 6, 1, true)
  // the cone's tip at +y: move its base to the origin
  cone.translate(0, 0.5, 0)
  const up = new THREE.Vector3(0, 1, 0)
  const q = new THREE.Quaternion()
  const m = new THREE.Matrix4()
  const v = new THREE.Vector3()
  const n3 = new THREE.Matrix3()
  for (const t of teeth) {
    q.setFromUnitVectors(up, v.set(...t.d).normalize())
    m.compose(new THREE.Vector3(...t.p), q, new THREE.Vector3(t.r, t.len, t.r))
    n3.getNormalMatrix(m)
    const base = pos.length / 3
    const cp = cone.attributes.position as THREE.BufferAttribute
    const cn = cone.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < cp.count; i++) {
      v.fromBufferAttribute(cp, i).applyMatrix4(m)
      pos.push(v.x, v.y, v.z)
      v.fromBufferAttribute(cn, i).applyMatrix3(n3).normalize()
      nrm.push(v.x, v.y, v.z)
    }
    for (const i of cone.index!.array) idx.push(base + i)
  }
  cone.dispose()
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geo.setIndex(idx)
  return new THREE.Mesh(geo, material)
}

/** The tongue: a flat pink lobe under a group placed at its root on the jaw (the page slides and scales it out). */
function tongueGroup(t: TlacuachePinata['tongue']) {
  const geo = new THREE.SphereGeometry(1, 10, 6)
  const mat = new THREE.MeshStandardMaterial({ color: '#e8788c', roughness: 0.7 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.scale.set(...t.size)
  // its root at the group's origin, lying forward
  mesh.position.x = t.size[0]
  const g = new THREE.Group()
  const fwd = new THREE.Vector3(...t.fwd).normalize()
  const up = new THREE.Vector3(...t.up).normalize()
  const side = new THREE.Vector3().crossVectors(fwd, up).normalize()
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up, side))
  g.position.set(...t.p)
  g.add(mesh)
  g.visible = false
  // how far it slides out: its tip a little past the lower lip
  return { group: g, base: new THREE.Vector3(...t.p), fwd, up, reach: t.size[0] * 1.5, dispose: () => (geo.dispose(), mat.dispose()) }
}

/**
 * The whiskers: per side one mesh of thin tapering paper cards (each two crossed strips, so it reads from the side and
 * from above), under a group pivoting at the whisker pad so the page can twitch them.
 */
function whiskerSides(m: TlacuachePinata) {
  const mat = new THREE.MeshStandardMaterial({ color: hex(m.whiskerColor), roughness: 1, side: THREE.DoubleSide })
  const groups = [1, -1].map((sd) => {
    const list = m.whiskers.filter((w) => Math.sign(w.p[2]) === sd)
    const c = list.reduce((a, w) => a.add(new THREE.Vector3(...w.p)), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, list.length))
    const pos: number[] = []
    const nrm: number[] = []
    list.forEach((w, i) => {
      const len = m.whiskerLen * (1 - 0.12 * Math.abs(i - 1))
      const p = new THREE.Vector3(...w.p).sub(c)
      const d = new THREE.Vector3(...w.d).normalize()
      const tip = p.clone().addScaledVector(d, len)
      const sides = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((ax) => ax.addScaledVector(d, -ax.dot(d)).normalize())
      for (const sv of sides) {
        const n = new THREE.Vector3().crossVectors(d, sv).normalize()
        const w0 = 0.0022
        const w1 = 0.0006
        const a = p.clone().addScaledVector(sv, w0)
        const b = p.clone().addScaledVector(sv, -w0)
        const ta = tip.clone().addScaledVector(sv, w1)
        const tb = tip.clone().addScaledVector(sv, -w1)
        for (const v of [a, b, ta, ta, b, tb]) {
          pos.push(v.x, v.y, v.z)
          nrm.push(n.x, n.y, n.z)
        }
      }
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
    const g = new THREE.Group()
    g.position.copy(c)
    g.add(new THREE.Mesh(geo, mat))
    return { group: g, geo, side: sd }
  })
  return {
    groups,
    dispose: () => {
      for (const g of groups) g.geo.dispose()
      mat.dispose()
    },
  }
}

/** The eat clip's paper fruit: a tuna (the prickly pear's fruit), a faceted magenta egg with a dimpled crown and a
 * few pale spine dots. */
function paperTuna(size: number) {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshStandardMaterial({ color: '#c8305e', roughness: 0.9, flatShading: true }))
  body.scale.set(1.25, 0.95, 0.95)
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.38, size * 0.3, size * 0.16, 7), new THREE.MeshStandardMaterial({ color: '#7a1c3c', roughness: 0.9, flatShading: true }))
  crown.rotation.z = Math.PI / 2
  crown.position.x = size * 1.2
  const dotMat = new THREE.MeshStandardMaterial({ color: '#f4d8a0', roughness: 0.9 })
  const dotGeo = new THREE.SphereGeometry(size * 0.09, 4, 3)
  const dots = [
    [0.2, 0.85, 0.3],
    [-0.5, 0.7, -0.4],
    [0.6, 0.5, 0.6],
    [-0.1, 0.4, 0.85],
    [-0.7, 0.3, 0.55],
  ].map(([x, y, z]) => {
    const d = new THREE.Mesh(dotGeo, dotMat)
    d.position.set(x! * size * 1.2, y! * size * 0.95, z! * size * 0.95)
    return d
  })
  g.add(body, crown, ...dots)
  const dispose = () => {
    body.geometry.dispose()
    ;(body.material as THREE.Material).dispose()
    crown.geometry.dispose()
    ;(crown.material as THREE.Material).dispose()
    dotGeo.dispose()
    dotMat.dispose()
  }
  return { group: g, dispose }
}

export type TlacuacheMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function TlacuacheBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  mesh: TlacuacheMesh
}) {
  const model = useBaked('tlacuache', OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return model ? <TlacuacheModel {...props} model={model} /> : null
}

function TlacuacheModel({
  cfg,
  freeze,
  at,
  model,
  paper,
  flaps,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  model: TlacuachePinata
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eye = useMemo(() => eyeStyle(model.eyeScale, model.lidColor, model.rimColor), [model])
  const rig = useMemo(() => {
    const skin = skinOf(model, paper, look, tileLook)
    const pv = model.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(model.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(model.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: model.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the teeth: ivory, the upper row on the head, the lower on the jaw
    const toothMat = new THREE.MeshStandardMaterial({ color: '#f6efdc', roughness: 0.5 })
    const upper = teethMesh(model.teethUp, toothMat)
    const lower = teethMesh(model.teethLow, toothMat)
    attach[HEAD_BONE]!.add(upper)
    attach[JAW_BONE]!.add(lower)
    const tongue = tongueGroup(model.tongue)
    attach[JAW_BONE]!.add(tongue.group)
    const whiskers = whiskerSides(model)
    for (const w of whiskers.groups) attach[HEAD_BONE]!.add(w.group)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // the fruit lies on the ground where the mouth comes down to it at the first bite, sized so its top meets the bite
    applyPose(bones, eatPose(EAT_BITE, 0, FULL, model.gait), model)
    group.updateMatrixWorld(true)
    const bite = new THREE.Vector3(...model.bite).applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    group.worldToLocal(bite)
    const fruitR = Math.min(0.075, Math.max(0.035, bite.y * 0.55))
    const fruit = paperTuna(fruitR)
    group.add(fruit.group)
    fruit.group.position.set(bite.x + fruitR * 0.45, fruitR * 0.92, bite.z)
    applyPose(bones, standing(model.gait), model)
    group.updateMatrixWorld(true)
    const dispose = () => {
      skin.dispose()
      upper.geometry.dispose()
      lower.geometry.dispose()
      toothMat.dispose()
      tongue.dispose()
      whiskers.dispose()
      fruit.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, attach, headAttach: attach[HEAD_BONE]!, whiskers: whiskers.groups, tongue, fruit: fruit.group, dispose }
  }, [model, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => model.body.dispose(), [model])

  // the camera in the model's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.at.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    model.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = tmp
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
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount: TlacuacheAmount = { legs: v.legs ?? 1, body: v.body ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, arms: v.arms ?? 1, tail: v.tail ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? { ...standing(model.gait), headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? FULL : amount, model.gait)
    applyPose(rig.bones, pose, model)
    for (const w of rig.whiskers) w.group.rotation.y = w.side * pose.whisk
    // the tongue: slid out over the lower lip and drooping a little as it comes out
    const tg = rig.tongue
    tg.group.visible = pose.tongue > 0.01
    if (tg.group.visible) {
      tg.group.position.copy(tg.base).addScaledVector(tg.fwd, tg.reach * pose.tongue).addScaledVector(tg.up, -0.15 * tg.reach * pose.tongue)
    }
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip but playing dead (the eyes stay open, glazed); the frozen standing pose keeps them open
    updateLids(still ? 0 : clip === 'muerto' ? 0.35 * Math.min(1, pose.tongue * 2) : blinkAt(time))
    rig.fruit.visible = clip === 'eat' && !still
    if (rig.fruit.visible) rig.fruit.scale.setScalar(0.35 + 0.65 * fruitLeft(time, freeze ? undefined : amount))
    if (shadow.current) shadow.current.position.x = pose.x
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const len = model.size.length

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload)
          would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          model.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[(model.size.minX + model.size.maxX) / 2 + 0.15, 0.002, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[len * 0.75, 0.6]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#3a2c24" />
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
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25, look: { ...OUTLINE.look, width: 0.03, length: 0.034 } }

export function TlacuacheStage({
  view,
  freeze,
  paper,
  flaps,
  knobs,
  clip,
  mesh = 'simple',
  at,
  cam,
  target,
}: {
  view: TlacuacheView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: TlacuacheMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | muerto) */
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
    const base = views()[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(ANIM, { hidden: freeze, clip })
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
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.02, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <TlacuacheBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} mesh={mesh} />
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
