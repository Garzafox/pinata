// PROTOTYPE — el mono araña on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|hang,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the
// animation panel. ?variant=AA|AB|AC picks the kept colours on shape A (also picked in the panel, which swaps the model
// in place), each baked on its own (see ./mono.ts); ?crest=1 shows the optional crest (also the panel's Crest switch:
// its cards and ridge are their own meshes on the head bone, shown or hidden per frame, never rebaked). Same paper,
// lights and eye as the fox, the burro and the gorila so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
// The eat clip's paper fig (one draw call) lies on the ground until the right hand picks it up, then rides the hand to
// the mouth, a bite smaller each time; the hang clip's paper branch (one draw call) is shown for that clip only.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  ARM_BONES,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EAT_T,
  HANG_BRANCH,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MONO_AMOUNT,
  MONO_PAPER,
  MOUTH_INK,
  type Mono,
  type MonoAmount,
  type MonoPose,
  type MonoVariant,
  PALETTES,
  type Pivots,
  REGIONS,
  SHAPE,
  applyPose,
  blinkAt,
  eatPose,
  figLeft,
  frozenPose,
  hangBranchR,
  hangPose,
  idlePose,
  monoPivots,
  walkPose,
} from './mono'
import s from './Mono.module.css'

export type MonoView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the monkey stands (world) and its heading (rad about y; 0 = face toward +x) */
  mono: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the monkey's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/** the iris's colour: a warm dark honey */
const IRIS = '#8a4a1a'

/**
 * Big round primate eyes set close and forward, one slim plum rim lining the socket's lip, looking ahead with a small
 * slide, the upper lid in the face's colour (tucked up at rest, down to blink). Half the segments, front halves only,
 * merged: 2 draw calls each.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.9,
  pupil: 0.56,
  lid: { color: lid, cover: 0.12, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#3a2438', '#f4a7b9'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: IRIS,
  slide: 1,
  converge: 0.2,
  detail: 0.5,
  front: true,
})

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.028, length: 0.032, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the crest's cards: narrow, long, curled a little */
const CREST_LOOK: FlapLook = { width: 0.026, length: 0.085, curl: 0.3, silhouette: null }
/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const GREEN = '#e3efd6'

const VIEWS: Record<MonoView, ViewConfig> = {
  side: { bg: GREEN, cam: [-0.1, 1.05, 5.6], target: [-0.1, 0.92, 0], fov: 30, mono: AT_ORIGIN, fox: null, headYaw: 0.15 },
  threequarter: { bg: GREEN, cam: [3.3, 2.0, -3.4], target: [-0.05, 0.85, 0], fov: 30, mono: AT_ORIGIN, fox: null, headYaw: -0.2 },
  front: { bg: GREEN, cam: [5.8, 1.15, 0], target: [0, 0.85, 0], fov: 27, mono: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#9fd0ee',
    // near eye level, so their heights compare honestly
    cam: [-1.0, 1.4, -7.4],
    target: [-1.0, 0.8, -0.5],
    fov: 37,
    mono: { pos: [0.4, 0, -0.5], yaw: 0 },
    // behind the monkey, at the same depth, both facing the same way
    fox: [-2.2, 0, -0.5],
    headYaw: -0.2,
  },
}

/** The kept variants (shape A in each palette), the panel's names for them. */
const MONO_VARIANTS: { key: MonoVariant; label: string }[] = [
  { key: 'AA', label: 'AA · Geoffroy' },
  { key: 'AB', label: 'AB · Negro' },
  { key: 'AC', label: 'AC · Alebrije' },
]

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

