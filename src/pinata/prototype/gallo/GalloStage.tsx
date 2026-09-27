// PROTOTYPE — el gallo on a plain stage (?view=side|threequarter|front|back|withfox|low, ?clip=walk|idle|eat|crow|flap|fight,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel. The fight brings on a rival
// (the same bird repainted, RIVAL_PALETTE) facing it.
// Same paper, lights and eye as the fox and the colibrí so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { grassTuft } from '../paper/grass'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BODY_BONE,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  FIGHT_GAP,
  FROZEN,
  GRAIN_X,
  type Gallo,
  type GalloPose,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  PALETTE,
  REGIONS,
  RIVAL_PALETTE,
  WING_ARM,
  WING_FOLD_Q,
  type WingRig,
  applyPose,
  crowPose,
  eatPose,
  fightPose,
  flapPose,
  galloPaper,
  idlePose,
  walkPose,
  wingRig,
} from './gallo'
import s from './Gallo.module.css'

export type GalloView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox' | 'low'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the gallo stands (world) and its heading (rad about y; 0 = beak toward +x) */
  gallo: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the beak, legs, spurs and claws (the beak's horn and slit and the ear lobes are ink: see MOUTH_INK; the
 * sickles' seams and the creases are baked shade) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const EYE: EyeStyle = {
  scale: 0.5,
  mound: false,
  iris: 0.66,
  rim: 'pink',
  gaze: 'forward',
  // one slim rim, a dark red (the face's hue, darker), hugging the eyeball; an amber iris
  rimColors: ['#7a1420', '#f59cc8'],
  rimTube: 0.0036,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: '#e8871e',
  pupil: 0.46,
  pupilLift: 0.012,
  slide: 1.1,
  converge: 0.2,
  // a small eye (scale 0.5) seated in its socket: half the segments and only the domes' front halves, 7.2k → 2k
  // triangles for the pair, the same look
  detail: 0.5,
  front: true,
}

/** Square, tile-sized paper flaps at the silhouette only (the burro's), kept only on the hackle, saddle and tail root
 * (see FLAP_KEEP in ./gallo.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.32,
  liftJitter: 0.07,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: the eyes sit on the head's sides, so
 * the far one still peeks past the beak a little way round from head-on */
const EYE_HIDE = -0.2

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<GalloView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [-0.06, 0.62, 4.3], target: [-0.06, 0.53, 0], fov: 30, gallo: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: '#ffffff', cam: [2.6, 1.55, -2.9], target: [-0.04, 0.52, 0], fov: 30, gallo: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: '#ffffff', cam: [4.1, 0.95, 0], target: [0, 0.58, 0], fov: 30, gallo: AT_ORIGIN, fox: null, headYaw: 0 },
  back: { bg: '#ffffff', cam: [-3.7, 1.45, -1.3], target: [-0.2, 0.55, 0], fov: 30, gallo: AT_ORIGIN, fox: null, headYaw: 0.2 },
  // low and in front, a little to its left: under the comb, into the pecking beak
  low: { bg: '#ffffff', cam: [2.2, 0.3, 2.3], target: [0.2, 0.3, 0], fov: 30, gallo: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.1, 2.1, -4.5],
    target: [-0.62, 0.66, -0.95],
    fov: 39,
    // a little nearer the camera than the fox, so the two read at their real sizes
    gallo: { pos: [0.35, 0, -0.55], yaw: 0 },
    fox: [-1.35, 0, -1.3],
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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper; and the wings' (always the mosaic).
 * `rival`: the fight's rival's colours. */
