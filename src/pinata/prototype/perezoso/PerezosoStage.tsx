// PROTOTYPE — el perezoso (/prototype/perezoso) on a plain stage (?view=side|threequarter|front|withfox,
// ?clip=walk|idle|eat|hang, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel.
// One builder, rig, clips and panel for both shapes (?variant=A|B) and the three colourings (?palette=A|B|C, default
// the shape's), all six pairings permanent options, each baked on its own (see ./perezoso.ts); the panel's Shape and
// Colours menus switch them in place.
// Same paper, lights and eye as the fox, the burro and the mono so they read as one world; `withfox` stands it next to
// the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
// The eat clip's paper leaf hangs on its twig above until the right claws hook it and pull it to the mouth; the
// hang's paper branch (along the body) shows for that clip only.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, flapMesh, riggedFlaps, seeded } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  AMOUNT,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EAT_T,
  HEAD_BONE,
  LIMB_BONES,
  MESH_SIMPLIFY,
  MOUTH_INK,
  type Perezoso,
  type PerezosoAmount,
  type PerezosoPalette,
  type PerezosoPose,
  type PerezosoVariant,
  type Pivots,
  REGIONS,
  applyPose,
  blinkAt,
  branchOf,
  eatPose,
  frozenPose,
  hangPose,
  idlePose,
  leafAt,
  leafHeld,
  leafR,
  lidColor,
  mouthAt,
  perezosoPaper,
  perezosoPivots,
  walkPose,
} from './perezoso'
import s from './Perezoso.module.css'

export type PerezosoView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the sloth rests (world) and its heading (rad about y; 0 = face toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the sloth's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/**
 * Small dark eyes sitting inside the stripes: a near-black brown iris with a big pupil, one slim dark rim lining the
 * socket's lip, looking ahead with a small slide, the upper lid in the stripe's colour (tucked up at rest, down — slowly
 * — to blink). Half the segments, front halves only, merged: 2 draw calls each.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.92,
  pupil: 0.62,
  lid: { color: lid, cover: 0.14, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#24181a', '#d8c6aa'],
  rimTube: 0.0022,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#3a2216',
  slide: 0.8,
  converge: 0.15,
  detail: 0.5,
  front: true,
})

/** Tile-sized paper flaps at the silhouette only, a little longer and looser than the burro's (a shaggy coat; few kept,
 * see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.34,
  liftJitter: 0.08,
  spinJitter: 0.14,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.04, curl: 0.14, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.25, shut: 1.4 }

const GREEN = '#e3efd6'
const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** each shape's framing: its size on screen (× the camera's distance) and the height and x the cameras aim at */
const FRAME: Record<PerezosoVariant, { k: number; ty: number; tx: number }> = {
  A: { k: 0.74, ty: 0.34, tx: 0.04 },
  B: { k: 0.8, ty: 0.5, tx: 0.05 },
}

/** The face close-up: from the front-left, a little above, framed by the head's size, aimed at the mouth where the
 * frozen pose (or the clip held at ?at=) puts it. */
function faceView(variant: PerezosoVariant, mouth: V3): ViewConfig {
  const pv = perezosoPivots(variant)
  const d = 0.68 * pv.headK
  const T: V3 = [mouth[0] - 0.03 * pv.headK, mouth[1] + 0.05 * pv.headK, mouth[2]]
  return { bg: GREEN, cam: [T[0] + 0.9 * d, T[1] + 0.22 * d, T[2] + 0.42 * d], target: T, fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0.25 }
}

function viewsOf(variant: PerezosoVariant): Record<Exclude<PerezosoView, 'face'>, ViewConfig> {
  const { k, ty, tx } = FRAME[variant]
  const T: V3 = [tx, ty, 0]
  const off = (o: V3): V3 => [T[0] + o[0] * k, T[1] + o[1] * k, T[2] + o[2] * k]
  // the fox stands behind it at the same depth, far enough back to clear its tail; the camera centred on the pair
  const foxX = -1.85
  const pair = { A: { x: -1.55, d: 7.2, y: 0.7 }, B: { x: -1.5, d: 7.0, y: 0.72 } }[variant]
  return {
    side: { bg: GREEN, cam: off([0, 0.14, 4.3]), target: T, fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0.2 },
    threequarter: { bg: GREEN, cam: off([2.9, 1.3, -3.0]), target: T, fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.25 },
    front: { bg: GREEN, cam: off([4.9, 0.32, 0]), target: [T[0], T[1] + 0.04 * k, 0], fov: 25, at: AT_ORIGIN, fox: null, headYaw: 0 },
    withfox: {
      bg: '#9fd0ee',
      // near eye level, so their heights compare honestly
      cam: [pair.x, pair.y + 0.55, -0.5 - pair.d],
      target: [pair.x, pair.y, -0.5],
      fov: 37,
      at: { pos: [0.35, 0, -0.5], yaw: 0 },
      fox: [foxX, 0, -0.5],
      headYaw: -0.25,
    },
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
function perezosoSkin(m: Perezoso, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const bare = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
  const colors = perezosoPaper(m.palette)
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * m.eyeScale }))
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
      const k = 0.9 + (((i * 7919) % 97) / 97) * 0.18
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

