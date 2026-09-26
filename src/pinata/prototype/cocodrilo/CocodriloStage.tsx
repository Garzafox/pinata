// PROTOTYPE — el cocodrilo on a plain stage (?view=side|threequarter|front|withfox|face,
// ?clip=walk|swim|idle|eat, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` sets it beside
// the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid).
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
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  COCODRILO_PAPER,
  type Cocodrilo,
  EAT_FISH,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  HEAD_INK,
  JAW_INK,
  REGIONS,
  applyPose,
  eatPose,
  idlePose,
  swimPose,
  walkPose,
} from './cocodrilo'
import s from './Cocodrilo.module.css'

export type CocodriloView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the cocodrilo lies (world) and its heading (rad about y; 0 = snout toward +x) */
  croc: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the claws and teeth (the mouth and nostrils are ink: see mouthInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** The eyes: looking where it goes (orbiting never leaves the pupils rolled toward where the camera started), one slim
 * rim in a deep green (the body's hue, darker), a warm amber-brown iris; round in their turrets. */
const EYE: EyeStyle = {
  // small (a crocodile's eye), a touch bigger than round 3's 0.85 for a toy's appeal
  scale: 0.9,
  mound: false,
  iris: 0.66,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#1d5a36', '#f59cc8'],
  rimTube: 0.0048,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#6a3a0e',
  slide: 0.3,
  // a slim level jade lid over the top of each: the turret's dome hooding the eye (calm, not a frog's bulging ball);
  // the eyes look out and up, so seen from above the front an untilted edge sloped down to the outside (sleepy): tilted
  // back a little it reads level head-on and nearly level from three-quarter
  lid: { color: '#2e9e5c', cover: 0.12, tilt: -0.1 },
  // small eyes, seated in their turrets: half the segments and the front halves only look the same; merged into one
  // lit mesh + the glint (the lids ride their own groups, hidden per frame: see LID_HIDE)
  detail: 0.5,
  front: true,
  merge: true,
}
/** the lid shows only while the camera is on its eye's side of the head (or nearly head-on: this much the other side
 * of the head's midplane, · the head's side axis): the far eye's lid, from three-quarter, stood over the crown as a
 * loose green cap */
const LID_HIDE = -0.2
/** A membrane at the mouth's side shows only while the camera isn't on its side of the head (· the head's side axis,
 * from the mouth, above this): the near one faces into the mouth, away from the camera, but seen nearly edge-on from in
 * front its facets flickered through as slivers. Head-on both show. */
const CHEEK_HIDE = 0.15
/** the teeth's ivory (× their gum tint) and roughness: the ink's ivory the teeth were drawn in before */
const TOOTH_LOOK = { color: '#fcf6e6', roughness: 0.62 }

/** Square, tile-sized paper flaps at the silhouette only — the burro's: a sparse, aligned fringe (see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this. Below zero: the eyes sit high in their
 * turrets, so from three-quarter and above the far eye still shows over the skull; only once it has turned well away
 * is it hidden, so its iris can't poke through the far outline */
const EYE_HIDE = -0.3

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<CocodriloView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [0, 0.56, 3.75], target: [-0.04, 0.25, 0], fov: 30, croc: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: '#ffffff', cam: [2.35, 1.4, 2.6], target: [-0.08, 0.2, 0], fov: 30, croc: AT_ORIGIN, fox: null, headYaw: 0 },
  // from above head height, so the long flat snout reads in perspective under the eyes (the front-half photo)
  // (the head turned back against the rest pose's S-bend through the chest, so head-on it faces the camera square and
  // the two lids mirror each other)
  front: { bg: '#ffffff', cam: [2.75, 1.05, 0], target: [0.2, 0.28, 0], fov: 30, croc: AT_ORIGIN, fox: null, headYaw: FROZEN.chest },
  face: { bg: '#ffffff', cam: [1.95, 0.78, 0.95], target: [0.78, 0.34, 0], fov: 30, croc: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [0.2, 2.1, 7.3],
    target: [-0.5, 0.6, 0],
    fov: 34,
    // at the same depth (the same distance from the camera), side by side, both facing the same way, seen
    // three-quarter from the front-left
    croc: { pos: [0.85, 0, 0], yaw: 0 },
    fox: [-1.55, 0, 0],
    headYaw: 0,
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
function crocSkin(croc: Cocodrilo, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle) {
  if (paper === 'strips') {
    const keepOff = croc.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const p = stripPaper(croc.tiles, strips, COCODRILO_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, jaw: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(croc.tiles, tiles, COCODRILO_PAPER(), { bare: BARE, ink: HEAD_INK, shade: true, bias: true, line: true })
  // (the lower jaw's own: the same paper, its floor and tongue inked where the head's palate is)
  const jaw = tileMaterial(croc.tiles, tiles, COCODRILO_PAPER(), { bare: BARE, ink: JAW_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    jaw: jaw.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      for (const m of [material, jaw.material]) m.dispose()
      for (const t of [texture, jaw.texture]) t.dispose()
    },
  }
}

/** A paper fish for the eat clip (shown for that clip only, from the snap until the second gulp), caught lengthwise
 * between the teeth along the cocodrilo's left jaw, head forward: a plump orange body (a lathe profile, flattened side
 * to side), a yellow stripe behind the gill, a wide yellow forked tail and an eye on each flank. */
function paperFish() {
  const group = new THREE.Group()
  const orange = new THREE.MeshStandardMaterial({ color: '#fa841c', roughness: 0.9 })
  const yellow = new THREE.MeshStandardMaterial({ color: '#fbcc1e', roughness: 0.9 })
  const white = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.6 })
  const black = new THREE.MeshBasicMaterial({ color: '#1a0c08' })
  // nose (+y) to the tail's root (−y), turned to lie along z, then flattened side to side
  // (listed from the tail up: a lathe's faces point outward only when its profile climbs)
  const profile = [
    [0.009, -0.088],
    [0.016, -0.07],
    [0.03, -0.035],
    [0.036, 0.005],
    [0.03, 0.04],
    [0.018, 0.066],
    [0, 0.075],
  ].map(([r, y]) => new THREE.Vector2(r!, y!))
  const bodyGeo = new THREE.LatheGeometry(profile, 20)
  bodyGeo.rotateX(Math.PI / 2)
  bodyGeo.scale(0.55, 1, 1)
  const body = new THREE.Mesh(bodyGeo, orange)
  const stripeGeo = new THREE.TorusGeometry(0.034, 0.007, 6, 20)
  stripeGeo.scale(0.55, 1, 1)
  const stripe = new THREE.Mesh(stripeGeo, yellow)
  stripe.position.z = 0.03
  // the forked tail: two flat lobes splayed back, up and down
  const lobeGeo = new THREE.ConeGeometry(0.02, 0.06, 8)
  lobeGeo.translate(0, -0.03, 0)
  lobeGeo.rotateX(-Math.PI / 2)
  lobeGeo.scale(0.3, 1, 1)
  const lobes = [1, -1].map((side) => {
    const m = new THREE.Mesh(lobeGeo, yellow)
    m.position.z = -0.082
    m.rotation.x = side * 0.5
    return m
  })
  // an eye on each flank
  const eyeGeo = new THREE.SphereGeometry(0.011, 12, 8)
  const pupilGeo = new THREE.SphereGeometry(0.006, 10, 6)
  const eyes = [1, -1].flatMap((side) => {
    const eye = new THREE.Mesh(eyeGeo, white)
    eye.position.set(0.012 * side, 0.01, 0.045)
    const pupil = new THREE.Mesh(pupilGeo, black)
    pupil.position.set(0.02 * side, 0.011, 0.047)
    return [eye, pupil]
  })
  group.add(body, stripe, ...lobes, ...eyes)
  group.scale.setScalar(FISH.scale)
  const dispose = () => {
    for (const g of [bodyGeo, stripeGeo, lobeGeo, eyeGeo, pupilGeo]) g.dispose()
    for (const m of [orange, yellow, white, black]) m.dispose()
  }
  return { group, dispose }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / swimPose / idlePose / eatPose). */
const COCODRILO_ANIM: AnimSpec = {
  pinata: 'cocodrilo',
  clips: [
    { key: 'walk', label: 'High walk' },
    { key: 'swim', label: 'Swim' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'body', label: 'Body S-bend', value: 1, only: ['walk', 'swim', 'idle'] },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1, only: ['idle', 'eat'] },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

/** the fish's size; its middle `back` behind the bite, `out` toward the cocodrilo's left (+z): its middle on the left
 * rows of teeth, clamped between the lips of the jaw held a little open (EAT_HOLD), its outer flank, head and tail
 * showing past them (end-on,
 * crosswise, it read as a disc stuck on the cheek); its nose turned `yaw` in toward the mouth, tail out */
const FISH = { scale: 1.7, back: -0.02, out: 0.1, yaw: 0.2 }

const CLIPS = { walk: walkPose, swim: swimPose, idle: idlePose, eat: eatPose } as const

export type CocodriloMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function CocodriloBody({ mesh, ...props }: BodyProps & { mesh: CocodriloMesh }) {
  const croc = useBaked('cocodrilo', bakers.cocodrilo, EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return croc ? <CocodriloModel {...props} croc={croc} /> : null
}

function CocodriloModel({ cfg, freeze, at, croc, paper, flaps, look, tileLook, anim }: BodyProps & { croc: Cocodrilo }) {
  const eye = EYE
  const rig = useMemo(() => {
    const skin = crocSkin(croc, paper, look, tileLook, eye)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = croc.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : croc.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(croc.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(croc.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = croc.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes: THREE.InstancedMesh[] = []
    if (flaps)
      bones.forEach((_, i) => {
        const list = croc.flaps[i]!
        if (!list.length) return
        const m = flapMesh(list, OUTLINE.look)
        attach[i]!.add(m)
        flapMeshes.push(m)
      })
    // the lower jaw rides its bone, its back bending from the head's (skinned: see jawWeight in ./cocodrilo.ts); the
    // membranes at the mouth's sides stretch between the head and the jaw
    const jaw = new THREE.SkinnedMesh(croc.jaw, skin.jaw)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    // unlit: closed the membranes have no area, open they're the mouth's dark sides; their faces face in, so the near
    // one is culled and you look past it into the mouth (the tongue, the floor) at the far one
    // (one material per side: see CHEEK_HIDE)
    const cheekMaterials = [0, 1].map(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide }))
    const cheeks = new THREE.SkinnedMesh(croc.cheeks, cheekMaterials)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    // the fish rides the lower jaw, along its left side on the closed mouth's seam at the bite, nose forward (the lathe's
    // nose is +z): as the jaw snaps shut it is caught between the teeth
    const fish = paperFish()
    fish.group.position.set(croc.bite[0] - FISH.back, croc.bite[1], croc.bite[2] + FISH.out)
    fish.group.rotation.y = Math.PI / 2 + FISH.yaw
    attach[JAW_BONE]!.add(fish.group)
    // the teeth: meshed on their own, rooted in the jaws' solids (the upper on the head bone, the lower on the jaw's)
    const toothMaterial = new THREE.MeshStandardMaterial({ color: TOOTH_LOOK.color, roughness: TOOTH_LOOK.roughness, metalness: 0, vertexColors: true })
    const teeth = new THREE.SkinnedMesh(croc.teeth, toothMaterial)
    teeth.bind(skeleton, body.bindMatrix)
    teeth.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, jaw, teeth, cheeks, ...shells)
    const dispose = () => {
      skin.dispose()
      toothMaterial.dispose()
      for (const m of cheekMaterials) m.dispose()
      fish.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, fish: fish.group, cheekMaterials, dispose }
  }, [croc, paper, flaps, look, tileLook, eye])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      croc.body.dispose()
      croc.jaw.dispose()
      croc.cheeks.dispose()
      croc.teeth.dispose()
    },
    [croc],
  )

  // the camera in the cocodrilo's rest space (the Eye needs one; its gaze is 'forward')
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.croc.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.croc.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is hidden, so its iris can't poke out past the far outline. Checked every
  // frame against the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), side: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    croc.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
      const lid = lidGroups.current[i]
      if (lid) lid.visible = w.to.dot(w.side.set(0, 0, Math.sign(e.n[2])).applyQuaternion(w.q)) > LID_HIDE
    })
    // the membranes: only the far one (or both, head-on)
    const w = eyeWorld
    rig.headAttach.getWorldQuaternion(w.q)
    w.p.set(...croc.bite).applyMatrix4(rig.headAttach.matrixWorld)
    w.to.copy(camera.position).sub(w.p).normalize()
    const side = w.to.dot(w.side.set(0, 0, 1).applyQuaternion(w.q))
    rig.cheekMaterials[0]!.visible = side < CHEEK_HIDE
    rig.cheekMaterials[1]!.visible = side > -CHEEK_HIDE
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, body: v.body ?? 1, tail: v.tail ?? 1, head: v.head ?? 1, jaw: v.jaw ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    // frozen: the rest pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, croc.jawRest)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // the fish only for the eat clip, from the snap until it is swallowed
    const u = (time * (freeze ? 1 : amount.rate)) % EAT_FISH.period
    rig.fish.visible = clip === 'eat' && !(freeze && at === undefined) && u >= EAT_FISH.from && u < EAT_FISH.gone
    if (shadow.current) {
      // the shadow tightens a touch as the body lifts (swimming)
      const k = 1 - pose.bob * 1.5
      shadow.current.scale.set(k, 1, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.croc.pos} rotation-y={cfg.croc.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          croc.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.7, 0.95]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/**
 * A cocodrilo standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/zoo). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function CocodriloPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: CocodriloMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, croc: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <CocodriloBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

export function CocodriloStage({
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
  view: CocodriloView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CocodriloMesh
  knobs?: string
  /** the animation to start with (walk | swim | idle | eat) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = VIEWS[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  // frozen (screenshots): no panel
  const { controls: anim, panel } = useAnimControls(COCODRILO_ANIM, { hidden: freeze, clip })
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
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CocodriloBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