function galloSkin(gallo: Gallo, paper: PaperMode, strips: StripLook, tiles: TileLook, rival: boolean) {
  const colors = galloPaper(rival ? RIVAL_PALETTE : PALETTE)
  const wings = tileMaterial(gallo.wings.tiles, tiles, colors)
  if (paper === 'strips') {
    const keepOff = gallo.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(gallo.tiles, strips, colors, { keepOff, bare: BARE })
    return {
      material: p.base as THREE.Material,
      shells: p.shells as THREE.Material[],
      wings: wings.material as THREE.Material,
      dispose: () => {
        p.dispose()
        wings.material.dispose()
        wings.texture.dispose()
      },
    }
  }
  const { material, texture } = tileMaterial(gallo.tiles, tiles, colors, { bare: BARE, ink: MOUTH_INK, bias: true, shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    wings: wings.material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
      wings.material.dispose()
      wings.texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / crowPose). */
const GALLO_ANIM: AnimSpec = {
  pinata: 'gallo',
  clips: [
    { key: 'walk', label: 'Strut' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Peck (eat)' },
    { key: 'crow', label: 'Crow' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'fight', label: 'Fight (with a rival)' },
  ],
  duration: 6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'fight'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'crow', 'flap', 'fight'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, crow: crowPose, flap: flapPose, fight: fightPose } as const

export type GalloMesh = 'simple' | 'full'

function GalloBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: GalloMesh
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  /** the fight's rival: shown only during the fight, facing the gallo */
  rival?: boolean
}) {
  const gallo = useBaked('gallo', EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return gallo ? <GalloModel {...props} gallo={gallo} /> : null
}

function GalloModel({
  cfg,
  freeze,
  at,
  gallo,
  paper,
  flaps,
  look,
  tileLook,
  anim,
  rival = false,
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  gallo: Gallo
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  rival?: boolean
}) {
  const rig = useMemo(() => {
    const skin = galloSkin(gallo, paper, look, tileLook, rival)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(gallo.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(gallo.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = BONE_PIVOT[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: gallo.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the wings: each an arm hinged on the body (its folded rest pose undone, so it turns in its own open frame) and a
    // hand hinged on the arm's wrist (see wingRig)
    const f = gallo.wings.fold
    const unfold = WING_FOLD_Q.clone().invert()
    const wings = ([0, 1] as const).map((side) => {
      const m = side ? -1 : 1
      const arm = new THREE.Group()
      const undo = new THREE.Group()
      undo.quaternion.set(unfold.x * m, unfold.y * m, unfold.z, unfold.w)
      const armMesh = new THREE.Mesh(gallo.wings.pieces[side * 2], skin.wings)
      armMesh.position.set(-f[0], -f[1], -f[2] * m)
      undo.add(armMesh)
      const hand = new THREE.Group()
      const handMesh = new THREE.Mesh(gallo.wings.pieces[side * 2 + 1], skin.wings)
      handMesh.position.set(0, 0, -WING_ARM * m)
      hand.add(handMesh)
      arm.add(undo, hand)
      attach[BODY_BONE]!.add(arm)
      const at: WingRig = { armPos: new THREE.Vector3(), armQ: new THREE.Quaternion(), handPos: new THREE.Vector3(), handQ: new THREE.Quaternion() }
      return { side, arm, hand, at }
    })
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, dispose }
  }, [gallo, paper, flaps, look, tileLook, rival])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => gallo.body.dispose(), [gallo])

  // where it stands: its view's place, or in the fight, FIGHT_GAP back from the middle (the rival across from it,
  // turned to face it)
  const place = useMemo(() => {
    const { pos, yaw } = cfg.gallo
    const fwd: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
    const at = (d: number): V3 => [pos[0] + fwd[0] * d, pos[1], pos[2] + fwd[2] * d]
    return { home: cfg.gallo, fight: rival ? { pos: at(FIGHT_GAP), yaw: yaw + Math.PI } : { pos: at(-FIGHT_GAP), yaw } }
  }, [cfg, rival])
  // the camera in the gallo's rest space (the eyes look forward, but Eye takes it)
  const camLocal = useMemo(() => {
    const p = rival ? place.fight : place.home
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg, place, rival])
  const outer = useRef<THREE.Group>(null)

  // An eye turned well away from the camera is behind the head; hide it so its rim can't poke through the outline.
  // Checked every frame against the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    gallo.eyes.forEach((e, i) => {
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

  const grass = useMemo(() => grassTuft({ x: GRAIN_X, h: 0.09 }), [])
  useEffect(() => () => grass.dispose(), [grass])

  // the idle's darting looks: the head snaps toward each new target and holds (damped by time, so it's frame-rate
  // independent; paused or scrubbed, straight to it)
  const darts = useRef<[number, number]>([0, 0])
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    const step = advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const fight = clip === 'fight'
    if (outer.current) {
      const p = fight ? place.fight : place.home
      outer.current.position.set(...p.pos)
      outer.current.rotation.set(0, p.yaw, 0)
      outer.current.visible = !rival || fight
    }
    if (rival && !fight) return
    const role = rival ? 1 : 0
    const clipPose = (t: number, yaw: number, amt?: typeof amount) => (fight ? fightPose(t, yaw, amt, role) : CLIPS[clip](t, yaw, amt))
    let pose: GalloPose
    if (freeze) pose = at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : clipPose(at, cfg.headYaw)
    else {
      pose = clipPose(anim.time, cfg.headYaw, amount)
      if (clip === 'idle') {
        const k = anim.playing ? 1 - Math.exp(-step * 18) : 1
        darts.current = [darts.current[0] + (pose.headYaw - darts.current[0]) * k, darts.current[1] + (pose.nod - darts.current[1]) * k]
        pose = { ...pose, headYaw: darts.current[0], nod: darts.current[1] }
      }
    }
    applyPose(rig.bones, pose)
    for (const w of rig.wings) {
      wingRig(pose, w.side, gallo.wings.fold, w.at)
      w.arm.position.copy(w.at.armPos)
      w.arm.quaternion.copy(w.at.armQ)
      w.hand.position.copy(w.at.handPos)
      w.hand.quaternion.copy(w.at.handQ)
    }
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // a tuft of grass to peck at, only for the eat clip (not under the frozen standing pose)
    grass.mesh.visible = clip === 'eat' && !rival && !(freeze && at === undefined)
    if (shadow.current) {
      // the shadow tightens a touch as the body rises
      const k = 1 - pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group ref={outer} position={cfg.gallo.pos} rotation-y={cfg.gallo.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          gallo.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.08, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.5, 0.75]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/**
 * A gallo standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/zoo). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function GalloPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: GalloMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, gallo: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <GalloBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

export function GalloStage({
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
}: {
  view: GalloView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: GalloMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | crow | flap | fight) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(GALLO_ANIM, { hidden: freeze, clip })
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
        <GalloBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
        <GalloBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} rival />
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
