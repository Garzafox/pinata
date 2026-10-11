// PROTOTYPE — el jabalí on a plain stage (?view=side|threequarter|front|withfox|family, ?variant=AC|AB|BC|BB|CC|CB
// the user's six picks, a shape then its colours, every palette-B pairing a cría, also picked in the panel;
// ?clip=walk|idle|eat|threat, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z&target=x,y,z: a
// camera of its own, for close-ups), with the animation panel. Same paper, lights and eye as the fox and the cerdo so
// they read as one world; `withfox` stands it next to the fox, `family` the shape's adult beside its cría.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and paper cards (the mane's bristles among them) on or off.
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 draws the triangles.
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
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EAT_TIMES,
  FROZEN,
  HEAD_BONE,
  JABALI_PAPER,
  JAW_BONE,
  type Jabali,
  type JabaliVariant,
  MANE_RAISE,
  MESH_SIMPLIFY,
  REGIONS,
  applyPose,
  blinkAt,
  eatPose,
  familyOf,
  grownOf,
  idlePose,
  isCria,
  maneLookOf,
  mouthInk,
  paletteOf,
  shapeOf,
  threatPose,
  walkPose,
} from './jabali'
import s from './Jabali.module.css'

export type JabaliView = 'side' | 'threequarter' | 'front' | 'withfox' | 'family'