/** The hang's branch: a paper bough (few sides) with a few leaves, centred on the branch, along x. */
function branchMesh(r: number, len: number) {
  const bough = new THREE.CylinderGeometry(r, r * 1.1, len, 7, 1)
  bough.rotateX(Math.PI / 2)
  const parts: { geo: THREE.BufferGeometry; color: string }[] = [{ geo: bough, color: '#8a5a36' }]
  const greens = ['#3cb44a', '#2e9a45', '#62c85a', '#9ad34a']
  for (let i = 0; i < 8; i++) {
    const leaf = new THREE.PlaneGeometry(0.07 * (len / 1.3), 0.16 * (len / 1.3))
    leaf.translate(0, 0.08 * (len / 1.3), 0)
    leaf.rotateZ((i % 2 ? 1 : -1) * (0.5 + 0.2 * i))
    leaf.rotateY(i * 1.3)
    const z = (i % 2 ? -1 : 1) * (0.3 + 0.03 * i) * (len / 1.3)
    leaf.translate(0, r * 0.8, z)
    parts.push({ geo: leaf, color: greens[i % greens.length]! })
  }
  const prop = paperProp(parts)
  prop.mesh.rotation.y = Math.PI / 2
  return prop
}

/** The eat clip's leaf: a sprig of paper leaves on a twig (its tip at the group's origin), and the twig's stem up to
 * where it hangs from (stretched each frame between the two). */
