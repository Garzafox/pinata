// PROTOTYPE — the piñata colibrí hovering on a plain stage (?view=side|threequarter|front|withfox, ?freeze=1).
// Same paper, lights and eye as the fox (../pretztail) so the two read as one world; `withfox` poses them together.
// ?paper=tiles (default: the tile mosaic) | strips (strip texture + shells, ../paper/stripPaper.ts); ?flaps=1|0 turns
// the silhouette flaps on or off (default: on with tiles, off with strips); ?mesh=simple (default: the thinned body
// and wings, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { paperFlower } from './flower'
import {
  BEAK_ANGLE,
  BEAK_LEN,
  BIRD_PAPER,
  FLOWER_MOUTH,
  FLOWER_TUBE,
  JAW_HINGE,
  TONGUE_OUT,
  type BirdPose,
  REGIONS,
  FROZEN,
  HOVER,
  MESH_SIMPLIFY,
  NECK,
  SHOULDER,
  TAIL_PIVOT,
  type Bird,
  darting,
  eatPose,
  headEuler,
  flyPose,
  hoverPose,
  perchPose,
  wingQuaternion,
} from './bird'
import s from './Colibri.module.css'

export type ColibriView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the bird hovers (world), its heading (rad about y; 0 = beak toward +x) and size */
  bird: { pos: V3; yaw: number; scale: number }
  /** ground height (world) for the soft shadow; null = open sky */
  ground: number | null
  /** tile size multiplier: the bird's paper next to the fox is cut to about the fox's tile size */
  tileScale: number
  /** the same for the strip paper (?paper=strips) */
  stripScale: number
  /** the frozen pose's head turn for this camera */
  headYaw: number
  fox: boolean
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** the strip paper (?paper=strips): a strip is ~1/15 of the head's width */
const STRIPS: StripLook = {
  stripTile: 0.26,
  normalStrength: 0.7,
  aoStrength: 1,
  value: 0.15,
  roughness: 1,
  sharpness: 4,
  // no shells by default: face-on they read as a second, floating layer; ?knobs=shells:3 brings them back
  shells: 0,
  shellStep: 0.006,
  shellSag: 0.008,
  silhouette: 0.35,
  shellFace: [0.3, 0.6],
  shellCut: [0.45, 0.8],
  shellRise: 0.1,
  shellDrop: 0.2,
  alpha: 'cutout',
  flaps: false,
}
/** no paper on the beak and feet */
const BARE = (['beak', 'foot'] as const).map((r) => REGIONS.indexOf(r))
const EYE: EyeStyle = {
  scale: 1.8,
  mound: false,
  iris: 0.64,
  rim: 'pink',
  gaze: 'camera',
  // a thin dark-teal outer ring (body hue, like the fox's red-on-red) around the pink inner ring
  rimColors: ['#0e5a4b', '#f59cc8'],
  rimTube: 0.0045,
  rimRadius: 0.066,
  innerTube: 0.004,
  irisColor: '#3a1c10',
  slide: 1.3,
  converge: 0.35,
  // half the segments and the domes' front halves only (sunk in their sockets): 4.4k → 1.3k triangles an eye
  detail: 0.5,
  front: true,
}

/** Square, tile-sized paper flaps at the silhouette only (see ../paper/flaps.ts, outline mode). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  // 20–33° out from the outline
  lift: 0.46,
  liftJitter: 0.12,
  spinJitter: 0.25,
  // thin sheets seen at an angle, never flat-on squares
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** flaps cut k× larger, and k² sparser, so they cover the same share of the surface */
const scaled = (o: OutlineFlapSettings, k: number): OutlineFlapSettings => ({
  ...o,
  density: o.density / (k * k),
  look: { ...o.look, width: o.look.width * k, length: o.look.length * k },
})
/** the paper tabs on the wings' trailing edges: about a tile wide and 1.5 tiles long */
const TAB_LOOK: FlapLook = { width: 0.05, length: 0.05, curl: 0.12, silhouette: null }

