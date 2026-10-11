// PROTOTYPE — el tapir on a plain stage (?view=side|threequarter|front|withfox, ?variant=AA|AB|AC the kept variants:
// the real Baird's tapir in its own dusky grey-brown, the calf's watermelon stripes or a fiesta Malayan saddle, also
// picked in the panel, which swaps the model in place; ?clip=walk|idle|eat|whistle, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z&target=x,y,z:
// a camera of its own, for close-ups), with the animation panel. Same paper, lights and eye as the fox and the jabalí
// so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and the crest's cards on or off.
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 draws the triangles.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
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
  MESH_SIMPLIFY,
  NOSE_BONE,
  REGIONS,
  TAPIR_PAPER,
  type Tapir,
  type TapirPalette,
  type TapirVariant,
  applyPose,
  blinkAt,
  eatPose,
  idlePose,
  mouthInk,
  paletteKeyOf,
  paletteOf,
  walkPose,
  whistlePose,
} from './tapir'
import s from './Tapir.module.css'

export type TapirView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the tapir stands (world) and its heading (rad about y; 0 = proboscis toward +x) */
  at: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.72, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const hex = (c: readonly [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const shadeHex = (c: readonly [number, number, number], k: number) => hex([c[0] * k, c[1] * k, c[2] * k])

/**
 * Small calm eyes set low and back: a dark iris filling most of the eyeball, one slim rim in a darker tone of the
 * coat, a level upper lid in the coat's colour over the top of the iris (it comes down to blink). Half the segments,
 * front halves, merged.
 */
const eyeStyle = (scale: number, palette: TapirPalette): EyeStyle => {
  const c = paletteOf(palette).colors
  // (on a near-black coat a rim in its own darker tone vanishes: a grey rim there, so the small eye still reads)
  const dark = c.body[0] + c.body[1] + c.body[2] < 200
  return {
    scale,
    mound: false,
    iris: 0.84,
    pupil: 0.55,
    lid: { color: hex(c.body), cover: 0.22, depth: 1, line: { color: shadeHex(c.back, 0.6), width: 0.04 } },
    rim: 'pink',
    gaze: 'forward',
    rimColors: dark ? ['#8c8892', '#b4b0ba'] : [shadeHex(c.back, 0.75), shadeHex(c.body, 1.15)],
    rimTube: 0.0026,
    rimRadius: 0.056,
    innerTube: 0,
    irisColor: '#24160f',
    slide: 0.5,
    converge: 0.25,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn (rad): open at its cover, shut for a blink */
const LID_TURN = { open: 0, shut: 1.3 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (few kept, see FLAP_KEEP in ./tapir.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 800,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.036, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the neck crest's short bristle cards */
const CREST_LOOK: FlapLook = { width: 0.02, length: 0.045, curl: 0.25, silhouette: null }

const EYE_HIDE = -0.05

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const SAND = '#f3efe6'

const VIEWS: Record<TapirView, ViewConfig> = {
  side: { bg: SAND, cam: [0.2, 0.95, 7.2], target: [0.2, 0.74, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.1 },
  threequarter: { bg: SAND, cam: [4.2, 2.25, -4.3], target: [0.15, 0.7, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: SAND, cam: [6.3, 0.95, 0], target: [0, 0.74, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [3.9, 2.3, -8.0],
    target: [-0.6, 0.7, -1.5],
    fov: 34,
    // (both the same distance from the camera, so their sizes compare honestly)
    at: { pos: [0.3, 0, -1.0], yaw: 0 },
    fox: [-1.7, 0, -2.4],
    headYaw: -0.2,
  },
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

/** A paper leaf: a pointed oval card with a midrib fold, flat-shaded green, both faces. Its stalk at the origin, the
 * blade along +y. */
function leafGeometry(len: number) {
  const sh = new THREE.Shape()
  const w = len * 0.42
  sh.moveTo(0, 0)
  sh.bezierCurveTo(w, len * 0.2, w * 0.9, len * 0.75, 0, len)
  sh.bezierCurveTo(-w * 0.9, len * 0.75, -w, len * 0.2, 0, 0)
  const g = new THREE.ShapeGeometry(sh, 6)
  // the midrib fold: the halves tilted up a little
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.abs(pos.getX(i)) * 0.35)
  g.computeVertexNormals()
  return g
}

/**
 * The browse: a slim twig standing from the ground with a few paper leaves on it; the one the proboscis takes is its
 * own mesh (`leaf`), carried by the stage.
 */
function paperTwig() {
  const g = new THREE.Group()
  const barkMat = new THREE.MeshStandardMaterial({ color: '#7a5434', roughness: 1, flatShading: true })
  const leafMat = new THREE.MeshStandardMaterial({ color: '#5aa84a', roughness: 1, flatShading: true, side: THREE.DoubleSide })
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#76c25a', roughness: 1, flatShading: true, side: THREE.DoubleSide })
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.014, 1, 5)
  stemGeo.translate(0, 0.5, 0)
  const stem = new THREE.Mesh(stemGeo, barkMat)
  g.add(stem)
  const leafGeo = leafGeometry(0.11)
  // the other leaves sit on the twig's upper half (siblings of the stem, so its stretch doesn't shear them)
  const others = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(leafGeo, i % 2 ? leafMat2 : leafMat)
    m.rotation.set(0.4, i * 2.1, (i % 2 ? -1 : 1) * 0.9)
    g.add(m)
    return m
  })
  const leaf = new THREE.Mesh(leafGeo, leafMat2)
  leaf.scale.setScalar(1.15)
  return {
    group: g,
    leaf,
    /** stands the twig so its top meets `top` (local to the stage's rig group), leaning a little */
    place: (top: THREE.Vector3) => {
      const h = Math.max(0.1, top.y)
      g.position.set(top.x + 0.05, 0, top.z)
      stem.scale.set(1, h, 1)
      stem.rotation.z = 0.05
      others.forEach((m, i) => m.position.set(-0.05 * (0.55 + i * 0.13), h * (0.5 + i * 0.13), 0))
    },
    dispose: () => {
      for (const o of [barkMat, leafMat, leafMat2, stemGeo, leafGeo]) o.dispose()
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

function tapirSkin(m: Tapir, palette: TapirPalette, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * m.eyeScale }))
    const p = stripPaper(m.tiles, strips, TAPIR_PAPER(palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const ink = mouthInk(palette)
  const { material, texture } = tileMaterial(m.tiles, tiles, TAPIR_PAPER(palette), { bare: BARE, ink, shade: true, bias: true, line: true })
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

const TAPIR_ANIM: AnimSpec = {
  pinata: 'tapir',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (browse a leaf)' },
    { key: 'whistle', label: 'Sniff & whistle' },
  ],
  duration: 6.8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'nose', label: 'Proboscis', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'whistle'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, whistle: whistlePose } as const

export type TapirMesh = 'simple' | 'full'

/** The kept variants (the user's picks: the one shape, then the colours it wears): the panel's names. */
export const TAPIR_VARIANTS: { key: TapirVariant; label: string }[] = [
  { key: 'AA', label: 'Danta (AA)' },
  { key: 'AB', label: 'Danta, sandía (AB)' },
  { key: 'AC', label: 'Danta, malaya (AC)' },
]

interface BodyProps {
  cfg: ViewConfig
  variant: TapirVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function TapirBody({ mesh, ...props }: BodyProps & { mesh: TapirMesh }) {
  const m = useBaked('tapir', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model, in its own colours, stays up until the new one has baked)
  const [shown, setShown] = useState<{ m: Tapir; variant: TapirVariant } | null>(null)
  useEffect(() => {
    if (m) setShown({ m, variant: props.variant })
  }, [m, props.variant])
  const cur = m ? { m, variant: props.variant } : shown
  return cur ? <TapirModel {...props} variant={cur.variant} m={cur.m} /> : null
}

function TapirModel({ cfg, variant, freeze, at, m, paper, flaps, wire, look, tileLook, anim }: BodyProps & { m: Tapir }) {
  const place = cfg.at
  const palette = paletteKeyOf(variant)
  const rig = useMemo(() => {
    const skin = tapirSkin(m, palette, paper, look, tileLook)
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
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [m.flaps[i]!, OUTLINE.look],
                [m.cards[i]!, CREST_LOOK],
              ] as const
            ).map(([list, lk]) => ({ flaps: list, look: lk, parent: attach[i]! })),
          ),
        )
      : []
    // the bite point between the lips, riding the head; the proboscis' tip, riding its last bone
    const bite = new THREE.Object3D()
    bite.position.set(...m.bite)
    attach[HEAD_BONE]!.add(bite)
    const mouthIn = new THREE.Object3D()
    mouthIn.position.set(...m.mouthIn)
    attach[HEAD_BONE]!.add(mouthIn)
    const tip = new THREE.Object3D()
    tip.position.set(...m.tip)
    attach[NOSE_BONE + 2]!.add(tip)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      for (const fm of flapMeshes) {
        fm.geometry.dispose()
        ;(fm.material as THREE.Material).dispose()
      }
    }
    return { group, bones, bite, mouthIn, tip, headAttach: attach[HEAD_BONE]!, dispose }
  }, [m, palette, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => m.body.dispose(), [m])

  const eye = useMemo(() => eyeStyle(m.eyeScale, palette), [m, palette])

  const camLocal = useMemo(() => {
    const mm = new THREE.Matrix4().compose(new THREE.Vector3(...place.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), place.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(mm.invert())
  }, [cfg, place])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), q2: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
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

  // the browse: a twig standing where the reaching proboscis' tip closes on its leaf (found by posing the rig there)
  const twig = useMemo(() => paperTwig(), [])
  useEffect(() => () => twig.dispose(), [twig])
  const leafAt = useMemo(() => {
    applyPose(rig.bones, eatPose(EAT_TIMES.grab), m.jawRest)
    rig.group.updateMatrixWorld(true)
    const p = rig.tip.getWorldPosition(new THREE.Vector3())
    applyPose(rig.bones, FROZEN, m.jawRest)
    rig.group.updateMatrixWorld(true)
    return rig.group.worldToLocal(p)
  }, [rig, m])
  useEffect(() => {
    twig.place(leafAt)
    rig.group.add(twig.group, twig.leaf)
    return () => void rig.group.remove(twig.group, twig.leaf)
  }, [rig, twig, leafAt])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, nose: v.nose ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const still = freeze && at === undefined
    const time = freeze ? (at ?? 0) : anim.time
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : freeze ? CLIPS[clip](time, cfg.headYaw) : CLIPS[clip](time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, m.jawRest)
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * (still ? 0 : blinkAt(time))
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // the leaf: on its twig, then held in the proboscis' curl, fed into the mouth and chewed away
    const eating = clip === 'eat' && !still
    twig.group.visible = eating
    const u = ((freeze ? time : time * amount.rate) % EAT + EAT) % EAT
    const L = twig.leaf
    L.visible = eating && u < EAT_TIMES.gone
    if (L.visible) {
      if (u < EAT_TIMES.grab) {
        L.position.copy(leafAt)
        L.rotation.set(0.3, 0.4, -0.5)
        L.scale.setScalar(1.15)
      } else {
        rig.tip.getWorldPosition(tmp.p)
        rig.group.worldToLocal(tmp.p)
        // (fed between the lips, then drawn in: once taken it sits inside the shut mouth, behind the lips)
        ;(u < EAT_TIMES.take ? rig.bite : rig.mouthIn).getWorldPosition(tmp.q2)
        rig.group.worldToLocal(tmp.q2)
        const k = u < EAT_TIMES.feed ? 0 : Math.min(1, (u - EAT_TIMES.feed) / (EAT_TIMES.take - EAT_TIMES.feed))
        L.position.copy(tmp.p).lerp(tmp.q2, k)
        L.rotation.set(0.3, 0.4 + pose.headYaw, -0.5 - 1.2 * k)
        const left = u < EAT_TIMES.take ? 1 : Math.max(0, 1 - (u - EAT_TIMES.take) / (0.5 * (EAT_TIMES.gone - EAT_TIMES.take)))
        L.scale.setScalar(1.15 * (0.15 + 0.85 * left) * (1 - 0.4 * k))
      }
    }
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const len = m.withersY * 2.3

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
      <mesh ref={shadow} position={[0, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[len * 1.1, len * 0.5]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function TapirStage({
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
  view: TapirView
  variant: TapirVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: TapirVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: TapirMesh
  wire?: boolean
  knobs?: string
  clip?: string
  at?: number
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], ...(cam && { cam }), ...(target && { target }) }), [view, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: TAPIR_VARIANTS, value: variant, onChange: (k) => onVariant(k as TapirVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(TAPIR_ANIM, { hidden: freeze, clip, variants })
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
      {/* (not keyed by the variant: a recolour swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <TapirBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
