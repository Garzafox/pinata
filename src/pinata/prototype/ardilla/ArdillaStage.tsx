// PROTOTYPE — la ardilla on a plain stage (?view=side|threequarter|front|withfox, ?clip=bound|idle|eat|alarma,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the
// animation panel. One design: the real squirrel's shape with a big flecos-edged plume, in caramel and butter cream
// with pastel bands (see ./ardilla.ts). Same paper, lights and eye as the fox and the canguro so they read as one world; `withfox` sits it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default) | full.
// The eat clip's paper acorn is shown for that clip only, held between the fore paws (placed from the hands' bones
// every frame); the upper incisors are a small piece on the head, seated behind the upper lip.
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
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  ALARM,
  ARDILLA_PAPER,
  type Ardilla,
  type ArdillaAmount,
  type ArdillaPose,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  FORE_BONES,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  alarmPose,
  applyPose,
  blinkAt,
  boundPose,
  eatPose,
  idlePose,
  coatColor,
} from './ardilla'
import s from './Ardilla.module.css'

export type ArdillaView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the squirrel sits (world) and its heading (rad about y; 0 = nose toward +x) */
  ardilla: { pos: V3; yaw: number }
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
 * Big dark eyes (a near-black brown iris filling them) with one slim dark rim, set flush in the pale ring painted round
 * them; an upper lid in the ring's colour tucked up out of sight at rest that comes down to blink. Half the segments,
 * front halves only, merged.
 */
