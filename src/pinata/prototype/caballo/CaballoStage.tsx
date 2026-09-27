// PROTOTYPE — el caballo on a plain stage (?view=side|threequarter|front|rear|behind|graze|mouth|withfox, ?clip=walk|canter|idle|eat, ?freeze=1
// [&at=<s>: the clip held at that time]), with the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` stands it next
// to the fox. The side and three-quarter views look at the horse's right side (−z), where its mane falls.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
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
import { grassTuft } from '../paper/grass'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONES,
  CABALLO_PAPER,
  type Caballo,
  type CardKind,
  FROZEN,
  GRASS,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  applyPose,
  canterPose,
  eatPose,
  idlePose,
  walkPose,
} from './caballo'
import { useRider } from './Rider'
import s from './Caballo.module.css'

export type CaballoView = 'side' | 'threequarter' | 'front' | 'rear' | 'behind' | 'under' | 'graze' | 'mouth' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the caballo stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  caballo: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the hooves (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the eyes' size: 30% smaller than the old 1.15, which the user found too big. (Never 1.05 exactly on these flaps:
 * every frame came out a solid dark screen.) */
const EYE_SCALE = 0.805
const EYE: EyeStyle = {
  scale: 1.15,
  mound: false,
  iris: 0.72,
  pupil: 0.56,
  rim: 'pink',
  // looking ahead (a little forward of straight out), so the pupils stay right from any orbit
  gaze: 'forward',
  // one slim rim, a dark chestnut (the coat's hue, darker), overlapping the eyeball's edge so no ring of the socket's
  // tiles shows between rim and white
  rimColors: ['#5a2612', '#f59cc8'],
  rimTube: 0.0052,
  rimRadius: 0.0585,
  innerTube: 0,
  irisColor: '#3a1c10',
  // the iris slid well forward, toward the nose: from the front the eyes look ahead, not out to the sides
  slide: 1.0,
  // half the segments, and only the front halves of the eyeball, iris, pupil and glint (the backs are in the socket):
  // the same eye for about a quarter of the triangles, like the other animals'
  detail: 0.5,
  front: true,
}
/** Each eye's glint a touch back of centre and not too high (the eyes' frames mirror each other: the left eye's x runs
 * forward, the right's back): the raised glint shifts forward and up past the iris in profile and outward head-on, and
 * here it stays inside the iris both ways. */
const EYES: [EyeStyle, EyeStyle] = [
  { ...EYE, scale: EYE_SCALE, glint: [0.1, 0.28] },
  { ...EYE, scale: EYE_SCALE, glint: [-0.1, 0.28] },
]

/** Square, tile-sized paper flaps at the silhouette only — the colibrí's, at the fox's tile size, but lying closer
 * and straighter (with far fewer of them kept, see FLAP_KEEP in ./caballo.ts): a sparse, aligned fringe. */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the free-edge cards: well-curled strips off the tail's, short ones for the sarape's fringe */
const CARD_LOOKS: Record<CardKind, FlapLook> = {
  tail: { width: 0.024, length: 0.06, curl: 0.8, silhouette: null },
  sarape: { width: 0.012, length: 0.045, curl: 0.2, silhouette: null },
}

/** an eye shows while its facing · the direction to the camera is above this (below zero: an eye on the head's side
 * still peeks past the face from nearly head-on) */
