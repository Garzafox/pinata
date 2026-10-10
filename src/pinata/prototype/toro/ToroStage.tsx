// PROTOTYPE — el toro on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|escarbar,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel. A copy of the vaca's stage
// (../vaca/VacaStage.tsx) without the bell; ?variant=negro|colorado|alebrije picks one of the three kept variants (the
// torito de fiesta in three palettes; also the panel's Variant menu, which swaps the model in the running canvas).
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=…; ?mesh=simple|full; ?wire=1; ?cam=x,y,z&target=x,y,z.
// colorado hangs a small brass ring through the nose (a lathe torus riding the head bone).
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
import { grassTuft } from '../paper/grass'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  PALETTES,
  REGIONS,
  TORO_PAPER,
  TORO_SCALE,
  type Toro,
  type ToroAmount,
  type ToroPose,
  type ToroVariant,
  applyPose,
  blinkAt,
  eatPose,
  escarbarPose,
  idlePose,
  walkPose,
} from './toro'
import s from './Toro.module.css'

export type ToroView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the toro stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  toro: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera, and its nod */
  headYaw: number
  nod?: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the eye's size on the drawn head (× the head's feature scale, the sockets are cut for it): ~0.87 of the vaca's for
 * its head, small and deep-set (a male's) */
const EYE_DRAWN = 1.02

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`
const shade = (c: readonly number[], k: number) => hex(c.map((v) => v * k))

/** Small dark eyes with one slim rim a shade darker than the coat, looking ahead; an upper lid in the coat's colour
 * just over the top of the iris that comes down to blink. Half the segments, front halves only, merged. */
const eyeStyle = (scale: number, variant: ToroVariant): EyeStyle => {
  const coat = PALETTES[variant].colors.body
  return {
    scale,
    mound: false,
    iris: 0.82,
    pupil: 0.56,
    lid: { color: hex(coat), cover: 0.16, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [shade(coat, 0.45), shade(coat, 0.75)],
    rimTube: 0.0024,
    rimRadius: 0.056,
    innerTube: 0,
    irisColor: '#2a1610',
    slide: 0.3,
    converge: 0.15,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (just over the iris's top), and shut */
const LID_TURN = { open: -0.28, shut: 1.4 }

const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the switch's and the forelock's cards: thin paper strips a little longer than a tile */
const CARD_LOOK: FlapLook = { width: 0.026, length: 0.075, curl: 0.25, silhouette: null }
/** the ribbons (the divisa, the streamers): wider crepe strips, laid end to end in strands */
const RIBBON_LOOK: FlapLook = { width: 0.05, length: 0.07, curl: 0.06, silhouette: null }

const EYE_HIDE = 0.02
const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const sized = (v: V3): V3 => [v[0] * TORO_SCALE, v[1] * TORO_SCALE, v[2] * TORO_SCALE]

const VIEWS: Record<ToroView, ViewConfig> = {
  side: { bg: '#dcebf6', cam: sized([0.05, 0.95, 5.9]), target: sized([0.05, 0.78, 0]), fov: 30, toro: AT_ORIGIN, fox: null, headYaw: -0.12 },
  threequarter: { bg: '#dff1e4', cam: sized([3.9, 2.1, -3.9]), target: sized([0.2, 0.75, 0]), fov: 30, toro: AT_ORIGIN, fox: null, headYaw: -0.12, nod: 0.06 },
  front: { bg: '#e6e2f4', cam: sized([9.4, 1.15, 0]), target: sized([0, 0.78, 0]), fov: 17.5, toro: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [1.0, 1.8, -9.2],
    target: [-0.75, 0.9, -0.5],
    fov: 40,
    toro: { pos: [0.4, 0, -0.5], yaw: 0 },
    fox: [-2.3, 0, -0.5],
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

function toroSkin(toro: Toro, variant: ToroVariant, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  if (paper === 'strips') {
    const keepOff = toro.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(toro.tiles, strips, TORO_PAPER(variant), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(toro.tiles, tiles, TORO_PAPER(variant), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** colorado's nose ring: a brass torus through the septum, hanging in the head's mid-plane (one mesh, few segments). */
const NOSE_RING = { r: 0.05, tube: 0.0085, drop: 0.7 }
function noseRing(at: { p: V3; n: V3 }) {
  const mat = new THREE.MeshStandardMaterial({ color: '#d6a93e', metalness: 0.6, roughness: 0.35 })
  const geo = new THREE.TorusGeometry(NOSE_RING.r, NOSE_RING.tube, 6, 20)
  const mesh = new THREE.Mesh(geo, mat)
  // the ring's top passes through the septum, just under the skin; it hangs down from there
  mesh.position.set(at.p[0] + at.n[0] * 0.006, at.p[1] + at.n[1] * 0.006 - NOSE_RING.r * NOSE_RING.drop, at.p[2])
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      mat.dispose()
    },
  }
}

const TORO_ANIM: AnimSpec = {
  pinata: 'toro',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle (head toss)' },
    { key: 'eat', label: 'Eat (graze)' },
    { key: 'escarbar', label: 'Escarbar (paw)' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'idle', 'eat', 'escarbar'] },
  ],
}

type Clip = (t: number, headYaw: number, a: ToroAmount | undefined, toro: Toro) => ToroPose
const CLIPS: Record<string, Clip> = {
  walk: (t, y, a) => walkPose(t, y, a),
  idle: (t, y, a) => idlePose(t, y, a),
  eat: (t, y, a, toro) => eatPose(t, y, a, toro.graze),
  escarbar: (t, y, a) => escarbarPose(t, y, a),
}

export type ToroMesh = 'simple' | 'full'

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

function ToroBody({ mesh, variant, ...props }: BodyProps & { mesh: ToroMesh; variant: ToroVariant }) {
  const baked = useBaked('toro', variant, EYE_DRAWN, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<{ toro: Toro; variant: ToroVariant } | null>(null)
  if (baked && last.current?.toro !== baked) last.current = { toro: baked, variant }
  const shown = last.current
  return shown ? <ToroModel {...props} toro={shown.toro} variant={shown.variant} /> : null
}

function ToroModel({ cfg, variant, freeze, at, toro, paper, flaps, wire, look, tileLook, anim }: BodyProps & { toro: Toro; variant: ToroVariant }) {
  const eye = useMemo(() => eyeStyle(EYE_DRAWN * TORO_SCALE * toro.eyeScale, variant), [toro, variant])
  const rig = useMemo(() => {
    const skin = toroSkin(toro, variant, paper, look, tileLook, eye.scale)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = toro.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : toro.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(toro.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(toro.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(toro.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = toro.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps, cards and ribbons in one mesh per look, each riding its bone
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [toro.flaps[i]!, OUTLINE.look],
                [toro.cards[i]!, CARD_LOOK],
                [toro.ribbons[i]!, RIBBON_LOOK],
              ] as const
            ).map(([list, l]) => ({ flaps: list, look: l, parent: attach[i]! })),
          ),
        )
      : []
    const ring = toro.ring ? noseRing(toro.ring) : null
    if (ring) attach[HEAD_BONE]!.add(ring.mesh)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      ring?.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [toro, variant, paper, flaps, wire, look, tileLook, eye.scale])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => toro.body.dispose(), [toro])

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.toro.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.toro.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // an eye turned away from the camera is behind the head's curve: hidden, every frame against the live camera
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    toro.eyes.forEach((e, i) => {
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

  const grass = useMemo(() => {
    const g = grassTuft({ x: toro.grass.x / TORO_SCALE, h: toro.grass.h / TORO_SCALE })
    g.mesh.scale.setScalar(TORO_SCALE)
    return g
  }, [toro])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: ToroAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw, nod: cfg.nod ?? 0 } : fn(time, cfg.headYaw, freeze ? undefined : amount, toro)
    applyPose(rig.bones, pose, toro.jawRest)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.toro.pos} rotation-y={cfg.toro.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          toro.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.1 * TORO_SCALE, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.5 * TORO_SCALE, 1.25 * TORO_SCALE]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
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

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/** The three kept variants, the panel's names for them. */
const TORO_VARIANTS = [
  { key: 'negro', label: 'Negro' },
  { key: 'colorado', label: 'Colorado' },
  { key: 'alebrije', label: 'Alebrije' },
]

export function ToroStage({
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
  view: ToroView
  variant: ToroVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: ToroVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: ToroMesh
  wire?: boolean
  knobs?: string
  clip?: string
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[,;]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ options: TORO_VARIANTS, value: variant, onChange: (k) => onVariant(k as ToroVariant) }), [variant, onVariant])
  const { controls: anim, panel } = useAnimControls(TORO_ANIM, { hidden: freeze, clip, variants })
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
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <ToroBody
          cfg={cfg}
          variant={variant}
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
