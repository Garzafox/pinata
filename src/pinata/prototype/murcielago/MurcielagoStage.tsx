// PROTOTYPE — el murciélago hovering on a plain stage (?view=side|threequarter|front|top|withfox, plus close-up views
// face|mouth|hang; ?clip=fly|hang|eat|glide|attack; ?freeze=1, with ?at=<s>: the clip held at that time),
// with the animation panel. Same paper, lights and eye as the fox, the colibrí and the burro so they read as one
// world; `withfox` hovers it by the fox, at its real size.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips); ?knobs= overrides the paper's look.
// Props shown only for their clip: a paper branch to hang from (hang), a hanging pitaya (eat).
// The hang swaps the flying wings for the cloak (the folded wings, a mesh of their own on the root) and draws the body
// in to the head's width (a morph, `hangPos`; see murcielago.ts).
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
import {
  BARE_REGIONS,
  BAT_PAPER,
  BONE_PARENT,
  BONES,
  CLOAK_INK,
  type BatPose,
  EAT_TOUCH,
  FINGER_INK,
  FROZEN,
  HANG_GRIP,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  EAR_BAND,
  MOUTH_DEEP,
  MOUTH_INK,
  type Murcielago,
  REGIONS,
  applyPose,
  attackPose,
  eatPose,
  flyPose,
  glidePose,
  hangPose,
} from './murcielago'
import s from './Murcielago.module.css'

export type MurcielagoView = 'side' | 'threequarter' | 'front' | 'top' | 'withfox' | 'face' | 'mouth' | 'hang'
export type MurcielagoClip = 'fly' | 'hang' | 'eat' | 'glide' | 'attack'

/** where the bat's middle hovers (world) */
const HOVER_Y = 0.75

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the bat's middle is (world), its heading (rad about y; 0 = head toward +x) and nose-down tilt */
  bat: { pos: V3; yaw: number; tilt?: number }
  /** the frozen pose's head turn for this camera, and its wings' raise (default FROZEN's) */
  headYaw: number
  elev?: number
  /** the fox's position next to it, or null */
  fox: V3 | null
}

const AT_HOVER = { pos: [0, HOVER_Y, 0] as V3, yaw: 0 }

const VIEWS: Record<MurcielagoView, ViewConfig> = {
  // (r2: the wings a little lower than the other views': raised, the near one stood on edge over the back as a dark
  // sail and hid the body and the trailing legs; r3: nearer, the bat centred)
  side: { bg: '#ffffff', cam: [-0.06, 0.92, 1.75], target: [-0.06, 0.76, 0], fov: 30, bat: AT_HOVER, headYaw: 0, elev: -0.2, fox: null },
  threequarter: { bg: '#ffffff', cam: [1.55, 2.05, -1.85], target: [0, 0.75, 0], fov: 30, bat: AT_HOVER, headYaw: -0.18, fox: null },
  front: { bg: '#ffffff', cam: [2.6, 1.75, 0], target: [0, 0.8, 0], fov: 30, bat: AT_HOVER, headYaw: 0, fox: null },
  // high above, a little in front and to one side: the whole spread of both wings
  top: { bg: '#ffffff', cam: [0.8, 3.45, -0.35], target: [-0.06, 0.72, 0], fov: 30, bat: AT_HOVER, headYaw: -0.05, fox: null },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.8, 2.3, -5.4],
    target: [0.8, 0.72, -0.25],
    fov: 38,
    // hovering in front of the fox's snout at about its head height, turned toward the camera and tipped nose-down a
    // little so the wings' upper faces show
    bat: { pos: [1.9, 1.0, -0.8], yaw: 0.8, tilt: -0.3 },
    headYaw: -0.2,
    fox: [0, 0, 0],
  },
  // close-ups: the face from the front-right, the mouth from the left and a little below (at the eat clip's bite),
  // the hanging bat
  face: { bg: '#ffffff', cam: [1.02, 0.98, -0.5], target: [0.17, 0.8, 0], fov: 30, bat: AT_HOVER, headYaw: -0.15, fox: null },
  // (r3: side-on and level with the bite, so the gap between the jaws shows daylight)
  mouth: { bg: '#ffffff', cam: [0.36, 0.7, 0.95], target: [0.33, 0.72, 0], fov: 30, bat: AT_HOVER, headYaw: 0, fox: null },
  // (r2: nearer head-on to the belly, as in hanging-wrapped.jpg; r3: low, level with the upside-down face, so both
  // eyes show past the muzzle and the mouth isn't what faces the camera)
  hang: { bg: '#ffffff', cam: [-1.5, 0.6, 0.3], target: [0, 0.72, 0], fov: 30, bat: AT_HOVER, headYaw: 0, fox: null },
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the claws */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** big, round and dark, not bug-eyed: one slim plum rim, a near-black iris */
const EYE: EyeStyle = {
  scale: 0.6,
  detail: 0.5,
  front: true,
  mound: false,
  iris: 0.7,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2c1436', '#f59cc8'],
  rimTube: 0.0042,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#24121c',
  slide: 1.2,
  converge: 0.3,
}
/** an eye shows while its facing · the direction to the camera is above this (set high on a round head, the far eye
 * still shows over the crown from above) */
