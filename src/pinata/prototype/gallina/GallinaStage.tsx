// PROTOTYPE — la gallina on a plain stage (?view=side|threequarter|front|withfox|low, ?clip=walk|idle|eat|flap|scratch,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel. ?variant=CA|CB — the two kept
// variants (one shape in two sets of colours, each baked on its own; also picked in the panel, which swaps the model in
// place), each on its own background.
// Same paper, lights and eye as the gallo and the fox so they read as one world; `withfox` stands her next to the fox.
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=…; ?mesh=simple (default) | full.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BEAK_TIP,
  BODY_BONE,
  BONE_PIVOTS,
  BONE_PARENT,
  BONES,
  FROZEN,
  type Gallina,
  type GallinaAmount,
  type GallinaPose,
  type GallinaVariant,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PALETTES,
  REGIONS,
  WING_ARM,
  WING_FOLD_Q,
  type WingRig,
  applyPose,
  blinkAt,
  eatPose,
  flapPose,
  gallinaInk,
  gallinaPaper,
  idlePose,
  scratchPose,
  walkPose,
  wingRig,
} from './gallina'
import s from './Gallina.module.css'

export type GallinaView = 'side' | 'threequarter' | 'front' | 'withfox' | 'low'

interface ViewConfig {
  bg: string | null
  cam: V3
  target: V3
  fov: number
  /** where the gallina stands (world) and her heading (rad about y; 0 = beak toward +x) */
  hen: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size on the hen's head */
const EYE_SCALE = 0.44

/** The two kept variants (the user's picks): the panel's names. */
export const GALLINA_VARIANTS: { key: GallinaVariant; label: string }[] = [
  { key: 'CA', label: 'Criolla (CA)' },
  { key: 'CB', label: 'Juguete (CB)' },
]

/**
 * The gallo's eye (a slim dark-red rim hugging the eyeball, an orange-amber iris), smaller on the hen's smaller head,
 * with an upper lid in the face's red tucked up out of sight at rest that comes down to blink. Merged, half the
 * segments, front halves only.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.68,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#7a1420', '#f59cc8'],
  rimTube: 0.0036,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: '#ec8a1c',
  pupil: 0.44,
  pupilLift: 0.012,
  lid: { color: lid, cover: 0.12, depth: 1 },
  slide: 0.6,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, sparse (see FLAP_KEEP in ./gallina.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes sit on the head's sides, so the
 * far one still peeks past the beak a little way round from head-on) */
const EYE_HIDE = -0.22

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** the views (bg null: the variant's background) */
const VIEWS: Record<GallinaView, ViewConfig> = {
  side: { bg: null, cam: [-0.04, 0.52, 3.7], target: [-0.04, 0.44, 0], fov: 30, hen: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: null, cam: [2.3, 1.35, -2.55], target: [-0.03, 0.44, 0], fov: 30, hen: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: null, cam: [3.6, 0.85, 0], target: [0, 0.48, 0], fov: 30, hen: AT_ORIGIN, fox: null, headYaw: 0 },
  low: { bg: null, cam: [2.0, 0.28, 2.0], target: [0.18, 0.28, 0], fov: 30, hen: AT_ORIGIN, fox: null, headYaw: 0 },
  // the gallo's withfox framing, so the two read at the same scale
  withfox: {
    bg: '#8ec9f0',
    cam: [2.1, 2.1, -4.5],
    target: [-0.62, 0.66, -0.95],
    fov: 39,
    hen: { pos: [0.35, 0, -0.55], yaw: 0 },
    fox: [-1.35, 0, -1.3],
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

/** A scatter of paper grain round (x, z) on the ground: corn kernels and seeds, small flattened rounded lumps in
 * yellows and creams, one draw call. */
function grainScatter(x: number, z: number) {
  const colors = ['#f2c230', '#e9a51c', '#f6dc8a', '#d98a1a', '#f3e6c0']
  let seed = 11
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const parts: THREE.BufferGeometry[] = []
  const c = new THREE.Color()
  for (let i = 0; i < 26; i++) {
    const g = new THREE.SphereGeometry(1, 7, 5)
    const r = 0.011 + rand() * 0.006
    g.scale(r * (1.2 + rand() * 0.4), r * 0.6, r)
    g.rotateY(rand() * Math.PI)
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * 0.13
    g.translate(x + Math.cos(a) * d * 1.1, r * 0.5, z + Math.sin(a) * d)
    c.set(colors[i % colors.length]!)
    const col = new Float32Array(g.attributes.position!.count * 3)
    for (let v = 0; v < col.length; v += 3) col.set([c.r, c.g, c.b], v)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.deleteAttribute('uv')
    parts.push(g)
  }
  const geo = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }))
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
  }
}

