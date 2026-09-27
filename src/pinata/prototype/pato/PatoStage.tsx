// PROTOTYPE — el pato on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|quack|flap,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: a camera of its own), with
// the animation panel.
// Same paper, lights and eye as the fox and the gallo so they read as one world; `withfox` stands it next to the fox.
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
  BARE_REGIONS,
  BODY_BONE,
  BONE_PARENT,
  BONES,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PATO_INK,
  type Pato,
  type PatoAmount,
  type PatoPose,
  REGIONS,
  applyPose,
  blinkAt,
  eatPose,
  flapPose,
  idlePose,
  PATO_PAPER,
  quackPose,
  walkPose,
  WING_BONES,
  WRIST,
  wingPose,
} from './pato'
import s from './Pato.module.css'

export type PatoView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the pato stands (world) and its heading (rad about y; 0 = bill toward +x) */
  pato: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the bill and the feet (the bill's yellow, nail, nostrils, gape and mouth are ink: see PATO_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/**
 * Small dark eyes (a deep brown iris filling most of the eyeball, a glint), one slim dark-green rim, looking ahead,
 * with an upper lid in the head's green tucked up out of sight at rest that comes down to blink. Half the segments,
 * front halves only, merged; the toy's eyes a little big (scale 0.7), the lid the head's green (a touch deeper to
 * match the lit tiles).
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.86,
  pupil: 0.52,
  lid: { color: lid, cover: 0.14, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#0b3326', '#5a8a74'],
  rimTube: 0.0028,
  rimRadius: 0.058,
  innerTube: 0,
  irisColor: '#3b2012',
  slide: 0.5,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
const EYE = eyeStyle(0.7, '#146c4e')
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (kept only on the back, the upper flanks and the
 * tail: see FLAP_KEEP in ./pato.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: the eyes sit high on the head's sides,
 * so the far one still shows past the bill's root and over the crown some way round from head-on */
const EYE_HIDE = -0.25

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a soft sky blue, so the pale flanks read */
const SKY = '#d3e8f5'

const VIEWS: Record<PatoView, ViewConfig> = {
  side: { bg: SKY, cam: [0, 0.72, 6.3], target: [0, 0.62, 0], fov: 30, pato: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: SKY, cam: [3.9, 2.2, -4.3], target: [0, 0.6, 0], fov: 30, pato: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: SKY, cam: [6.0, 1.25, 0], target: [0, 0.66, 0], fov: 30, pato: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.5, 2.4, -5.6],
    target: [-0.62, 0.72, -0.95],
    fov: 39,
    // a little nearer the camera than the fox, so the two read at their real sizes
    pato: { pos: [0.55, 0, -0.35], yaw: 0 },
    fox: [-1.6, 0, -1.45],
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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper. */
function patoSkin(pato: Pato, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const colors = PATO_PAPER
  if (paper === 'strips') {
    const keepOff = pato.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(pato.tiles, strips, colors, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: () => p.dispose() }
  }
  const { material, texture } = tileMaterial(pato.tiles, tiles, colors, { bare: BARE, ink: PATO_INK, shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The wings' paper: always the tile mosaic (they are rigid pieces of their own, see PatoWings in ./pato.ts). */
function wingSkin(pato: Pato, tiles: TileLook) {
  const { material, texture } = tileMaterial(pato.wings.tiles, tiles, PATO_PAPER, { bare: BARE, shade: true })
  return {
    material: material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / quackPose /
 * flapPose). */
const PATO_ANIM: AnimSpec = {
  pinata: 'pato',
  clips: [
    { key: 'walk', label: 'Waddle' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Dabble (eat)' },
    { key: 'quack', label: 'Quack' },
    { key: 'flap', label: 'Flap wings' },
  ],
  duration: 6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body (roll, bob)', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'quack', 'flap'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, quack: quackPose, flap: flapPose } as const

export type PatoMesh = 'simple' | 'full'

function PatoBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: PatoMesh
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const pato = useBaked('pato', EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return pato ? <PatoModel {...props} pato={pato} /> : null
}

function PatoModel({
  cfg,
  freeze,
  at,
  pato,
  paper,
  flaps,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  pato: Pato
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const rig = useMemo(() => {
    const skin = patoSkin(pato, paper, look, tileLook)
    const pivots = pato.rig.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(pato.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(pato.body, m)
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
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: pato.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the wings, one mesh: each folded plate rides its wing bone (in rest-pose coordinates, about the bone's pivot); each
    // open wing a bone of its own on the body at the shoulder (its pieces in the open frame, the midsurface on openY),
    // its hand a bone on it at the wrist (see wingPose)
    const wingPaper = wingSkin(pato, tileLook)
    const oy = pato.wings.openY
    const open: [THREE.Bone, THREE.Bone] = [new THREE.Bone(), new THREE.Bone()]
    const hand: [THREE.Bone, THREE.Bone] = [new THREE.Bone(), new THREE.Bone()]
    open.forEach((o, i) => {
      bones[BODY_BONE]!.add(o)
      o.add(hand[i]!)
    })
    const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
    const wingBones = WING_BONES.map((n) => (n === 'openL' ? open[0] : n === 'openR' ? open[1] : n === 'handL' ? hand[0] : n === 'handR' ? hand[1] : bones[BONES.indexOf(n)]!))
    const inverses = WING_BONES.map((n) => {
      if (n === 'wingL' || n === 'wingR') {
        const pv = pivots[BONES.indexOf(n)]!
        return at(-pv[0], -pv[1], -pv[2])
      }
      if (n === 'openL' || n === 'openR') return at(0, -oy, 0)
      return at(0, -oy, n === 'handL' ? -WRIST : WRIST)
    })
    const wings = new THREE.SkinnedMesh(pato.wings.geo, wingPaper.material)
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
  }, [pato, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => pato.body.dispose(), [pato])

  // the camera in the pato's rest space (the eyes look forward, but Eye takes it)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.pato.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.pato.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it (and its lid with it), every frame against
  // the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    pato.eyes.forEach((e, i) => {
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

  // a tuft of grass to dabble in, only for the eat clip: under the bill's tip at the bottom of the dip (the dip's pose
  // put on the rig once to find it), tall enough that the bill chatters in its top
  const grass = useMemo(() => {
    applyPose(rig.bones, eatPose(1.5), pato.rig)
    rig.group.updateMatrixWorld(true)
    const tip = new THREE.Vector3(...pato.billTip).applyMatrix4(rig.headAttach.matrixWorld)
    return grassTuft({ x: tip.x - 0.02, h: tip.y + 0.07 })
  }, [pato, rig])
  useEffect(() => () => grass.dispose(), [grass])

  // the idle's looks: the head turns toward each new target and holds (damped by time; paused or scrubbed, straight
  // to it)
  const looks = useRef<[number, number, number]>([0, 0, 0])
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    const step = advance(anim, dt)
    const v = anim.values
    const amount: PatoAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    let pose: PatoPose
    if (freeze) pose = at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw)
    else {
      pose = CLIPS[clip](anim.time, cfg.headYaw, amount)
      if (clip === 'idle') {
        const k = anim.playing ? 1 - Math.exp(-step * 7) : 1
        const l = looks.current
        looks.current = [l[0] + (pose.headYaw - l[0]) * k, l[1] + (pose.nod - l[1]) * k, l[2] + (pose.tilt - l[2]) * k]
        pose = { ...pose, headYaw: looks.current[0], nod: looks.current[1], tilt: looks.current[2] }
      }
    }
    applyPose(rig.bones, pose, pato.rig)
    wingPose(rig.bones, rig.open, rig.hand, pose, pato.rig)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.pato.pos} rotation-y={cfg.pato.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          pato.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.4, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function PatoStage({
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
  view: PatoView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: PatoMesh
  /** start with the panel's "Mesh only" on */
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | quack | flap) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], cam: cam ?? VIEWS[view].cam, target: target ?? VIEWS[view].target }), [view, cam, target])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(PATO_ANIM, { hidden: freeze, clip })
  // ?wire=1: "Mesh only" on from the start (the panel's checkbox still turns it off)
  useEffect(() => {
    if (wire) anim.wire = true
  }, [wire, anim])
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const at = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - at[0], cfg.cam[1] - at[1], cfg.cam[2] - at[2]]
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
        <PatoBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
