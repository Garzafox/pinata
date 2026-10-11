// PROTOTYPE — la morsa on a plain stage (?view=side|threequarter|front|withfox, ?variant=CA|CB|CC the kept variants
// (the tall bull in each of three colour schemes), also picked in the animation panel, each baked on its own;
// ?clip=walk|idle|eat|bellow, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera; ";" separates too, for the shoot script), with the animation panel.
// Same paper, lights and eye as the hipopótamo and the other animals so they read as one world; `withfox` stands it
// next to the fox. Each view is framed for the shape (MORSA_FRAME).
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
// The eat clip's clam is a small paper shell in the sand where the moustache roots, slurped into the mouth.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame, useThree } from '@react-three/fiber'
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
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  type Morsa,
  type MorsaAmount,
  type MorsaPose,
  type MorsaVariant,
  REGIONS,
  applyPose,
  bellowPose,
  blinkAt,
  clamAt,
  eatPose,
  idlePose,
  morsaColors,
  MORSA_FRAME,
  morsaInk,
  morsaLid,
  morsaPaper,
  MORSA_TAIL_X,
  walkPose,
} from './morsa'
import s from './Morsa.module.css'

export type MorsaView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the morsa stands (world) */
  at: V3
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the morsa's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the flippers' palms (the mouth and nostrils are ink: see morsaInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`

/**
 * Small, cool eyes seated flush in the brows high on the head: a dark reddish-brown iris filling most of the eyeball,
 * one slim rim a shade darker than the skin (a rosy, faintly bloodshot rim), looking level and ahead, under a heavy,
 * slightly sleepy lid in the skin's colour (its edge level) that comes down to blink. Half the segments, merged.
 */
const eyeStyle = (scale: number, skin: string, rim: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.86,
  pupil: 0.5,
  lid: { color: skin, cover: 0.22, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: [rim, '#5a3440'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#4a1e14',
  slide: 0.4,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest, and shut */
const LID_TURN = { open: 0, shut: 1.5 }

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept: see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 500,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (low: the eyes sit high on the head, so
 * the far one still shows over the crown from three-quarter views) */
const EYE_HIDE = -0.4

/** a pale cool sand the cinnamon, peach and cobalt papers all read against */
const SAND = '#e9e6dc'

/** The views, framed for the shape: its middle (x, y) and size (the side view's half-width). */
function viewFor(view: MorsaView): ViewConfig {
  const F = MORSA_FRAME
  const k = F.size
  const t: V3 = [F.x, F.y, 0]
  switch (view) {
    case 'side':
      return { bg: SAND, cam: [t[0], t[1] + 0.3 * k, 3.25 * k], target: t, fov: 30, at: [0, 0, 0], fox: null, headYaw: 0.1 }
    case 'threequarter':
      return { bg: SAND, cam: [t[0] + 2.25 * k, t[1] + 1.0 * k, -2.15 * k], target: [t[0] + 0.15 * k, t[1] * 0.95, 0], fov: 30, at: [0, 0, 0], fox: null, headYaw: -0.15 }
    case 'front':
      return { bg: SAND, cam: [t[0] + 3.7 * F.front, t[1] + 0.3 * F.front, 0], target: [t[0], t[1], 0], fov: 25, at: [0, 0, 0], fox: null, headYaw: 0 }
    case 'withfox': {
      // the fox behind the morsa's tail at the same depth, both facing the same way; near eye level
      const at: V3 = [0.9, 0, -0.5]
      const fox: V3 = [at[0] + MORSA_TAIL_X - 1.4, 0, -0.5]
      const mid = (fox[0] - 1.6 + at[0] + F.x + F.size) / 2
      const span = at[0] + F.x + F.size - (fox[0] - 1.6)
      const y = Math.max(0.6, F.y)
      return { bg: '#e6e2d6', cam: [mid, y + 0.5, -0.5 - 1.55 * span], target: [mid, y, -0.5], fov: 34, at, fox, headYaw: -0.12 }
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

/** The body paper: the tile mosaic (flat or with relief) with the mouth's ink and line, the creases' shade and the
 * eyes' plane bias, or the strip paper. */
function morsaSkin(e: Morsa, variant: MorsaVariant, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const P = morsaPaper(variant)
  if (paper === 'strips') {
    const keepOff = e.eyes.map((q) => ({ p: q.p, r: 0.085 * e.eyeScale }))
    const p = stripPaper(e.tiles, strips, P, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(e.tiles, tiles, P, { bare: BARE, ink: morsaInk(), line: true, bias: true, shade: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The paper clam: two ribbed shells, lying shut in the sand. */
function clamMesh() {
  const group = new THREE.Group()
  const shellGeo = new THREE.SphereGeometry(0.055, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  shellGeo.scale(1, 0.42, 0.85)
  const mats = [new THREE.MeshStandardMaterial({ color: '#efe2c8', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#d9b894', roughness: 1 })]
  const top = new THREE.Mesh(shellGeo, mats[0])
  const bottom = new THREE.Mesh(shellGeo, mats[1])
  bottom.rotation.x = Math.PI
  group.add(top, bottom)
  group.position.y = 0.02
  return {
    group,
    dispose: () => {
      shellGeo.dispose()
      for (const m of mats) m.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / bellowPose). */
const MORSA_ANIM: AnimSpec = {
  pinata: 'morsa',
  clips: [
    { key: 'walk', label: 'Galumph' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (clam)' },
    { key: 'bellow', label: 'Bellow' },
  ],
  duration: EAT,
  channels: [
    { key: 'flippers', label: 'Flippers', value: 1 },
    { key: 'body', label: 'Body', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'whiskers', label: 'Whiskers', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'bellow'] },
  ],
}

/** The kept variants (the user's picks: the tall bull, then the colours it wears): the panel's names. */
const MORSA_VARIANTS: { key: MorsaVariant; label: string }[] = [
  { key: 'CA', label: 'Canela (CA)' },
  { key: 'CB', label: 'Durazno y lila (CB)' },
  { key: 'CC', label: 'Fiesta cobalto (CC)' },
]

type Clip = (t: number, headYaw: number, a: MorsaAmount | undefined, e: Morsa) => MorsaPose
const CLIPS: Record<string, Clip> = {
  walk: (t, y, a, e) => walkPose(t, y, a, e.rig),
  idle: (t, y, a, e) => idlePose(t, y, a, e.rig),
  eat: (t, y, a, e) => eatPose(t, y, a, e.rig),
  bellow: (t, y, a, e) => bellowPose(t, y, a, e.rig),
}

export type MorsaMesh = 'simple' | 'full'

interface ModelProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  variant: MorsaVariant
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

/** the last value that wasn't null (a new pairing's model keeps the old one on show while it loads) */
function useKept<T>(v: T | null): T | null {
  const kept = useRef(v)
  if (v) kept.current = v
  return v ?? kept.current
}

function MorsaBody({ mesh, ...props }: ModelProps & { mesh: MorsaMesh }) {
  const baked = useBaked('morsa', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  const kept = useKept(baked ? { e: baked, variant: props.variant } : null)
  return kept ? <MorsaModel {...props} variant={kept.variant} e={kept.e} /> : null
}

function MorsaModel({ cfg, freeze, at, e, variant, paper, flaps, look, tileLook, anim }: ModelProps & { e: Morsa }) {
  const colors = morsaColors(variant)
  const eye = useMemo(() => eyeStyle(e.eyeScale, hex(morsaLid(variant)), hex(colors.body.map((c) => c * 0.55))), [e, variant, colors])
  const rig = useMemo(() => {
    const skin = morsaSkin(e, variant, paper, look, tileLook)
    const pv = e.rig.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(e.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const bound = (geo: THREE.BufferGeometry, m: THREE.Material) => {
      const sm = new THREE.SkinnedMesh(geo, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    }
    const shells = skin.shells.map((m) => bound(e.body, m))
    // the lower jaw (the same paper), the tusks and the bristles
    const jaw = bound(e.jaw, skin.material)
    const tuskMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 })
    const tusks = bound(e.tusks, tuskMaterial)
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: e.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, jaw, tusks, ...shells, ...flapMeshes)
    applyPose(bones, FROZEN, pv)
    const dispose = () => {
      skin.dispose()
      tuskMaterial.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, jawAttach: attach[JAW_BONE]!, dispose }
  }, [e, variant, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      e.body.dispose()
      e.jaw.dispose()
      e.tusks.dispose()
    },
    [e],
  )

  // the camera in the morsa's rest space, so the eyes can look at it
  const camLocal = useMemo(() => new THREE.Vector3(cfg.cam[0] - cfg.at[0], cfg.cam[1] - cfg.at[1], cfg.cam[2] - cfg.at[2]), [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it (and its lid with it), every frame against
  // the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const w = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    e.eyes.forEach((q, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...q.n).applyQuaternion(w.q)
      w.p.set(...q.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  // the eat clip's clam: lying in the sand where the moustache roots, then slurped into the mouth
  const clam = useMemo(() => clamMesh(), [])
  useEffect(() => () => clam.dispose(), [clam])
  const mouthV = useMemo(() => ({ m: new THREE.Vector3(), g: new THREE.Vector3(), inv: new THREE.Matrix4() }), [])

  const shadow = useRef<THREE.Mesh>(null)
  const outer = useRef<THREE.Group>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: MorsaAmount = { flippers: v.flippers ?? 1, body: v.body ?? 1, head: v.head ?? 1, jaw: v.jaw ?? 1, whiskers: v.whiskers ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the resting pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount, e)
    applyPose(rig.bones, pose, e.rig.pivots)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen resting pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the clam only shows for the eat clip, until it's in the mouth
    const eating = clip === 'eat' && !(freeze && at === undefined)
    const c = clamAt(time, freeze ? 1 : amount.rate)
    clam.group.visible = eating && c.show
    if (eating && outer.current) {
      // from the sand to the mouth's point (riding the jaw), in the morsa's own space
      mouthV.m.set(...e.mouth).applyMatrix4(rig.jawAttach.matrixWorld)
      mouthV.inv.copy(outer.current.matrixWorld).invert()
      mouthV.m.applyMatrix4(mouthV.inv)
      mouthV.g.set(e.rig.dig.clam[0], 0.02, e.rig.dig.clam[2])
      clam.group.position.lerpVectors(mouthV.g, mouthV.m, c.k * c.k)
      clam.group.scale.setScalar(1 - 0.55 * c.k)
      clam.group.rotation.set(0, 0.6, -1.2 * c.k)
    }
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const F = MORSA_FRAME

  return (
    <group ref={outer} position={cfg.at}>
      <primitive object={rig.group} />
      <primitive object={clam.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          e.eyes.map((q, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={q} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[F.x, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[F.size * 2.3, F.size * 1.0]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** A soft round shadow under the fox. */
function FoxShadow() {
  const tex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[-0.25, 0.003, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.9, 0.75]} />
      <meshBasicMaterial map={tex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
    </mesh>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, density: 700, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/** Moves the camera and its target to the view's when they change in the running canvas (the canvas itself stays,
 * so the model swaps in place). */
function Framing({ cam, target }: { cam: V3; target: V3 }) {
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  useEffect(() => {
    camera.position.set(...cam)
    camera.lookAt(...target)
    if (controls) {
      controls.target.set(...target)
      controls.update()
    }
  }, [cam, target, camera, controls])
  return null
}

export function MorsaStage({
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
  cam,
  target,
}: {
  view: MorsaView
  variant: MorsaVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: MorsaVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: MorsaMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | bellow) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the resting pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[,;]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = viewFor(view)
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: MORSA_VARIANTS, value: variant, onChange: (k) => onVariant(k as MorsaVariant) }),
    [variant, onVariant],
  )
  // frozen (screenshots): no panel, the resting pose
  const { controls: anim, panel } = useAnimControls(MORSA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const fat = cfg.fox ?? [0, 0, 0]
    const fcam: [number, number, number] = [cfg.cam[0] - fat[0], cfg.cam[1] - fat[1], cfg.cam[2] - fat[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: fcam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 80 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <MorsaBody cfg={cfg} freeze={freeze} at={at} variant={variant} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <FoxShadow />
          </group>
        )}
        <OrbitControls makeDefault target={cfg.target} enableDamping />
        <Framing cam={cfg.cam} target={cfg.target} />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
