// PROTOTYPE — la tortuga on a plain stage (?view=side|threequarter|front|top|withfox, ?clip=walk|idle|eat|hide,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel (?panel=0 hides it).
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` stands it next
// to the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 draws the triangles' edges.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle, type LidRef } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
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
  DEEP_HIDE,
  DEEP_INK,
  FROZEN,
  GRASS,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  NAIL_RGB,
  REGIONS,
  SEAM_INK,
  TORTUGA_PAPER,
  type Tortuga,
  type TortugaPose,
  applyPose,
  bonePivots,
  eatPose,
  hidePose,
  idlePose,
  walkPose,
} from './tortuga'
import s from './Tortuga.module.css'

export type TortugaView = 'side' | 'threequarter' | 'front' | 'top' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the tortuga stands (world) and its heading (rad about y; 0 = snout toward +x) */
  tortuga: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the toenails (the mouth line, its inside and the nostrils are ink: see MOUTH_INK; the seams SEAM_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the eyes' size (also an argument of the bake: the sockets grow with it) */
const EYE_SCALE = 0.92
/** the upper lid: the head's own green, level, over the iris's top (wise and friendly, never sleepy or cross) */
const LID_COLOR = '#7cb652'
const EYE: EyeStyle = {
  scale: EYE_SCALE,
  mound: false,
  iris: 0.64,
  rim: 'pink',
  gaze: 'forward',
  // one slim rim, a deep green (the skin's hue, darker), hugging the eyeball
  rimColors: ['#245c34', '#86c45a'],
  rimTube: 0.005,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#3a2410',
  // the irises slide forward in the eyes (toward the snout: from the front they look out, not apart)
  slide: 0.9,
  // the glint straight over the iris's middle, so the two eyes' (mirrored frames) match and it stays in the iris head-on
  glint: [0.02, 0.36],
  lid: { color: LID_COLOR, cover: -0.2, depth: 0.6 },
  // only the front halves of the eyeball, iris, pupil and glint (the backs are in the socket). Full detail, not the
  // others' 0.5: fewer rows sink the lid's chords into the eyeball, and its green edge over the white disappears
  front: true,
}
/** a blink turns the upper lid's pose group this far down over the eye (rad) */
const LID_BLINK = 1.05

/** Square, tile-sized paper flaps at the silhouette only — the burro's: a sparse, aligned fringe (see FLAP_KEEP in
 * ./tortuga.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: a little below zero, since the eyes sit
 * high on the head and still show over the crown from above and behind; any lower and the far eye's rim pokes out past
 * the snout's outline as a detached crescent in three-quarter views */
const EYE_HIDE = -0.1
/** seen from high above, an eye shows over the crown even turned further away: the threshold drops by this much as the
 * camera climbs over the eye (the direction to it pointing `EYE_HIDE_ABOVE[0]` … `[1]` up); not so far that the far
 * eye's rim shows as a crescent standing off the head's outline straight from above */
const EYE_HIDE_TOP = 0.2
const EYE_HIDE_ABOVE: [number, number] = [0.6, 0.9]

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** withfox: the garden's ground (both stand on it, so the scale reads) */
const GROUND = '#a9d98f'
const BG = '#e6f2dc'

const VIEWS: Record<TortugaView, ViewConfig> = {
  side: { bg: BG, cam: [0.12, 0.42, 4.3], target: [0.12, 0.36, 0], fov: 30, tortuga: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: BG, cam: [2.7, 1.55, -2.9], target: [0.12, 0.34, 0], fov: 30, tortuga: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: BG, cam: [4.2, 0.72, 0], target: [0, 0.36, 0], fov: 30, tortuga: AT_ORIGIN, fox: null, headYaw: 0 },
  top: { bg: BG, cam: [0.1, 4.4, 1.15], target: [0.08, 0.3, 0], fov: 30, tortuga: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.3, 1.9, -4.6],
    target: [-0.55, 0.55, -0.6],
    fov: 39,
    tortuga: { pos: [0.3, 0, -0.45], yaw: 0 },
    // a stride behind it, both facing the same way
    fox: [-1.35, 0, -0.95],
    headYaw: -0.15,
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

const srgb = (c: readonly number[]) => new THREE.Color().setRGB(c[0]! / 255, c[1]! / 255, c[2]! / 255, THREE.SRGBColorSpace)

/** The body paper: the tile mosaic (flat or with relief) — the body's groups (see Tortuga.body): the shell's with the
 * seams' ink, the face's with the mouth's and nostrils' (the lower jaw takes the face's), the nails' plain charcoal, the
 * openings' with their shadow — or the strip paper with its shells. */
function tortugaSkin(tortuga: Tortuga, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = tortuga.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(tortuga.tiles, strips, TORTUGA_PAPER(), { keepOff, bare: BARE })
    const base = p.base as THREE.Material
    return { body: base, face: base, shells: p.shells as THREE.Material[], deepBelow: { value: null as number[] | null }, dispose: p.dispose }
  }
  const shell = tileMaterial(tortuga.tiles, tiles, TORTUGA_PAPER(), { bare: BARE, ink: SEAM_INK, shade: true, bias: true, line: true })
  const face = tileMaterial(tortuga.tiles, tiles, TORTUGA_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  const nail = new THREE.MeshStandardMaterial({ color: srgb(NAIL_RGB), roughness: 0.7 })
  // the soft parts round the openings: the same paper, with the openings' shadow for ink; its threshold (uInkBelow) is
  // kept, so the pose can lower the shadow down the openings as the legs tuck in (see DEEP_HIDE)
  const deep = tileMaterial(tortuga.tiles, tiles, TORTUGA_PAPER(), { bare: BARE, ink: DEEP_INK, shade: true, bias: true })
  const deepBelow: { value: number[] | null } = { value: null }
  const compile = deep.material.onBeforeCompile
  deep.material.onBeforeCompile = (shader, renderer) => {
    compile.call(deep.material, shader, renderer)
    deepBelow.value = shader.uniforms.uInkBelow!.value as number[]
  }
  return {
    deepBelow,
    body: [shell.material, face.material, nail, deep.material] as THREE.Material[],
    face: face.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      for (const m of [shell, face, deep]) {
        m.material.dispose()
        m.texture.dispose()
      }
      nail.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / hidePose). */
const TORTUGA_ANIM: AnimSpec = {
  pinata: 'tortuga',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'hide', label: 'Hide in shell' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head / neck', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'shell', label: 'Shell bob / roll', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, hide: hidePose } as const

export type TortugaMesh = 'simple' | 'full'

interface ModelProps {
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

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function TortugaBody({ mesh, ...props }: ModelProps & { mesh: TortugaMesh }) {
  const tortuga = useBaked('tortuga', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return tortuga ? <TortugaModel {...props} tortuga={tortuga} /> : null
}

function TortugaModel({ cfg, freeze, at, tortuga, paper, flaps, wire, look, tileLook, anim }: ModelProps & { tortuga: Tortuga }) {
  const rig = useMemo(() => {
    const skin = tortugaSkin(tortuga, paper, look, tileLook)
    // the bones, each at its pivot relative to its parent's
    const pivots = bonePivots(tortuga.hinge)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(tortuga.body, skin.body)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(tortuga.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // ?wire=1: the triangles' edges, riding the same skeleton
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#1f3a2a', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(tortuga.body, wireMaterial)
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
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: tortuga.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the lower jaw rides its bone, its back bending from the head's (skinned: see jawShare in ./tortuga.ts); the
    // membranes at the mouth's sides stretch between the head and the jaw
    const jaw = new THREE.SkinnedMesh(tortuga.jaw, skin.face)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    // unlit: closed the membranes have no area (no normals to light), open they're the mouth's dark sides; their faces
    // face in, so the near one is culled and you look past it into the mouth (the tongue, the floor) at the far one
    // (shaded darker toward the back of the mouth: see MEMBRANE_SHADE)
    const cheekMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide })
    const cheeks = new THREE.SkinnedMesh(tortuga.cheeks, cheekMaterial)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, jaw, cheeks, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      cheekMaterial.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, deepBelow: skin.deepBelow, dispose }
  }, [tortuga, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      tortuga.body.dispose()
      tortuga.jaw.dispose()
      tortuga.cheeks.dispose()
    },
    [tortuga],
  )

  // the camera in the tortuga's rest space, for the eyes
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.tortuga.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.tortuga.yaw),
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
    tortuga.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      const above = THREE.MathUtils.smoothstep(w.to.y, EYE_HIDE_ABOVE[0], EYE_HIDE_ABOVE[1])
      g.visible = w.to.dot(w.n) > EYE_HIDE - EYE_HIDE_TOP * above
    })
  }

  // the upper lids' pose groups (see LidRef), per eye, turned down over the eye for a blink
  const lids = useRef<(THREE.Group | null)[]>([])
  const lidRefs = useMemo(
    () =>
      tortuga.eyes.map(
        (_, i): LidRef =>
          (which, g) => {
            if (which === 'upper') lids.current[i] = g
          },
      ),
    [tortuga],
  )
  const updateLids = (pose: TortugaPose) => {
    for (const l of lids.current) l?.rotation.set(LID_BLINK * pose.blink, 0, 0)
  }

  const grass = useMemo(() => grassTuft(GRASS), [])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, jaw: v.jaw ?? 1, tail: v.tail ?? 1, shell: v.shell ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw)) : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose)
    // tucked in, the openings' shadow comes down over the bunched skin
    const below = rig.deepBelow.value
    if (below) below[0] = DEEP_HIDE * THREE.MathUtils.smoothstep(pose.tuck, 0.1, 0.8)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(pose)
    // the grass only grows for the eat clip (not under the frozen standing pose)
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      // the shadow tightens a touch as the body dips
      const k = 1 + pose.bob * 1.5
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.tortuga.pos} rotation-y={cfg.tortuga.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          tortuga.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} lidRef={lidRefs[i]} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.8, 1.25]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#1f3a2a" />
      </mesh>
    </group>
  )
}

/** A soft round shadow under the fox (withfox), like the tortuga's own. */
function FoxShadow() {
  const tex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[0.05, 0.002, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.3, 0.75]} />
      <meshBasicMaterial map={tex} transparent opacity={0.28} depthWrite={false} color="#1f3a2a" />
    </mesh>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/**
 * A tortuga standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/zoo). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function TortugaPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: TortugaMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, tortuga: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <TortugaBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} wire={false} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

export function TortugaStage({
  view,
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
  view: TortugaView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: TortugaMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | hide) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** show the animation panel (false: a clean frame of the live animation, for walk strips) */
  panel?: boolean
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(TORTUGA_ANIM, { hidden: freeze || !showPanel, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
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
        <TortugaBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
        {cfg.fox && (
          <>
            <mesh position={[-0.4, -0.002, -0.6]} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[3.2, 64]} />
              <meshBasicMaterial color={GROUND} />
            </mesh>
            <group position={cfg.fox}>
              <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
              <FoxShadow />
            </group>
          </>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
