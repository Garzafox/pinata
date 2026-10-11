// PROTOTYPE — el alce (the bull moose, /prototype/alce) on a plain stage (?view=side|threequarter|front|back|withfox,
// ?clip=walk|idle|eat|bellow, ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// Three kept variants (?variant=CC|AC|BC, the user's picks: every shape in the alebrije colours), each baked on its
// own and also picked in the panel's Variant menu; one rig, clips and panel for all. Same paper, lights and eye as the venado and the jirafa so they
// read as one world; `withfox` stands it next to the fox. ?paper=relief (default: the tile mosaic with per-tile relief)
// | tiles (flat mosaic) | strips (../paper/stripPaper.ts); ?flaps=1|0 turns the mane flaps on or off (default: on,
// except with strips). ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full; ?wire=1 draws the triangles.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, flapMesh, riggedFlaps, seeded } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  type Alce,
  type AlceAmount,
  type AlceVariant,
  BONE_PARENT,
  BONES,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  alcePaper,
  applyPose,
  bellowPose,
  blinkAt,
  eatPose,
  idlePose,
  walkPose,
} from './alce'
import s from './Alce.module.css'

export type AlceView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the alce stands (world) and its heading (rad about y; 0 = nose toward +x) */
  alce: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera, and its nod (rad, + = the nose up) */
  headYaw: number
  nod?: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/**
 * Small dark eyes (a deep brown iris nearly filling them) with one slim dark rim lining the socket's lip, set under the
 * brow, looking ahead; an upper lid in the coat's colour, resting just over the iris's top (a calm, heavy look), that
 * comes down to blink.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.84,
  pupil: 0.58,
  lid: { color: lid, cover: 0.12, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#24160f', '#f4e6d0'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#24130b',
  slide: 0.35,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest just over the iris's top, and shut */
