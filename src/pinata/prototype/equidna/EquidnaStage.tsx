// PROTOTYPE — la equidna on a plain stage (?palette=A|B|C: the colours, default C, also picked in the panel's Colours
// menu, which swaps the model in place; ?view=side|threequarter|front|withfox, ?clip=walk|dig|idle|eat, ?freeze=1,
// ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the burro and the fox so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 draws the triangles' edges.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  AMOUNT,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  FROZEN,
  HEAD_BONE,
  INK,
  MESH_SIMPLIFY,
  type Equidna,
  type EquidnaPalette,
  type EquidnaPose,
  REGIONS,
  applyPose,
  digPose,
  eatPose,
  equidnaPaper,
  idlePose,
  paletteColor,
  walkPose,
} from './equidna'
import s from './Equidna.module.css'

export type EquidnaView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the echidna stands (world) and its heading (rad about y; 0 = snout toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the snout and the claws (the O's lip and tunnel are ink) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: readonly [number, number, number]) => `#${c.map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`
const shadeHex = (c: readonly [number, number, number], k: number) => hex([c[0] * k, c[1] * k, c[2] * k])

/** Tiny dark eyes: a near-black iris filling the eyeball, a level lid in the fur's colour, one slim rim a darker tone of
 * the fur. The lid comes down to blink. Half the segments, front halves, merged. */
const eyeStyle = (scale: number, palette: EquidnaPalette): EyeStyle => {
  const fur = paletteColor(palette, 'body')
  return {
    scale,
    mound: false,
    iris: 0.9,
    pupil: 0.55,
    lid: { color: hex(fur), cover: 0.18, depth: 1, line: { color: shadeHex(fur, 0.55), width: 0.04 } },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [shadeHex(fur, 0.45), shadeHex(fur, 1.15)],
    rimTube: 0.0024,
    rimRadius: 0.056,
    innerTube: 0,
    irisColor: '#120c0a',
    slide: 0.5,
    converge: 0.25,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn (rad): open at its cover, shut for a blink */
const LID_TURN = { open: 0, shut: 1.3 }
/** blinks: how shut the eyes are at time t (0 open … 1 shut), every 3–4 s at uneven gaps, one double */
const BLINKS = [0.9, 4.3, 7.9, 8.2, 11.6]
const BLINK_PERIOD = 13.4
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
function blinkAt(t: number): number {
  const u = ((t % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD
  let shut = 0
  for (const b of BLINKS) {
    const d = u - b
    if (d < 0 || d > BLINK.close + BLINK.hold + BLINK.open) continue
    const k = d < BLINK.close ? d / BLINK.close : d < BLINK.close + BLINK.hold ? 1 : 1 - (d - BLINK.close - BLINK.hold) / BLINK.open
    shut = Math.max(shut, k * k * (3 - 2 * k))
  }
  return shut
}

/** Square, tile-sized paper flaps at the silhouette only (the burro's). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (high on the head: below zero) */
const EYE_HIDE = -0.15

/** The framing: its middle (x), how far back the cameras stand, where its nose is, the fox's distance, the target's height. */
const FRAME = { cx: 0.08, zoom: 0.5, nose: 0.6, foxGap: 1.45, ty: 0.22 }

/** The panel's Colours menu. */
const COLOUR_MENU: { key: EquidnaPalette; label: string }[] = [
  { key: 'A', label: 'A · Real brown' },
  { key: 'B', label: 'B · Pastel' },
  { key: 'C', label: 'C · Alebrije' },
]

function viewOf(view: EquidnaView): ViewConfig {
  const F = FRAME
  const at = (target: V3, cam: V3, k = F.zoom): { target: V3; cam: V3 } => {
    const t: V3 = [target[0] + F.cx, target[1], target[2]]
    return { target: t, cam: [t[0] + (cam[0] - target[0]) * k, t[1] + (cam[1] - target[1]) * k, t[2] + (cam[2] - target[2]) * k] }
  }
  const origin = { pos: [0, 0, 0] as V3, yaw: 0 }
  switch (view) {
    case 'side':
      return { bg: '#ffffff', ...at([0, F.ty, 0], [0, F.ty + 0.35, 5.0]), fov: 30, at: origin, fox: null, headYaw: -0.1 }
    case 'threequarter':
      return { bg: '#ffffff', ...at([0.05, F.ty, 0], [3.1, F.ty + 1.6, -3.3]), fov: 30, at: origin, fox: null, headYaw: -0.15 }
    case 'front':
      return { bg: '#ffffff', cam: [F.nose + 3.3 * F.zoom * 0.9, F.ty + 0.55 * F.zoom, 0], target: [F.nose - 0.5, F.ty * 0.9, 0], fov: 30, at: origin, fox: null, headYaw: 0 }
    case 'withfox':
      // the fox ahead of it and a little further from the camera, both facing the same way
      return {
        bg: '#8ec9f0',
        cam: [0.9, 2.2, -5.4],
        target: [0.55, 0.4, 0.2],
        fov: 39,
        at: { pos: [-0.4, 0, -0.45], yaw: 0 },
        fox: [-0.4 + F.foxGap, 0, 0.75],
        headYaw: -0.2,
      }
  }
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

/** The deepest band of the mouth ink (the back of the O's tunnel) drawn flat, after the lights (the burro's). */
function flatMouth(material: THREE.Material, deepest: number) {
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      {
        float aa = fwidth(vInk) * 0.75 + 1e-5;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor[${deepest}], 1.0 - smoothstep(uInkBelow[${deepest}] - aa, uInkBelow[${deepest}] + aa, vInk));
      }`,
    )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-flatmouth`
}

function skinOf(o: Equidna, paper: PaperMode, strips: StripLook, tiles: TileLook, scale: number) {
  if (paper === 'strips') {
    const keepOff = o.eyes.map((e) => ({ p: e.p, r: 0.085 * scale }))
    const p = stripPaper(o.tiles, strips, equidnaPaper(o.palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(o.tiles, tiles, equidnaPaper(o.palette), { bare: BARE, ink: INK, shade: true, line: true })
  flatMouth(material, INK.length - 1)
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The dig's heap of earth round the snout: a few squashed lumps of paper-brown soil, grown by the clip's `mound`. */
function dirtMound() {
  const group = new THREE.Group()
  const geo = new THREE.IcosahedronGeometry(1, 1)
  const mats = ['#7a5636', '#8e6640', '#6a4a2e'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }))
  // (x, z, radius, height): a main heap under the snout and clods thrown to either side
  const lumps: [number, number, number, number][] = [
    [0, 0, 0.13, 0.075],
    [-0.07, 0.09, 0.075, 0.045],
    [-0.06, -0.095, 0.08, 0.045],
    [0.08, 0.07, 0.055, 0.03],
    [0.07, -0.08, 0.05, 0.028],
  ]
  lumps.forEach(([x, z, r, h], i) => {
    const m = new THREE.Mesh(geo, mats[i % mats.length]!)
    m.position.set(x, 0, z)
    m.scale.set(r, h, r * 0.9)
    m.rotation.y = i * 1.3
    group.add(m)
  })
  return {
    group,
    dispose: () => {
      geo.dispose()
      for (const m of mats) m.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion. */
const ANIM: AnimSpec = {
  pinata: 'equidna',
  clips: [
    { key: 'walk', label: 'Waddle' },
    { key: 'dig', label: 'Dig in nose-first' },
    { key: 'idle', label: 'Idle (scratch)' },
    { key: 'eat', label: 'Eat (snout opens)' },
  ],
  duration: 9,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'body', label: 'Body sway', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

export type EquidnaMesh = 'simple' | 'full'

interface BodyProps {
  palette: EquidnaPalette
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: EquidnaMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function EquidnaBody({ mesh, ...props }: BodyProps) {
  const o = useBaked('equidna', props.palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a recolour picked in the panel: the last model stays up until the new one has baked)
  return o ? <EquidnaModel {...props} o={o} /> : null
}

function EquidnaModel({ cfg, freeze, at, o, paper, flaps, wire, look, tileLook, anim }: Omit<BodyProps, 'mesh'> & { o: Equidna }) {
  const style = useMemo(() => eyeStyle(o.eyeScale, o.palette), [o])
  const clips = useMemo(
    () => ({
      walk: walkPose,
      dig: digPose,
      idle: idlePose,
      eat: (t: number, yaw?: number, a?: Parameters<typeof eatPose>[2]) => eatPose(t, yaw, a, o.reach),
    }),
    [o],
  )
  const rig = useMemo(() => {
    const skin = skinOf(o, paper, look, tileLook, o.eyeScale)
    const piv = o.rig.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = piv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : piv[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(o.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(o.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(o.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = piv[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: o.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    applyPose(bones, FROZEN, o.rig)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [o, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => o.body.dispose(), [o])

  const mound = useMemo(() => {
    const m = dirtMound()
    m.group.position.set(o.rig.digAt[0], 0, o.rig.digAt[1])
    m.group.visible = false
    return m
  }, [o])
  useEffect(() => () => mound.dispose(), [mound])

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // an eye turned away from the camera hides (checked every frame against the live camera)
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    o.eyes.forEach((e, i) => {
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

  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? AMOUNT.legs, head: v.head ?? AMOUNT.head, body: v.body ?? AMOUNT.body, rate: v.rate ?? AMOUNT.rate }
    const clip = anim.clip in clips ? (anim.clip as keyof typeof clips) : 'walk'
    const still = freeze && at === undefined
    const time = freeze ? (at ?? 0) : anim.time
    const pose: EquidnaPose & { mound?: number } = still ? { ...FROZEN, headYaw: cfg.headYaw } : freeze ? clips[clip](time, cfg.headYaw) : clips[clip](time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, o.rig)
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * (still ? 0 : blinkAt(time))
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // the heap of dug earth, grown with the dig (from flat: a heap of zero height is hidden)
    const k = clip === 'dig' && !still ? (pose.mound ?? 0) : 0
    mound.group.visible = k > 0.02
    mound.group.scale.set(0.5 + 0.5 * k, k, 0.5 + 0.5 * k)
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      <primitive object={mound.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          o.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={style} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh position={[o.rig.cx, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[o.rig.len * 1.15, 0.75]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function EquidnaStage({
  palette,
  onPick,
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
  /** the colours */
  palette: EquidnaPalette
  /** colours picked in the panel (the route puts them in ?palette=) */
  onPick: (palette: EquidnaPalette) => void
  view: EquidnaView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: EquidnaMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | dig | idle | eat) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const base = viewOf(view)
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ label: 'Colours', options: COLOUR_MENU, value: palette, onChange: (k) => onPick(k as EquidnaPalette) }), [palette, onPick])
  const { controls: anim, panel } = useAnimControls(ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (a recolour swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <EquidnaBody
          palette={palette}
          cfg={cfg}
          freeze={freeze}
          at={at}
          paper={paper}
          flaps={showFlaps}
          mesh={mesh}
          wire={wire}
          look={look}
          tileLook={tileLook}
          anim={anim}
        />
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
