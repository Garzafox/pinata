// PROTOTYPE — el avestruz on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|flap|run,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: a camera of its own), with
// the animation panel.
// Same paper, lights and eye as the fox, the gallo and the pato so they read as one world; `withfox` stands it next to
// the fox at the same depth.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 starts with the
// panel's "Mesh only" on.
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
  type Avestruz,
  type AvestruzAmount,
  type AvestruzPose,
  BARE_REGIONS,
  BODY_BONE,
  BONE_PARENT,
  BONES,
  FROZEN,
  HEAD_BONE,
  AVESTRUZ_INK,
  AVESTRUZ_PAPER,
  MESH_SIMPLIFY,
  REGIONS,
  SKIN_COLOR,
  WING_BONES,
  applyPose,
  blinkAt,
  eatPose,
  flapPose,
  idlePose,
  runPose,
  walkPose,
  wingPose,
} from './avestruz'
import s from './Avestruz.module.css'

export type AvestruzView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the avestruz stands (world) and its heading (rad about y; 0 = bill toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the bill and the toe nails (the bill's colour, nostrils, gape and mouth are ink) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: [number, number, number]) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`

/** the eye's size: the real bird's huge eye (about as wide as the bill is deep at its root) */
export const EYE_SCALE = 0.62

/**
 * The big lashed eye: a dark brown iris filling most of the eyeball, a glint, one slim dark rim, looking ahead, a level
 * heavy upper lid in the face's skin (cover 0.22) with a dark lash line along its edge; the lid comes down to blink.
 * Half the segments, front halves only, merged.
 */
const eyeStyle = (scale: number, skin: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.8,
  pupil: 0.55,
  lid: { color: skin, cover: 0.22, depth: 1, line: { color: '#1c1618', width: 0.09 } },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#231a1c', '#6a5a5e'],
  rimTube: 0.0032,
  rimRadius: 0.06,
  innerTube: 0,
  irisColor: '#3a2416',
  slide: 0.45,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (the heavy lid over the top of the iris), and shut */
const LID_TURN = { open: 0, shut: 1.3 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (kept only on the plumage, the plume skirts, the
 * tail and the crown: see FLAP_KEEP in ./avestruz.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: the eyes sit high on the head's sides,
 * so the far one still shows over the crown and past the bill's root some way round from head-on */
const EYE_HIDE = -0.3

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a warm savanna sky, so the white plumes and the dark body both read */
const SKY = '#d6e6f2'

const VIEWS: Record<AvestruzView, ViewConfig> = {
  side: { bg: SKY, cam: [-0.15, 1.45, 8.4], target: [-0.15, 1.36, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: SKY, cam: [5.3, 3.0, -5.7], target: [-0.05, 1.3, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: SKY, cam: [8.2, 1.55, 0], target: [0, 1.36, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // near eye level, side by side at the same depth, so their heights compare honestly
    cam: [-0.7, 1.6, -10.8],
    target: [-0.7, 1.2, 0],
    fov: 32,
    at: { pos: [1.0, 0, 0], yaw: 0 },
    fox: [-2.5, 0, 0],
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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper. */
function bodySkin(bird: Avestruz, eyeScale: number, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const colors = AVESTRUZ_PAPER
  if (paper === 'strips') {
    const keepOff = bird.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(bird.tiles, strips, colors, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: () => p.dispose() }
  }
  const { material, texture } = tileMaterial(bird.tiles, tiles, colors, { bare: BARE, ink: AVESTRUZ_INK, shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The wings' paper: always the tile mosaic (they are rigid pieces of their own, see AvestruzWings in ./avestruz.ts). */
function wingSkin(bird: Avestruz, tiles: TileLook) {
  const { material, texture } = tileMaterial(bird.wings.tiles, tiles, AVESTRUZ_PAPER, { bare: BARE, shade: true })
  return {
    material: material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / flapPose / runPose). */
const AVESTRUZ_ANIM: AnimSpec = {
  pinata: 'avestruz',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Peck (eat)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'run', label: 'Run' },
  ],
  duration: 6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'run'] },
    { key: 'neck', label: 'Neck & head', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body (sway, bob)', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'flap', 'run'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, flap: flapPose, run: runPose } as const

export type AvestruzMesh = 'simple' | 'full'

interface ModelProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  eye: EyeStyle
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function AvestruzBody({ mesh, ...props }: ModelProps & { mesh: AvestruzMesh }) {
  const bird = useBaked('avestruz', props.eye.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return bird ? <AvestruzModel {...props} bird={bird} /> : null
}

function AvestruzModel({ cfg, freeze, at, bird, eye, paper, flaps, look, tileLook, anim }: ModelProps & { bird: Avestruz }) {
  const rig = useMemo(() => {
    const skin = bodySkin(bird, eye.scale, paper, look, tileLook)
    const pivots = bird.rig.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(bird.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(bird.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: bird.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the wings, one mesh: each folded skirt rides its wing bone (in rest-pose coordinates, about the bone's pivot); each
    // open wing a bone of its own on the body at the shoulder (its pieces in the open frame, the midsurface on openY),
    // its hand a bone on it at the wrist (see wingPose)
    const wingPaper = wingSkin(bird, tileLook)
    const oy = bird.wings.openY
    const wrist = bird.wings.wrist
    const open: [THREE.Bone, THREE.Bone] = [new THREE.Bone(), new THREE.Bone()]
    const hand: [THREE.Bone, THREE.Bone] = [new THREE.Bone(), new THREE.Bone()]
    open.forEach((o, i) => {
      bones[BODY_BONE]!.add(o)
      o.add(hand[i]!)
    })
    const mat = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
    const wingBones = WING_BONES.map((n) => (n === 'openL' ? open[0] : n === 'openR' ? open[1] : n === 'handL' ? hand[0] : n === 'handR' ? hand[1] : bones[BONES.indexOf(n)]!))
    const inverses = WING_BONES.map((n) => {
      if (n === 'wingL' || n === 'wingR') {
        const pv = pivots[BONES.indexOf(n)]!
        return mat(-pv[0], -pv[1], -pv[2])
      }
      if (n === 'openL' || n === 'openR') return mat(0, -oy, 0)
      return mat(0, -oy, n === 'handL' ? -wrist : wrist)
    })
    const wings = new THREE.SkinnedMesh(bird.wings.geo, wingPaper.material)
    // (bound as is: each vertex lands at its bone's world matrix × its inverse, i.e. rides the bone from its rest place)
    wings.bind(new THREE.Skeleton(wingBones, inverses), new THREE.Matrix4())
    wings.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, wings, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      wingPaper.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, open, hand, headAttach: attach[HEAD_BONE]!, dispose }
  }, [bird, eye.scale, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => bird.body.dispose(), [bird])

  // the camera in the bird's rest space (the eyes look forward, but Eye takes it)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it (and its lid with it), every frame against
  // the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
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
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  // a small tuft of grass to peck at, only for the eat clip: under the bill's tip at the bottom of a peck (the peck's
  // pose put on the rig once to find it)
  const grass = useMemo(() => {
    applyPose(rig.bones, eatPose(1.5), bird.rig)
    rig.group.updateMatrixWorld(true)
    const tip = new THREE.Vector3(...bird.billTip).applyMatrix4(rig.headAttach.matrixWorld)
    if (import.meta.env.DEV) console.info(`[avestruz] peck reaches (${tip.x.toFixed(3)}, ${tip.y.toFixed(3)})`)
    return grassTuft({ x: tip.x - 0.03, h: Math.max(0.1, tip.y + 0.06) })
  }, [bird, rig])
  useEffect(() => () => grass.dispose(), [grass])

  // the idle's looks: the head turns toward each new target and holds (damped by time; paused or scrubbed, straight
  // to it)
  const looks = useRef<[number, number, number]>([0, 0, 0])
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    const step = advance(anim, dt)
    const v = anim.values
    const amount: AvestruzAmount = { legs: v.legs ?? 1, neck: v.neck ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    let pose: AvestruzPose
    if (freeze) pose = at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw)
    else {
      pose = CLIPS[clip](anim.time, cfg.headYaw, amount)
      if (clip === 'idle') {
        const k = anim.playing ? 1 - Math.exp(-step * 6) : 1
        const l = looks.current
        looks.current = [l[0] + (pose.headYaw - l[0]) * k, l[1] + (pose.nod - l[1]) * k, l[2] + (pose.tilt - l[2]) * k]
        pose = { ...pose, headYaw: looks.current[0], nod: looks.current[1], tilt: looks.current[2] }
      }
    }
    applyPose(rig.bones, pose, bird.rig)
    wingPose(rig.bones, rig.open, rig.hand, pose, bird.rig, bird.wings.wrist)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      const k = Math.max(0.6, 1 - pose.bob * 2)
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          bird.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.15, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.0, 1.4]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function AvestruzStage({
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
  view: AvestruzView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: AvestruzMesh
  /** start with the panel's "Mesh only" on */
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | run) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], cam: cam ?? VIEWS[view].cam, target: target ?? VIEWS[view].target }), [view, cam, target])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(AVESTRUZ_ANIM, { hidden: freeze, clip })
  // ?wire=1: "Mesh only" on from the start (the panel's checkbox still turns it off)
  useEffect(() => {
    if (wire) anim.wire = true
  }, [wire, anim])
  const eye = useMemo(() => eyeStyle(EYE_SCALE, hex(SKIN_COLOR)), [])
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
      <Canvas key={`${view}-${paper}-${knobs}-${cfg.cam.join(',')}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <AvestruzBody cfg={cfg} freeze={freeze} at={at} eye={eye} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
