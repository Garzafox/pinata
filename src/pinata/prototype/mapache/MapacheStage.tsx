// PROTOTYPE — el mapache on a plain stage (?view=side|threequarter|front|withfox, ?variant=CB|AB the kept variant (also
// picked in the panel), ?clip=walk|idle|eat|stand, ?freeze=1, ?at=<s>: with freeze,
// the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera; ";" separates too, for the shoot script), with
// the animation panel. Same paper, lights and eye as the fox and the oso so they read as one world; `withfox` stands
// it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
// The eat clip's fruit is a small paper prickly pear (a tuna), shown only for that clip, held between the palms (it
// rides the paw bones), washed, lifted to the mouth and bitten smaller.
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
  BITES,
  BONE_PARENT,
  BONES,
  EAT,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  LIFT,
  LOWER,
  MESH_SIMPLIFY,
  type Mapache,
  type MapacheAmount,
  type MapachePose,
  type MapacheVariant,
  PAW_BONE,
  REGIONS,
  TOOTH,
  type Tooth,
  applyPose,
  blinkAt,
  eatPose,
  idlePose,
  mapacheInk,
  mapacheColors,
  mapachePaper,
  standPose,
  walkPose,
} from './mapache'
import s from './Mapache.module.css'

export type MapacheView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the mapache stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward its left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * Small, dark, cool eyes inside the mask (a scavenger's, not a cartoon's): a near-black iris filling most of the
 * eyeball, one slim light rim so the eye reads against the black mask, a catchlight, looking ahead, an upper lid in the
 * mask's colour tucked up out of sight at rest that comes down to blink. Half the segments, front halves, merged.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.92,
  pupil: 0.55,
  lid: { color: lid, cover: 0.14, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#cfc8c0', '#8a8088'],
  rimTube: 0.0024,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#24160f',
  slide: 0.5,
  converge: 0.25,
  detail: 0.5,
  front: true,
})
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (few kept, see FLAP_KEEP; shape C's tail flecos). */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

const EYE_HIDE = -0.05

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const SAGE = '#e3ead8'

const VIEWS: Record<MapacheView, ViewConfig> = {
  side: { bg: SAGE, cam: [-0.24, 0.48, 3.25], target: [-0.24, 0.38, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0.1 },
  threequarter: { bg: SAGE, cam: [2.1, 1.08, -2.05], target: [-0.07, 0.33, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: SAGE, cam: [3.8, 0.57, 0], target: [0, 0.38, 0], fov: 21, at: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#e9e5d3',
    cam: [-0.5, 0.95, -5.4],
    target: [-0.6, 0.6, -0.4],
    fov: 38,
    at: { pos: [0.75, 0, -0.4], yaw: 0 },
    fox: [-1.75, 0, -0.4],
    headYaw: -0.15,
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

function mapacheSkin(m: Mapache, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const bare = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * m.eyeScale }))
    const p = stripPaper(m.tiles, strips, mapachePaper(), { keepOff, bare })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(m.tiles, tiles, mapachePaper(), { bare, ink: mapacheInk(), shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

// ── the paper fruit ─────────────────────────────────────────────────────────
/** A paper prickly pear (tuna) about a palm long: a faceted magenta body, a few cream spine tufts and a green stub, in
 * one flat-shaded mesh (vertex colours). Its origin is its middle. */
function tunaFruit() {
  const parts: THREE.BufferGeometry[] = []
  const paint = (g: THREE.BufferGeometry, col: string) => {
    const c = new THREE.Color(col)
    const n = g.attributes.position!.count
    const cols = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    g.deleteAttribute('uv')
    return g.index ? g.toNonIndexed() : g
  }
  const body = new THREE.IcosahedronGeometry(1, 1)
  body.scale(0.04, 0.052, 0.04)
  parts.push(paint(body, '#c2185b'))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const tuft = new THREE.TetrahedronGeometry(0.008)
    tuft.translate(Math.cos(a) * 0.039, i % 2 ? 0.016 : -0.013, Math.sin(a) * 0.039)
    parts.push(paint(tuft, '#f6e7c8'))
  }
  const stub = new THREE.CylinderGeometry(0.011, 0.016, 0.018, 5)
  stub.translate(0, 0.056, 0)
  parts.push(paint(stub, '#5a9a3a'))
  const geo = mergeGeometries(parts)
  geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true })
  const mesh = new THREE.Mesh(geo, mat)
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      mat.dispose()
    },
  }
}

