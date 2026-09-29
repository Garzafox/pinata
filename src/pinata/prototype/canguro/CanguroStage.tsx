// PROTOTYPE — el canguro on a plain stage (?view=side|threequarter|front|withfox, ?clip=hop|idle|eat|box, ?freeze=1,
// ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// ?scheme=lavanda|alebrije picks the colours (also picked in the panel, which swaps the model in place), each baked on
// its own (see ./canguro.ts). Same paper, lights and eye as
// the fox and the venado so they read as one world; `withfox` stands it next to the fox. ?paper=relief (default: the
// tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts); ?flaps=1|0 turns the
// silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default) | full (the mesher's whole grid).
// The eat clip's paper grass tuft is shown for that clip only, brought up to where the lowered mouth bites (worked
// out on the rig).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import { grassTuft } from '../paper/grass'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BITES,
  BONE_PARENT,
  BONES,
  BOX,
  CANGURO_PAPER,
  type Canguro,
  type CanguroAmount,
  type CanguroPose,
  type CanguroScheme,
  EAT,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  applyPose,
  blinkAt,
  boxPose,
  eatPose,
  hopPose,
  idlePose,
  SCHEME_OPTIONS,
  schemeColor,
} from './canguro'
import s from './Canguro.module.css'

export type CanguroView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the kangaroo stands (world) and its heading (rad about y; 0 = nose toward +x) */
  canguro: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward its left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the claws and soles (the nose pad, nostrils and mouth are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`
const shade = (c: readonly number[], k: number) => hex(c.map((v) => v * k))

/**
 * Big dark eyes (a deep brown iris nearly filling them) with one slim rim a shade darker than the coat, looking ahead;
 * an upper lid in the coat's colour tucked up out of sight at rest that comes down to blink. Half the segments, front
 * halves only, merged.
 */
const eyeStyle = (scale: number, scheme: CanguroScheme): EyeStyle => {
  const coat = schemeColor(scheme, 'body')
  return {
    scale,
    mound: false,
    iris: 0.86,
    pupil: 0.56,
    lid: { color: hex(coat), cover: 0.14, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [shade(coat, 0.42), shade(coat, 0.8)],
    rimTube: 0.0026,
    rimRadius: 0.056,
    innerTube: 0,
    irisColor: '#2a1610',
    slide: 0.35,
    converge: 0.2,
    detail: 0.5,
    front: true,
  }
}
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
const EYE_HIDE = 0.0

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a warm pale sand the reds, greys and turquoise read against */
const SAND = '#efe9da'

const VIEWS: Record<CanguroView, ViewConfig> = {
  side: { bg: SAND, cam: [-0.55, 1.2, 7.4], target: [-0.55, 1.05, 0], fov: 30, canguro: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: SAND, cam: [4.4, 2.3, 4.6], target: [-0.25, 1.02, 0], fov: 30, canguro: AT_ORIGIN, fox: null, headYaw: 0.15 },
  front: { bg: '#e6e2f4', cam: [8.2, 1.45, 0], target: [0, 1.08, 0], fov: 22, canguro: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // near eye level, so their heights compare honestly
    cam: [0.2, 1.5, 9.2],
    target: [-0.7, 1.0, 0],
    fov: 36,
    canguro: { pos: [0.5, 0, 0.3], yaw: 0 },
    // beside the kangaroo's tail, at about the same depth, both facing the same way
    fox: [-2.9, 0, 0.3],
    headYaw: 0.15,
  },
}

/** The animation panel: which clip, and how much of each motion (see hopPose / idlePose / eatPose / boxPose). */
const CANGURO_ANIM: AnimSpec = {
  pinata: 'canguro',
  clips: [
    { key: 'hop', label: 'Hop' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat grass' },
    { key: 'box', label: 'Box' },
  ],
  duration: EAT,
  channels: [
    { key: 'legs', label: 'Legs & feet', value: 1 },
    { key: 'body', label: 'Body', value: 1 },
    { key: 'head', label: 'Head & jaw', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'arms', label: 'Arms', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS: Record<string, (t: number, headYaw?: number, a?: CanguroAmount) => CanguroPose> = { hop: hopPose, idle: idlePose, eat: eatPose, box: boxPose }
void BOX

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
function canguroSkin(canguro: Canguro, scheme: CanguroScheme, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = canguro.eyes.map((e) => ({ p: e.p, r: 0.085 * canguro.eyeScale }))
    const p = stripPaper(canguro.tiles, strips, CANGURO_PAPER(scheme), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(canguro.tiles, tiles, CANGURO_PAPER(scheme), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

export type CanguroMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function CanguroBody({
  mesh,
  scheme,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  scheme: CanguroScheme
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  mesh: CanguroMesh
}) {
  const baked = useBaked('canguro', scheme, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a scheme picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<{ canguro: Canguro; scheme: CanguroScheme } | null>(null)
  if (baked && last.current?.canguro !== baked) last.current = { canguro: baked, scheme }
  const shown = last.current
  return shown ? <CanguroModel {...props} canguro={shown.canguro} scheme={shown.scheme} /> : null
}

function CanguroModel({
  cfg,
  freeze,
  at,
  canguro,
  scheme,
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
  canguro: Canguro
  scheme: CanguroScheme
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eye = useMemo(() => eyeStyle(canguro.eyeScale, scheme), [canguro, scheme])
  const rig = useMemo(() => {
    const skin = canguroSkin(canguro, scheme, paper, look, tileLook)
    const pv = canguro.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(canguro.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(canguro.body, m)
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
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: canguro.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // where the front of the mouth is at the second bite (the rig posed there once): the grass tuft's top goes there
    applyPose(bones, eatPose(BITES[1]!), canguro)
    group.updateMatrixWorld(true)
    const bite = new THREE.Vector3(...canguro.bite).applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    applyPose(bones, FROZEN, canguro)
    group.updateMatrixWorld(true)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, bite: [bite.x, bite.y, bite.z] as V3, dispose }
  }, [canguro, scheme, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => canguro.body.dispose(), [canguro])

  // the camera in the kangaroo's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.canguro.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.canguro.yaw),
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
    canguro.eyes.forEach((e, i) => {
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

  // the eat clip's grass: a tall tuft whose top is just inside the lowered mouth (its blades are mostly ~0.85 of its
  // height), a little ahead of it
  const grass = useMemo(() => grassTuft({ x: rig.bite[0] + 0.035, h: (rig.bite[1] + 0.02) / 0.85 }), [rig])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount: CanguroAmount = { legs: v.legs ?? 1, body: v.body ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, arms: v.arms ?? 1, tail: v.tail ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'hop'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, canguro)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      // the shadow shrinks as the body leaves the ground
      const k = Math.max(0.5, 1 - Math.max(0, pose.y) * 1.1)
      shadow.current.scale.set(k, k, k)
      shadow.current.position.x = -0.35 + pose.x
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.canguro.pos} rotation-y={cfg.canguro.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, a new scheme) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          canguro.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.35, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.9, 1.1]} />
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
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function CanguroStage({
  view,
  scheme,
  onScheme,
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
  view: CanguroView
  scheme: CanguroScheme
  /** a scheme picked in the panel (the route puts it in ?scheme=) */
  onScheme: (v: CanguroScheme) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CanguroMesh
  knobs?: string
  /** the animation to start with (hop | idle | eat | box) */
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
  // the panel's picker: the colour schemes
  const variants = useMemo<AnimVariants>(() => ({ options: SCHEME_OPTIONS, value: scheme, onChange: (k) => onScheme(k as CanguroScheme) }), [scheme, onScheme])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(CANGURO_ANIM, { hidden: freeze, clip, variants })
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
      {/* (no scheme in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CanguroBody cfg={cfg} freeze={freeze} at={at} scheme={scheme} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} mesh={mesh} />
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
