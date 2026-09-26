// PROTOTYPE — el tecolote on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|hoot|fly,
// ?disc=cream|marigold|cinnamon|pink, ?scheme=cobalto|rosa|naranja|cacao (the colours, see LOOKS), ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z:
// any camera), with the animation panel.
// Same paper, lights and eye as the fox and the gallo so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, flapMesh } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { bakers } from '../paper/bakers'
import { grassTuft } from '../paper/grass'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BODY_BONE,
  BONE_PARENT,
  BONES,
  DISCS,
  type Disc,
  type Look,
  EYE_GROW,
  FOOD,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  type Tecolote,
  type TecolotePose,
  WRIST,
  type WingRig,
  applyPose,
  eatPose,
  flyPose,
  hootPose,
  idlePose,
  tecolotePaper,
  walkPose,
  wingRig,
} from './tecolote'
import s from './Tecolote.module.css'

export type TecoloteView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the owl stands (world) and its heading (rad about y; 0 = face toward +x) */
  owl: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the beak and talons (the beak's horn, its gape and the mouth are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/**
 * An owl's eye: big and forward-facing in the disc, a yellow iris filling most of it with a big dark pupil, no white
 * round it (the eyeball a darker amber), one slim plum rim, a level upper lid just over the iris's top.
 */
const EYE: EyeStyle = {
  scale: 0.84,
  mound: false,
  iris: 0.8,
  ball: '#c46f0c',
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#3a1030', '#f4c4b8'],
  rimTube: 0.0036,
  rimRadius: 0.0595,
  innerTube: 0,
  irisColor: '#ffcd1c',
  pupil: 0.5,
  pupilLift: 0.014,
  glint: [0.3, 0.3],
  slide: 0.5,
  converge: 0.1,
  // (the lid in the disc's colour, a touch deeper than its paper so it matches the lit tiles: see DISCS)
  lid: { color: DISCS.cream.lid, cover: 0.08, line: { color: '#3a1030', width: 0.05 }, depth: 0.86 },
}

/** Square, tile-sized paper flaps at the silhouette only (see FLAP_KEEP in ./tecolote.ts for how few are kept). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.34,
  liftJitter: 0.07,
  spinJitter: 0.14,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.036, curl: 0.14, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: the eyes look forward out of the flat
 * face, so from the side the far one is behind the disc's rim */
const EYE_HIDE = -0.15

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<TecoloteView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [-0.02, 0.56, 3.25], target: [-0.02, 0.49, 0], fov: 30, owl: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: '#ffffff', cam: [2.12, 1.2, -2.34], target: [0, 0.49, 0], fov: 30, owl: AT_ORIGIN, fox: null, headYaw: -0.1 },
  front: { bg: '#ffffff', cam: [3.2, 0.8, 0], target: [0, 0.5, 0], fov: 30, owl: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.1, 2.1, -4.5],
    target: [-0.6, 0.62, -0.95],
    fov: 39,
    // side by side with the fox, at the same depth from the camera, clear of its snout
    owl: { pos: [-0.12, 0, -0.54], yaw: 0 },
    fox: [-1.2, 0, -1.35],
    headYaw: -0.25,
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

/**
 * A paper grasshopper for the eat clip, perched on the top of a grass tuft at (x, y): a green body and head, big hind
 * legs folded up beside it, thin antennae; plain paper colour, flat shaded.
 */