/** The six kept variants (the user's picks: a shape, then the colours it wears): the panel's names. */
export const JABALI_VARIANTS: { key: JabaliVariant; label: string }[] = [
  { key: 'AC', label: 'AC · javelina' },
  { key: 'AB', label: 'AB · cría de javelina' },
  { key: 'BC', label: 'BC · pecarí juguete' },
  { key: 'BB', label: 'BB · cría de pecarí juguete' },
  { key: 'CC', label: 'CC · jabalí' },
  { key: 'CB', label: 'CB · cría de jabalí' },
]

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the jabalí stands (world) and its heading (rad about y; 0 = snout toward +x) */
  at: { pos: V3; yaw: number }
  fox: V3 | null
  /** `family`: where the cría stands beside the adult */
  calf?: { pos: V3; yaw: number }
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.72, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const hex = (c: readonly [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const shadeHex = (c: readonly [number, number, number], k: number) => hex([c[0] * k, c[1] * k, c[2] * k])

/**
 * Small, cool eyes (a wild animal's, not a cartoon's): a dark iris filling most of the eyeball, one slim rim in a
 * darker tone of the body, a level upper lid in the body's colour over the top of the iris (it comes down to blink).
 * Half the segments, front halves, merged.
 */
const eyeStyle = (scale: number, variant: JabaliVariant): EyeStyle => {
  const c = paletteOf(variant).colors
  return {
    scale,
    mound: false,
    iris: 0.86,
    pupil: 0.55,
    // (the toy's and the crías' lids lighter: at the wild shapes' cover their bigger eyes read sleepy)
    lid: { color: hex(c.body), cover: shapeOf(variant) === 'B' || isCria(variant) ? 0.14 : 0.22, depth: 1, line: { color: shadeHex(c.mane, 0.7), width: 0.04 } },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [shadeHex(c.mane, 0.8), shadeHex(c.body, 1.15)],
    rimTube: 0.0026,
    rimRadius: 0.056,
    innerTube: 0,
    irisColor: '#2a1810',
    slide: 0.5,
    converge: 0.25,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn (rad): open at its cover, shut for a blink */
const LID_TURN = { open: 0, shut: 1.3 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (few kept, see FLAP_KEEP in ./jabali.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 800,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.036, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the tail's tassel */
const TASSEL_LOOK: FlapLook = { width: 0.016, length: 0.06, curl: 0.15, silhouette: null }
/** the mane's bristle cards, per variant (their build's own): thin and long (A), soft and broad (B, the toy's tuft),
 * long and coarse (C), short and soft (the crías) */
const maneLook = (v: JabaliVariant): FlapLook => ({ ...maneLookOf(v), silhouette: null })

const EYE_HIDE = -0.05

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const SAND = '#f3efe6'

const VIEWS: Record<JabaliView, ViewConfig> = {
  side: { bg: SAND, cam: [0.18, 0.72, 5.0], target: [0.18, 0.52, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.1 },
  threequarter: { bg: SAND, cam: [3.0, 1.7, -3.1], target: [0.15, 0.48, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: SAND, cam: [4.6, 0.7, 0], target: [0, 0.52, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [3.0, 1.85, -6.0],
    target: [-0.6, 0.6, -1.35],
    fov: 34,
    at: { pos: [0.1, 0, -0.6], yaw: 0 },
    fox: [-1.4, 0, -2.0],
    headYaw: -0.2,
  },
  family: {
    bg: SAND,
    // from the front-right side, a little above: the cría trailing on the near side by the adult's flank, so neither
    // head hides the other
    cam: [1.7, 1.6, 6.6],
    target: [-0.1, 0.45, 0],
    fov: 30,
    at: { pos: [0.35, 0, -0.45], yaw: 0 },
    calf: { pos: [-0.75, 0, 0.55], yaw: 0 },
    fox: null,
    headYaw: -0.15,
  },
}

/** The views are the adult's; a cría is framed by its size (the whole-body views' cameras and targets scaled about the
 * ground under it); `withfox` keeps the fox's frame (the honest size), `family` frames both. */
function viewFor(view: JabaliView, variant: JabaliVariant): ViewConfig {
  const base = VIEWS[view]
  const k = grownOf(variant)
  if (view === 'family' || view === 'withfox' || k === 1) return base
  const mulV = (a: V3, f: number): V3 => [a[0] * f, a[1] * f, a[2] * f]
  // (a little looser than the size alone: the cría's big head)
  const f = 0.1 + 0.9 * k
  return { ...base, cam: mulV(base.cam, f), target: mulV(base.target, f) }
}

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

/**
 * The paper root the jabalí roots up and eats: a fat tan tuber tapering to a thin tail, banded in three paper tones
 * with a few rootlets and a stub of green leaves at its crown. Lies across the mouth's path (along z); plain colour,
 * flat-shaded, one group.
 */
function paperRoot() {
  const g = new THREE.Group()
  const prof: THREE.Vector2[] = []
  const L = 0.28
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    // fat near the crown, tapering to a point
    prof.push(new THREE.Vector2(0.001 + 0.05 * Math.sin(Math.min(1, t * 1.8) * Math.PI * 0.5) * (1 - t) ** 0.8, t * L))
  }
  const body = new THREE.LatheGeometry(prof, 7).toNonIndexed()
  const pos = body.attributes.position as THREE.BufferAttribute
  const tones = ['#c9935a', '#b98250', '#d8a86c'].map((c) => new THREE.Color(c))
  const col: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const c = tones[Math.floor((pos.getY(i) / L) * 6) % 3]!
    col.push(c.r, c.g, c.b)
  }
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  body.computeVertexNormals()
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
  const tuber = new THREE.Mesh(body, skin)
  const leafGeo = new THREE.ConeGeometry(0.016, 0.07, 4)
  const leafMat = new THREE.MeshStandardMaterial({ color: '#5aa84a', roughness: 1, flatShading: true })
  const leaves = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(leafGeo, leafMat)
    m.position.set(0, -0.015, 0)
    m.rotation.set(Math.PI + (i - 1) * 0.5, 0, (i - 1) * 0.3)
    return m
  })
  tuber.add(...leaves)
  // lying on its side across the path, the crown toward +z
  tuber.rotation.x = -Math.PI / 2
  tuber.position.z = L / 2
  g.add(tuber)
  return {
    mesh: g,
    dispose: () => {
      for (const o of [body, skin, leafGeo, leafMat]) o.dispose()
    },
  }
}

/** Inside the lips drawn flat in the deepest band's dark, after the lights (the cerdo's flatMouth). */
function flatMouth(material: THREE.Material, inkBands: number) {
  const deepest = inkBands - 1
  const inside = inkBands - 2
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      {
        float aa = fwidth(vInk) * 0.75 + 1e-5;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor[${deepest}], 1.0 - smoothstep(uInkBelow[${inside}] - aa, uInkBelow[${inside}] + aa, vInk));
      }`,
    )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-flatmouth`
}

function jabaliSkin(m: Jabali, variant: JabaliVariant, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * m.eyeScale }))
    const p = stripPaper(m.tiles, strips, JABALI_PAPER(variant), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const ink = mouthInk(variant)
  const { material, texture } = tileMaterial(m.tiles, tiles, JABALI_PAPER(variant), { bare: BARE, ink, shade: true, bias: true, line: true })
  flatMouth(material, ink.length)
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

const JABALI_ANIM: AnimSpec = {
  pinata: 'jabali',
  clips: [
    { key: 'walk', label: 'Trot' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (rooting)' },
    { key: 'threat', label: 'Threat' },
  ],
  duration: 7.2,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'mane', label: 'Mane', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'threat'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, threat: threatPose } as const
type ClipFn = (t: number, headYaw?: number, a?: Parameters<typeof walkPose>[2]) => ReturnType<typeof walkPose>

export type JabaliMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: JabaliVariant
  /** where it stands (world) and its heading */
  place: { pos: V3; yaw: number }
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function JabaliBody({ mesh, ...props }: BodyProps & { mesh: JabaliMesh }) {
  const m = useBaked('jabali', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return m ? <JabaliModel {...props} m={m} /> : null
}

function JabaliModel({ cfg, variant, place, freeze, at, m, paper, flaps, wire, look, tileLook, anim }: BodyProps & { m: Jabali }) {
  const grown = grownOf(variant)
  const rig = useMemo(() => {
    const skin = jabaliSkin(m, variant, paper, look, tileLook)
    const pv = m.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(m.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((mat) => {
      const sm = new THREE.SkinnedMesh(m.body, mat)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(m.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // the mane's bristles: each card on a hinge of its own at its root, under the bone it rides (rest coordinates)
    const hinges = m.mane.map((c) => {
      const g = new THREE.Group()
      g.position.set(...c.root)
      attach[c.bone]!.add(g)
      return g
    })
    const flapMeshes = flaps
      ? riggedFlaps([
          ...bones.flatMap((_, i) =>
            (
              [
                [m.flaps[i]!, OUTLINE.look],
                [m.cards[i]!, TASSEL_LOOK],
              ] as const
            ).map(([list, lk]) => ({ flaps: list, look: lk, parent: attach[i]! })),
          ),
          ...m.mane.map((c, i) => ({ flaps: [c.flap], look: maneLook(variant), parent: hinges[i]! })),
        ])
      : []
    // the boar's tusks ride the jaw
    const tuskMat = m.tusks ? new THREE.MeshStandardMaterial({ color: hex(paletteOf(variant).tusk), roughness: 0.75 }) : null
    if (m.tusks && tuskMat) attach[JAW_BONE]!.add(new THREE.Mesh(m.tusks, tuskMat))
    // the bite point between the lips, riding the head (the food is placed and carried by it)
    const bite = new THREE.Object3D()
    bite.position.set(...m.bite)
    attach[HEAD_BONE]!.add(bite)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      tuskMat?.dispose()
      for (const fm of flapMeshes) {
        fm.geometry.dispose()
        ;(fm.material as THREE.Material).dispose()
      }
    }
    return { group, bones, hinges, bite, headAttach: attach[HEAD_BONE]!, dispose }
  }, [m, variant, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => m.body.dispose(), [m])

  const eye = useMemo(() => eyeStyle(m.eyeScale, variant), [m, variant])

  const camLocal = useMemo(() => {
    const mm = new THREE.Matrix4().compose(new THREE.Vector3(...place.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), place.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(mm.invert())
  }, [cfg, place])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    m.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      rig.headAttach.getWorldQuaternion(tmp.q)
      tmp.n.set(...e.n).applyQuaternion(tmp.q)
      tmp.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      tmp.to.copy(camera.position).sub(tmp.p).normalize()
      g.visible = tmp.to.dot(tmp.n) > EYE_HIDE
    })
  }

  // the food: a paper root on the ground where the open mouth meets it (found by posing the rig at the take); a cría's
  // smaller
  const food = useMemo(() => paperRoot(), [])
  const foodK = 0.4 + 0.6 * grown
  useEffect(() => () => food.dispose(), [food])
  // the eat clip reaches as far as this shape needs (solved at build time)
  const clips = useMemo<Record<keyof typeof CLIPS, ClipFn>>(() => ({ ...CLIPS, eat: (t, yaw = 0, a) => eatPose(t, yaw, a, m.reach, m.gape) }), [m])
  const foodAt = useMemo(() => {
    applyPose(rig.bones, eatPose(EAT_TIMES.open, 0, undefined, m.reach, m.gape), m.jawRest)
    rig.group.updateMatrixWorld(true)
    const p = rig.bite.getWorldPosition(new THREE.Vector3())
    applyPose(rig.bones, FROZEN, m.jawRest)
    rig.group.updateMatrixWorld(true)
    // (just in front of the mouth, lying across its path, so the snout comes down over it)
    return new THREE.Vector3(p.x + 0.02 * foodK, 0.04 * foodK, p.z - 0.05 * foodK)
  }, [rig, m, foodK])
  useEffect(() => {
    rig.group.add(food.mesh)
    return () => void rig.group.remove(food.mesh)
  }, [rig, food])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, mane: v.mane ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const still = freeze && at === undefined
    const time = freeze ? (at ?? 0) : anim.time
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : freeze ? clips[clip](time, cfg.headYaw) : clips[clip](time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, m.jawRest)
    for (const h of rig.hinges) h.rotation.z = -MANE_RAISE * Math.max(0, pose.mane - 0.1) / 0.9
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * (still ? 0 : blinkAt(time))
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // the root: on the ground until the lips close on it, then carried in the mouth and chewed away
    const eating = clip === 'eat' && !still
    const u = ((freeze ? time : time * amount.rate) % EAT + EAT) % EAT
    food.mesh.visible = eating && u < EAT_TIMES.gone
    if (food.mesh.visible) {
      if (u < EAT_TIMES.take) {
        food.mesh.position.copy(foodAt)
        food.mesh.rotation.set(0, 0, 0)
        food.mesh.scale.setScalar(foodK)
      } else {
        rig.bite.getWorldPosition(tmp.p)
        rig.group.worldToLocal(tmp.p)
        food.mesh.position.copy(tmp.p)
        const left = 1 - (u - EAT_TIMES.take) / (EAT_TIMES.gone - EAT_TIMES.take)
        food.mesh.scale.set(foodK, foodK, foodK * (0.35 + 0.65 * left))
        food.mesh.rotation.set(0, pose.headYaw, 0)
      }
    }
    if (shadow.current) {
      shadow.current.position.x = -0.05 * grown + pose.charge
      const k = grown * (1 + pose.bob * 2)
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={place.pos} rotation-y={place.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          m.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.3, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function JabaliStage({
  view,
  variant,
  onVariant,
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
  view: JabaliView
  variant: JabaliVariant
  /** a variant picked in the panel */
  onVariant: (v: JabaliVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: JabaliMesh
  wire?: boolean
  knobs?: string
  clip?: string
  at?: number
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...viewFor(view, variant), ...(cam && { cam }), ...(target && { target }) }), [view, variant, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ options: JABALI_VARIANTS, value: variant, onChange: (k) => onVariant(k as JabaliVariant) }), [variant, onVariant])
  const { controls: anim, panel } = useAnimControls(JABALI_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  const common = { cfg, freeze, at, paper, flaps: showFlaps, mesh, wire, look, tileLook, anim }
  const [adult, calf] = familyOf(variant)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${variant}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        {cfg.calf ? (
          <>
            <JabaliBody {...common} variant={adult} place={cfg.at} />
            <JabaliBody {...common} variant={calf} place={cfg.calf} />
          </>
        ) : (
          <JabaliBody {...common} variant={variant} place={cfg.at} />
        )}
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