/** The deepest band of MOUTH_INK (the inside of the open mouth) drawn flat, after the lights: opened, the slab's walls
 * stretch, and any shading on them reads as a shape in there (the burro's lesson). */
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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function monoSkin(m: Mono, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const bare = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
  const colors = MONO_PAPER(m.variant)
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(m.tiles, strips, colors, { keepOff, bare })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(m.tiles, tiles, colors, { bare, ink: MOUTH_INK, shade: true, bias: true, line: true })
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

/** a low-poly mesh in plain paper colours from parts (each a geometry and a colour), merged: one draw call */
function paperProp(parts: { geo: THREE.BufferGeometry; color: string }[]) {
  const c = new THREE.Color()
  const geos = parts.map(({ geo, color }) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    if (g !== geo) geo.dispose()
    c.set(color)
    const n = g.attributes.position!.count
    const col = new Float32Array(n * 3)
    // a little value jitter per face, like the tiles
    for (let i = 0; i < n; i += 3) {
      const k = 0.9 + ((i * 7919) % 97) / 97 * 0.18
      for (let j = 0; j < 3 && i + j < n; j++) col.set([c.r * k, c.g * k, c.b * k], (i + j) * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.deleteAttribute('uv')
    return g
  })
  const geo = mergeGeometries(geos)!
  for (const g of geos) g.dispose()
  geo.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(geo, material)
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      material.dispose()
    },
  }
}

/** The eat clip's fig: a purple teardrop, a green stalk; centred on the fruit (the hand's grip). */
function figMesh(r: number) {
  const body = new THREE.IcosahedronGeometry(r, 1)
  const pos = body.attributes.position as THREE.BufferAttribute
  // a fig's teardrop: the top narrowing toward the stalk
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / r
    const k = 1 - 0.3 * Math.max(0, y)
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * (1 + 0.15 * Math.max(0, y)), pos.getZ(i) * k)
  }
  const stalk = new THREE.ConeGeometry(r * 0.22, r * 0.6, 5)
  stalk.translate(0, r * 1.3, 0)
  return paperProp([
    { geo: body, color: '#7a2e6e' },
    { geo: stalk, color: '#5c9a3a' },
  ])
}

/** The hang clip's branch: a slim paper bough along z (few sides) with a few leaves, centred on the branch. */
function branchMesh(r: number) {
  const bough = new THREE.CylinderGeometry(r, r * 1.1, 1.3, 7, 1)
  bough.rotateX(Math.PI / 2)
  const parts: { geo: THREE.BufferGeometry; color: string }[] = [{ geo: bough, color: '#8a5a36' }]
  const greens = ['#3cb44a', '#2e9a45', '#62c85a', '#9ad34a']
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.PlaneGeometry(0.07, 0.16)
    leaf.translate(0, 0.08, 0)
    leaf.rotateZ((i % 2 ? 1 : -1) * (0.5 + 0.2 * i))
    leaf.rotateY(i * 1.3)
    const z = (i % 2 ? -1 : 1) * (0.34 + 0.05 * i)
    leaf.translate(0, r * 0.8, z)
    parts.push({ geo: leaf, color: greens[i % greens.length]! })
  }
  return paperProp(parts)
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / hangPose). */
const MONO_ANIM: AnimSpec = {
  pinata: 'mono',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'hang', label: 'Hang by the tail' },
  ],
  duration: 9.6,
  channels: [
    { key: 'arms', label: 'Arms', value: 1 },
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob / swing', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
    { key: 'crest', label: 'Crest', value: 0, toggle: true },
  ],
}

type ClipFn = (t: number, headYaw: number, a: MonoAmount, pv: Pivots) => MonoPose
const CLIPS: Record<string, ClipFn> = {
  walk: walkPose,
  idle: idlePose,
  eat: eatPose,
  hang: hangPose,
}

export type MonoMesh = 'simple' | 'full'

