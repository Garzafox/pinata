// PROTOTYPE — el xolo on a plain stage (?view=side|threequarter|front|withfox,
// ?clip=walk|idle|eat|bow, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera; ";" separates too, for the shoot script), with the animation panel.
// Same paper, lights and eye as the fox and the oso so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
// The eat clip's clay cazuela is a small prop (a lathed bowl and a heap of paper food, merged per material), shown only
// for that clip, placed under where the mouth bites (worked out on the rig).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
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
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  REGIONS,
  type Xolo,
  type XoloAmount,
  type XoloPose,
  applyPose,
  blinkAt,
  bowPose,
  eatPose,
  idlePose,
  walkPose,
  xoloInk,
  xoloPalette,
  xoloPaper,
} from './xolo'
import s from './Xolo.module.css'

export type XoloView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the xolo stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  xolo: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the xolo's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the nails (the nose pad, nostrils, mouth and ear cups are ink: see xoloInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * A big cartoon eye with an amber-brown iris and a slim single rim a shade darker than the skin, looking ahead with a
 * small slide; an upper lid in the skin's colour tucked up out of sight at rest that comes down to blink. Half the
 * segments, front halves only, merged.
 */
const eyeStyle = (scale: number, skin: string, rim: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.8,
  pupil: 0.46,
  lid: { color: skin, cover: 0.14, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: [rim, '#6a5560'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#a4621c',
  slide: 0.5,
  converge: 0.25,
  detail: 0.5,
  front: true,
})
/** the eyes' rims: a shade darker than the skin */
const RIM = '#101014'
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
/** the crown tuft's and the crest's hair: thin strips curling at the tips; the ruff: broad cupped petals */
const HAIR_LOOK: FlapLook = { width: 0.017, length: 0.062, curl: 0.55, silhouette: null }
const PETAL_LOOK: FlapLook = { width: 0.046, length: 0.07, curl: 0.45, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a warm papel-amate cream the charcoal reads against */
const BG = '#efe5d0'

const VIEWS: Record<XoloView, ViewConfig> = {
  side: { bg: BG, cam: [0.05, 1.1, 7.9], target: [0.05, 1.04, 0], fov: 30, xolo: AT_ORIGIN, fox: null, headYaw: 0.1 },
  threequarter: { bg: BG, cam: [5.0, 2.6, -4.9], target: [0.1, 0.98, 0], fov: 30, xolo: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: BG, cam: [8.6, 1.35, 0], target: [0, 1.08, 0], fov: 21, xolo: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#e9e5d3',
    // near eye level, so their heights compare honestly
    cam: [-0.8, 1.5, -9.2],
    target: [-1.0, 0.85, -0.5],
    fov: 38,
    xolo: { pos: [0.6, 0, -0.5], yaw: 0 },
    // behind the xolo's hindquarters, at the same depth, both facing the same way
    fox: [-2.45, 0, -0.5],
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
function xoloSkin(xolo: Xolo, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = xolo.eyes.map((e) => ({ p: e.p, r: 0.085 * xolo.eyeScale }))
    const p = stripPaper(xolo.tiles, strips, xoloPaper(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(xolo.tiles, tiles, xoloPaper(), { bare: BARE, ink: xoloInk(), shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

// ── the cazuela ─────────────────────────────────────────────────────────────
const CLAY = '#b4552c'
const CLAY_RIM = '#7c3418'
const FOOD_COLORS = ['#f4c430', '#e8731a', '#6aa84f', '#d9453b', '#f7e3a1', '#8a5a2b']

/**
 * A small clay cazuela for the eat clip: a lathed bowl (outside and in, with a darker rolled rim and a painted band)
 * and a heap of paper food (small flat-shaded chunks in a few colours, merged) whose top reaches `top` (world, rest):
 * where the front of the mouth bites. Two meshes, few segments.
 */
function cazuela(top: V3) {
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const R = 0.24
  const H = 0.11
  // the profile: foot, belly, rim, then back down the inside
  const prof = [
    [0.0, 0.0],
    [0.12, 0.0],
    [0.17, 0.02],
    [0.2, 0.06],
    [0.205, 0.095],
    [0.215, H],
    [0.2, H + 0.008],
    [0.19, H - 0.01],
    [0.16, 0.04],
    [0.1, 0.022],
    [0.0, 0.02],
  ].map(([x, y]) => new THREE.Vector2(x! * (R / 0.2), y!))
  const bowl = new THREE.LatheGeometry(prof, 20)
  // colour by height: a dark rolled rim, a painted marigold band round the belly
  const pos = bowl.attributes.position!
  const cols = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const r = Math.hypot(pos.getX(i), pos.getZ(i))
    c.set(y > H - 0.012 && r > 0.185 ? CLAY_RIM : y > 0.055 && y < 0.075 && r > 0.195 ? '#f0a51e' : CLAY)
    cols.set([c.r, c.g, c.b], i * 3)
  }
  bowl.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  bowl.deleteAttribute('uv')
  // the food: a mounded heap of chunks, from the bowl's floor up to the bite point
  const heapTop = Math.max(H + 0.02, top[1] - 0.01)
  const chunks: THREE.BufferGeometry[] = []
  for (let i = 0; i < 90; i++) {
    // spread evenly over a low dome filling the bowl, peaking under the bite point
    const rr = R * 0.82 * Math.sqrt(rand())
    const k = rr / (R * 0.82)
    const h = 0.03 + (heapTop - 0.03) * (1 - k * k) * (0.75 + 0.25 * rand())
    const th = rand() * Math.PI * 2
    const g = new THREE.IcosahedronGeometry(0.024 + rand() * 0.014, 0)
    g.rotateX(rand() * 3)
    g.rotateY(rand() * 3)
    g.translate(Math.cos(th) * rr, h, Math.sin(th) * rr)
    const col = new THREE.Color(FOOD_COLORS[i % FOOD_COLORS.length]!)
    const cc = new Float32Array(g.attributes.position!.count * 3)
    for (let k = 0; k < cc.length; k += 3) cc.set([col.r, col.g, col.b], k)
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3))
    g.deleteAttribute('uv')
    chunks.push(g)
  }
  const food = mergeGeometries(chunks)
  const clayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, flatShading: true })
  const foodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
  const group = new THREE.Group()
  group.position.set(top[0] + 0.03, 0, top[2])
  group.add(new THREE.Mesh(bowl, clayMat), new THREE.Mesh(food, foodMat))
  const dispose = () => {
    bowl.dispose()
    food.dispose()
    clayMat.dispose()
    foodMat.dispose()
  }
  return { group, dispose }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / bowPose). */
const XOLO_ANIM: AnimSpec = {
  pinata: 'xolo',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle (listen)' },
    { key: 'eat', label: 'Eat (cazuela)' },
    { key: 'bow', label: 'Play bow' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'bow'] },
  ],
}

const CLIPS: Record<string, (t: number, headYaw?: number, a?: XoloAmount) => XoloPose> = { walk: walkPose, idle: idlePose, eat: eatPose, bow: bowPose }

export type XoloMesh = 'simple' | 'full'

function XoloBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: XoloMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const xolo = useBaked('xolo', OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return xolo ? <XoloModel {...props} xolo={xolo} /> : null
}

function XoloModel({
  cfg,
  freeze,
  at,
  xolo,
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
  xolo: Xolo
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eye = useMemo(() => eyeStyle(xolo.eyeScale, hex(xoloPalette().skin), RIM), [xolo])
  const rig = useMemo(() => {
    const skin = xoloSkin(xolo, paper, look, tileLook)
    const pv = xolo.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(xolo.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(xolo.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(xolo.body, wireMaterial)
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
    // every bone's flaps and cards in one mesh per look, each riding its bone
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [xolo.flaps[i]!, OUTLINE.look],
                [xolo.hair[i]!, HAIR_LOOK],
                [xolo.petals[i]!, PETAL_LOOK],
              ] as const
            ).map(([list, look]) => ({ flaps: list, look, parent: attach[i]! })),
          ),
        )
      : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // where the front of the mouth is at the second bite (the rig posed there once): the cazuela's food goes there
    applyPose(bones, eatPose(BITES[1]!), xolo)
    group.updateMatrixWorld(true)
    const hp = pv[HEAD_BONE]!
    const bite = new THREE.Vector3(xolo.bite[0] - hp[0], xolo.bite[1] - hp[1], xolo.bite[2] - hp[2]).applyMatrix4(bones[HEAD_BONE]!.matrixWorld)
    applyPose(bones, FROZEN, xolo)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, bite: [bite.x, bite.y, bite.z] as V3, dispose }
  }, [xolo, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => xolo.body.dispose(), [xolo])

  // the camera in the xolo's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.xolo.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.xolo.yaw),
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
    xolo.eyes.forEach((e, i) => {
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

  const bowl = useMemo(() => cazuela(rig.bite), [rig])
  useEffect(() => () => bowl.dispose(), [bowl])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: XoloAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, xolo)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the cazuela only shows for the eat clip
    bowl.group.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      const k = 1 + pose.bob * 2 + pose.rear * 0.1
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.xolo.pos} rotation-y={cfg.xolo.yaw}>
      <primitive object={rig.group} />
      <primitive object={bowl.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          xolo.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.0, 1.0]} />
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

export function XoloStage({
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
  view: XoloView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: XoloMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | bow) */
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
  const { controls: anim, panel } = useAnimControls(XOLO_ANIM, { hidden: freeze, clip })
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
        <XoloBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