const LID_TURN = { open: 0.08, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only (the hump's mane and the bell's tassel, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const GREEN = '#e1efd9'

const VIEWS: Record<AlceView, ViewConfig> = {
  side: { bg: '#dcebf6', cam: [0.2, 1.55, 9.6], target: [0.2, 1.3, 0], fov: 30, alce: AT_ORIGIN, fox: null, headYaw: -0.15 },
  threequarter: { bg: GREEN, cam: [6.1, 3.3, -6.1], target: [0.2, 1.35, 0], fov: 30, alce: AT_ORIGIN, fox: null, headYaw: -0.15, nod: 0.03 },
  front: { bg: '#e6e2f4', cam: [14.5, 1.8, 0], target: [0, 1.4, 0], fov: 17.5, alce: AT_ORIGIN, fox: null, headYaw: 0 },
  back: { bg: '#f3e6d6', cam: [-7.2, 2.4, -1.8], target: [-0.1, 1.3, 0], fov: 30, alce: AT_ORIGIN, fox: null, headYaw: 0.16 },
  withfox: {
    bg: '#8ec9f0',
    // near eye level, so their heights compare honestly
    cam: [0.2, 2.0, -11.8],
    target: [-1.0, 1.25, -0.5],
    fov: 40,
    alce: { pos: [0.6, 0, -0.5], yaw: 0 },
    // beside the alce's hindquarters, at the same depth, both facing the same way
    fox: [-2.4, 0, -0.5],
    headYaw: -0.2,
  },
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

function alceSkin(alce: Alce, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = alce.eyes.map((e) => ({ p: e.p, r: 0.085 * alce.eyeScale }))
    const p = stripPaper(alce.tiles, strips, alcePaper(alce.colors), { keepOff, bare: alce.bare })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(alce.tiles, tiles, alcePaper(alce.colors), { bare: alce.bare, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / bellowPose). */
const ANIM: AnimSpec = {
  pinata: 'alce',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle (cud, antler swing)' },
    { key: 'eat', label: 'Eat (browse willow)' },
    { key: 'bellow', label: 'Bellow (rut call)' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'bell', label: 'Bell', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, bellow: bellowPose } as const

const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * The eat clip's willow twig (alce space): a brown switch reaching down from above and in front to the mouth, forking
 * into sprigs that carry long narrow paper leaves (bunched round the mouth's reach, none right at the lips). Shown only
 * while eating; it shivers as the alce tugs.
 */
function willowTwig(twig: Alce['twig']) {
  const b = new THREE.Vector3(...twig.at)
  const fwd = new THREE.Vector3(...twig.toward).setY(0).normalize()
  const up = new THREE.Vector3(0, 1, 0)
  const side = new THREE.Vector3(0, 0, 1)
  const main = new THREE.CatmullRomCurve3([
    b.clone().addScaledVector(fwd, 0.7).addScaledVector(up, 0.75),
    b.clone().addScaledVector(fwd, 0.4).addScaledVector(up, 0.35),
    b.clone().addScaledVector(fwd, 0.14).addScaledVector(up, 0.08),
    b.clone().addScaledVector(fwd, -0.03).addScaledVector(up, -0.03),
  ])
  const sprigs = [
    [0.6, 0.12, 1],
    [0.4, -0.1, -1],
    [0.22, 0.12, -1],
    [0.3, -0.05, 1],
  ].map(([t, lift, z]) => {
    const from = main.getPoint(1 - t!)
    const to = from.clone().addScaledVector(fwd, -0.12).addScaledVector(up, lift! - 0.12).addScaledVector(side, 0.13 * z!)
    return new THREE.LineCurve3(from, to)
  })
  const geos = [new THREE.TubeGeometry(main, 24, 0.014, 6), ...sprigs.map((c) => new THREE.TubeGeometry(c, 4, 0.008, 5))]
  const bark = new THREE.MeshStandardMaterial({ color: '#7d5a3a', roughness: 0.95 })
  const twigs = geos.map((g) => new THREE.Mesh(g, bark))
  const rand = seeded(73)
  const greens: Rgb[] = [
    [0x8c, 0xb8, 0x5a],
    [0x6e, 0xa4, 0x4c],
    [0xa8, 0xc8, 0x70],
  ]
  const leaves: Flap[] = []
  const ends = [main.getPoint(0.55), main.getPoint(0.7), ...sprigs.map((c) => c.getPoint(1)), ...sprigs.map((c) => c.getPoint(0.55))]
  ends.forEach((e, ei) => {
    for (let i = 0; i < 12; i++) {
      const d = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
      const p = e.clone().addScaledVector(d, 0.02 + rand() * 0.05)
      leaves.push({
        p: [p.x, p.y, p.z],
        n: [d.x, d.y, d.z],
        dir: [rand() - 0.5, -0.6 - rand() * 0.6, rand() - 0.5],
        lift: 0.5 + rand() * 0.4,
        color: greens[(i + ei) % greens.length]!,
        scale: 0.8 + rand() * 0.4,
      })
    }
  })
  // willow leaves: long and narrow
  const leafMesh = flapMesh(leaves, { width: 0.016, length: 0.07, curl: 0.25, silhouette: null })
  const group = new THREE.Group()
  group.add(...twigs, leafMesh)
  return {
    group,
    dispose: () => {
      for (const g of geos) g.dispose()
      bark.dispose()
      leafMesh.geometry.dispose()
      ;(leafMesh.material as THREE.Material).dispose()
    },
  }
}

export type AlceMesh = 'simple' | 'full'

/** The three kept variants (the user's picks: a shape, then the colours it wears): the panel's names. */
const ALCE_VARIANTS: { key: AlceVariant; label: string }[] = [
  { key: 'CC', label: 'Alce de fiesta (CC)' },
  { key: 'AC', label: 'Alce real, alebrije (AC)' },
  { key: 'BC', label: 'Alcecito, alebrije (BC)' },
]

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function AlceBody({ mesh, variant, ...props }: BodyProps & { mesh: AlceMesh; variant: AlceVariant }) {
  const alce = useBaked('alce', variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return alce ? <AlceModel {...props} alce={alce} /> : null
}

function AlceModel({ cfg, freeze, at, alce, paper, flaps, wire, look, tileLook, anim }: BodyProps & { alce: Alce }) {
  const eye = useMemo(() => eyeStyle(alce.eyeScale, hex(alce.colors[0]!)), [alce])
  const rig = useMemo(() => {
    const skin = alceSkin(alce, paper, look, tileLook)
    const pivots = alce.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(alce.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(alce.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(alce.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: alce.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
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
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [alce, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => alce.body.dispose(), [alce])

  // the camera in the alce's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.alce.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.alce.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head's curve: hidden, every frame, against the live camera
  // (its lid with it, on the eye's own test).
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    alce.eyes.forEach((e, i) => {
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

  // the eat clip's willow twig, where the browsing mouth reaches
  const twig = useMemo(() => willowTwig(alce.twig), [alce])
  useEffect(() => () => twig.dispose(), [twig])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: AlceAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, bell: v.bell ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw, nod: cfg.nod ?? 0 } : CLIPS[clip](at, cfg.headYaw)) : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, alce)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    const eating = clip === 'eat' && !(freeze && at === undefined)
    twig.group.visible = eating
    if (eating) {
      const tug = Math.max(0, Math.sin(time * 9)) * pose.jaw
      twig.group.rotation.set(0.05 * tug * Math.sin(time * 40), 0, 0.02 * tug)
    }
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.alce.pos} rotation-y={cfg.alce.yaw}>
      <primitive object={rig.group} />
      <primitive object={twig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          alce.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.0, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.9, 1.25]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** A soft round shadow on the ground under the fox. */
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
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function AlceStage({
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
  panel: showPanel = true,
}: {
  view: AlceView
  /** the kept variant: a shape (A the real bull · B the toy · C the fiesta bull), then its colours (C, alebrije) */
  variant: AlceVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: AlceVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: AlceMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | bellow) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the animation panel (off for walk strips) */
  panel?: boolean
}) {
  const cfg = VIEWS[view]
  const variants = useMemo<AnimVariants>(() => ({ options: ALCE_VARIANTS, value: variant, onChange: (k) => onVariant(k as AlceVariant) }), [variant, onVariant])
  const { controls: anim, panel } = useAnimControls(ANIM, { hidden: freeze || !showPanel, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <AlceBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <FoxShadow />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
