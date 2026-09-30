// PROTOTYPE — el venado (the buck, /prototype/venado) and la cierva (the doe, /prototype/cierva) on a plain stage
// (?view=side|threequarter|front|back|withfox, ?clip=walk|idle|eat|bound, ?freeze=1, ?at=<s>: with freeze, the clip
// held at that time), with the animation panel; one builder, rig, clips and panel for both, the sex a build argument.
// Same paper, lights and eye as the fox, the vaca and the caballo so they read as one world; `withfox` stands it next
// to the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with
// strips). ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full; ?wire=1 draws the triangles.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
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
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  VENADO_PAPER,
  type Venado,
  type VenadoAmount,
  type VenadoSex,
  applyPose,
  blinkAt,
  boundPose,
  eatPose,
  idlePose,
  walkPose,
} from './venado'
import s from './Venado.module.css'

export type VenadoView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the venado stands (world) and its heading (rad about y; 0 = nose toward +x) */
  venado: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera, and its nod (rad, + = the nose up) */
  headYaw: number
  nod?: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the hooves, the nose and the antlers (the nose pad, nostrils and mouth are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/**
 * Big dark cartoon eyes (a deep brown iris nearly filling them) with one slim dark rim lining the socket's lip, looking
 * ahead; an upper lid in the coat's tawny, tucked up out of sight at rest, that comes down to blink.
 */
const eyeStyle = (scale: number): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.84,
  pupil: 0.58,
  lid: { color: '#c8763a', cover: 0.12, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2e1c14', '#f4e6d0'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#2a160c',
  slide: 0.35,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest, and shut; the doe's rests turned up out of sight, the buck's
 * just over the iris's top (level, a calmer, heavier look under his brow) */
const LID_TURN = { open: { hembra: -0.45, macho: 0.08 } as Record<VenadoSex, number>, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the buck's ribbons and the flag's fringe: thin paper strips, a little longer than a tile */
const CARD_LOOK: FlapLook = { width: 0.028, length: 0.06, curl: 0.2, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const GREEN = '#e1efd9'

const VIEWS: Record<VenadoView, ViewConfig> = {
  side: { bg: '#dcebf6', cam: [0.15, 1.35, 7.2], target: [0.2, 1.22, 0], fov: 30, venado: AT_ORIGIN, fox: null, headYaw: -0.15 },
  threequarter: { bg: GREEN, cam: [4.6, 2.7, -4.6], target: [0.2, 1.2, 0], fov: 30, venado: AT_ORIGIN, fox: null, headYaw: -0.15, nod: 0.05 },
  front: { bg: '#e6e2f4', cam: [11.5, 1.5, 0], target: [0, 1.25, 0], fov: 17.5, venado: AT_ORIGIN, fox: null, headYaw: 0 },
  back: { bg: '#f3e6d6', cam: [-5.6, 1.9, -1.4], target: [-0.1, 1.1, 0], fov: 30, venado: AT_ORIGIN, fox: null, headYaw: 0.16 },
  withfox: {
    bg: '#8ec9f0',
    // near eye level, so their heights compare honestly
    cam: [0.4, 1.8, -9.4],
    target: [-0.9, 1.05, -0.5],
    fov: 40,
    venado: { pos: [0.5, 0, -0.5], yaw: 0 },
    // beside the venado's hindquarters, at the same depth, both facing the same way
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

function venadoSkin(venado: Venado, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = venado.eyes.map((e) => ({ p: e.p, r: 0.085 * venado.eyeScale }))
    const p = stripPaper(venado.tiles, strips, VENADO_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(venado.tiles, tiles, VENADO_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / boundPose); the
 * same for both deer but for the page it names. */
const venadoAnim = (sex: VenadoSex): AnimSpec => ({
  pinata: sex === 'macho' ? 'venado' : 'cierva',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle (alert)' },
    { key: 'eat', label: 'Eat' },
    { key: 'bound', label: 'Bound (stott)' },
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
})
const ANIMS: Record<VenadoSex, AnimSpec> = { macho: venadoAnim('macho'), hembra: venadoAnim('hembra') }

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, bound: boundPose } as const

export type VenadoMesh = 'simple' | 'full'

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

function VenadoBody({ mesh, sex, ...props }: BodyProps & { mesh: VenadoMesh; sex: VenadoSex }) {
  const venado = useBaked('venado', sex, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return venado ? <VenadoModel {...props} venado={venado} lidOpen={LID_TURN.open[sex]} /> : null
}

function VenadoModel({ cfg, freeze, at, venado, lidOpen, paper, flaps, wire, look, tileLook, anim }: BodyProps & { venado: Venado; lidOpen: number }) {
  const eye = useMemo(() => eyeStyle(venado.eyeScale), [venado])
  const rig = useMemo(() => {
    const skin = venadoSkin(venado, paper, look, tileLook)
    const pivots = venado.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(venado.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(venado.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(venado.body, wireMaterial)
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
                [venado.flaps[i]!, OUTLINE.look],
                [venado.cards[i]!, CARD_LOOK],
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
  }, [venado, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => venado.body.dispose(), [venado])

  // the camera in the venado's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.venado.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.venado.yaw),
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
    venado.eyes.forEach((e, i) => {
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
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = lidOpen + (LID_TURN.shut - lidOpen) * shut
  }

  // the eat clip's tall grass, in front of the forelegs where the lowered mouth reaches
  const grass = useMemo(() => grassTuft({ x: venado.grass.x, h: venado.grass.h }), [venado])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: VenadoAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw, nod: cfg.nod ?? 0 } : CLIPS[clip](at, cfg.headYaw)) : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose, venado)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      // the shadow shrinks and fades as the body leaves the ground
      const k = 1 + pose.bob * 2 - pose.lift * 0.6
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.venado.pos} rotation-y={cfg.venado.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          venado.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.0, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.3, 0.95]} />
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

/** the venado as a piece of a bigger scene (the park's wild piñatas): no page, no panel, its clip driven by `anim` */
export function VenadoPinata({ sex, at, yaw, cam, anim, flaps, mesh }: { sex: VenadoSex; at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: VenadoMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, venado: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <VenadoBody cfg={cfg} sex={sex} freeze={false} paper="relief" flaps={flaps} mesh={mesh} wire={false} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function VenadoStage({
  view,
  sex,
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
  view: VenadoView
  /** macho: the buck (el venado) · hembra: the doe (la cierva) */
  sex: VenadoSex
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: VenadoMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | bound) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the animation panel (off for walk strips) */
  panel?: boolean
}) {
  const cfg = VIEWS[view]
  const { controls: anim, panel } = useAnimControls(ANIMS[sex], { hidden: freeze || !showPanel, clip })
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
      <Canvas key={`${view}-${paper}-${knobs}-${sex}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <VenadoBody cfg={cfg} sex={sex} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