function leafSprig(r: number) {
  const rand = seeded(41)
  const greens: Rgb[] = [
    [0x5c, 0xae, 0x3c],
    [0x3e, 0x92, 0x38],
    [0x86, 0xc4, 0x4a],
  ]
  const leaves: Flap[] = []
  for (let i = 0; i < 16; i++) {
    const d = new THREE.Vector3(rand() - 0.5, rand() - 0.2, rand() - 0.5).normalize()
    const p = d.clone().multiplyScalar(r * (0.4 + 0.6 * rand()))
    leaves.push({
      p: [p.x, p.y, p.z],
      n: [d.x, d.y, d.z],
      dir: [rand() - 0.5, -0.6 - rand() * 0.4, rand() - 0.5],
      lift: 0.4 + rand() * 0.5,
      color: greens[i % greens.length]!,
      scale: 0.9 + rand() * 0.5,
    })
  }
  const leafMesh = flapMesh(leaves, { width: 0.034, length: 0.05, curl: 0.2, silhouette: null })
  const stemGeo = new THREE.CylinderGeometry(0.006, 0.008, 1, 5, 1)
  stemGeo.translate(0, 0.5, 0)
  const bark = new THREE.MeshStandardMaterial({ color: '#7a5232', roughness: 0.95 })
  const stem = new THREE.Mesh(stemGeo, bark)
  const group = new THREE.Group()
  group.add(leafMesh)
  return {
    group,
    stem,
    dispose: () => {
      leafMesh.geometry.dispose()
      ;(leafMesh.material as THREE.Material).dispose()
      stemGeo.dispose()
      bark.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / hangPose). */
const ANIM: AnimSpec = {
  pinata: 'perezoso',
  clips: [
    { key: 'walk', label: 'Crawl' },
    { key: 'idle', label: 'Idle (look, scratch, yawn)' },
    { key: 'eat', label: 'Eat (a leaf)' },
    { key: 'hang', label: 'Hang (from a branch)' },
  ],
  duration: 15,
  channels: [
    { key: 'arms', label: 'Arms', value: 1 },
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'bob', label: 'Body bob / sway', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: PerezosoAmount, pv: Pivots) => PerezosoPose
const CLIPS: Record<string, ClipFn> = { walk: walkPose, idle: idlePose, eat: eatPose, hang: hangPose }

const SHAPES = [
  { key: 'A', label: 'A · Tres dedos (real)' },
  { key: 'B', label: 'B · Perezosito (toy)' },
]
const COLOURINGS = [
  { key: 'A', label: 'A · Real (grey-brown, green tint)' },
  { key: 'B', label: 'B · Pastel (oat, caramel, mint)' },
  { key: 'C', label: 'C · Alebrije (terracotta)' },
]

export type PerezosoMesh = 'simple' | 'full'

interface BodyProps {
  variant: PerezosoVariant
  palette: PerezosoPalette
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: PerezosoMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function PerezosoBody({ mesh, ...props }: BodyProps) {
  const baked = useBaked('perezoso', props.variant, props.palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a shape or colouring picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<Perezoso | null>(null)
  if (baked) last.current = baked
  const shown = baked ?? last.current
  return shown ? <PerezosoModel {...props} model={shown} /> : null
}

function PerezosoModel({ cfg, freeze, at, model, paper, flaps, wire, look, tileLook, anim }: Omit<BodyProps, 'mesh' | 'variant' | 'palette'> & { model: Perezoso }) {
  const pv = useMemo(() => perezosoPivots(model.variant), [model.variant])
  const eye = useMemo(() => eyeStyle(model.eyeScale, lidColor(model.palette)), [model])
  const rig = useMemo(() => {
    const skin = perezosoSkin(model, paper, look, tileLook)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv.pivot[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv.pivot[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(model.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(model.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(model.body, wireMaterial)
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
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: model.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, handAttach: attach[LIMB_BONES[1]![2]]!, dispose }
  }, [model, paper, flaps, wire, look, tileLook, pv])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => model.body.dispose(), [model])

  // the camera in the sloth's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    model.eyes.forEach((e, i) => {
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

  // the props: the eat clip's leaf on its twig, the hang's branch (hidden otherwise)
  const branch = useMemo(() => {
    const b = branchOf(pv)
    return { ...branchMesh(b.r, 1.7 * pv.size), at: b.at }
  }, [pv])
  const leaf = useMemo(() => leafSprig(leafR(pv)), [pv])
  useEffect(() => () => branch.dispose(), [branch])
  useEffect(() => () => leaf.dispose(), [leaf])
  const tmp = useMemo(
    () => ({
      grip: new THREE.Vector3(),
      rest: new THREE.Vector3(...pv.grip[1]),
      home: new THREE.Vector3(...leafAt(pv)),
      top: new THREE.Vector3(...leafAt(pv)).add(new THREE.Vector3(0.06 * pv.size, 0.55 * pv.size, 0)),
      d: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
    }),
    [pv],
  )

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount: PerezosoAmount = { arms: v.arms ?? 1, legs: v.legs ?? 1, head: v.head ?? 1, jaw: v.jaw ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the resting pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const posed = !(freeze && at === undefined)
    const pose = posed ? fn(time, cfg.headYaw, freeze ? AMOUNT : amount, pv) : frozenPose(cfg.headYaw)
    applyPose(rig.bones, pose, pv)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen resting pose keeps them open
    updateLids(posed ? blinkAt(time) : 0)
    const rate = freeze ? 1 : amount.rate
    // the leaf: only for the eat clip; hanging on its twig until hooked, then in the right claws, smaller per bite
    const eating = clip === 'eat' && posed
    leaf.group.visible = leaf.stem.visible = eating
    if (eating) {
      const u = (time * rate) % EAT
      if (leafHeld(u)) {
        tmp.grip.copy(tmp.rest).applyMatrix4(rig.handAttach.matrixWorld)
        rig.group.worldToLocal(tmp.grip)
      } else tmp.grip.copy(tmp.home)
      leaf.group.position.copy(tmp.grip)
      leaf.group.scale.setScalar(u < EAT_T.bite ? 1 : u < EAT_T.bite2 ? 0.78 : 0.6)
      // the twig from where it hangs down to the leaf
      tmp.d.copy(tmp.grip).sub(tmp.top)
      leaf.stem.position.copy(tmp.top)
      leaf.stem.scale.set(1, tmp.d.length(), 1)
      leaf.stem.quaternion.setFromUnitVectors(tmp.up, tmp.d.normalize())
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
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      <primitive object={leaf.group} />
      <primitive object={leaf.stem} />
      <primitive object={branch.mesh} position={branch.at} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs, another
          variant) would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          model.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.1 * pv.size, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.6 * pv.size, 1.0 * pv.size]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function PerezosoStage({
  view,
  variant,
  palette,
  onPick,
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
  view: PerezosoView
  /** the shape: A Tres dedos · B Perezosito */
  variant: PerezosoVariant
  /** the colours (default the shape's) */
  palette: PerezosoPalette
  /** the panel's Shape / Colours menus: the page writes the pick to its route */
  onPick?: (pick: { variant?: PerezosoVariant; palette?: PerezosoPalette }) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: PerezosoMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | hang) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the resting pose */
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
    let base: ViewConfig
    if (view === 'face') {
      const pv = perezosoPivots(variant)
      const fn = (clip && CLIPS[clip]) || null
      const pose = freeze && at !== undefined && fn ? fn(at, 0.25, AMOUNT, pv) : frozenPose(0.25)
      base = faceView(variant, mouthAt(pv, pose))
    } else base = viewsOf(variant)[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [variant, view, cam, target, clip, freeze, at])
  const variants = onPick
    ? [
        { label: 'Shape', options: SHAPES, value: variant, onChange: (k: string) => onPick({ variant: k as PerezosoVariant }) },
        { label: 'Colours', options: COLOURINGS, value: palette, onChange: (k: string) => onPick({ palette: k as PerezosoPalette }) },
      ]
    : undefined
  // frozen (screenshots): no panel, the resting pose
  const { controls: anim, panel } = useAnimControls(ANIM, { hidden: freeze, clip, variants })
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
      {/* (the shape in the key: each frames its own size; a colouring swaps the model inside the running canvas) */}
      <Canvas key={`${variant}-${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <PerezosoBody
          variant={variant}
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
