// PROTOTYPE — Pretztail on a plain stage, framed like each reference image (?view=side|threequarter|fringe).
// ?paper=tiles (default: the tile mosaic) | strips (strip texture + shells, ../paper/stripPaper.ts); ?flaps=1|0 turns
// the old fringe strips / silhouette flaps on or off (default: on with tiles, off with strips); ?mesh=simple (default:
// the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, outlineFlaps, riggedFlaps } from '../paper/flaps'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type Paper, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, type StripOptions, stripPaper, withKnobs } from '../paper/stripPaper'
import { useBaked } from '../paper/bake'
import {
  BONES,
  DEFAULT_CLIP,
  FOX_AMOUNT,
  type FoxClip,
  MOUTH_INSIDE_RGB,
  VIEW_HEAD_YAW,
  isFoxClip,
  FOX_LOOP,
  type Fox as FoxData,
  MESH_SIMPLIFY,
  type Nose,
  PALETTE,
  REGIONS,
  type StripSettings,
  TILE_H,
  TILE_W,
  type View,
  VOX,
  boneAt,
  foxPose,
  regionAt,
} from './fox'
import s from './Pretztail.module.css'

export interface FoxViewConfig {
  bg: string
  /** camera position and look-at target, fox space */
  cam: [number, number, number]
  target: [number, number, number]
  fov: number
  look: TileLook
  /** the look with ?paper=strips */
  stripLook: StripLook
  strips: StripSettings | null
  eye: EyeStyle
}