interface BodyProps {
  variant: MonoVariant
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: MonoMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function MonoBody({ mesh, ...props }: BodyProps) {
  const baked = useBaked('mono', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<Mono | null>(null)
  if (baked) last.current = baked
  const shown = baked ?? last.current
  return shown ? <MonoModel {...props} mono={shown} /> : null
}

function MonoModel({ cfg, freeze, at, mono, paper, flaps, wire, look, tileLook, anim }: Omit<BodyProps, 'mesh' | 'variant'> & { mono: Mono }) {
  const shape = SHAPE
  const pv = useMemo(() => monoPivots(shape), [shape])
  const eye = useMemo(() => eyeStyle(shape.eye.scale, PALETTES[mono.variant].lid), [shape, mono.variant])
  const rig = useMemo(() => {
    const skin = monoSkin(mono, paper, look, tileLook, shape.eye.scale)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv.pivot[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv.pivot[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(mono.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(mono.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(mono.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const grp = new THREE.Group()
      const p = pv.pivot[i]!
      grp.position.set(-p[0], -p[1], -p[2])
      bone.add(grp)
      return grp
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: mono.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the optional crest (with or without the outline flaps): its cards and its ridge, riding the head, hidden until
    // the panel's switch shows them
    const crestCards = riggedFlaps([{ flaps: mono.crest.cards, look: CREST_LOOK, parent: attach[HEAD_BONE]! }])
    const ridgeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
    const ridge = new THREE.Mesh(mono.crest.ridge, ridgeMaterial)
    attach[HEAD_BONE]!.add(ridge)
    const crest = [...crestCards, ridge]
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes, ...crestCards)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      ridgeMaterial.dispose()
      for (const m of [...flapMeshes, ...crestCards]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, crest, headAttach: attach[HEAD_BONE]!, handAttach: attach[ARM_BONES[1]![2]]!, dispose }
  }, [mono, paper, flaps, wire, look, tileLook, pv, shape])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      mono.body.dispose()
      mono.crest.ridge.dispose()
    },
    [mono],
  )

  // the camera in the monkey's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.mono.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.mono.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    mono.eyes.forEach((e, i) => {
      const grp = eyeGroups.current[i]
      if (!grp) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      grp.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  // the props: the eat clip's fig, the hang clip's branch (hidden otherwise)
  const fig = useMemo(() => figMesh(pv.fruit.r), [pv])
  const branch = useMemo(() => branchMesh(hangBranchR(pv)), [pv])
  useEffect(() => () => fig.dispose(), [fig])
  useEffect(() => () => branch.dispose(), [branch])
  const grip = useMemo(() => ({ v: new THREE.Vector3(), rest: new THREE.Vector3(...pv.grip[1]) }), [pv])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount: MonoAmount = {
      arms: v.arms ?? 1,
      legs: v.legs ?? 1,
      head: v.head ?? 1,
      jaw: v.jaw ?? 1,
      tail: v.tail ?? 1,
      bob: v.bob ?? 1,
      rate: v.rate ?? 1,
    }
    for (const m of rig.crest) m.visible = (v.crest ?? 0) > 0.5
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const posed = !(freeze && at === undefined)
    const pose = posed ? fn(time, cfg.headYaw, freeze ? MONO_AMOUNT : amount, pv) : frozenPose(pv, cfg.headYaw)
    applyPose(rig.bones, pose, pv)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(posed ? blinkAt(time) : 0)
    const rate = freeze ? 1 : amount.rate
    // the fig: only for the eat clip; on the ground until picked up, then in the right hand, a bite smaller each time
    const eating = clip === 'eat' && posed
    const u = (time * rate) % EAT
    fig.mesh.visible = eating && u < EAT_T.down - 0.2
    if (fig.mesh.visible) {
      if (u > EAT_T.grip) {
        grip.v.copy(grip.rest).applyMatrix4(rig.handAttach.matrixWorld)
        rig.group.worldToLocal(grip.v)
        fig.mesh.position.copy(grip.v)
      } else fig.mesh.position.set(...pv.fruit.at)
      fig.mesh.scale.setScalar(figLeft(u))
    }
    branch.mesh.visible = clip === 'hang' && posed
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.mono.pos} rotation-y={cfg.mono.yaw}>
      <primitive object={rig.group} />
      <primitive object={fig.mesh} />
      <primitive object={branch.mesh} position={HANG_BRANCH} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs, another
          variant) would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          mono.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.7, 0.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function MonoStage({
  view,
  variant,
  onVariant,
  crest,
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
  view: MonoView
  variant: MonoVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: MonoVariant) => void
  /** ?crest=1|0: the crest shown or hidden to start with (default: the panel's switch, off) */
  crest?: boolean
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: MonoMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | hang) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (s: string | undefined) => {
      const n = s?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ options: MONO_VARIANTS, value: variant, onChange: (k) => onVariant(k as MonoVariant) }), [variant, onVariant])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(MONO_ANIM, { hidden: freeze, clip, variants })
  // ?crest= sets the panel's switch (once per value: the switch then shows or hides it live)
  const crestSeen = useRef<boolean | undefined>(undefined)
  if (crest !== undefined && crest !== crestSeen.current) anim.values.crest = crest ? 1 : 0
  crestSeen.current = crest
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
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <MonoBody variant={variant} cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
