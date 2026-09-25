// PROTOTYPE — el carnero on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|butt|eat, ?freeze=1,
// ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` stands it next
// to the fox. Copied from ../burro/BurroStage.tsx.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps (and the crown tuft's cards, off for now) on or off (default: on, except
// with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, flapMesh } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { bakers } from '../paper/bakers'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  CARNERO_PAPER,
  type Carnero,
  FROZEN,
  GRASS,
  HEAD_BONE,
  HORN_FRAME,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  applyPose,
  buttPose,
  eatPose,
  idlePose,
  walkPose,
} from './carnero'
import s from './Carnero.module.css'

export type CarneroView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the carnero stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  carnero: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the hooves (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const EYE: EyeStyle = {
  scale: 1.1,
  mound: false,
  iris: 0.62,
  rim: 'pink',
  // looking ahead, the iris slid only a little toward it (a camera gaze rolls off after an orbit)
  gaze: 'forward',
  slide: 0.45,
  // one slim rim in a deep blue (the face's hue, darker), hugging the eyeball
  rimColors: ['#1d2f7a', '#f59cc8'],
  rimTube: 0.0055,
  rimRadius: 0.0595,
  innerTube: 0,
  irisColor: '#3a1c10',
}

/** The burro's sparse outline flaps (see FLAP_KEEP in ./carnero.ts for how many are kept where). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the crown tuft's cards (see TUFT in ./carnero.ts): thin, curled strips */
const TUFT_LOOK: FlapLook = { width: 0.022, length: 0.042, curl: 0.85, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this (a little below zero: the eyes sit on the
 * head's sides, and from above they still show past the brow; at −0.12 the far eye's rim and glint poked out past the
 * head's outline in the three-quarter view, whose far eye sits at about −0.12) */
const EYE_HIDE = -0.04

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<CarneroView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [0.08, 0.72, 4.1], target: [0.06, 0.66, 0], fov: 30, carnero: AT_ORIGIN, fox: null, headYaw: -0.1 },
  threequarter: { bg: '#ffffff', cam: [2.7, 1.65, -2.8], target: [0.1, 0.64, 0], fov: 30, carnero: AT_ORIGIN, fox: null, headYaw: -0.1 },
  front: { bg: '#ffffff', cam: [4.1, 1.0, 0], target: [0, 0.7, 0], fov: 30, carnero: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // side by side at the same depth, both on the ground and seen from a little in front, so head heights and foot
    // levels compare directly
    cam: [0.2, 1.1, 6.2],
    target: [-0.75, 0.62, 0],
    fov: 34,
    carnero: { pos: [0.85, 0, 0], yaw: 0.25 },
    fox: [-1.3, 0, 0],
    headYaw: -0.2,
  },
}

/** the grass tuft's blade colours: the horns' green, a lighter one and a lime */
const GRASS_COLORS = ['#3cb44a', '#2e9a45', '#62c85a', '#9ad34a']

/**
 * A tuft of paper grass for the eat clip: thin tapered blades, each bent a little outward, in a clump centred on
 * GRASS.x (the muzzle crops its top). Plain paper colour, both faces, one draw call.
 */
function grassTuft() {
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const blades = 22
  for (let i = 0; i < blades; i++) {
    const th = (i / blades) * Math.PI * 2 + rand() * 0.5
    const r = 0.012 + rand() * 0.045
    const base = new THREE.Vector3(GRASS.x + Math.cos(th) * r, 0, Math.sin(th) * r * 1.3)
    // leaning outward from the clump's middle, taller in the middle
    const out = new THREE.Vector3(Math.cos(th), 0, Math.sin(th))
    const h = GRASS.h * (0.65 + 0.35 * (1 - r / 0.057)) * (0.85 + rand() * 0.2)
    const lean = 0.25 + rand() * 0.35
    const side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(0.011 + rand() * 0.004)
    const at = (k: number) => base.clone().add(out.clone().multiplyScalar(h * lean * k * k)).setY(h * k)
    const mid = at(0.55)
    const tip = at(1)
    const quad = [base.clone().sub(side), base.clone().add(side), mid.clone().add(side.clone().multiplyScalar(0.6)), mid.clone().sub(side.clone().multiplyScalar(0.6))]
    const tris = [quad[0]!, quad[1]!, quad[2]!, quad[0]!, quad[2]!, quad[3]!, quad[3]!, quad[2]!, tip]
    c.set(GRASS_COLORS[i % GRASS_COLORS.length]!).multiplyScalar(0.92 + rand() * 0.14)
    for (const v of tris) {
      pos.push(v.x, v.y, v.z)
      col.push(c.r, c.g, c.b)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, flatShading: true })
  return { mesh: new THREE.Mesh(geo, material), dispose: () => (geo.dispose(), material.dispose()) }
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
function carneroSkin(carnero: Carnero, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = carnero.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(carnero.tiles, strips, CARNERO_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(carnero.tiles, tiles, CARNERO_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true, frame: HORN_FRAME })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / buttPose / eatPose). */
const CARNERO_ANIM: AnimSpec = {
  pinata: 'carnero',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'butt', label: 'Head-butt' },
    { key: 'eat', label: 'Eat' },
  ],
  duration: 6.6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'butt', 'eat'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, butt: buttPose, eat: eatPose } as const

export type CarneroMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function CarneroBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: CarneroMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const carnero = useBaked('carnero', bakers.carnero, EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return carnero ? <CarneroModel {...props} carnero={carnero} /> : null
}

function CarneroModel({
  cfg,
  freeze,
  at,
  carnero,
  paper,
  flaps,
  wire,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  carnero: Carnero
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const rig = useMemo(() => {
    const skin = carneroSkin(carnero, paper, look, tileLook)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(carnero.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(carnero.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // ?wire=1: the triangles' edges, riding the same skeleton
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(carnero.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = BONE_PIVOT[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes: THREE.InstancedMesh[] = []
    if (flaps)
      bones.forEach((_, i) => {
        for (const [list, flook] of [
          [carnero.flaps[i]!, OUTLINE.look],
          [carnero.cards[i]!, TUFT_LOOK],
        ] as const) {
          if (!list.length) continue
          const m = flapMesh(list, flook)
          attach[i]!.add(m)
          flapMeshes.push(m)
        }
      })
    const group = new THREE.Group()
    group.add(body, ...shells)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [carnero, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => carnero.body.dispose(), [carnero])

  // the camera in the carnero's rest space (the eye's gaze is 'forward', but it still takes one)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.carnero.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.carnero.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head's curve; hide it so its iris can't poke out past the
  // outline as a lump. Checked every frame against the live camera, so orbiting and head turns never leave an eye
  // missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    carnero.eyes.forEach((e, i) => {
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

  const grass = useMemo(() => grassTuft(), [])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw)) : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // the grass only grows for the eat clip (not under the frozen standing pose)
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      // the shadow follows the body's surge and tightens a touch as it dips
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
      shadow.current.position.x = -0.02 + pose.surge
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.carnero.pos} rotation-y={cfg.carnero.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          carnero.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.6, 0.95]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function CarneroStage({
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  wire = false,
  knobs,
  clip,
  at,
}: {
  view: CarneroView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CarneroMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | butt | eat) */
  clip?: string
  /** with `freeze`: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(CARNERO_ANIM, { hidden: freeze, clip })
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
        <CarneroBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
