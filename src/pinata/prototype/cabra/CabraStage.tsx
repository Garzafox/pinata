// PROTOTYPE — la cabra (/prototype/cabra) on a plain stage (?view=side|threequarter|front|back|withfox,
// ?clip=walk|idle|eat|hop, ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// One builder, rig, clips and panel for every shape (?variant=A|B|C) and colouring (?palette=A|B|C, default the
// shape's): all nine pairings are kept as permanent options, each baked separately; the panel's Shape and Colours
// menus switch them in place.
// Same paper, lights and eye as the fox, the venado and the burro so they read as one world; `withfox` stands it next
// to the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with
// strips). ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full; ?wire=1 draws the triangles.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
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
  BONES,
  type Cabra,
  type CabraAmount,
  type CabraPalette,
  type CabraVariant,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  applyPose,
  blinkAt,
  cabraColor,
  cabraPaper,
  eatPose,
  hopPose,
  idlePose,
  walkPose,
} from './cabra'
import s from './Cabra.module.css'

export type CabraView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the cabra stands (world) and its heading (rad about y; 0 = nose toward +x) */
  cabra: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera, and its nod (rad, + = the nose up) */
  headYaw: number
  nod?: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the hooves and the horns (the nostrils and mouth are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * The goat's eye: an amber iris with a horizontal bar pupil (stylised: a wide flat oval), one slim dark rim lining the
 * socket's lip, looking ahead; an upper lid in the face's colour, tucked up out of sight at rest, that comes down to
 * blink.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.86,
  pupil: 0.62,
  pupilAspect: 0.36,
  pupilLift: 0.012,
  lid: { color: lid, cover: 0.12, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2e1c14', '#f4e6d0'],
  rimTube: 0.0022,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#d8952a',
  slide: 0.3,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (the buck's a little lower, calmer under his brow), and shut */
const LID_TURN = { open: { A: -0.3, B: -0.45, C: 0.02 } as Record<CabraVariant, number>, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the beard's and the tail tuft's cards: thin paper strips, a little longer than a tile */
const CARD_LOOK: FlapLook = { width: 0.026, length: 0.058, curl: 0.18, silhouette: null }
/** the beard's strands (the cards on the jaw): narrower and longer than the tuft's, curling a little more, so the
 * tassel hangs as loose strands, not a brush */
const BEARD_LOOK: FlapLook = { width: 0.017, length: 0.07, curl: 0.32, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const GREEN = '#e1efd9'

const VIEWS: Record<CabraView, ViewConfig> = {
  side: { bg: '#dcebf6', cam: [0.28, 1.33, 6.25], target: [0.28, 1.23, 0], fov: 30, cabra: AT_ORIGIN, fox: null, headYaw: -0.15 },
  threequarter: { bg: GREEN, cam: [4.19, 2.49, -4.19], target: [0.25, 1.23, 0], fov: 30, cabra: AT_ORIGIN, fox: null, headYaw: -0.15, nod: 0.03 },
  front: { bg: '#e6e2f4', cam: [9.96, 1.54, 0], target: [0, 1.27, 0], fov: 17.5, cabra: AT_ORIGIN, fox: null, headYaw: 0 },
  back: { bg: '#f3e6d6', cam: [-6.36, 2.23, -1.7], target: [-0.14, 1.17, 0], fov: 30, cabra: AT_ORIGIN, fox: null, headYaw: 0.16 },
  withfox: {
    bg: '#8ec9f0',
    // near eye level, so their heights compare honestly
    cam: [0.32, 1.7, -9.75],
    target: [-0.9, 1.06, -0.5],
    fov: 40,
    cabra: { pos: [0.6, 0, -0.5], yaw: 0 },
    // beside the cabra's hindquarters, at the same depth, both facing the same way
    fox: [-2.05, 0, -0.5],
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

function cabraSkin(cabra: Cabra, palette: CabraPalette, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = cabra.eyes.map((e) => ({ p: e.p, r: 0.085 * cabra.eyeScale }))
    const p = stripPaper(cabra.tiles, strips, cabraPaper(palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(cabra.tiles, tiles, cabraPaper(palette), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / hopPose). */
const ANIM: AnimSpec = {
  pinata: 'cabra',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle (cud)' },
    { key: 'eat', label: 'Eat (browse)' },
    { key: 'hop', label: 'Goat hop' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, hop: hopPose } as const

/**
 * The eat clip's leafy twig (cabra space): a brown twig reaching in from the front and above to the mouth, forking
 * into sprigs whose ends carry bunches of paper leaf tiles round (not at) the mouth. Shown only while eating; it
 * shivers as the goat tugs at it.
 */
function leafyTwig(twig: Cabra['twig'], size: number) {
  const b = new THREE.Vector3(...twig.at)
  const fwd = new THREE.Vector3(...twig.toward)
  const up = new THREE.Vector3(0, 1, 0)
  const side = new THREE.Vector3(0, 0, 1)
  const main = new THREE.CatmullRomCurve3([
    b.clone().addScaledVector(fwd, 0.75 * size).addScaledVector(up, 0.42 * size),
    b.clone().addScaledVector(fwd, 0.38 * size).addScaledVector(up, 0.16 * size),
    b.clone().addScaledVector(fwd, 0.1 * size).addScaledVector(up, 0.03 * size),
    b.clone().addScaledVector(fwd, -0.03 * size),
  ])
  const sprigs = [
    [0.55, 0.14, 1],
    [0.4, -0.1, -1],
    [0.22, 0.12, -1],
    [0.3, 0.02, 1],
  ].map(([t, lift, z]) => {
    const from = main.getPoint(1 - t!)
    const to = from.clone().addScaledVector(fwd, -0.1 * size).addScaledVector(up, lift! * size).addScaledVector(side, 0.1 * z! * size)
    return new THREE.LineCurve3(from, to)
  })
  const geos = [new THREE.TubeGeometry(main, 24, 0.012, 6), ...sprigs.map((c) => new THREE.TubeGeometry(c, 4, 0.007, 5))]
  const bark = new THREE.MeshStandardMaterial({ color: '#7a5232', roughness: 0.95 })
  const twigs = geos.map((g) => new THREE.Mesh(g, bark))
  const rand = seeded(61)
  const greens: Rgb[] = [
    [0x5c, 0xae, 0x3c],
    [0x3e, 0x92, 0x38],
    [0x86, 0xc4, 0x4a],
  ]
  const leaves: Flap[] = []
  // (none right at the mouth: a bunch there hid the open lips)
  const ends = [main.getPoint(0.55), main.getPoint(0.75), ...sprigs.map((c) => c.getPoint(1)), ...sprigs.map((c) => c.getPoint(0.6))]
  ends.forEach((e, ei) => {
    for (let i = 0; i < 14; i++) {
      const d = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
      const p = e.clone().addScaledVector(d, 0.02 + rand() * 0.05)
      if (p.distanceTo(b) < 0.09 * size) continue
      leaves.push({
        p: [p.x, p.y, p.z],
        n: [d.x, d.y, d.z],
        dir: [rand() - 0.5, -0.4 - rand() * 0.6, rand() - 0.5],
        lift: 0.4 + rand() * 0.5,
        color: greens[(i + ei) % greens.length]!,
        scale: 0.9 + rand() * 0.4,
      })
    }
  })
  const leafMesh = flapMesh(leaves, { width: 0.03, length: 0.044, curl: 0.2, silhouette: null })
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

export type CabraMesh = 'simple' | 'full'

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

function CabraBody({ mesh, variant, palette, ...props }: BodyProps & { mesh: CabraMesh; variant: CabraVariant; palette: CabraPalette }) {
  const cabra = useBaked('cabra', variant, palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return cabra ? <CabraModel {...props} cabra={cabra} palette={palette} lidOpen={LID_TURN.open[variant]} /> : null
}

function CabraModel({
  cfg,
  freeze,
  at,
  cabra,
  palette,
  lidOpen,
  paper,
  flaps,
  wire,
  look,
  tileLook,
  anim,
}: BodyProps & { cabra: Cabra; palette: CabraPalette; lidOpen: number }) {
  // the lid in the face's colour (the alebrije's black head, else the coat)
  const eye = useMemo(() => eyeStyle(cabra.eyeScale, hex(cabraColor(palette, palette === 'C' ? 'dark' : 'coat'))), [cabra, palette])
  const rig = useMemo(() => {
    const skin = cabraSkin(cabra, palette, paper, look, tileLook)
    const pivots = cabra.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(cabra.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(cabra.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(cabra.body, wireMaterial)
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
    // every bone's flaps and cards in one mesh per look, each riding its bone
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [cabra.flaps[i]!, OUTLINE.look],
                [cabra.cards[i]!, i === JAW_BONE ? BEARD_LOOK : CARD_LOOK],
              ] as const
            ).map(([list, look]) => ({ flaps: list, look, parent: attach[i]! })),
          ),
        )
      : []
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
  }, [cabra, palette, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => cabra.body.dispose(), [cabra])

  // the camera in the cabra's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.cabra.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.cabra.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head's curve: hidden, every frame, against the live camera
  // (its lid with it, on the eye's own test).
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    cabra.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(e.n[0], e.n[1], e.n[2]).applyQuaternion(w.q)
      w.p.set(e.p[0], e.p[1], e.p[2]).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = lidOpen + (LID_TURN.shut - lidOpen) * shut
  }

  // the eat clip's leafy twig, held where the browsing mouth reaches
  const twig = useMemo(() => leafyTwig(cabra.twig, cabra.size), [cabra])
  useEffect(() => () => twig.dispose(), [twig])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: CabraAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw, nod: cfg.nod ?? 0 } : CLIPS[clip](at, cfg.headYaw)) : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, cabra)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    twig.group.visible = clip === 'eat' && !(freeze && at === undefined)
    if (twig.group.visible) {
      // the twig shivers as the jaw tugs at it
      const pull = Math.max(0, pose.jaw - 0.2)
      twig.group.rotation.set(0.03 * pull * Math.sin(time * 40), 0, 0.015 * pull)
    }
    if (shadow.current) {
      // the shadow shrinks and fades as the body leaves the ground
      const k = 1 + pose.bob * 2 - pose.lift * 0.6
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.cabra.pos} rotation-y={cfg.cabra.yaw}>
      <primitive object={rig.group} />
      <primitive object={twig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          cabra.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.05 * cabra.size, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.8 * cabra.size, 0.75 * cabra.size]} />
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

const SHAPES = [
  { key: 'A', label: 'A · Nubia (real)' },
  { key: 'B', label: 'B · Cabrito (toy kid)' },
  { key: 'C', label: 'C · De fiesta (criolla buck)' },
]
const COLOURINGS = [
  { key: 'A', label: 'A · Nubian tan' },
  { key: 'B', label: 'B · Pastel' },
  { key: 'C', label: 'C · Alebrije' },
]

export function CabraStage({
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
  panel: showPanel = true,
}: {
  view: CabraView
  /** the shape: A Nubia · B Cabrito · C De fiesta */
  variant: CabraVariant
  /** the colours (default the variant's) */
  palette: CabraPalette
  /** the panel's Shape / Colours menus: the page writes the pick to its route */
  onPick?: (pick: { variant?: CabraVariant; palette?: CabraPalette }) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CabraMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | hop) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the animation panel (off for walk strips) */
  panel?: boolean
}) {
  const cfg = VIEWS[view]
  const variants = onPick
    ? [
        { label: 'Shape', options: SHAPES, value: variant, onChange: (k: string) => onPick({ variant: k as CabraVariant }) },
        { label: 'Colours', options: COLOURINGS, value: palette, onChange: (k: string) => onPick({ palette: k as CabraPalette }) },
      ]
    : undefined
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
        <CabraBody
          cfg={cfg}
          variant={variant}
          palette={palette}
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