const EYE_HIDE = -0.15
/** the wings' relief, tile lift and wobble, relative to the body's (a membrane seen edge-on stays a clean slab) */
const WING_RELIEF = 0.35

/** Square, tile-sized paper flaps at the silhouette only (see ../paper/flaps.ts): the burro's sparse fringe. */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** Soft round shadow texture (radial falloff). */
function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,1)')
  grad.addColorStop(0.45, 'rgba(0,0,0,0.5)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/**
 * The deepest band of MOUTH_INK (the back of the open mouth) drawn flat, after the lights: opened, the skin there
 * stretches into sheets across the mouth, and any shading on them reads as a shape inside (the burro's).
 */
function flatMouth(material: THREE.Material) {
  const deepest = MOUTH_DEEP
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      {
        float aa = fwidth(vInk) * 0.75 + 1e-5;
        // (not the ear cups' band below it)
        float deep = (1.0 - smoothstep(uInkBelow[${deepest}] - aa, uInkBelow[${deepest}] + aa, vInk)) * smoothstep(uInkBelow[${EAR_BAND}] - aa, uInkBelow[${EAR_BAND}] + aa, vInk);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor[${deepest}], deep);
      }`,
    )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-flatmouth`
}

/** The body's, the wings' and the cloak's paper: the tile mosaic (flat or with relief), or the strip paper. */
function batSkin(m: Murcielago, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(m.tiles, strips, BAT_PAPER(), { keepOff, bare: BARE })
    const c = stripPaper(m.cloak.tiles, strips, BAT_PAPER(), { bare: BARE })
    return {
      material: p.base as THREE.Material,
      wingMaterial: p.base as THREE.Material,
      cloakMaterial: c.base as THREE.Material,
      dispose: () => {
        p.dispose()
        c.dispose()
      },
    }
  }
  const body = tileMaterial(m.tiles, tiles, BAT_PAPER(), { bare: BARE, ink: MOUTH_INK, bias: true, line: true })
  flatMouth(body.material)
  const wingLook: TileLook = tiles.relief ? { ...tiles, relief: tiles.relief * WING_RELIEF, lift: (tiles.lift ?? 0.35) * WING_RELIEF, tilt: tiles.tilt * WING_RELIEF } : tiles
  // the finger bones inked on (smooth charcoal lines, like leaded piping)
  // (r4: drawn from `inkLine`, the offset to the nearest bone, so a line thinner than a mesh cell stays whole)
  const wing = tileMaterial(m.tiles, wingLook, BAT_PAPER(), { bare: BARE, ink: FINGER_INK, bias: true, line: true })
  // the cloak's own paper grid; its ink the finger bones and the turquoise hem (see CLOAK_INK)
  const cloak = tileMaterial(m.cloak.tiles, wingLook, BAT_PAPER(), { bare: BARE, ink: CLOAK_INK, bias: true, line: true })
  return {
    material: body.material as THREE.Material,
    wingMaterial: wing.material as THREE.Material,
    cloakMaterial: cloak.material as THREE.Material,
    dispose: () => {
      body.material.dispose()
      body.texture.dispose()
      wing.material.dispose()
      wing.texture.dispose()
      cloak.material.dispose()
      cloak.texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see flyPose / hangPose / eatPose / glidePose /
 * attackPose). */
const BAT_ANIM: AnimSpec = {
  pinata: 'murcielago',
  clips: [
    { key: 'fly', label: 'Fly' },
    { key: 'hang', label: 'Hang (idle)' },
    { key: 'eat', label: 'Eat (pitaya)' },
    { key: 'glide', label: 'Glide' },
    { key: 'attack', label: 'Attack' },
  ],
  duration: 7,
  channels: [
    { key: 'flap', label: 'Wingbeat', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'bob', label: 'Body bob / sway', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

/** how far the tongue draws back into the mouth (the attack's hiss) */
const TONGUE_BACK = 0.03

const CLIPS = { fly: flyPose, hang: hangPose, eat: eatPose, glide: glidePose, attack: attackPose } as const

/** the pitaya (a dragon fruit: magenta, with green-tipped scales) and its stem */
const FRUIT = { r: [0.066, 0.084, 0.066] as V3, scales: 26 }
function pitaya() {
  const g = new THREE.Group()
  const skin = new THREE.MeshStandardMaterial({ color: '#e0267c', roughness: 0.85 })
  const scale = new THREE.MeshStandardMaterial({ color: '#d93a86', roughness: 0.85 })
  const tip = new THREE.MeshStandardMaterial({ color: '#7cc242', roughness: 0.85 })
  const stem = new THREE.MeshStandardMaterial({ color: '#5d7a2e', roughness: 0.9 })
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skin)
  body.scale.set(...FRUIT.r)
  g.add(body)
  // scales: leaf-like cones lying up along the fruit, their tips green
  const cone = new THREE.ConeGeometry(0.016, 0.042, 6)
  cone.translate(0, 0.021, 0)
  const tipCone = new THREE.ConeGeometry(0.008, 0.02, 6)
  tipCone.translate(0, 0.036, 0)
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < FRUIT.scales; i++) {
    const y = 0.85 - (1.6 * i) / (FRUIT.scales - 1)
    const r = Math.sqrt(1 - y * y)
    const a = i * golden
    const n = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    const p = new THREE.Vector3(n.x * FRUIT.r[0], n.y * FRUIT.r[1], n.z * FRUIT.r[2])
    // lying up the fruit, lifted a little off it
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize().multiplyScalar(0.8).addScaledVector(n, 0.45).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up)
    for (const [geo, mat] of [
      [cone, scale],
      [tipCone, tip],
    ] as const) {
      const c = new THREE.Mesh(geo, mat)
      c.position.copy(p).addScaledVector(n, -0.004)
      c.quaternion.copy(q)
      c.scale.set(1, 1, 0.45)
      g.add(c)
    }
  }
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.9, 6), stem)
  st.position.y = FRUIT.r[1] + 0.45
  g.add(st)
  return {
    group: g,
    dispose: () => {
      g.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose())
      for (const mm of [skin, scale, tip, stem]) mm.dispose()
    },
  }
}

