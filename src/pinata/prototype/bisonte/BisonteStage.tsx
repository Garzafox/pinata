// PROTOTYPE — el bisonte (/prototype/bisonte) on a plain stage (?view=side|threequarter|front|back|withfox,
// ?clip=walk|idle|eat|wallow, ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// One builder, rig, clips and panel for both shapes (?variant=A|B) and all three colourings (?palette=A|B|C, default
// the shape's): six permanent pairings, each baked separately; the panel's Shape and Colours menus switch them in place.
// Same paper, lights and eye as the fox, the cabra and the burro so they read as one world; `withfox` stands it next
// to the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with
// strips). ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full; ?wire=1 draws the triangles.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, type Rgb, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { grassTuft } from '../paper/grass'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  type Bisonte,
  type BisonteAmount,
  type BisontePalette,
  type BisonteVariant,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  applyPose,
  bisonteColor,
  bisontePaper,
  blinkAt,
  eatPose,
  idlePose,
  walkPose,
  wallowPose,
} from './bisonte'
import s from './Bisonte.module.css'

export type BisonteView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the bison stands (world) and its heading (rad about y; 0 = nose toward +x) */
  bison: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera, and its nod (rad, + = the nose up) */
  headYaw: number
  nod?: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the nose pad (the nostrils and mouth are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * The bison's eye: small and dark (a deep brown iris almost filling it, a round dark pupil, a sliver of white at the
 * edge), one slim dark rim lining the socket's lip, looking ahead; an upper lid in the cape's colour, tucked up out of
 * sight at rest, that comes down to blink.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.9,
  pupil: 0.55,
  pupilAspect: 0.8,
  pupilLift: 0.01,
  lid: { color: lid, cover: 0.14, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#1c120e', '#efe2d0'],
  rimTube: 0.0022,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#4a2c1c',
  slide: 0.25,
  converge: 0.1,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (a heavy, calm lid on the real bison), and shut */
const LID_TURN = { open: { A: 0.0, B: -0.4 } as Record<BisonteVariant, number>, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.32,
  liftJitter: 0.08,
  spinJitter: 0.14,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.036, curl: 0.14, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the cape edge's and the tuft's cards: paper strips a little longer than a tile, curling up */
const CARD_LOOK: FlapLook = { width: 0.03, length: 0.06, curl: 0.22, silhouette: null }
/** the beard's strands: narrower and longer, curling more, so the beard hangs as loose strands, not a brush */
const BEARD_LOOK: FlapLook = { width: 0.02, length: 0.075, curl: 0.3, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const GREEN = '#e1efd9'

const VIEWS: Record<BisonteView, ViewConfig> = {
  side: { bg: '#dcebf6', cam: [0.12, 1.0, 6.3], target: [0.12, 0.82, 0], fov: 30, bison: AT_ORIGIN, fox: null, headYaw: -0.15 },
  threequarter: { bg: GREEN, cam: [4.2, 2.1, -4.2], target: [0.15, 0.8, 0], fov: 30, bison: AT_ORIGIN, fox: null, headYaw: -0.2, nod: 0.03 },
  front: { bg: '#e6e2f4', cam: [9.96, 1.2, 0], target: [0, 0.8, 0], fov: 17.5, bison: AT_ORIGIN, fox: null, headYaw: 0 },
  back: { bg: '#f3e6d6', cam: [-6.36, 2.0, -1.7], target: [-0.14, 0.8, 0], fov: 30, bison: AT_ORIGIN, fox: null, headYaw: 0.16 },
  withfox: {
    bg: '#8ec9f0',
    // near eye level, so their heights compare honestly
    cam: [0.0, 1.4, -9.75],
    target: [-0.8, 0.85, -0.5],
    fov: 40,
    bison: { pos: [0.75, 0, -0.5], yaw: 0 },
    // behind the bison's hindquarters, at the same depth, both facing the same way
    fox: [-1.9, 0, -0.5],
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

function bisonSkin(bison: Bisonte, palette: BisontePalette, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = bison.eyes.map((e) => ({ p: e.p, r: 0.085 * bison.eyeScale }))
    const p = stripPaper(bison.tiles, strips, bisontePaper(palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(bison.tiles, tiles, bisontePaper(palette), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / wallowPose). */
const ANIM: AnimSpec = {
  pinata: 'bisonte',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (graze)' },
    { key: 'wallow', label: 'Dust wallow' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: BisonteAmount, m: Pick<Bisonte, 'graze' | 'swing'>) => ReturnType<typeof walkPose>
const CLIPS: Record<'walk' | 'idle' | 'eat' | 'wallow', ClipFn> = {
  walk: walkPose,
  idle: (t, y, a) => idlePose(t, y, a),
  eat: eatPose,
  wallow: (t, y, a) => wallowPose(t, y, a),
}
const FULL: BisonteAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

export type BisonteMesh = 'simple' | 'full'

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

function BisonteBody({ mesh, variant, palette, ...props }: BodyProps & { mesh: BisonteMesh; variant: BisonteVariant; palette: BisontePalette }) {
  const bison = useBaked('bisonte', variant, palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return bison ? <BisonteModel {...props} bison={bison} palette={palette} lidOpen={LID_TURN.open[variant]} /> : null
}

function BisonteModel({
  cfg,
  freeze,
  at,
  bison,
  palette,
  lidOpen,
  paper,
  flaps,
  wire,
  look,
  tileLook,
  anim,
}: BodyProps & { bison: Bisonte; palette: BisontePalette; lidOpen: number }) {
  // the lid in the cape's colour
  const eye = useMemo(() => eyeStyle(bison.eyeScale, hex(bisonteColor(palette, 'cape'))), [bison, palette])
  const rig = useMemo(() => {
    const skin = bisonSkin(bison, palette, paper, look, tileLook)
    const pivots = bison.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(bison.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(bison.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(bison.body, wireMaterial)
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
    // every bone's flaps and cards in one mesh per look, each riding its bone (the beard's strands on the head and jaw)
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [bison.flaps[i]!, OUTLINE.look],
                [bison.cards[i]!, i === JAW_BONE || i === HEAD_BONE ? BEARD_LOOK : CARD_LOOK],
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
  }, [bison, palette, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => bison.body.dispose(), [bison])

  // the camera in the bison's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.bison.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.bison.yaw),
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
    bison.eyes.forEach((e, i) => {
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

  // the eat clip's tuft, where the grazing mouth reaches (built at the drawn size and scaled up with the bison)
  const grass = useMemo(() => {
    const g = grassTuft({ x: bison.grass.x / bison.size, h: bison.grass.h / bison.size })
    g.mesh.scale.setScalar(bison.size)
    return g
  }, [bison])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: BisonteAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw, nod: cfg.nod ?? 0 } : CLIPS[clip](at, cfg.headYaw, FULL, bison)) : CLIPS[clip](anim.time, cfg.headYaw, amount, bison)
    applyPose(rig.bones, pose, bison)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (grass.mesh.visible) {
      // the tuft shivers as the bison tears at it
      const pull = Math.max(0, pose.jaw - 0.2)
      grass.mesh.rotation.set(0.04 * pull * Math.sin(time * 40), 0, 0)
    }
    if (shadow.current) {
      // the shadow spreads as the body lies down
      const k = 1 + pose.bob * 2 + pose.lie * 0.12
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.bison.pos} rotation-y={cfg.bison.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          bison.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.1 * bison.size, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.0 * bison.size, 0.9 * bison.size]} />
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
  { key: 'A', label: 'A · Llanero (real bison)' },
  { key: 'B', label: 'B · Bisontito (toy)' },
]
const COLOURINGS = [
  { key: 'A', label: 'A · Chocolate & tan' },
  { key: 'B', label: 'B · Pastel cocoa' },
  { key: 'C', label: 'C · Alebrije' },
]

export function BisonteStage({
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
  view: BisonteView
  /** the shape: A Llanero · B Bisontito */
  variant: BisonteVariant
  /** the colours: A chocolate · B pastel · C alebrije (default the shape's) */
  palette: BisontePalette
  /** the panel's Shape / Colours menus: the page writes the pick to its route */
  onPick?: (pick: { variant?: BisonteVariant; palette?: BisontePalette }) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: BisonteMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | wallow) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the animation panel (off for walk strips) */
  panel?: boolean
}) {
  const cfg = VIEWS[view]
  const variants = onPick
    ? [
        { label: 'Shape', options: SHAPES, value: variant, onChange: (k: string) => onPick({ variant: k as BisonteVariant }) },
        { label: 'Colours', options: COLOURINGS, value: palette, onChange: (k: string) => onPick({ palette: k as BisontePalette }) },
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
        <BisonteBody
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