function gallinaSkin(hen: Gallina, variant: GallinaVariant, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = gallinaPaper(variant)
  const wings = tileMaterial(hen.wings.tiles, tiles, colors)
  if (paper === 'strips') {
    const keepOff = hen.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(hen.tiles, strips, colors, { keepOff, bare: BARE })
    return {
      material: p.base as THREE.Material,
      shells: p.shells as THREE.Material[],
      wings: wings.material as THREE.Material,
      dispose: () => {
        p.dispose()
        wings.material.dispose()
        wings.texture.dispose()
      },
    }
  }
  const { material, texture } = tileMaterial(hen.tiles, tiles, colors, { bare: BARE, ink: gallinaInk(variant), bias: true, shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    wings: wings.material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
      wings.material.dispose()
      wings.texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion. */
const GALLINA_ANIM: AnimSpec = {
  pinata: 'gallina',
  clips: [
    { key: 'walk', label: 'Walk (head-bob)' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Peck grain (eat)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'scratch', label: 'Scratch the ground' },
  ],
  duration: 6.4,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'scratch'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: GallinaAmount | undefined) => GallinaPose
const CLIPS: Record<string, ClipFn> = {
  walk: walkPose,
  idle: (t, y, a) => idlePose(t, y, a),
  eat: eatPose,
  flap: (t, y, a) => flapPose(t, y, a),
  scratch: scratchPose,
}

export type GallinaMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: GallinaVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function GallinaBody({ mesh, ...props }: BodyProps & { mesh: GallinaMesh }) {
  const hen = useBaked('gallina', props.variant, EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<Gallina | null>(null)
  if (hen) last.current = hen
  const shown = hen ?? last.current
  return shown ? <GallinaModel {...props} hen={shown} /> : null
}

function GallinaModel({ cfg, variant, freeze, at, hen, paper, flaps, look, tileLook, anim }: BodyProps & { hen: Gallina }) {
  const eyeScale = EYE_SCALE
  const pivots = BONE_PIVOTS
  const EYE = useMemo(() => {
    const [r, g, b] = PALETTES[variant].colors.red
    return eyeStyle(eyeScale, `rgb(${Math.round(r * 0.9)},${Math.round(g * 0.9)},${Math.round(b * 0.9)})`)
  }, [eyeScale, variant])
  const rig = useMemo(() => {
    const skin = gallinaSkin(hen, variant, paper, look, tileLook, eyeScale)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(hen.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(hen.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: hen.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the wings: each an arm hinged on the body (its folded rest pose undone, so it turns in its own open frame) and a
    // hand hinged on the arm's wrist (see wingRig)
    const f = hen.wings.fold
    const unfold = WING_FOLD_Q.clone().invert()
    const wings = ([0, 1] as const).map((side) => {
      const m = side ? -1 : 1
      const arm = new THREE.Group()
      const undo = new THREE.Group()
      undo.quaternion.set(unfold.x * m, unfold.y * m, unfold.z, unfold.w)
      const armMesh = new THREE.Mesh(hen.wings.pieces[side * 2], skin.wings)
      armMesh.position.set(-f[0], -f[1], -f[2] * m)
      undo.add(armMesh)
      const hand = new THREE.Group()
      const handMesh = new THREE.Mesh(hen.wings.pieces[side * 2 + 1], skin.wings)
      handMesh.position.set(0, 0, -WING_ARM * m)
      hand.add(handMesh)
      arm.add(undo, hand)
      attach[BODY_BONE]!.add(arm)
      const w: WingRig = { armPos: new THREE.Vector3(), armQ: new THREE.Quaternion(), handPos: new THREE.Vector3(), handQ: new THREE.Quaternion() }
      return { side, arm, hand, at: w }
    })
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // where the beak meets the ground at the bottom of a peck (the peck's pose put on the rig once): the grain goes there
    applyPose(bones, eatPose(0.74, 0, undefined))
    group.updateMatrixWorld(true)
    const tip = new THREE.Vector3(...BEAK_TIP).applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    const grain = grainScatter(tip.x + 0.01, 0)
    const dispose = () => {
      skin.dispose()
      grain.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, grain: grain.mesh, dispose }
  }, [hen, paper, flaps, look, tileLook, pivots, variant, eyeScale])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => hen.body.dispose(), [hen])

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.hen.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.hen.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it (and its lid with it), every frame against the
  // live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    hen.eyes.forEach((e, i) => {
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
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const shadow = useRef<THREE.Mesh>(null)
  const shadowRoot = useRef<THREE.Group>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: GallinaAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const pose: GallinaPose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(at, cfg.headYaw, undefined)) : fn(anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose)
    for (const w of rig.wings) {
      wingRig(pose, w.side, hen.wings, w.at)
      w.arm.position.copy(w.at.armPos)
      w.arm.quaternion.copy(w.at.armQ)
      w.hand.position.copy(w.at.handPos)
      w.hand.quaternion.copy(w.at.handQ)
    }
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the grain, only while she pecks or scratches (not under the frozen standing pose)
    rig.grain.visible = (clip === 'eat' || clip === 'scratch') && !(freeze && at === undefined)
    if (shadow.current) {
      const k = 1 - pose.bob * 2 - pose.hop
      shadow.current.scale.set(k, k, k)
    }
    if (shadowRoot.current) shadowRoot.current.position.x = pose.lunge
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.hen.pos} rotation-y={cfg.hen.yaw}>
      <primitive object={rig.group} />
      <primitive object={rig.grain} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, a new variant) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          hen.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <group ref={shadowRoot}>
        <mesh ref={shadow} position={[-0.06, 0.003, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.4, 0.8]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
        </mesh>
      </group>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function GallinaStage({
  view,
  variant,
  onVariant,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
}: {
  view: GallinaView
  variant: GallinaVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: GallinaVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: GallinaMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | scratch) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = VIEWS[view]
  const bg = cfg.bg ?? PALETTES[variant].bg
  const variants = useMemo<AnimVariants>(
    () => ({ options: GALLINA_VARIANTS, value: variant, onChange: (k) => onVariant(k as GallinaVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(GALLINA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <GallinaBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
