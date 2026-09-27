// PROTOTYPE — la llama on a plain stage (?view=side|threequarter|front|withfox, plus close-up views, ?clip=walk|idle|pronk|eat|spit,
// ?freeze=1), with the animation panel. Same paper, lights and eye as the burro, the fox and the colibrí so they read as
// one world; `withfox` stands it next to the fox. The views' background is a pale sky tint (the ivory wool would vanish
// on white).
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeSpec, type EyeStyle } from '../paper/Eye'
import { type Flap, type FlapLook, type OutlineFlapSettings, type Rgb, flapMesh, riggedFlaps, seeded } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  EYE_DEPTH,
  EYE_SCALE,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  TONGUE_SHOWS,
  LLAMA_OUTLINE,
  LLAMA_PAPER,
  type Llama,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  TAIL_BONE,
  applyPose,
  HEAD_FWD,
  SPIT,
  spitPose,
  eatPhase,
  eatPose,
  idlePose,
  pronkPose,
  walkPose,
} from './llama'
import s from './Llama.module.css'

export const LLAMA_VIEWS = ['side', 'threequarter', 'front', 'withfox', 'face', 'facefront', 'ears', 'feet', 'top', 'mouth', 'mouthfront', 'mouthside'] as const
export type LlamaView = (typeof LLAMA_VIEWS)[number]

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the llama stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  llama: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the toe pads (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const EYE: EyeStyle = {
  scale: EYE_SCALE,
  mound: false,
  iris: 0.64,
  rim: 'pink',
  gaze: 'forward',
  // one slim rim, a warm cocoa, hugging the eyeball
  rimColors: ['#5a3a2a', '#f59cc8'],
  rimTube: 0.0036,
  // its inner edge just inside the eyeball's (0.058), so the rim lies on the white all round: wider, a shadowed band of
  // socket showed between them (the eyes are squashed flat, EYE_DEPTH, so the lid stays inside it at an angle too)
  rimRadius: 0.0595,
  innerTube: 0,
  irisColor: '#3a1c10',
  slide: 1.15,
  // a heavy upper lid in the lit wool's colour: calm, faintly unimpressed (its edge levelled by the eyes' `up`, see
  // EYE_UP_BACK in ./llama.ts)
  // (the cap stands in front of the iris, so from the front it looks about half again its cover)
  lid: { color: '#f8eedb', cover: 0.21 },
  // half the segments, and only the front halves of the eyeball, iris, pupil and glint (the backs are in the socket):
  // the same eye for about a quarter of the triangles
  detail: 0.5,
  front: true,
}

/** the silhouette flaps (see LLAMA_OUTLINE in ./llama.ts, a bake argument) */
const OUTLINE = LLAMA_OUTLINE
/** the topknot's tuft of thin curled cards; the ear tassels' thin strips and the sarape's corner tassels' cards (round bunches, see
 * `tassel` in ./llama.ts); the tail puff's small curled cards */
const TOPKNOT_LOOK: FlapLook = { width: 0.024, length: 0.036, curl: 0.35, silhouette: null }
/** the topknot's hair: long thin strips, curling at the tips */
/** the tongue: a soft pink, a little deeper than the ear cups */
const TONGUE_COLOR = '#e56f86'
const HAIR_LOOK: FlapLook = { width: 0.023, length: 0.07, curl: 0.65, silhouette: null }
const TASSEL_LOOK: FlapLook = { width: 0.011, length: 0.095, curl: 0.45, silhouette: null }
const CORNER_LOOK: FlapLook = { width: 0.022, length: 0.085, curl: 0.2, silhouette: null }
const PUFF_LOOK: FlapLook = { width: 0.024, length: 0.042, curl: 0.4, silhouette: null }
const cardLook = (bone: number) => (bone === HEAD_BONE ? TOPKNOT_LOOK : bone === TAIL_BONE ? PUFF_LOOK : bone === 0 ? CORNER_LOOK : TASSEL_LOOK)

/**
 * Each eye's frame round the committed Eye: squashed along its facing to EYE_DEPTH (a low dome whose heavy lid stays
 * inside the rim head-on), and the eye whose own x runs back toward the ear mirrored across its up/facing plane, with
 * its forward mirrored to match: the Eye's glint sits on its +x side, so without this one glint lands toward the
 * nose and the other toward the ear; mirrored, both sit on the iris's front side, the same place in each eye.
 */
function eyeFrame(e: EyeSpec): { spec: EyeSpec; matrix: THREE.Matrix4 } {
  const n = new THREE.Vector3(...e.n)
  const x = new THREE.Vector3().crossVectors(new THREE.Vector3(...e.up), n).normalize()
  const fwd = new THREE.Vector3(...e.fwd)
  const mirror = x.dot(fwd) < 0
  const m = new THREE.Matrix3().identity()
  const outer = (v: THREE.Vector3, k: number) => {
    const o = new THREE.Matrix3().set(v.x * v.x, v.x * v.y, v.x * v.z, v.y * v.x, v.y * v.y, v.y * v.z, v.z * v.x, v.z * v.y, v.z * v.z)
    return o.multiplyScalar(k)
  }
  const sub = (a: THREE.Matrix3, b: THREE.Matrix3) => new THREE.Matrix3().fromArray(a.elements.map((v, i) => v - b.elements[i]!))
  let lin = sub(m, outer(n, 1 - EYE_DEPTH))
  if (mirror) lin = lin.multiply(sub(new THREE.Matrix3().identity(), outer(x, 2)))
  const p = new THREE.Vector3(...e.p)
  const matrix = new THREE.Matrix4().setFromMatrix3(lin)
  // about the eye's centre: p − L·p
  const t = p.clone().sub(p.clone().applyMatrix3(lin))
  matrix.setPosition(t)
  const f2 = mirror ? fwd.clone().addScaledVector(x, -2 * x.dot(fwd)) : fwd
  return { spec: { ...e, fwd: [f2.x, f2.y, f2.z] }, matrix }
}

/** an eye shows while its facing · the direction to the camera is above this. The eyes sit sunk in pockets on the
 * sides of the head (EYE_SINK, SOCKET in ./llama.ts): once an eye faces within about 6° of edge-on, all that's left of
 * it is its lid's cap and the iris's edge sticking out past the forehead's outline, so it hides there; it never hides
 * while any of its face still shows over the head's curve. */
const EYE_HIDE = 0.1

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const SKY = '#dcebf6'

const VIEWS: Record<LlamaView, ViewConfig> = {
  side: { bg: SKY, cam: [0.05, 1.05, 5.3], target: [0.05, 0.98, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: SKY, cam: [3.4, 2.2, -3.5], target: [0.05, 0.95, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: -0.1 },
  front: { bg: SKY, cam: [5.2, 1.35, 0], target: [0, 1.0, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // the burro's camera, the llama beside the fox and nearer the camera (as the burro stands), so it reads at its
    // real size: clearly taller than the burro, its head about 1.7× the fox's
    cam: [2.6, 2.8, -5.2],
    target: [-0.95, 0.9, -1.2],
    fov: 39,
    llama: { pos: [0.45, 0, -1.3], yaw: 0 },
    // a stride behind the llama, both facing the same way
    fox: [-1.85, 0, -1.35],
    headYaw: -0.2,
  },
  // close-ups (dollied in): the face from the front-right and head-on, the ears and topknot from above the front, the
  // feet from low at the side, the sarape from above
  face: { bg: SKY, cam: [1.75, 1.75, -1.25], target: [0.55, 1.5, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: -0.1 },
  facefront: { bg: SKY, cam: [2.2, 1.55, 0], target: [0.5, 1.5, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
  ears: { bg: SKY, cam: [1.6, 2.5, -0.9], target: [0.42, 1.7, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
  feet: { bg: SKY, cam: [0.9, 0.35, -2.1], target: [0, 0.2, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
  top: { bg: SKY, cam: [-1.6, 3.6, -1.9], target: [-0.05, 0.7, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
  // the grazing muzzle (?clip=eat&freeze=1&at=<s>): from the front-left and a little above, head-on, and the side
  mouth: { bg: SKY, cam: [1.95, 0.95, 0.85], target: [1.02, 0.52, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
  mouthfront: { bg: SKY, cam: [2.15, 0.6, 0], target: [1.0, 0.52, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
  mouthside: { bg: SKY, cam: [1.0, 0.62, 1.45], target: [1.0, 0.55, 0], fov: 30, llama: AT_ORIGIN, fox: null, headYaw: 0 },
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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function llamaSkin(llama: Llama, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = llama.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(llama.tiles, strips, LLAMA_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(llama.tiles, tiles, LLAMA_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / pronkPose). */
const LLAMA_ANIM: AnimSpec = {
  pinata: 'llama',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'pronk', label: 'Pronk' },
    { key: 'eat', label: 'Eat' },
    { key: 'spit', label: 'Spit' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'neck', label: 'Neck', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'pronk'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, pronk: pronkPose, eat: eatPose, spit: spitPose } as const

/**
 * The spit clip's spit (llama space): a glob that leaves the lips at SPIT.release along the head's forward at `speed`
 * with a `lift` upward, falls under `g`, stretched along its flight, `drops` smaller droplets trailing it `lag` s
 * apart; where it lands, a splat spreads to `splat` across in `grow` s and fades out over `fade` s.
 */
const SPIT_FX = { speed: 2.1, lift: 1.25, g: -7.5, r: 0.042, drops: 4, lag: 0.04, splat: 0.11, grow: 0.12, fade: [0.8, 1.6] as [number, number] }
/** a bright lime, so the glob reads in flight against the sky and the paper */
const SPIT_COLOR = '#a9e36f'

/** The spit's meshes: the glob, its trailing droplets, the splat and the splat's specks. */
function spitMeshes() {
  const geo = new THREE.SphereGeometry(1, 16, 10)
  const disc = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2)
  const flying = new THREE.MeshStandardMaterial({ color: SPIT_COLOR, roughness: 0.25, transparent: true, opacity: 0.88 })
  const landed = new THREE.MeshStandardMaterial({ color: SPIT_COLOR, roughness: 0.3, transparent: true, opacity: 0.85, depthWrite: false })
  const glob = new THREE.Mesh(geo, flying)
  const drops = Array.from({ length: SPIT_FX.drops }, () => new THREE.Mesh(geo, flying))
  const splat = new THREE.Group()
  splat.add(new THREE.Mesh(disc, landed))
  // specks thrown round the splat
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4 * Math.sin(i * 7.1)
    const d = new THREE.Mesh(geo, landed)
    // (the splat group is scaled across only, so a speck's height is its own: flat drops, not upright sticks)
    const k = 0.12 + 0.08 * ((i * 37) % 3)
    d.position.set(Math.cos(a) * (1.35 + 0.3 * (i % 2)), 0, Math.sin(a) * (1.35 + 0.3 * (i % 2)))
    d.scale.set(k, 0.006, k)
    splat.add(d)
  }
  const group = new THREE.Group()
  group.add(glob, ...drops, splat)
  return { group, glob, drops, splat, landed, dispose: () => (geo.dispose(), disc.dispose(), flying.dispose(), landed.dispose()) }
}

/**
 * The eat clip's clump of tall grass, in front of the llama where its grazing mouth reaches (llama space): `n` paper
 * blades rooted in a small disc of radius `r`, standing up and fanning out (`lift`, rad), in three greens. Only shown
 * while eating; it shivers when the llama tugs at it.
 */
const GRASS = { at: [1.22, 0, 0] as V3, n: 52, r: 0.08, lift: [0.06, 0.4] as [number, number], height: [0.95, 1.25] as [number, number] }
const GRASS_GREENS: Rgb[] = [
  [0x4c, 0xb0, 0x3a],
  [0x2f, 0x8c, 0x34],
  [0x8c, 0xcf, 0x4c],
]
const GRASS_LOOK: FlapLook = { width: 0.034, length: 0.5, curl: 0.22, silhouette: null }

function grassBlades(): Flap[] {
  const rand = seeded(53)
  return Array.from({ length: GRASS.n }, (_, i) => {
    const th = (i / GRASS.n) * Math.PI * 2 * 7.3 + rand() * 0.4
    const rr = GRASS.r * Math.sqrt(rand())
    const out: V3 = [Math.cos(th), 0, Math.sin(th)]
    return {
      p: [GRASS.at[0] + out[0] * rr, 0, GRASS.at[2] + out[2] * rr],
      n: out,
      dir: [0, 1, 0],
      lift: GRASS.lift[0] + (GRASS.lift[1] - GRASS.lift[0]) * rand(),
      color: GRASS_GREENS[i % GRASS_GREENS.length]!,
      scale: GRASS.height[0] + (GRASS.height[1] - GRASS.height[0]) * rand(),
    }
  })
}

export type LlamaMesh = 'simple' | 'full'

interface BodyProps {
  /** false hides the eat clip's grass (to look at the open mouth) */
  grass?: boolean
  /** with `freeze`: hold the clip at this time (s) instead of the standing pose */
  at?: number
  cfg: ViewConfig
  freeze: boolean
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function LlamaBody({ mesh, ...props }: BodyProps & { mesh: LlamaMesh }) {
  const llama = useBaked('llama', EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return llama ? <LlamaModel {...props} llama={llama} /> : null
}

function LlamaModel({ cfg, freeze, at, grass: showGrass = true, llama, paper, flaps, look, tileLook, anim }: BodyProps & { llama: Llama }) {
  const rig = useMemo(() => {
    const skin = llamaSkin(llama, paper, look, tileLook)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(llama.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(llama.body, m)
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
    // every bone's flaps and cards in one mesh per look, each riding its bone
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [llama.flaps[i]!, OUTLINE.look],
                [llama.cards[i]!, cardLook(i)],
                [i === HEAD_BONE ? llama.hair : [], HAIR_LOOK],
              ] as const
            ).map(([list, look]) => ({ flaps: list, look, parent: attach[i]! })),
          ),
        )
      : []
    // the tongue rides the jaw, inside the mouth's pocket (see TONGUE in ./llama.ts)
    const tongueGeo = new THREE.SphereGeometry(1, 24, 14)
    const tongueMat = new THREE.MeshStandardMaterial({ color: TONGUE_COLOR, roughness: 0.75 })
    const tongue = new THREE.Mesh(tongueGeo, tongueMat)
    const [ta, tb, tc] = llama.tongue.axes.map((a) => new THREE.Vector3(...a))
    tongue.matrix.makeBasis(ta!.multiplyScalar(llama.tongue.r[0]), tb!.multiplyScalar(llama.tongue.r[1]), tc!.multiplyScalar(llama.tongue.r[2])).setPosition(...llama.tongue.c)
    tongue.matrixAutoUpdate = false
    attach[JAW_BONE]!.add(tongue)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      tongueGeo.dispose()
      tongueMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, tongue, dispose }
  }, [llama, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => llama.body.dispose(), [llama])

  // the camera in the llama's rest space (the eyes gaze forward, but Eye takes it)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.llama.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.llama.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head's curve; hide it so its iris can't poke out past the
  // outline as a lump. Checked every frame against the live camera, so orbiting and head turns never leave a visible
  // eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeFrames = useMemo(() => llama.eyes.map(eyeFrame), [llama])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    llama.eyes.forEach((e, i) => {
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
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, neck: v.neck ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    // frozen: the standing pose, or the clip held at `at`
    const held = freeze && at !== undefined
    const t = held ? at : anim.time
    const pose = freeze && !held ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](t, cfg.headYaw, amount)
    // the spit: once released, where it left the lips and how fast, found by posing the rig at the release
    const spitting = (!freeze || held) && clip === 'spit'
    const su = ((t % SPIT.period) + SPIT.period) % SPIT.period
    const flying = spitting && su >= SPIT.release
    if (flying) {
      applyPose(rig.bones, spitPose(t - su + SPIT.release, cfg.headYaw, amount))
      rig.group.updateMatrixWorld()
      fx.p.set(...llama.lips)
      rig.headAttach.localToWorld(fx.p)
      rig.group.worldToLocal(fx.p)
      rig.headAttach.getWorldQuaternion(fx.q)
      rig.group.getWorldQuaternion(fx.q2)
      fx.q.premultiply(fx.q2.invert())
      fx.v.set(...HEAD_FWD).applyQuaternion(fx.q).multiplyScalar(SPIT_FX.speed)
      fx.v.y += SPIT_FX.lift
    }
    applyPose(rig.bones, pose)
    // the tongue only while the mouth is open: shut, it would peek through the lips' hairline gap
    rig.tongue.visible = pose.jaw > TONGUE_SHOWS
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    if (grass.current) {
      // the grass: only while eating; it shivers as the llama tugs at it
      const eating = (!freeze || held) && clip === 'eat' && showGrass
      grass.current.visible = eating
      if (eating) {
        const tug = eatPhase(t).tug
        grass.current.rotation.set(0.05 * tug * Math.sin(anim.time * 40), 0, -0.06 * tug)
      }
    }
    spit.group.visible = flying
    if (flying) {
      // a ballistic arc from the lips until it lands, then a splat that spreads and fades
      const tau = su - SPIT.release
      const g = SPIT_FX.g
      const land = (fx.v.y + Math.sqrt(fx.v.y * fx.v.y - 2 * g * (fx.p.y - 0.004))) / -g
      const at = (s: number, out: THREE.Vector3) => out.copy(fx.p).addScaledVector(fx.v, s).setY(fx.p.y + fx.v.y * s + 0.5 * g * s * s)
      const inAir = tau < land
      spit.glob.visible = inAir
      if (inAir) {
        at(tau, spit.glob.position)
        fx.dir.copy(fx.v).setY(fx.v.y + g * tau).normalize()
        spit.glob.quaternion.setFromUnitVectors(fx.up, fx.dir)
        spit.glob.scale.set(SPIT_FX.r, SPIT_FX.r * 1.7, SPIT_FX.r)
      }
      spit.drops.forEach((d, i) => {
        const s = tau - (i + 1) * SPIT_FX.lag
        d.visible = s > 0 && s < land
        if (!d.visible) return
        at(s, d.position)
        const r = SPIT_FX.r * (0.55 - 0.1 * i)
        d.scale.set(r, r, r)
      })
      const since = tau - land
      spit.splat.visible = since >= 0 && since < SPIT_FX.fade[1]
      if (spit.splat.visible) {
        at(land, spit.splat.position).setY(0.004)
        const k = SPIT_FX.splat * (0.3 + 0.7 * Math.min(1, since / SPIT_FX.grow))
        spit.splat.scale.set(k, 1, k)
        const f = Math.min(1, Math.max(0, (since - SPIT_FX.fade[0]) / (SPIT_FX.fade[1] - SPIT_FX.fade[0])))
        spit.landed.opacity = 0.85 * (1 - f)
      }
    }
    if (shadow.current) {
      // the shadow shrinks as the body lifts off (the pronk) and tightens a touch as it dips
      const k = 1 - Math.max(-0.05, Math.min(0.35, pose.bob * 2.5))
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const spit = useMemo(() => spitMeshes(), [])
  useEffect(() => () => spit.dispose(), [spit])
  const fx = useMemo(() => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), dir: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])
  const grass = useRef<THREE.Group>(null)
  const grassMesh = useMemo(() => flapMesh(grassBlades(), GRASS_LOOK), [])
  useEffect(
    () => () => {
      grassMesh.geometry.dispose()
      ;(grassMesh.material as THREE.Material).dispose()
    },
    [grassMesh],
  )

  return (
    <group position={cfg.llama.pos} rotation-y={cfg.llama.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          eyeFrames.map((ef, i) => (
            <group
              key={i}
              ref={(g) => {
                eyeGroups.current[i] = g
                if (!g) return
                g.matrixAutoUpdate = false
                g.matrix.copy(ef.matrix)
              }}
            >
              <Eye e={ef.spec} cam={camLocal} style={EYE} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <primitive object={spit.group} visible={false} />
      {/* the grass pivots about its root, so it bends rather than slides */}
      <group ref={grass} position={GRASS.at} visible={false}>
        <primitive object={grassMesh} position={[-GRASS.at[0], 0, -GRASS.at[2]]} />
      </group>
      <mesh ref={shadow} position={[-0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.8, 1.0]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c3a48" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/**
 * A llama standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/zoo). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function LlamaPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: LlamaMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, llama: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <LlamaBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

export function LlamaStage({
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
  grass,
}: {
  view: LlamaView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: LlamaMesh
  knobs?: string
  /** the animation to start with (walk | idle | pronk) */
  clip?: string
  /** with `freeze`: hold the clip at this time (s) */
  at?: number
  /** false hides the eat clip's grass */
  grass?: boolean
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(LLAMA_ANIM, { hidden: freeze, clip })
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
        <LlamaBody cfg={cfg} freeze={freeze} at={at} grass={grass} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