const eyeStyle = (scale: number): EyeStyle => {
  const ring = coatColor('ring')
  const coat = coatColor('back')
  return {
    scale,
    mound: false,
    iris: 0.9,
    pupil: 0.6,
    lid: { color: hex(ring), cover: 0.14, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [shade(coat, 0.32), shade(coat, 0.6)],
    rimTube: 0.0032,
    rimRadius: 0.056,
    innerTube: 0,
    irisColor: '#1c120c',
    slide: 0.3,
    converge: 0.15,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (few kept, see FLAP_KEEP; the tail's edge more). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.028, length: 0.032, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = -0.05

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a warm pale sand the rufous, greys and terracotta read against */
const SAND = '#efe9da'

const VIEWS: Record<ArdillaView, ViewConfig> = {
  side: { bg: SAND, cam: [-0.12, 0.42, 2.6], target: [-0.12, 0.34, 0], fov: 30, ardilla: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: SAND, cam: [1.5, 0.78, 1.6], target: [-0.1, 0.33, 0], fov: 30, ardilla: AT_ORIGIN, fox: null, headYaw: 0.2 },
  front: { bg: '#e4eef2', cam: [2.9, 0.5, 0], target: [0, 0.36, 0], fov: 22, ardilla: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // near the fox's eye level, so their heights compare honestly
    cam: [-0.6, 0.9, 6.7],
    target: [-0.6, 0.66, 0],
    fov: 34,
    ardilla: { pos: [0.95, 0, 0.3], yaw: 0 },
    // in front of the squirrel's tail, at the same depth, both facing the same way
    fox: [-1.15, 0, 0.3],
    headYaw: 0.2,
  },
}

/** The animation panel: which clip, and how much of each motion (see boundPose / idlePose / eatPose / alarmPose). */
const ARDILLA_ANIM: AnimSpec = {
  pinata: 'ardilla',
  clips: [
    { key: 'bound', label: 'Bound' },
    { key: 'idle', label: 'Idle (sit up)' },
    { key: 'eat', label: 'Eat a nut' },
    { key: 'alarma', label: 'Alarm (tail flag)' },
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

const CLIPS: Record<string, (t: number, headYaw?: number, a?: ArdillaAmount) => ArdillaPose> = { bound: boundPose, idle: idlePose, eat: eatPose, alarma: alarmPose }
void ALARM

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
function ardillaSkin(ardilla: Ardilla, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = ardilla.eyes.map((e) => ({ p: e.p, r: 0.085 * ardilla.eyeScale }))
    const p = stripPaper(ardilla.tiles, strips, ARDILLA_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(ardilla.tiles, tiles, ARDILLA_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The upper incisors: two small rounded cream plates side by side, merged into one mesh on the head. */
function incisors(t: Ardilla['teeth']) {
  const geo = new THREE.SphereGeometry(1, 8, 6)
  const fwd = new THREE.Vector3(...t.inward).negate()
  const up = new THREE.Vector3(...t.up)
  const side = new THREE.Vector3().crossVectors(fwd, up).normalize()
  const basis = new THREE.Matrix4().makeBasis(side, up, fwd)
  const parts = [-1, 1].map((k) => {
    const g = geo.clone()
    g.scale(t.size[0], t.size[1], t.size[2])
    g.applyMatrix4(basis)
    g.translate(t.p[0] + side.x * k * t.size[0] * 1.05, t.p[1] + side.y * k * t.size[0] * 1.05, t.p[2] + side.z * k * t.size[0] * 1.05)
    return g
  })
  const merged = new THREE.BufferGeometry()
  const pos: number[] = []
  const nrm: number[] = []
  const idx: number[] = []
  for (const g of parts) {
    const base = pos.length / 3
    pos.push(...(g.attributes.position!.array as Float32Array))
    nrm.push(...(g.attributes.normal!.array as Float32Array))
    for (const i of g.index!.array) idx.push(base + i)
    g.dispose()
  }
  geo.dispose()
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  merged.setIndex(idx)
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: '#f4ead2', roughness: 0.6 }))
  return mesh
}

/** The eat clip's paper acorn: a faceted tan nut under a darker scaly cap with a stem (a few segments, flat shaded). */
function acorn(size: number) {
  const g = new THREE.Group()
  const nut = new THREE.Mesh(new THREE.SphereGeometry(size, 9, 7), new THREE.MeshStandardMaterial({ color: '#d29a52', roughness: 0.9, flatShading: true }))
  nut.scale.set(0.9, 1.15, 0.9)
  const capMat = new THREE.MeshStandardMaterial({ color: '#7a4a26', roughness: 1, flatShading: true })
  const cap = new THREE.Mesh(new THREE.SphereGeometry(size * 1.02, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2), capMat)
  cap.position.y = size * 0.42
  cap.scale.set(1.02, 0.6, 1.02)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.12, size * 0.16, size * 0.45, 5), capMat)
  stem.position.y = size * 1.15
  g.add(nut, cap, stem)
  const dispose = () => {
    nut.geometry.dispose()
    ;(nut.material as THREE.Material).dispose()
    cap.geometry.dispose()
    stem.geometry.dispose()
    capMat.dispose()
  }
  return { group: g, dispose }
}

export type ArdillaMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function ArdillaBody({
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
  mesh: ArdillaMesh
}) {
  const ardilla = useBaked('ardilla', OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return ardilla ? <ArdillaModel {...props} ardilla={ardilla} /> : null
}

function ArdillaModel({
  cfg,
  freeze,
  at,
  ardilla,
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
  ardilla: Ardilla
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eye = useMemo(() => eyeStyle(ardilla.eyeScale), [ardilla])
  const rig = useMemo(() => {
    const skin = ardillaSkin(ardilla, paper, look, tileLook)
    const pv = ardilla.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(ardilla.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(ardilla.body, m)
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
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: ardilla.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const teeth = incisors(ardilla.teeth)
    attach[HEAD_BONE]!.add(teeth)
    const nutR = 0.028 * Math.sqrt(ardilla.eyeScale / 0.36)
    const nut = acorn(nutR)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes, nut.group)
    applyPose(bones, FROZEN, ardilla)
    group.updateMatrixWorld(true)
    const dispose = () => {
      skin.dispose()
      teeth.geometry.dispose()
      ;(teeth.material as THREE.Material).dispose()
      nut.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, attach, headAttach: attach[HEAD_BONE]!, nut: nut.group, nutR, dispose }
  }, [ardilla, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => ardilla.body.dispose(), [ardilla])

  // the camera in the squirrel's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.ardilla.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.ardilla.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    ardilla.eyes.forEach((e, i) => {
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
  /** the acorn between the fore paws (the hands' centres as the forearms are posed), a little above them */
  const placeNut = () => {
    const [l, r] = ardilla.paws
    tmp.a.set(...l!).applyMatrix4(rig.attach[FORE_BONES[0]]!.matrixWorld)
    tmp.b.set(...r!).applyMatrix4(rig.attach[FORE_BONES[1]]!.matrixWorld)
    tmp.a.add(tmp.b).multiplyScalar(0.5)
    rig.group.worldToLocal(tmp.a)
    rig.nut.position.set(tmp.a.x + 0.004, tmp.a.y + rig.nutR * 0.9, tmp.a.z)
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount: ArdillaAmount = { legs: v.legs ?? 1, body: v.body ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, arms: v.arms ?? 1, tail: v.tail ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'bound'
    const fn = CLIPS[clip]!
    // frozen: the sitting pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, ardilla)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen sitting pose keeps them open
    updateLids(still ? 0 : blinkAt(time))
    rig.nut.visible = clip === 'eat' && !still
    if (rig.nut.visible) placeNut()
    if (shadow.current) shadow.current.position.x = -0.12 + pose.x + (clip === 'bound' && !still ? 0.1 : 0)
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.ardilla.pos} rotation-y={cfg.ardilla.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload)
          would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          ardilla.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.12, 0.002, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.95, 0.5]} />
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

export function ArdillaStage({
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
  view: ArdillaView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: ArdillaMesh
  knobs?: string
  /** the animation to start with (bound | idle | eat | alarma) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the sitting pose */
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
  // frozen (screenshots): no panel, the sitting pose
  const { controls: anim, panel } = useAnimControls(ARDILLA_ANIM, { hidden: freeze, clip })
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
        <ArdillaBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} mesh={mesh} />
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