function paperGrasshopper(x: number, y: number) {
  const group = new THREE.Group()
  const green = new THREE.MeshStandardMaterial({ color: '#7cc242', roughness: 1, flatShading: true })
  const dark = new THREE.MeshStandardMaterial({ color: '#3f8a2c', roughness: 1, flatShading: true })
  const ink = new THREE.MeshStandardMaterial({ color: '#1c1414', roughness: 0.6 })
  const geos: THREE.BufferGeometry[] = []
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p: V3, sc: V3 = [1, 1, 1]) => {
    geos.push(geo)
    const mesh = new THREE.Mesh(geo, m)
    mesh.position.set(...p)
    mesh.scale.set(...sc)
    group.add(mesh)
    return mesh
  }
  // along z (across the owl's path), head toward +z
  add(new THREE.IcosahedronGeometry(0.02, 1), green, [0, 0.016, 0], [0.8, 0.85, 2.4])
  add(new THREE.IcosahedronGeometry(0.014, 1), green, [0, 0.022, 0.05], [1, 1.1, 1.1])
  for (const side of [1, -1]) {
    add(new THREE.SphereGeometry(0.004, 8, 6), ink, [side * 0.01, 0.027, 0.058])
    // the big hind leg: a thigh up and back, the shank down to the grass
    const thigh = new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.012, 0.014, 0.0), new THREE.Vector3(side * 0.02, 0.04, -0.03), new THREE.Vector3(side * 0.02, 0.006, -0.045)])
    add(new THREE.TubeGeometry(thigh, 8, 0.0045, 5), dark, [0, 0, 0])
    const feeler = new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.005, 0.03, 0.06), new THREE.Vector3(side * 0.02, 0.06, 0.09), new THREE.Vector3(side * 0.035, 0.07, 0.12)])
    add(new THREE.TubeGeometry(feeler, 8, 0.0012, 4), dark, [0, 0, 0])
  }
  group.position.set(x, y, 0)
  return {
    mesh: group,
    dispose: () => {
      for (const g of geos) g.dispose()
      for (const m of [green, dark, ink]) m.dispose()
    },
  }
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper. */
function tecoloteSkin(owl: Tecolote, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number, disc: Disc, scheme: Look) {
  const colors = tecolotePaper(disc, scheme)
  if (paper === 'strips') {
    const keepOff = owl.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(owl.tiles, strips, colors, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: () => p.dispose() }
  }
  const { material, texture } = tileMaterial(owl.tiles, tiles, colors, { bare: BARE, ink: MOUTH_INK, bias: true, shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The wings' paper: always the tile mosaic (they are rigid pieces of their own, see Wings in ./tecolote.ts). */
function wingSkin(owl: Tecolote, tiles: TileLook, disc: Disc, scheme: Look) {
  const { material, texture } = tileMaterial(owl.wings.tiles, tiles, tecolotePaper(disc, scheme))
  return { material: material as THREE.Material, dispose: () => (material.dispose(), texture.dispose()) }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / hootPose). */
const TECOLOTE_ANIM: AnimSpec = {
  pinata: 'tecolote',
  clips: [
    { key: 'walk', label: 'Waddle' },
    { key: 'idle', label: 'Idle (head swivel)' },
    { key: 'eat', label: 'Eat (a grasshopper)' },
    { key: 'hoot', label: 'Hoot' },
    { key: 'fly', label: 'Fly (lift off, circle, land)' },
  ],
  duration: 10.6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'fly'] },
    { key: 'wings', label: 'Wings', value: 1, only: ['fly'] },
    { key: 'head', label: 'Head & beak', value: 1 },
    { key: 'tufts', label: 'Tufts', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, hoot: hootPose, fly: flyPose } as const

export type TecoloteMesh = 'simple' | 'full'

function TecoloteBody({
  mesh,
  disc,
  scheme,
  ...props
}: {
  disc: Disc
  scheme: Look
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: TecoloteMesh
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const owl = useBaked('tecolote', bakers.tecolote, EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY, scheme)
  const eye = useMemo(() => ({ ...EYE, scale: EYE.scale * EYE_GROW, lid: { ...EYE.lid!, color: DISCS[disc].lid } }), [disc])
  return owl ? <TecoloteModel {...props} disc={disc} scheme={scheme} owl={owl} eye={eye} /> : null
}

function TecoloteModel({
  disc,
  scheme,
  cfg,
  freeze,
  at,
  owl,
  eye,
  paper,
  flaps,
  look,
  tileLook,
  anim,
}: {
  disc: Disc
  scheme: Look
  cfg: ViewConfig
  freeze: boolean
  at?: number
  owl: Tecolote
  eye: EyeStyle
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const rig = useMemo(() => {
    const skin = tecoloteSkin(owl, paper, look, tileLook, eye.scale, disc, scheme)
    const P = owl.rig.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = P[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : P[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(owl.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(owl.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = P[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes: THREE.InstancedMesh[] = []
    if (flaps)
      bones.forEach((_, i) => {
        const list = owl.flaps[i]!
        if (!list.length) return
        const m = flapMesh(list, OUTLINE.look)
        attach[i]!.add(m)
        flapMeshes.push(m)
      })
    // the wings: each hinged at the shoulder on the body: folded, the plate on the flank (its mesh's own rest place);
    // opening, the open wing, drawn in the wing's frame (turned back into the arm's folded one), grown out along its
    // span, its hand hinged at the wrist (see wingRig)
    const wingPaper = wingSkin(owl, tileLook, disc, scheme)
    const pv = owl.wings.pivot
    const o = owl.wings.open
    const wings = ([0, 1] as const).map((side) => {
      const m = side ? -1 : 1
      const [armGeo, innerGeo, outerGeo] = owl.wings.pieces.slice(side * 3, side * 3 + 3) as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]
      const arm = new THREE.Group()
      const armMesh = new THREE.Mesh(armGeo, wingPaper.material)
      armMesh.position.set(-pv[0], -pv[1], -pv[2] * m)
      // the open frame back into the folded one (the inverse of the open turn, mirrored for the right)
      const frame = new THREE.Group()
      frame.quaternion.set(-o[0] * m, -o[1] * m, -o[2], o[3])
      const grow = new THREE.Group()
      const wrist = new THREE.Group()
      wrist.position.set(0, 0, WRIST * m)
      const handMesh = new THREE.Mesh(outerGeo, wingPaper.material)
      handMesh.position.set(0, 0, -WRIST * m)
      wrist.add(handMesh)
      grow.add(new THREE.Mesh(innerGeo, wingPaper.material), wrist)
      frame.add(grow)
      arm.add(armMesh, frame)
      attach[BODY_BONE]!.add(arm)
      const at: WingRig = { armPos: new THREE.Vector3(), armQ: new THREE.Quaternion(), handQ: new THREE.Quaternion(), grow: 1, open: false }
      return { side, arm, armMesh, frame, grow, wrist, at }
    })
    const group = new THREE.Group()
    group.add(body, ...shells)
    const dispose = () => {
      skin.dispose()
      wingPaper.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, dispose }
  }, [owl, paper, flaps, look, tileLook, eye.scale, disc, scheme])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => owl.body.dispose(), [owl])

  // the camera in the owl's rest space (the eyes look forward, but Eye takes it)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.owl.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.owl.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it so its rim can't poke through the outline.
  // Checked every frame against the live camera, so orbiting and the head's swivel never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    owl.eyes.forEach((e, i) => {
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

  // the food for the eat clip: a grasshopper on a tuft of grass, as high as the stooped beak reaches
  const food = useMemo(() => {
    const grass = grassTuft({ x: FOOD.x, h: FOOD.h })
    const bug = paperGrasshopper(FOOD.x, FOOD.h * 0.9)
    const mesh = new THREE.Group()
    mesh.add(grass.mesh, bug.mesh)
    return { mesh, dispose: () => (grass.dispose(), bug.dispose()) }
  }, [])
  useEffect(() => () => food.dispose(), [food])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, wings: v.wings ?? 1, head: v.head ?? 1, tufts: v.tufts ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    let pose: TecolotePose
    if (freeze) pose = at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw)
    else pose = CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, owl.rig)
    for (const w of rig.wings) {
      wingRig(pose, w.side, owl.wings, w.at)
      w.arm.position.copy(w.at.armPos)
      w.arm.quaternion.copy(w.at.armQ)
      w.wrist.quaternion.copy(w.at.handQ)
      w.grow.scale.set(1, 1, w.at.grow)
      w.armMesh.visible = !w.at.open
      w.frame.visible = w.at.open
    }
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // the food only for the eat clip (not under the frozen standing pose)
    food.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      // under the owl wherever it flies, smaller and fainter the higher it is
      const k = (1 - pose.bob * 2) * (1 - 0.45 * Math.min(1, pose.lift / 0.6))
      shadow.current.scale.set(k, k, k)
      shadow.current.position.set(pose.travel[0] - 0.04, 0.003, pose.travel[1])
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.22 * (1 - 0.6 * Math.min(1, pose.lift / 0.6))
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.owl.pos} rotation-y={cfg.owl.yaw}>
      <primitive object={rig.group} />
      <primitive object={food.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          owl.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.04, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.0, 0.8]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function TecoloteStage({
  view,
  disc = 'cream',
  scheme = 'cobalto',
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
  view: TecoloteView
  /** the facial disc's colour (see DISCS) */
  disc?: Disc
  /** the colour scheme (see LOOKS) */
  scheme?: Look
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: TecoloteMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | hoot) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], cam: cam ?? VIEWS[view].cam, target: target ?? VIEWS[view].target }), [view, cam, target])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(TECOLOTE_ANIM, { hidden: freeze, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}-${cfg.cam.join(',')}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <TecoloteBody disc={disc} scheme={scheme} cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