const BIRD_AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0, scale: 1 }

const VIEWS: Record<ColibriView, ViewConfig> = {
  side: {
    bg: '#ffffff',
    cam: [0.2, 0.25, 5.6],
    target: [0.2, 0.0, 0],
    fov: 30,
    bird: BIRD_AT_ORIGIN,
    ground: -0.78,
    tileScale: 1,
    stripScale: 1,
    headYaw: 0,
    fox: false,
  },
  threequarter: {
    bg: '#ffffff',
    cam: [2.4, 3.3, -4.55],
    target: [0.08, 0.1, 0],
    fov: 30,
    bird: BIRD_AT_ORIGIN,
    ground: -0.78,
    tileScale: 1,
    stripScale: 1,
    headYaw: -0.15,
    fox: false,
  },
  front: {
    bg: '#ffffff',
    cam: [4.6, 1.2, 0],
    target: [0, -0.02, 0],
    fov: 30,
    bird: BIRD_AT_ORIGIN,
    ground: -0.78,
    tileScale: 1,
    stripScale: 1,
    headYaw: 0,
    fox: false,
  },
  withfox: {
    bg: '#8ec9f0',
    cam: [3.6, 2.1, -3.4],
    target: [0.05, 0.95, 0],
    fov: 37,
    // in front of the fox's snout, body turned to the camera (wings spread), head turned toward the fox
    bird: { pos: [1.2, 1.18, 0.2], yaw: 1.1, scale: 0.44 },
    ground: null,
    tileScale: 1.15,
    stripScale: 1.6,
    headYaw: -0.38,
    fox: true,
  },
}

/** Soft round shadow texture (radial falloff). */
function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,1)')
  grad.addColorStop(0.45, 'rgba(0,0,0,0.55)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The animation panel's sliders: how much of each hover motion (see hoverPose), and the wingbeat rate. */
const COLIBRI_ANIM: AnimSpec = {
  pinata: 'colibri',
  clips: [
    { key: 'hover', label: 'Hover' },
    { key: 'fly', label: 'Fly' },
    { key: 'perch', label: 'Perched' },
    { key: 'eat', label: 'Eat (sip a flower)' },
  ],
  duration: 6,
  channels: [
    { key: 'wings', label: 'Wing stroke', value: 1, only: ['hover', 'fly', 'eat'] },
    { key: 'wings', label: 'Wing shuffle', value: 1, only: ['perch'] },
    { key: 'beat', label: 'Wingbeat', value: HOVER.beat, min: 0.5, max: 12, step: 0.5, unit: ' Hz', only: ['hover', 'fly', 'eat'] },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'tail', label: 'Tail flick', value: 1 },
    { key: 'head', label: 'Head darts', value: 1, only: ['hover', 'fly', 'perch'] },
  ],
}

const CLIPS = { hover: hoverPose, fly: flyPose, perch: perchPose, eat: eatPose } as const

/** the tongue: a thin tapered pink rod from the jaw's hinge along the beak (unit length, scaled to reach) */
const TONGUE_RGB = '#f4a6bd'
function tongueGeometry() {
  // along +x from 0 to 1, fattest at its root, a hair of a forked tip
  const g = new THREE.CylinderGeometry(0.0045, 0.0085, 1, 8, 1)
  g.rotateZ(-Math.PI / 2)
  g.translate(0.5, 0, 0)
  return g
}
/** eating, the bird and its flower are drawn this far back (bird units), so the flower is in frame */
const EAT_SHIFT = 0.25
/** the tongue's length (from the hinge) with its tip at the beak's tip */
const TONGUE_LEN = BEAK_LEN - 0.12

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
export type ColibriMesh = 'simple' | 'full'

