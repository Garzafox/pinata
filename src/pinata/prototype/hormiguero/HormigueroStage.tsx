// PROTOTYPE — el oso hormiguero on a plain stage (?variant=AA|AB|AC|BA|BB|BC: the six kept variants, a shape then its
// colours, also picked in the panel, which swaps the model in place; ?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|stand, ?freeze=1, ?at=<s>: with freeze, the clip
// held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the burro and the fox so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and the mane's cards on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 draws the triangles' edges.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EAT_REACH_AT,
  FROZEN,
  HAND_BONE,
  HEAD_BONE,
  type Hormiguero,
  type HormigueroPose,
  type HormigueroShape,
  type HormigueroVariant,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  applyPose,
  eatPose,
  hormigueroPaper,
  idlePose,
  paletteColor,
  shapeOf,
  standPose,
  walkPose,
} from './hormiguero'
import s from './Hormiguero.module.css'

export type HormigueroView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the anteater stands (world) and its heading (rad about y; 0 = snout toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the nose cap and the claws (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: readonly [number, number, number]) => `#${c.map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`
const shadeHex = (c: readonly [number, number, number], k: number) => hex([c[0] * k, c[1] * k, c[2] * k])

/**
 * Small, calm eyes (A: a dark iris filling most of the eyeball, a level lid in the head's colour) or the toy's big
 * round ones (B: white round a brown iris, a light lid); one slim rim in a darker tone of the head. The lid comes down
 * to blink. Half the segments, front halves, merged.
 */
const eyeStyle = (scale: number, variant: HormigueroVariant): EyeStyle => {
  const head = paletteColor(variant, 'head')
  const toy = shapeOf(variant) === 'B'
  return {
    scale,
    mound: false,
    iris: toy ? 0.66 : 0.84,
    pupil: toy ? 0.5 : 0.55,
    lid: { color: hex(head), cover: toy ? 0.1 : 0.2, depth: 1, line: { color: shadeHex(head, 0.55), width: 0.04 } },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [shadeHex(head, 0.5), shadeHex(head, 1.1)],
    rimTube: toy ? 0.0034 : 0.0026,
    rimRadius: toy ? 0.06 : 0.056,
    innerTube: 0,
    irisColor: toy ? '#3a1c10' : '#24140c',
    slide: 0.5,
    converge: 0.25,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn (rad): open at its cover, shut for a blink */
const LID_TURN = { open: 0, shut: 1.3 }
/** blinks: how shut the eyes are at time t (0 open … 1 shut), every 3–4 s at uneven gaps, one double */
const BLINKS = [1.1, 4.7, 8.2, 8.5, 11.9]
const BLINK_PERIOD = 13.6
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
/** the mane's coarse hair: thin, curled strips */
const MANE_CARD_LOOK: FlapLook = { width: 0.022, length: 0.07, curl: 0.35, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.0

/** Each shape's framing: the body's middle (x) and how far back the cameras stand (A is long). */
const FRAME: Record<HormigueroShape, { cx: number; zoom: number; nose: number; foxGap: number }> = {
  A: { cx: -0.28, zoom: 1.22, nose: 1.3, foxGap: 2.4 },
  B: { cx: -0.05, zoom: 0.9, nose: 0.97, foxGap: 1.9 },
}

/** The six kept variants (the user's picks: a shape, then the colours it wears): the panel's names. */
export const HORMIGUERO_VARIANTS: { key: HormigueroVariant; label: string }[] = [
  { key: 'AA', label: 'Oso hormiguero gigante (AA)' },
  { key: 'AB', label: 'Gigante, lila (AB)' },
  { key: 'AC', label: 'Gigante, chaleco de fiesta (AC)' },
  { key: 'BA', label: 'Juguete, gris pardo (BA)' },
  { key: 'BB', label: 'Hormiguero juguete (BB)' },
  { key: 'BC', label: 'Juguete, chaleco de fiesta (BC)' },
]

function viewOf(view: HormigueroView, shape: HormigueroShape): ViewConfig {
  const F = FRAME[shape]
  const at = (target: V3, cam: V3, k = F.zoom): { target: V3; cam: V3 } => {
    const t: V3 = [target[0] + F.cx, target[1], target[2]]
    return { target: t, cam: [t[0] + (cam[0] - target[0]) * k, t[1] + (cam[1] - target[1]) * k, t[2] + (cam[2] - target[2]) * k] }
  }
  const origin = { pos: [0, 0, 0] as V3, yaw: 0 }
  switch (view) {
    case 'side':
      return { bg: '#ffffff', ...at([0, 0.5, 0], [0, 0.6, 5.0]), fov: 30, at: origin, fox: null, headYaw: -0.12 }
    case 'threequarter':
      return { bg: '#ffffff', ...at([0.05, 0.45, 0], [3.1, 1.75, -3.3]), fov: 30, at: origin, fox: null, headYaw: -0.15 }
    case 'front':
      return { bg: '#ffffff', cam: [F.nose + 3.3, 1.0, 0], target: [F.nose - 0.7, 0.45, 0], fov: 30, at: origin, fox: null, headYaw: 0 }
    case 'withfox':
      // the fox ahead of it and a little further from the camera, both facing the same way
      return {
        bg: '#8ec9f0',
        cam: [1.0, 2.5, -6.6],
        target: [0.5, 0.5, 0.2],
        fov: 39,
        at: { pos: [-0.6, 0, -0.45], yaw: 0 },
        fox: [-0.6 + F.foxGap, 0, 0.75],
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

/** The deepest band of MOUTH_INK (the back of the O's tunnel) drawn flat, after the lights (the burro's). */
function flatMouth(material: THREE.Material) {
  const deepest = MOUTH_INK.length - 1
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

function skinOf(h: Hormiguero, paper: PaperMode, strips: StripLook, tiles: TileLook, scale: number) {
  if (paper === 'strips') {
    const keepOff = h.eyes.map((e) => ({ p: e.p, r: 0.085 * scale }))
    const p = stripPaper(h.tiles, strips, hormigueroPaper(h.variant), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(h.tiles, tiles, hormigueroPaper(h.variant), { bare: BARE, ink: MOUTH_INK, shade: true })
  flatMouth(material)
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/**
 * A paper anthill (an ants' nest mound): a low lathe dome of stepped rings in earth and ochre papers, a little lumpy,
 * `R` across and `H` high, with a dark torn hole in its top (a sunk dark ball), shown for the eat clip only.
 */
function anthill(R: number, H: number) {
  const rows = 12
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= rows; i++) {
    const k = i / rows
    pts.push(new THREE.Vector2(Math.max(0.004, R * Math.max(0, 1 - k ** 1.5) ** 0.7 * (1 + 0.035 * Math.sin(i * 2.3))), k * H))
  }
  const geo = new THREE.LatheGeometry(pts, 20)
  const colors: number[] = []
  const pos = geo.attributes.position as THREE.BufferAttribute
  const bands = [new THREE.Color('#b9744a'), new THREE.Color('#cf9a5c'), new THREE.Color('#a8603c')]
  for (let v = 0; v < pos.count; v++) {
    const c = bands[Math.floor((pos.getY(v) / H) * 5) % bands.length]!
    colors.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })
  const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), new THREE.MeshBasicMaterial({ color: '#1a0e0a' }))
  const group = new THREE.Group()
  group.add(new THREE.Mesh(geo, mat), hole)
  return {
    group,
    hole,
    dispose: () => {
      geo.dispose()
      mat.dispose()
      hole.geometry.dispose()
      ;(hole.material as THREE.Material).dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion. */
const ANIM: AnimSpec = {
  pinata: 'hormiguero',
  clips: [
    { key: 'walk', label: 'Knuckle walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'stand', label: 'Defensive stand' },
  ],
  duration: 10,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'tongue', label: 'Tongue', value: 1, only: ['eat'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

export type HormigueroMesh = 'simple' | 'full'

interface BodyProps {
  variant: HormigueroVariant
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: HormigueroMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function HormigueroBody({ mesh, ...props }: BodyProps) {
  const h = useBaked('hormiguero', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return h ? <HormigueroModel {...props} h={h} /> : null
}

function HormigueroModel({ variant, cfg, freeze, at, h, paper, flaps, wire, look, tileLook, anim }: Omit<BodyProps, 'mesh'> & { h: Hormiguero }) {
  const style = useMemo(() => eyeStyle(h.eyeScale, h.variant), [h])
  const clips = useMemo(
    () => ({
      walk: walkPose,
      idle: idlePose,
      eat: (t: number, yaw?: number, a?: Parameters<typeof eatPose>[2]) => eatPose(t, yaw, a, h.reach),
      stand: standPose,
    }),
    [h],
  )
  const rig = useMemo(() => {
    const skin = skinOf(h, paper, look, tileLook, h.eyeScale)
    const piv = h.rig.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = piv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : piv[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(h.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the tongue rides the same skeleton (its own chain)
    const tongueMat = new THREE.MeshStandardMaterial({ color: '#e8708e', roughness: 0.55 })
    const tongue = new THREE.SkinnedMesh(h.tongue, tongueMat)
    tongue.bind(skeleton, body.bindMatrix)
    tongue.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(h.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(h.body, wireMaterial)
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
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) => [
            { flaps: h.flaps[i]!, look: OUTLINE.look, parent: attach[i]! },
            { flaps: h.cards[i]!, look: MANE_CARD_LOOK, parent: attach[i]! },
          ]),
        )
      : []
    const group = new THREE.Group()
    group.add(body, tongue, ...shells, ...flapMeshes)
    // where the mouth is with the snout deepest in the anthill (forward kinematics, the group still at the origin)
    applyPose(bones, eatPose(EAT_REACH_AT, 0, undefined, h.reach), h.rig)
    group.updateMatrixWorld(true)
    const reach = new THREE.Vector3(...h.rig.mouth).applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    // the hole a little ahead of the mouth along the snout: the tongue flicks down into it, in view
    reach.add(new THREE.Vector3(...h.rig.tongueDir).transformDirection(attach[HEAD_BONE]!.matrixWorld).multiplyScalar(0.08))
    applyPose(bones, FROZEN, h.rig)
    const dispose = () => {
      skin.dispose()
      tongueMat.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, reach, dispose }
  }, [h, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => (h.body.dispose(), h.tongue.dispose()), [h])

  // the anthill, placed by the mouth's reach: a dome whose top, just behind its peak, is where the snout points (the
  // hole), reaching back toward the fore feet as far as it may, so the left claw rips at its near side
  const hill = useMemo(() => {
    const m = rig.reach
    const wrist = h.rig.pivots[HAND_BONE]![0]
    const back = 0.1
    const c = m.x + back
    const R = Math.min(0.6, Math.max(0.22, c - (wrist + 0.3)))
    // the dome's height at `back` from its axis is the hole's (see anthill's profile)
    const k = (1 - (back / R) ** (1 / 0.7)) ** (1 / 1.5)
    const H = Math.max(0.08, m.y / k)
    const a = anthill(R, H)
    a.group.position.set(c, 0, m.z)
    a.hole.position.set(-back, m.y, 0)
    a.hole.scale.set(0.045, 0.028, 0.045)
    return a
  }, [rig, h])
  useEffect(() => () => hill.dispose(), [hill])

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // an eye turned away from the camera hides (checked every frame against the live camera)
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    h.eyes.forEach((e, i) => {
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

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, tongue: v.tongue ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in clips ? (anim.clip as keyof typeof clips) : 'walk'
    const still = freeze && at === undefined
    const time = freeze ? (at ?? 0) : anim.time
    const pose: HormigueroPose = still ? { ...FROZEN, headYaw: cfg.headYaw } : freeze ? clips[clip](time, cfg.headYaw) : clips[clip](time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, h.rig)
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * (still ? 0 : blinkAt(time))
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    hill.group.visible = clip === 'eat' && !still
    // the hole is torn open by the claw's rakes
    const u = (((freeze ? time : time * amount.rate) % EAT) + EAT) % EAT
    const torn = u < 1.25 ? 0.4 : u < 2.15 ? 0.7 : 1
    hill.hole.scale.set(0.045 * torn, 0.028, 0.045 * torn)
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const shape = shapeOf(variant)
  const len = shape === 'A' ? 3.4 : 2.0

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      <primitive object={hill.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          h.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={style} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[FRAME[shape].cx, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[len, 0.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function HormigueroStage({
  variant,
  onVariant,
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
  variant: HormigueroVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: HormigueroVariant) => void
  view: HormigueroView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: HormigueroMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | stand) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const base = viewOf(view, shapeOf(variant))
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, variant, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: HORMIGUERO_VARIANTS, value: variant, onChange: (k) => onVariant(k as HormigueroVariant) }),
    [variant, onVariant],
  )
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
      {/* (keyed by the shape, not the variant: its framing moves; a recolour swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${shapeOf(variant)}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <HormigueroBody
          variant={variant}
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