/** the fox's paper: its palette, tile size and region grid */
const FOX_PAPER: Paper = { colors: REGIONS.map((r) => PALETTE[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX }

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/** the strip paper (?paper=strips): a strip is ~1/15 of the head's width */
export const FOX_STRIPS: StripLook = {
  stripTile: 0.26,
  normalStrength: 0.7,
  aoStrength: 1,
  value: 0.15,
  roughness: 1,
  sharpness: 4,
  // no shells by default: face-on they read as a second, floating layer; ?knobs=shells:3 brings them back
  shells: 0,
  shellStep: 0.006,
  shellSag: 0.008,
  silhouette: 0.35,
  shellFace: [0.3, 0.6],
  shellCut: [0.45, 0.8],
  shellRise: 0.1,
  shellDrop: 0.2,
  alpha: 'cutout',
  flaps: false,
}

export const FOX_VIEWS: Record<View, FoxViewConfig> = {
  side: {
    bg: '#ffffff',
    cam: [-0.4, 0.95, 5.0],
    target: [-0.4, 0.62, 0],
    fov: 30,
    look: PAPER,
    stripLook: FOX_STRIPS,
    strips: null,
    eye: { scale: 1.35, mound: true, iris: 0.66, rim: 'pink', gaze: 'forward' },
  },
  threequarter: {
    bg: '#ffffff',
    cam: [3.4, 2.0, -3.0],
    target: [-0.35, 1.0, 0],
    fov: 30,
    look: PAPER,
    stripLook: FOX_STRIPS,
    strips: null,
    eye: { scale: 1, mound: false, iris: 0.68, rim: 'maroon', gaze: 'camera' },
  },
  fringe: {
    bg: '#8ec9f0',
    // ~10° off pure profile
    cam: [0.88, 0.94, 5.05],
    target: [0.0, 1.0, 0],
    fov: 30,
    look: PAPER,
    stripLook: FOX_STRIPS,
    strips: { density: 1050, lift: 0.62, width: 0.05, length: 0.04 },
    eye: { scale: 1.75, mound: true, iris: 0.62, rim: 'pink', gaze: 'forward' },
  },
}

/** The animation panel: the fox's animations, and sliders for how much of each motion (see foxPose). */
export const FOX_ANIM: AnimSpec = {
  pinata: 'fox',
  clips: [
    { key: 'idle', label: 'Idle' },
    { key: 'walk', label: 'Walk' },
    { key: 'run', label: 'Run' },
    { key: 'float', label: 'Float' },
    { key: 'hop', label: 'Hop' },
    { key: 'eat', label: 'Eat' },
  ],
  duration: FOX_LOOP,
  channels: [
    { key: 'breathe', label: 'Breathing', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'knees', label: 'Knees', value: 1 },
    { key: 'gait', label: 'Gait', value: FOX_AMOUNT.gait, min: 0.5, max: 5, step: 0.1, unit: ' Hz', only: ['walk', 'run', 'float'] },
    { key: 'hop', label: 'Hop height', value: FOX_AMOUNT.hop, only: ['hop'] },
    { key: 'curl', label: 'Tail curl', value: FOX_AMOUNT.curl, only: ['float'] },
    { key: 'jaw', label: 'Jaw', value: FOX_AMOUNT.jaw, only: ['eat'] },
  ],
}

/** The dark nose piece on the cut-off snout tip, nostrils and all (vertex-coloured, see fox.ts). */
function NoseCap({ nose }: { nose: Nose }) {
  return (
    <mesh geometry={nose.geometry}>
      <meshStandardMaterial vertexColors roughness={0.85} />
    </mesh>
  )
}

/** Where the strip shells stay off: the eyes, the nose and along the mouth. */
function foxKeepOff(fox: FoxData, cfg: FoxViewConfig): NonNullable<StripOptions['keepOff']> {
  const mouth = fox.mouth.line.map((p) => ({ p, r: 0.055 }))
  return [...fox.eyes.map((e) => ({ p: e.p, r: 0.085 * cfg.eye.scale })), { p: fox.nose.p, r: 0.06 }, ...mouth]
}

/**
 * The fox model alone (no canvas), so other stages can pose it next to their own models. `outline` adds
 * silhouette-only paper flaps (../paper/flaps.ts outline mode), to match another model's paper next to it.
 * `paper` picks the paper look; `flaps` overrides whether the old flaps / fringe strips show. `anim` animates it (read
 * only: whoever owns the controls advances their clock; a clip or keys that aren't the fox's fall back to its
 * defaults: `clip`, else the view's own); without it the fox holds that clip's still pose.
 */
export type FoxMesh = 'simple' | 'full'

export function Fox({
  view,
  cfg,
  outline,
  paper = 'tiles',
  flaps,
  anim,
  clip,
  mesh = 'simple',
}: {
  view: View
  cfg: FoxViewConfig
  outline?: OutlineFlapSettings
  paper?: PaperMode
  flaps?: boolean
  anim?: AnimControls
  clip?: FoxClip
  /** the thinned body (default) or the mesher's whole grid */
  mesh?: FoxMesh
}) {
  // built once on the dev server and downloaded (see ../paper/bake.ts)
  const fox = useBaked('fox', view, cfg.strips, cfg.eye.scale, cfg.eye.mound, mesh === 'full' ? null : MESH_SIMPLIFY)
  const showFlaps = flaps ?? (paper !== 'strips' || cfg.stripLook.flaps)
  return fox ? (
    <FoxModel view={view} cfg={cfg} outline={showFlaps ? outline : undefined} fox={fox} paper={paper} showStrips={showFlaps} anim={anim} clip={clip ?? DEFAULT_CLIP[view]} />
  ) : null
}

/** Copies of an instanced mesh, one per bone, holding the instances that ride on it. */
function splitByBone(mesh: THREE.InstancedMesh, bones: Uint8Array) {
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  return BONES.map((_, b) => {
    const ids = [...Array(mesh.count).keys()].filter((i) => bones[i] === b)
    const out = new THREE.InstancedMesh(mesh.geometry, mesh.material, Math.max(1, ids.length))
    ids.forEach((i, k) => {
      mesh.getMatrixAt(i, m)
      out.setMatrixAt(k, m)
      if (mesh.instanceColor) {
        mesh.getColorAt(i, c)
        out.setColorAt(k, c)
      }
    })
    out.count = ids.length
    out.frustumCulled = false
    return out
  })
}

function FoxModel({
  cfg,
  outline,
  fox,
  paper,
  showStrips,
  view,
  anim,
  clip,
}: {
  view: View
  cfg: FoxViewConfig
  outline?: OutlineFlapSettings
  fox: FoxData
  paper: PaperMode
  showStrips: boolean
  anim?: AnimControls
  clip: FoxClip
}) {
  const skin = useMemo(() => {
    if (paper === 'strips') {
      const p = stripPaper(fox.tiles, cfg.stripLook, FOX_PAPER, { keepOff: foxKeepOff(fox, cfg) })
      return { material: p.base as THREE.Material, shells: p.shells, dispose: p.dispose }
    }
    // the mouth is inked per fragment over the tiles (smooth edge, plain colour inside the groove)
    const { material, texture } = tileMaterial(fox.tiles, cfg.look, FOX_PAPER, { ink: fox.mouth.ink, bias: true })
    // both sides: where the mouth's groove pinches to less than a mesh cell under the lips, the mesher can leave a few
    // inward-facing slivers, which would otherwise show the dark mouth through the closed line
    material.side = THREE.DoubleSide
    return {
      material: material as THREE.Material,
      shells: [] as THREE.Material[],
      dispose: () => {
        material.dispose()
        texture.dispose()
      },
    }
  }, [fox, cfg, paper])
  // the lower jaw: the same paper, its inside inked as the tongue
  const jawSkin = useMemo(() => {
    const { material, texture } = tileMaterial(fox.tiles, cfg.look, FOX_PAPER, { ink: fox.mouth.jawInk, bias: true })
    material.side = THREE.DoubleSide
    return { material, dispose: () => (material.dispose(), texture.dispose()) }
  }, [fox, cfg, paper])
  useEffect(() => () => jawSkin.dispose(), [jawSkin])
  useEffect(() => () => skin.dispose(), [skin])
  useEffect(
    () => () => {
      fox.body.dispose()
      fox.jaw.dispose()
      fox.cheeks.dispose()
      fox.nose.geometry.dispose()
      fox.strips?.geometry.dispose()
    },
    [fox],
  )
  const fringeLists = useMemo(() => {
    if (!outline) return null
    const keepOff = [...fox.eyes.map((e) => ({ p: e.p, r: 0.1 * cfg.eye.scale })), { p: fox.nose.p, r: 0.08 }]
    const flaps = outlineFlaps(
      fox.body,
      outline,
      (p) => (keepOff.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r) ? null : PALETTE[regionAt(fox.tiles, p)]),
      () => [-0.55, -1, 0],
    )
    // grouped by the bone each rides on
    const byBone: Flap[][] = BONES.map(() => [])
    for (const f of flaps) byBone[boneAt(fox.boneGrid, f.p)]!.push(f)
    return byBone
  }, [fox, cfg, outline])
  const strips = useMemo(() => (showStrips && fox.strips && fox.stripBones ? splitByBone(fox.strips, fox.stripBones) : null), [fox, showStrips])

  // the skeleton: bones at their pivots; the body (and its shells) skinned to it; everything else riding on a bone
  // sits in rest-pose coordinates under an offset group on it
  const cheekMaterial = useMemo(mouthInsideMaterial, [])
  useEffect(() => () => cheekMaterial.dispose(), [cheekMaterial])
  const rig = useMemo(() => {
    const bones = fox.bones.map(() => new THREE.Bone())
    fox.bones.forEach((b, i) => {
      const parent = fox.bones[b.parent]
      const at: V3 = parent ? [b.pivot[0] - parent.pivot[0], b.pivot[1] - parent.pivot[1], b.pivot[2] - parent.pivot[2]] : b.pivot
      bones[i]!.position.set(...at)
      if (parent) bones[b.parent]!.add(bones[i]!)
    })
    const body = new THREE.SkinnedMesh(fox.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(fox.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = fox.bones[i]!.pivot
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // the lower jaw rides its bone (rest-pose coordinates under the bone's offset group); the corners' cheeks stretch
    // between the head and the jaw
    const jaw = new THREE.Mesh(fox.jaw, jawSkin.material)
    jaw.frustumCulled = false
    attach[BONES.indexOf('jaw')]!.add(jaw)
    const cheeks = new THREE.SkinnedMesh(fox.cheeks, cheekMaterial)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, cheeks, ...shells)
    return { group, bones, attach, rest: bones.map((b) => b.position.clone()) }
  }, [fox, skin, jawSkin, cheekMaterial])

  // every bone's flaps in one mesh, each riding its bone
  const fringe = useMemo(
    () => (fringeLists && outline ? riggedFlaps(fringeLists.map((flaps, i) => ({ flaps, look: outline.look, parent: rig.attach[i]! }))) : null),
    [fringeLists, outline, rig],
  )
  useEffect(
    () => () => {
      for (const m of fringe ?? []) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    },
    [fringe],
  )

  const head = BONES.indexOf('head')
  useFrame(() => {
    const v = anim?.values ?? {}
    const amount = Object.fromEntries(Object.entries(FOX_AMOUNT).map(([k, d]) => [k, v[k] ?? d])) as typeof FOX_AMOUNT
    const playing = anim && isFoxClip(anim.clip) ? anim.clip : clip
    const pose = foxPose(playing, anim?.time ?? 0, amount, !anim)
    // the view's head turn toward its camera
    pose.rot.head![1] += VIEW_HEAD_YAW[view]
    rig.bones.forEach((bone, i) => {
      const r = pose.rot[BONES[i]!] ?? [0, 0, 0]
      bone.rotation.set(r[0], r[1], r[2], 'YZX')
      // breathing and squash scale the body; its children keep their own size
      const parent = fox.bones[i]!.parent
      const k = pose.scale
      if (i === 0) bone.scale.set(k[0], k[1], k[2])
      else if (parent === 0) bone.scale.set(1 / k[0], 1 / k[1], 1 / k[2])
    })
    rig.bones[0]!.position.copy(rig.rest[0]!).add(new THREE.Vector3(...pose.offset))
  })

  const cam = useMemo(() => new THREE.Vector3(...cfg.cam), [cfg])
  return (
    <group>
      <primitive object={rig.group} />
      {fringe?.map((m, i) => <primitive key={i} object={m} />)}
      {/* keyed by the rig: a portal keeps its first container. The strips go in by portal too, and the flaps as their own primitives (not added
          inside the memo), so a memo run twice (React's strict mode) can't steal them from the rig that's shown */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          <>
            {fox.eyes.map((e, i) => (
              <Eye key={i} e={e} cam={cam} style={cfg.eye} />
            ))}
            <NoseCap nose={fox.nose} />
          </>,
          rig.attach[head]!,
        )}
        {rig.attach.map((g, i) => (
          <Fragment key={i}>
            {createPortal(
              <>
                {strips?.[i] && <primitive object={strips[i]} />}
              </>,
              g,
            )}
          </Fragment>
        ))}
      </Fragment>
    </group>
  )
}

/** The mouth's corner cheeks: matte, dark, both sides. */
function mouthInsideMaterial() {
  const [r, g, b] = MOUTH_INSIDE_RGB
  return new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace), roughness: 1, side: THREE.DoubleSide })
}