/** The canines: small ivory cones, merged per bone (the head's and the jaw's), in rest-pose coordinates. */
function teethMeshes(teeth: Tooth[]) {
  const mat = new THREE.MeshStandardMaterial({ color: '#f4eedc', roughness: 0.5, flatShading: true })
  const up = new THREE.Vector3(0, 1, 0)
  const build = (list: Tooth[]) => {
    const geos = list.map((t) => {
      const g = new THREE.ConeGeometry(TOOTH.radius, TOOTH.length, 6)
      g.translate(0, TOOTH.length / 2, 0)
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(...t.dir)))
      g.translate(...t.p)
      g.deleteAttribute('uv')
      return g
    })
    return new THREE.Mesh(mergeGeometries(geos), mat)
  }
  const head = build(teeth.filter((t) => !t.jaw))
  const jaw = build(teeth.filter((t) => t.jaw))
  return {
    head,
    jaw,
    dispose: () => {
      head.geometry.dispose()
      jaw.geometry.dispose()
      mat.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / standPose). */
const MAPACHE_ANIM: AnimSpec = {
  pinata: 'mapache',
  clips: [
    { key: 'walk', label: 'Walk (waddle)' },
    { key: 'idle', label: 'Idle (sit, rub hands)' },
    { key: 'eat', label: 'Eat (wash a tuna)' },
    { key: 'stand', label: 'Stand up & peer' },
  ],
  duration: 8.4,
  channels: [
    { key: 'legs', label: 'Legs / hands', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob / waddle', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'stand'] },
  ],
}

/** The user's kept variants (round 1's shape × palette pairings), the panel's names for them. */
const MAPACHE_VARIANTS: { key: MapacheVariant; label: string }[] = [
  { key: 'CB', label: 'CB · Mapache de fiesta (pastel)' },
  { key: 'AB', label: 'AB · Mapache real (pastel)' },
]

const CLIPS: Record<string, (t: number, headYaw?: number, a?: MapacheAmount) => MapachePose> = { walk: walkPose, idle: idlePose, eat: eatPose, stand: standPose }

export type MapacheMesh = 'simple' | 'full'

interface ModelProps {
  cfg: ViewConfig
  food: boolean
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function MapacheBody({ mesh, variant, ...props }: ModelProps & { mesh: MapacheMesh; variant: MapacheVariant }) {
  const baked = useBaked('mapache', OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY, variant)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<Mapache | null>(null)
  if (baked) last.current = baked
  const m = baked ?? last.current
  return m ? <MapacheModel {...props} m={m} /> : null
}

function MapacheModel({ cfg, food, freeze, at, m, paper, flaps, wire, look, tileLook, anim }: ModelProps & { m: Mapache }) {
  const colors = mapacheColors()
  const eye = useMemo(() => eyeStyle(m.eyeScale, hex(colors.mask)), [m, colors])
  const rig = useMemo(() => {
    const skin = mapacheSkin(m, paper, look, tileLook)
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
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: m.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // the palms and the bite point, riding their bones (the fruit goes between the palms, toward the bite)
    const palms = m.palms.map((p, i) => {
      const o = new THREE.Object3D()
      o.position.set(...p)
      attach[PAW_BONE + i]!.add(o)
      return o
    })
    const bite = new THREE.Object3D()
    bite.position.set(...m.bite)
    attach[HEAD_BONE]!.add(bite)
    const teeth = teethMeshes(m.teeth)
    attach[HEAD_BONE]!.add(teeth.head)
    attach[JAW_BONE]!.add(teeth.jaw)
    const dispose = () => {
      skin.dispose()
      teeth.dispose()
      wireMaterial?.dispose()
      for (const fm of flapMeshes) {
        fm.geometry.dispose()
        ;(fm.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, palms, bite, dispose }
  }, [m, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => m.body.dispose(), [m])

  const camLocal = useMemo(() => {
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.at.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(mat.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(
    () => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }),
    [],
  )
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
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const fruit = useMemo(() => tunaFruit(), [])
  useEffect(() => () => fruit.dispose(), [fruit])
  useEffect(() => {
    rig.group.add(fruit.mesh)
    return () => void rig.group.remove(fruit.mesh)
  }, [rig, fruit])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: MapacheAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, m)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the fruit: between the palms, washed (spinning), carried toward the bite as it's lifted, bitten smaller
    const eating = food && clip === 'eat' && !(freeze && at === undefined)
    fruit.mesh.visible = eating
    if (eating) {
      const u = (time * (freeze ? 1 : amount.rate)) % EAT
      rig.palms[0]!.getWorldPosition(tmp.a)
      rig.palms[1]!.getWorldPosition(tmp.b)
      tmp.c.addVectors(tmp.a, tmp.b).multiplyScalar(0.5)
      rig.bite.getWorldPosition(tmp.p)
      const lifted = Math.min(1, Math.max(0, (u - LIFT[0]) / (LIFT[1] - LIFT[0]))) * (1 - Math.min(1, Math.max(0, (u - LOWER[0]) / (LOWER[1] - LOWER[0]))))
      // (held in front of the lower lip, the hands under it, so the opening jaw shows over it)
      tmp.p.y -= 0.03
      tmp.p.x += 0.016
      tmp.c.lerp(tmp.p, 0.75 * lifted)
      rig.group.worldToLocal(tmp.c)
      fruit.mesh.position.copy(tmp.c)
      fruit.mesh.rotation.set(0.4, u < LIFT[0] ? u * 5 : 0, 0.3)
      const bitten = BITES.filter((b) => u > b + 0.05).length
      fruit.mesh.scale.setScalar(1 - 0.18 * bitten)
    }
    if (shadow.current) {
      const k = 1 + pose.bob * 2 - pose.rear * 0.15
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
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
      <mesh ref={shadow} position={[-0.2, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.0, 0.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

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

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, density: 700, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function MapacheStage({
  view,
  variant = 'CB',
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
  food = true,
}: {
  view: MapacheView
  variant?: MapacheVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant?: (v: MapacheVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: MapacheMesh
  wire?: boolean
  knobs?: string
  clip?: string
  at?: number
  cam?: string
  target?: string
  /** show the eat clip's fruit (default) */
  food?: boolean
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[,;]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ options: MAPACHE_VARIANTS, value: variant, onChange: (k) => onVariant?.(k as MapacheVariant) }), [variant, onVariant])
  const { controls: anim, panel } = useAnimControls(MAPACHE_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const fat = cfg.fox ?? [0, 0, 0]
    const fcam: [number, number, number] = [cfg.cam[0] - fat[0], cfg.cam[1] - fat[1], cfg.cam[2] - fat[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: fcam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.03, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <MapacheBody
          cfg={cfg}
          food={food}
          freeze={freeze}
          at={at}
          variant={variant}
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