function Colibri({
  cfg,
  freeze,
  paper,
  flaps,
  mesh,
  look,
  tileLook,
  anim,
  at,
}: {
  cfg: ViewConfig
  freeze: boolean
  paper: PaperMode
  flaps: boolean
  mesh: ColibriMesh
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  at?: number
}) {
  const bird = useBaked('colibri', EYE.scale, scaled(OUTLINE, cfg.tileScale), mesh === 'full' ? null : MESH_SIMPLIFY)
  return bird ? <ColibriModel cfg={cfg} freeze={freeze} bird={bird} paper={paper} flaps={flaps} look={look} tileLook={tileLook} anim={anim} at={at} /> : null
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function birdSkin(bird: Bird, cfg: ViewConfig, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const look = { ...strips, stripTile: strips.stripTile * cfg.stripScale }
    const keepOff = bird.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(bird.tiles, look, BIRD_PAPER(cfg.tileScale), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(bird.tiles, tiles, BIRD_PAPER(cfg.tileScale), { bare: BARE })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

function ColibriModel({
  cfg,
  freeze,
  bird,
  paper,
  flaps,
  look,
  tileLook,
  anim,
  at,
}: {
  cfg: ViewConfig
  freeze: boolean
  bird: Bird
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  /** hold the clip at this time (s) instead of playing it */
  at?: number
}) {
  const rig = useMemo(() => {
    const skin = birdSkin(bird, cfg, paper, look, tileLook)
    const material = skin.material
    const fs = cfg.tileScale
    const bodyLook = scaled(OUTLINE, fs).look
    // bones: root, head (at the neck), tail (at the rump), jaw (the lower mandible, hinged where the beak leaves the face)
    const root = new THREE.Bone()
    const head = new THREE.Bone()
    head.position.set(...NECK)
    const tail = new THREE.Bone()
    tail.position.set(...TAIL_PIVOT)
    root.add(head, tail)
    const jaw = new THREE.Bone()
    jaw.position.set(JAW_HINGE[0] - NECK[0], JAW_HINGE[1] - NECK[1], JAW_HINGE[2] - NECK[2])
    head.add(jaw)
    const body = new THREE.SkinnedMesh(bird.body, material)
    body.add(root)
    const skeleton = new THREE.Skeleton([root, head, tail, jaw])
    body.bind(skeleton)
    body.frustumCulled = false
    // the shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(bird.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = (bone: THREE.Object3D, pivot: V3) => {
      const g = new THREE.Group()
      g.position.set(-pivot[0], -pivot[1], -pivot[2])
      bone.add(g)
      return g
    }
    const headAttach = attach(head, NECK)
    const tailAttach = attach(tail, TAIL_PIVOT)
    // the tongue rides the head, from the hinge along the middle of the gape (half the jaw's turn), hidden until used
    const tongueMaterial = new THREE.MeshStandardMaterial({ color: TONGUE_RGB, roughness: 0.55 })
    const tongueGeo = tongueGeometry()
    const tongue = new THREE.Group()
    tongue.position.set(...JAW_HINGE)
    const tongueMesh = new THREE.Mesh(tongueGeo, tongueMaterial)
    tongue.add(tongueMesh)
    tongue.visible = false
    headAttach.add(tongue)
    const tabLook: FlapLook = { ...TAB_LOOK, width: TAB_LOOK.width * fs, length: TAB_LOOK.length * fs }
    // the body's, head's and tail's flaps in one mesh, each riding its part
    const flapMeshes = flaps ? riggedFlaps([root, headAttach, tailAttach].map((parent, i) => ({ flaps: bird.flaps[i]!, look: bodyLook, parent }))) : []
    const wings = ([1, -1] as const).map((side, i) => {
      const pivot = new THREE.Group()
      pivot.position.set(SHOULDER[0], SHOULDER[1], SHOULDER[2] * side)
      const mesh = new THREE.Mesh(bird.wings[i as 0 | 1], material)
      mesh.position.set(-SHOULDER[0], -SHOULDER[1], -SHOULDER[2] * side)
      for (const m of skin.shells) mesh.add(new THREE.Mesh(bird.wings[i as 0 | 1], m))
      pivot.add(mesh)
      return { pivot, side, mesh }
    })
    // both wings' tabs in one mesh, each riding its wing
    const tabs = riggedFlaps(wings.map((w, i) => ({ flaps: bird.tabs[i as 0 | 1], look: tabLook, parent: w.mesh })))
    flapMeshes.push(...tabs)
    const group = new THREE.Group()
    group.add(body, ...shells, ...wings.map((w) => w.pivot), ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      tongueMaterial.dispose()
      tongueGeo.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, head, tail, jaw, tongue, tongueMesh, wings, headAttach, dispose }
  }, [bird, cfg, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      bird.body.dispose()
      bird.wings.forEach((g) => g.dispose())
    },
    [bird],
  )

  // the camera in the bird's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.bird.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.bird.yaw),
      new THREE.Vector3().setScalar(cfg.bird.scale),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it so its rim can't poke through the outline.
  // Checked every frame against the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    bird.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > -0.25
    })
  }

  // the flower it feeds at, shown for the eat clip only (it stays put while the bird darts in and out)
  const flower = useMemo(
    () => paperFlower({ mouth: FLOWER_MOUTH, dir: [Math.cos(BEAK_ANGLE), Math.sin(BEAK_ANGLE), 0], length: FLOWER_TUBE, ground: cfg.ground ?? -0.78 }),
    [cfg],
  )
  useEffect(() => () => flower.dispose(), [flower])

  const head = useRef<[number, number]>([0, 0])
  const shadow = useRef<THREE.Mesh>(null)
  const scene = useRef<THREE.Group>(null)
  useFrame((state, dt) => {
    updateEyes(state.camera)
    // animation time from the panel (paused, scrubbed or sped up)
    const step = advance(anim, dt)
    const t = at ?? anim.time
    const v = anim.values
    const hover = { wings: v.wings ?? 1, beat: v.beat ?? HOVER.beat, bob: v.bob ?? 1, tail: v.tail ?? 1 }
    let pose: BirdPose
    const eating = !freeze && anim.clip === 'eat'
    flower.group.visible = eating
    // eating, the bird and its flower slide back together, so the views' framing takes them both in
    if (scene.current) scene.current.position.x = eating ? -EAT_SHIFT : 0
    if (freeze) pose = { ...FROZEN, headYaw: cfg.headYaw }
    else if (eating) {
      // on the flower: the clip holds the head itself
      pose = eatPose(t, hover)
      head.current = [pose.headYaw, pose.headPitch]
    } else {
      // the head darts: snaps toward a new target and holds (paused: straight to it, so scrubbing is exact)
      // flying forward the head mostly faces ahead; perched it looks around more slowly
      const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'hover'
      const [ty, tp] = darting(clip === 'perch' ? t * 0.6 : t, (v.head ?? 1) * (clip === 'fly' ? 0.35 : 1))
      const k = anim.playing && at === undefined ? 1 - Math.exp(-step * 16) : 1
      head.current = [head.current[0] + (ty - head.current[0]) * k, head.current[1] + (tp - head.current[1]) * k]
      pose = { ...CLIPS[clip](t, hover), headYaw: head.current[0], headPitch: head.current[1] }
    }
    // darting in and out along the beak, so it goes straight into the flower
    const reach = pose.reach ?? 0
    rig.group.position.set(reach * Math.cos(BEAK_ANGLE), pose.bob + reach * Math.sin(BEAK_ANGLE), 0)
    rig.group.rotation.z = pose.pitch
    rig.group.rotation.x = pose.roll ?? 0
    rig.head.quaternion.setFromEuler(headEuler(pose))
    rig.tail.rotation.set(0, 0, pose.tail)
    const gape = pose.jaw ?? 0
    rig.jaw.rotation.set(0, 0, -gape)
    const tg = pose.tongue ?? 0
    rig.tongue.visible = tg > 0.02
    rig.tongue.rotation.set(0, 0, BEAK_ANGLE - gape / 2)
    // retracted it lies inside the beak; at 1 its tip is at the beak's, past 1 it reaches out beyond it
    rig.tongueMesh.scale.set(Math.max(0.05, TONGUE_LEN * Math.min(1, tg) + TONGUE_OUT * Math.max(0, tg - 1)), 1, 1)
    for (const w of rig.wings) wingQuaternion(pose, w.side, w.pivot.quaternion)
    if (shadow.current) {
      // the shadow tightens and darkens a touch as the bird dips
      const k = 1 - pose.bob * 2
      shadow.current.scale.set(k, k, k)
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.2 / k
    }
  })

  const shadowTex = useMemo(() => (cfg.ground === null ? null : shadowTexture()), [cfg])
  useEffect(() => () => shadowTex?.dispose(), [shadowTex])

  return (
    <group position={cfg.bird.pos} rotation-y={cfg.bird.yaw} scale={cfg.bird.scale}>
      <group ref={scene}>
        <primitive object={rig.group} />
        <primitive object={flower.group} />
        {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
            otherwise leave the eyes on the old, detached head */}
        <Fragment key={rig.group.uuid}>
          {createPortal(
            bird.eyes.map((e, i) => (
              <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
                <Eye e={e} cam={camLocal} style={EYE} />
              </group>
            )),
            rig.headAttach,
          )}
        </Fragment>
        {shadowTex && cfg.ground !== null && (
          <mesh ref={shadow} position={[0.02, cfg.ground, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[1.5, 1.0]} />
            <meshBasicMaterial map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#1b3b44" />
          </mesh>
        )}
      </group>
    </group>
  )
}