/** Advances the panel's clock (the fox only reads it). */
function Clock({ anim }: { anim: AnimControls }) {
  useFrame((_, dt) => void advance(anim, dt))
  return null
}

/** A view's config with the paper mode's look and the URL's knob overrides applied (to both looks). */
export function withPaper(cfg: FoxViewConfig, paper: PaperMode, knobs: string | undefined): FoxViewConfig {
  const look = paper === 'relief' ? { ...cfg.look, ...RELIEF } : cfg.look
  return { ...cfg, look: withKnobs(look, knobs), stripLook: withKnobs(cfg.stripLook, knobs) }
}

/**
 * `cam`: "x,y,z,tx,ty,tz", a camera position and target overriding the view's (for close-ups). `clip`: the animation
 * (default: the view's own). `freeze`: that animation's still pose, no panel (screenshots). `t`: start paused at this
 * animation time, no panel (filmstrips).
 */
export function PretztailStage({
  view,
  paper,
  flaps,
  knobs,
  cam,
  freeze = false,
  t,
  clip,
  mesh,
}: {
  view: View
  paper: PaperMode
  flaps?: boolean
  knobs?: string
  cam?: string
  freeze?: boolean
  t?: number
  clip?: FoxClip
  mesh?: FoxMesh
}) {
  const { controls: anim, panel } = useAnimControls(FOX_ANIM, { hidden: freeze || t !== undefined, clip: clip ?? DEFAULT_CLIP[view] })
  useMemo(() => {
    if (t === undefined) return
    anim.time = t
    anim.playing = false
  }, [anim, t])
  const cfg = useMemo(() => {
    const c = withPaper(FOX_VIEWS[view], paper, knobs)
    const v = cam?.split(',').map(Number)
    return v?.length === 6 && v.every(Number.isFinite) ? { ...c, cam: [v[0]!, v[1]!, v[2]!] as FoxViewConfig['cam'], target: [v[3]!, v[4]!, v[5]!] as FoxViewConfig['target'] } : c
  }, [view, paper, knobs, cam])
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* opaque: the paper shells' cut fragments keep alpha < 1, which would let the page show through */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <Fox view={view} cfg={cfg} paper={paper} flaps={flaps} anim={freeze ? undefined : anim} clip={clip} mesh={mesh} />
        {!freeze && <Clock anim={anim} />}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