const EYE_HIDE = -0.12

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<CaballoView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [-0.1, 1.0, -5.0], target: [-0.1, 0.93, 0], fov: 30, caballo: AT_ORIGIN, fox: null, headYaw: -0.1 },
  // (the head turned a little toward the camera, so the far eye peeks past the face)
  threequarter: { bg: '#ffffff', cam: [2.8, 1.8, -3.3], target: [-0.08, 0.9, 0], fov: 30, caballo: AT_ORIGIN, fox: null, headYaw: -0.22 },
  front: { bg: '#ffffff', cam: [4.4, 1.35, 0], target: [0, 0.98, 0], fov: 30, caballo: AT_ORIGIN, fox: null, headYaw: 0 },
  // from behind and to the left, a little above: the hindquarters (the widest part of the horse) and the croup
  rear: { bg: '#ffffff', cam: [-3.6, 1.9, 2.6], target: [-0.12, 0.88, 0], fov: 30, caballo: AT_ORIGIN, fox: null, headYaw: 0 },
  // straight from behind, level with the croup: the hindquarters against the chest (wider), the two round quarters and
  // the crease between them under the tail
  // low, from behind and to the side: the groin between the hind legs and under the belly
  under: { bg: '#ffffff', cam: [-1.7, 0.3, -0.45], target: [-0.35, 0.58, 0], fov: 30, caballo: AT_ORIGIN, fox: null, headYaw: 0 },
  behind: { bg: '#ffffff', cam: [-4.8, 1.15, 0], target: [0, 0.9, 0], fov: 30, caballo: AT_ORIGIN, fox: null, headYaw: 0 },
  // low and close in front and to the right of the grazing muzzle (the eat clip's open mouth over the grass tuft)
  graze: { bg: '#ffffff', cam: [1.95, 0.14, -0.7], target: [0.86, 0.19, 0], fov: 26, caballo: AT_ORIGIN, fox: null, headYaw: 0 },
  // close on the grazing muzzle from its right side, a little in front (the eat clip's lips at full size)
  mouth: { bg: '#ffffff', cam: [1.25, 0.18, -1.0], target: [0.84, 0.15, 0], fov: 13, caballo: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // square on to the pair, level with the fox's back, and centred on the two (the fox's long tail included): both at
    // the same distance from the camera, so their sizes compare truly (the horse's poll at y 1.66 is 1.6× the fox's head
    // top at 1.04) and their feet sit on one ground line
    cam: [-1.55, 1.1, -8.3],
    target: [-1.55, 0.85, -0.75],
    fov: 33,
    caballo: { pos: [0.1, 0, -0.75], yaw: 0 },
    // on the same ground line and at the same depth, a stride behind the horse, both facing the same way
    fox: [-2.2, 0, -0.75],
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

/** A soft round shadow on the ground (the fox's, next to the horse, so both stand on one ground line). */
function GroundShadow({ size }: { size: [number, number] }) {
  const tex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[-0.2, 0.003, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={tex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
    </mesh>
  )
}

/** The mane's paper (its strips): crepe paper, matte, with fine crinkle ridges across it, lighter and
 * darker in turn every CRINKLE of its length. Vertex colours carry each strip's colour and its baked shade. */
const CRINKLE = 0.0075
function hairMaterial() {
  // (double-sided: the strips are flat ribbons, see addRibbon)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float along;\nvarying float vAlong;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = along;')}`
    shader.fragmentShader = `varying float vAlong;\n${shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>\ndiffuseColor.rgb *= 0.92 + 0.08 * sin(vAlong * ${((2 * Math.PI) / CRINKLE).toFixed(3)});`,
    )}`
  }
  return m
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function caballoSkin(caballo: Caballo, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  if (paper === 'strips') {
    const keepOff = caballo.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(caballo.tiles, strips, CABALLO_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(caballo.tiles, tiles, CABALLO_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / canterPose / idlePose / eatPose). */
const CABALLO_ANIM: AnimSpec = {
  pinata: 'caballo',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'canter', label: 'Canter' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
  ],
  duration: 6.6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'mane', label: 'Mane', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'canter', 'eat'] },
  ],
}

const CLIPS = { walk: walkPose, canter: canterPose, idle: idlePose, eat: eatPose } as const

export type CaballoMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function CaballoBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: CaballoMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  rider: boolean
}) {
  const caballo = useBaked('caballo', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return caballo ? <CaballoModel {...props} caballo={caballo} /> : null
}

function CaballoModel({
  cfg,
  freeze,
  at,
  caballo,
  paper,
  flaps,
  wire,
  look,
  tileLook,
  anim,
  rider,
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  caballo: Caballo
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  rider: boolean
}) {
  const rig = useMemo(() => {
    const skin = caballoSkin(caballo, paper, look, tileLook, EYE_SCALE)
    // the bones, each at its pivot relative to its parent's (the mane's come with the model, after BONES)
    const { pivots, parents } = caballo.rig
    const bones = pivots.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = parents[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(caballo.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones.slice(0, BONES.length))
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(caballo.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // ?wire=1: the triangles' edges, riding the same skeleton
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(caballo.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.slice(0, BONES.length).map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps and cards in one mesh per look, each riding its bone
    const flapMeshes = flaps
      ? riggedFlaps(
          BONES.flatMap((_, i) =>
            (
              [
                [caballo.flaps[i]!, OUTLINE.look],
                ...(Object.keys(CARD_LOOKS) as CardKind[]).map((k) => [caballo.cards[k][i]!, CARD_LOOKS[k]] as const),
              ] as const
            ).map(([list, look]) => ({ flaps: list, look, parent: attach[i]! })),
          ),
        )
      : []
    // the free mane and forelock: their own mesh on the whole skeleton (made after the body's bind, so every bone's
    // world matrix is the rest pose's)
    const hairMat = hairMaterial()
    const hm = new THREE.SkinnedMesh(caballo.hair.geo, hairMat)
    hm.bind(new THREE.Skeleton(bones), body.bindMatrix)
    hm.frustumCulled = false
    shells.push(hm)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      hairMat.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, rootAttach: attach[0]!, dispose }
  }, [caballo, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      caballo.body.dispose()
      caballo.hair.geo.dispose()
    },
    [caballo],
  )
  // ?rider=1: a plain boxy person on its back, riding along (a scale reference)
  const ride = useRider(caballo.saddle, rig.rootAttach, rider)

  // the camera in the caballo's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.caballo.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.caballo.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it so its iris can't poke out past the outline
  // as a lump (the socket hides the rest of it by then). Checked every frame against the live camera, so orbiting and
  // head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    caballo.eyes.forEach((e, i) => {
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

  const grass = useMemo(() => grassTuft(GRASS), [])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, mane: v.mane ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw)) : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, caballo.rig)
    // the grass only grows for the eat clip (not under the frozen standing pose)
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    ride(pose.pitch, pose.bob)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    if (shadow.current) {
      // the shadow tightens a touch as the body rises
      const k = 1 - pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.caballo.pos} rotation-y={cfg.caballo.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          caballo.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYES[i]!} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.14, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.3, 0.95]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/**
 * A caballo standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/zoo). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function CaballoPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: CaballoMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, caballo: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <CaballoBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} wire={false} look={FOX_STRIPS} tileLook={tileLook} anim={anim} rider={false} />
}

export function CaballoStage({
  view,
  freeze,
  at,
  paper,
  flaps,
  mesh = 'simple',
  wire = false,
  knobs,
  clip,
  rider = false,
}: {
  view: CaballoView
  freeze: boolean
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  paper: PaperMode
  flaps?: boolean
  mesh?: CaballoMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | canter | idle | eat) */
  clip?: string
  /** a plain boxy rider on its back, for scale */
  rider?: boolean
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(CABALLO_ANIM, { hidden: freeze, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const at = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - at[0], cfg.cam[1] - at[1], cfg.cam[2] - at[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CaballoBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} rider={rider} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <GroundShadow size={[1.5, 0.6]} />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