/**
 * A colibrí hovering over the ground spot `at` (world), turned `yaw` about y, on its own clock `anim` (it advances
 * it), its eyes toward the camera at `cam`: for scenes with many piñatas (/prototype/stress). Built with the
 * three-quarter page's arguments, so it shares that page's baked model (or, with `lifeSize`, the one beside the fox).
 */
export function ColibriPinata({ at, yaw, cam, anim, flaps, mesh, lifeSize = false }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: ColibriMesh; lifeSize?: boolean }) {
  const base = VIEWS.threequarter
  // lifeSize: at its size beside the fox, with that page's paper (/prototype/zoo), rather than the stage's big bird
  const size = lifeSize ? VIEWS.withfox : base
  const k = size.bird.scale
  // the view hovers the bird at its origin over ground at `ground` (in the bird's units): lift it by as much over the spot
  const cfg = useMemo<ViewConfig>(
    () => ({ ...base, tileScale: size.tileScale, stripScale: size.stripScale, cam, bird: { pos: [at[0], at[1] - base.ground! * k, at[2]], yaw, scale: k }, headYaw: 0 }),
    [base, size, k, at, yaw, cam],
  )
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <Colibri cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} look={STRIPS} tileLook={tileLook} anim={anim} />
}

// the fox in its three-quarter pose; its eyes look at this stage's camera
const FOX_WITH_BIRD = { ...FOX_VIEWS.threequarter, cam: VIEWS.withfox.cam }
/** the fox gets the same silhouette flaps as the bird, at the fox's own tile size, so the paper matches */
const FOX_OUTLINE = scaled(OUTLINE, 1)

export function ColibriStage({
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
}: {
  view: ColibriView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: ColibriMesh
  knobs?: string
  /** the animation to start with (hover | fly | perch | eat) */
  clip?: string
  /** hold the clip at this time (s): a motion frame for screenshots */
  at?: number
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the fixed pose
  const { controls: anim, panel } = useAnimControls(COLIBRI_ANIM, { hidden: freeze || at !== undefined, clip })
  const look = useMemo(() => withKnobs(STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox next to the bird takes the same paper and overrides
  const foxCfg = useMemo(() => withPaper(FOX_WITH_BIRD, paper, knobs), [paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* opaque: the paper shells' cut fragments keep alpha < 1, which would let the page show through */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <Colibri cfg={cfg} freeze={freeze} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} at={at} />
        {/* the fox idles on the bird's clock (its own motions at their defaults) */}
        {cfg.fox && <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} anim={freeze ? undefined : anim} />}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