/** the branch the bat hangs from: a knobbly paper twig along z with a couple of leaves */
function branch() {
  const g = new THREE.Group()
  const bark = new THREE.MeshStandardMaterial({ color: '#8a5a3c', roughness: 0.95 })
  const leaf = new THREE.MeshStandardMaterial({ color: '#5aa33c', roughness: 0.9, side: THREE.DoubleSide })
  const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.1, 10), bark)
  twig.rotation.x = Math.PI / 2
  g.add(twig)
  for (const [z, a] of [
    [0.38, 0.6],
    [-0.42, -2.4],
  ] as const) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), leaf)
    l.scale.set(0.035, 0.006, 0.09)
    l.position.set(0.02, 0.01, z)
    l.rotation.set(0.3, a, 0.2)
    g.add(l)
  }
  return {
    group: g,
    dispose: () => {
      g.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose())
      bark.dispose()
      leaf.dispose()
    },
  }
}

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function MurcielagoBody(props: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const m = useBaked('murcielago', bakers.murcielago, EYE.scale, OUTLINE, MESH_SIMPLIFY)
  return m ? <MurcielagoModel {...props} m={m} /> : null
}

function MurcielagoModel({
  cfg,
  freeze,
  at,
  m,
  paper,
  flaps,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  m: Murcielago
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eye = EYE
  const rig = useMemo(() => {
    const skin = batSkin(m, paper, look, tileLook, eye.scale)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = m.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : m.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    // the hang's drawn-in body is a morph target (see HANG_SQUEEZE)
    const hp = m.body.attributes.hangPos
    const hn = m.body.attributes.hangNormal
    if (hp && hn) {
      m.body.morphAttributes.position = [hp]
      m.body.morphAttributes.normal = [hn]
    }
    const body = new THREE.SkinnedMesh(m.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the wings ride the same skeleton
    const wings = m.wings.map((g) => {
      const w = new THREE.SkinnedMesh(g, skin.wingMaterial)
      w.bind(skeleton, body.bindMatrix)
      w.frustumCulled = false
      return w
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = m.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes: THREE.InstancedMesh[] = []
    if (flaps)
      bones.forEach((_, i) => {
        const list = m.flaps[i]!
        if (!list.length) return
        const fm = flapMesh(list, OUTLINE.look)
        attach[i]!.add(fm)
        flapMeshes.push(fm)
      })
    // inside the mouth, shown only while it's open: a pink tongue on the jaw, two small white canines on the head
    const mouthMats = [new THREE.MeshStandardMaterial({ color: '#e8708e', roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: '#fbf6ec', roughness: 0.4 })]
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mouthMats[0])
    tongue.scale.set(...m.tongue.r)
    tongue.position.set(...m.tongue.c)
    attach[JAW_BONE]!.add(tongue)
    // where the tongue draws back to (tongueBack 1): toward the throat, below the head's pivot
    const tongueIn = new THREE.Vector3(...m.pivots[HEAD_BONE]!).sub(tongue.position).setLength(TONGUE_BACK).add(tongue.position)
    const canines = m.canines.map((c) => {
      const g = new THREE.ConeGeometry(c.r, c.len, 8)
      g.rotateX(Math.PI)
      g.translate(0, -c.len / 2, 0)
      const mesh = new THREE.Mesh(g, mouthMats[1])
      mesh.position.set(...c.p)
      attach[HEAD_BONE]!.add(mesh)
      return mesh
    })
    // the hang's cloak, on the root
    const cloak = new THREE.Mesh(m.cloak.geometry, skin.cloakMaterial)
    cloak.frustumCulled = false
    cloak.visible = false
    attach[0]!.add(cloak)
    const group = new THREE.Group()
    group.add(body, ...wings)
    const dispose = () => {
      skin.dispose()
      for (const fm of flapMeshes) {
        fm.geometry.dispose()
        ;(fm.material as THREE.Material).dispose()
      }
      tongue.geometry.dispose()
      for (const c of canines) c.geometry.dispose()
      for (const mm of mouthMats) mm.dispose()
    }
    return { group, body, bones, wings, cloak, flapMeshes, headAttach: attach[HEAD_BONE]!, tongue, tongueAt: tongue.position.clone(), tongueIn, canines, dispose }
  }, [m, paper, flaps, look, tileLook, eye])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      m.body.dispose()
      m.wings.forEach((g) => g.dispose())
      m.cloak.geometry.dispose()
    },
    [m],
  )

  // the props, placed once: the fruit where the front of the mouth is at the first bite (forward kinematics on the
  // rig), the branch at the feet's grip
  const props = useMemo(() => {
    const fruit = pitaya()
    applyPose(rig.bones, m.pivots, eatPose(EAT_TOUCH), m.jawShut)
    rig.group.updateMatrixWorld(true)
    const lips = new THREE.Vector3(...m.lips).applyMatrix4(rig.headAttach.matrixWorld)
    const q = new THREE.Quaternion()
    rig.headAttach.getWorldQuaternion(q)
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
    fruit.group.position.copy(lips).addScaledVector(fwd, FRUIT.r[0] * 0.85).add(new THREE.Vector3(0, -0.012, 0))
    const twig = branch()
    twig.group.position.set(HANG_GRIP[0], HANG_GRIP[1] + 0.024, HANG_GRIP[2])
    return { fruit, twig }
  }, [rig, m])
  useEffect(
    () => () => {
      props.fruit.dispose()
      props.twig.dispose()
    },
    [props],
  )

  // the camera in the bat's rest space (the eyes' `cam`; they gaze forward)
  const camLocal = useMemo(() => {
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.bat.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), cfg.bat.tilt ?? 0))
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.bat.pos), turn, new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(mat.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it so its rim can't poke through the outline.
  // Checked every frame against the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera, blink: number) => {
    m.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
      // a blink squashes the eye shut about its own centre
      const sy = 1 - 0.88 * blink
      g.scale.set(1, sy, 1)
      g.position.set(0, e.p[1] * (1 - sy), 0)
    })
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { flap: v.flap ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, legs: v.legs ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'fly'
    // frozen: the spread-wing flying pose, or the clip held at ?at= (key poses for screenshots)
    const live: BatPose = freeze ? (at === undefined ? FROZEN : CLIPS[clip](at, amount)) : CLIPS[clip](anim.time, amount)
    const still = freeze && at === undefined
    const pose: BatPose = { ...live, headYaw: live.headYaw + (still ? cfg.headYaw : 0), elev: still ? (cfg.elev ?? live.elev) : live.elev }
    applyPose(rig.bones, m.pivots, pose, m.jawShut)
    const open = pose.jaw > 0.07
    rig.tongue.visible = open
    rig.tongue.position.lerpVectors(rig.tongueAt, rig.tongueIn, pose.tongueBack)
    for (const c of rig.canines) c.visible = open
    rig.group.updateMatrixWorld()
    updateEyes(state.camera, pose.blink)
    const posed = freeze && at === undefined ? null : clip
    props.fruit.group.visible = posed === 'eat'
    props.twig.group.visible = posed === 'hang'
    // the hang's folded wings: the cloak swapped in, the body drawn in under it; the fringe hides
    const hanging = posed === 'hang'
    for (const w of rig.wings) w.visible = !hanging
    rig.cloak.visible = hanging
    if (rig.body.morphTargetInfluences) rig.body.morphTargetInfluences[0] = hanging ? 1 : 0
    for (const fm of rig.flapMeshes) fm.visible = !hanging
    if (shadow.current) {
      // the shadow tightens and darkens a touch as the bat dips
      const k = 1 + pose.offset[1] * 1.2
      shadow.current.scale.set(k, k, k)
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.16 / k
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.bat.pos} rotation-y={cfg.bat.yaw}>
      <group rotation-z={cfg.bat.tilt ?? 0}>
      <primitive object={rig.group} />
      <primitive object={props.fruit.group} />
      <primitive object={props.twig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          m.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      </group>
      <mesh ref={shadow} position={[-0.05, 0.003 - cfg.bat.pos[1], 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.5, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.16} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function MurcielagoStage({
  view,
  freeze,
  paper,
  flaps,
  knobs,
  clip,
  at,
  rate,
}: {
  view: MurcielagoView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  knobs?: string
  /** the animation to start with (fly | hang | eat | glide | attack) */
  clip?: MurcielagoClip
  /** with freeze: hold the clip at this time (s) instead of the flying pose */
  at?: number
  /** the clip's starting rate (the panel's Rate) */
  rate?: number
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the fixed pose
  const { controls: anim, panel } = useAnimControls(BAT_ANIM, { hidden: freeze, clip })
  // before the panel's first render, so its slider starts there too
  useMemo(() => {
    if (rate) anim.values = { ...anim.values, rate }
  }, [anim, rate])
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const cam: V3 = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.03, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <MurcielagoBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} />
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
