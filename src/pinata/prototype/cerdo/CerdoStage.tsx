// PROTOTYPE — el cerdo on a plain stage (?view=side|threequarter|front|back|withfox, ?clip=walk|trot|idle|eat, ?freeze=1,
// ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z&target=x,y,z: a camera of its own, for close-ups), with the
// animation panel.
// Same paper, lights and eye as the fox and the colibrí so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with strips).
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
import { grassTuft } from '../paper/grass'
import { bakers } from '../paper/bakers'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  CERDO_FRAME,
  CERDO_PAPER,
  type Cerdo,
  FROZEN,
  GRASS,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  TAIL_BONE,
  applyPose,
  eatPose,
  idlePose,
  trotPose,
  walkPose,
} from './cerdo'
import s from './Cerdo.module.css'

export type CerdoView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the cerdo stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  cerdo: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

/** the fox's paper, its grout a little lighter (the bubblegum pink read dusty between darker grout lines) */
const PAPER: TileLook = { shingle: 0.78, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the trotters (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const EYE: EyeStyle = {
  // small (pigs have small eyes), well under the burro's
  scale: 0.8,
  // half the segments: at this size a piñata eye looks the same, in about a quarter of the triangles
  detail: 0.5,
  mound: false,
  iris: 0.64,
  rim: 'pink',
  gaze: 'forward',
  // one slim rim, a deep rose (the body's hue, darker), hugging the eyeball and standing just proud of the socket
  rimColors: ['#b8406c', '#f59cc8'],
  rimTube: 0.0044,
  rimRadius: 0.0598,
  innerTube: 0,
  irisColor: '#3a1c10',
  slide: 1.1,
  glint: [0.24, 0.3],
  converge: 0.3,
  // a level upper lid in the body's pink over the top of the iris, with a fine plum lash line: calm and a little
  // cheeky, never startled (no lid) or sleepy (a heavy one)
  lid: { color: '#ffa0c6', cover: -0.27, depth: 0.7, line: { color: '#7a2c52', width: 0.045 } },
}

/** Square, tile-sized paper flaps at the silhouette only — the colibrí's, at the fox's tile size, but lying closer
 * and straighter (with far fewer of them kept, see FLAP_KEEP in ./cerdo.ts): a sparse, aligned fringe. */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the tail's tassel: short, thin fixed fringe cards, curling a little */
const CARD_LOOK: FlapLook = { width: 0.016, length: 0.064, curl: 0.15, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.1

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<CerdoView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [0.1, 0.62, 4.4], target: [0.08, 0.46, 0], fov: 30, cerdo: AT_ORIGIN, fox: null, headYaw: -0.1 },
  threequarter: { bg: '#ffffff', cam: [2.7, 1.55, -2.8], target: [0.1, 0.42, 0], fov: 30, cerdo: AT_ORIGIN, fox: null, headYaw: -0.12 },
  // at about the eyes' height, so the back (its belt and the tail's curl) stays behind the head
  front: { bg: '#ffffff', cam: [4.2, 0.6, 0], target: [0, 0.46, 0], fov: 30, cerdo: AT_ORIGIN, fox: null, headYaw: 0 },
  // from behind and a little above, to see the ham and the tail's curl
  back: { bg: '#ffffff', cam: [-2.9, 1.15, 0.75], target: [-0.1, 0.42, 0], fov: 30, cerdo: AT_ORIGIN, fox: null, headYaw: 0.1 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.9, 1.75, -5.7],
    target: [-0.6, 0.55, -1.35],
    fov: 34,
    // side by side, the same distance from the camera, so the two stand on one ground at their real sizes
    cerdo: { pos: [0.1, 0, -0.7], yaw: 0 },
    // beside the cerdo (to its right, a little behind), both facing the same way
    fox: [-1.3, 0, -1.95],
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

/** the paper apple beside the grass, on the three-quarter camera's side of it (cerdo space: centre x, z; radius) */
const APPLE = { x: GRASS.x + 0.13, z: -0.15, r: 0.045 }

/**
 * A small paper apple for the eat clip, lying beside the grass tuft: a faceted ball (each facet a paper panel in one of
 * three reds), a dimple at the top, a short brown stem and one green leaf. Plain colour, flat-shaded, one group.
 */
function paperApple() {
  const g = new THREE.Group()
  const ball = new THREE.IcosahedronGeometry(APPLE.r, 1).toNonIndexed()
  const pos = ball.attributes.position as THREE.BufferAttribute
  const col: number[] = []
  const reds = ['#e2383f', '#cf2f3a', '#ef5249'].map((c) => new THREE.Color(c))
  for (let i = 0; i < pos.count; i++) {
    // a little squat, the top pulled in round the stem
    const y = pos.getY(i) / APPLE.r
    pos.setY(i, pos.getY(i) * 0.88 - APPLE.r * 0.22 * Math.max(0, y - 0.7))
    const c = reds[Math.floor(i / 3) % 3]!
    col.push(c.r, c.g, c.b)
  }
  ball.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  ball.computeVertexNormals()
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })
  const apple = new THREE.Mesh(ball, skin)
  apple.position.set(APPLE.x, APPLE.r * 0.88, APPLE.z)
  const stemGeo = new THREE.CylinderGeometry(0.0035, 0.005, 0.03, 6)
  const stemMat = new THREE.MeshStandardMaterial({ color: '#6b3f22', roughness: 1, flatShading: true })
  const stem = new THREE.Mesh(stemGeo, stemMat)
  stem.position.set(0.004, APPLE.r * 0.78, 0)
  stem.rotation.z = -0.25
  const leafShape = new THREE.Shape()
  leafShape.moveTo(0, 0)
  leafShape.quadraticCurveTo(0.014, 0.012, 0.036, 0)
  leafShape.quadraticCurveTo(0.014, -0.012, 0, 0)
  const leafGeo = new THREE.ShapeGeometry(leafShape, 4)
  const leafMat = new THREE.MeshStandardMaterial({ color: '#4bb04a', roughness: 1, side: THREE.DoubleSide, flatShading: true })
  const leaf = new THREE.Mesh(leafGeo, leafMat)
  leaf.position.set(0.006, APPLE.r * 0.86, 0)
  leaf.rotation.set(-0.5, 0.6, 0.35)
  apple.add(stem, leaf)
  g.add(apple)
  return {
    mesh: g,
    dispose: () => {
      for (const o of [ball, stemGeo, leafGeo, skin, stemMat, leafMat]) o.dispose()
    },
  }
}

/**
 * Inside the lips (MOUTH_INK's plum band and below) drawn flat in the deepest band's dark, after the lights (the
 * burro's, one band wider): when the jaw drops, that skin stretches into sheets across the mouth, and any shading on
 * them, or the plum band lit on the jaw's inner wall, reads as a shape in there (a tongue, an object). Flat, it is just
 * the dark of a hollow.
 */
function flatMouth(material: THREE.Material) {
  const deepest = MOUTH_INK.length - 1
  const inside = MOUTH_INK.length - 2
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      {
        float aa = fwidth(vInk) * 0.75 + 1e-5;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor[${deepest}], 1.0 - smoothstep(uInkBelow[${inside}] - aa, uInkBelow[${inside}] + aa, vInk));
      }`,
    )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-flatmouth`
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function cerdoSkin(cerdo: Cerdo, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = cerdo.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(cerdo.tiles, strips, CERDO_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(cerdo.tiles, tiles, CERDO_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true, frame: CERDO_FRAME })
  flatMouth(material)
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose). */
const CERDO_ANIM: AnimSpec = {
  pinata: 'cerdo',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'trot', label: 'Trot' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
  ],
  duration: 6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'trot', 'eat'] },
  ],
}

const CLIPS = { walk: walkPose, trot: trotPose, idle: idlePose, eat: eatPose } as const

export type CerdoMesh = 'simple' | 'full'

function CerdoBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: CerdoMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const cerdo = useBaked('cerdo', bakers.cerdo, EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return cerdo ? <CerdoModel {...props} cerdo={cerdo} /> : null
}

function CerdoModel({
  cfg,
  freeze,
  at,
  cerdo,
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
  cerdo: Cerdo
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const rig = useMemo(() => {
    const skin = cerdoSkin(cerdo, paper, look, tileLook)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(cerdo.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(cerdo.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // ?wire=1: the triangles' edges, riding the same skeleton
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(cerdo.body, wireMaterial)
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
          [cerdo.flaps[i]!, OUTLINE.look],
          [cerdo.cards[i]!, CARD_LOOK],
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
  }, [cerdo, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => cerdo.body.dispose(), [cerdo])

  // the camera in the cerdo's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.cerdo.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.cerdo.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it so its iris can't poke out past the outline
  // as a lump (the socket hides the rest of it by then). Checked every frame against the live camera, so orbiting and
  // head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    cerdo.eyes.forEach((e, i) => {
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

  const grass = useMemo(() => grassTuft(GRASS), [])
  useEffect(() => () => grass.dispose(), [grass])
  const apple = useMemo(() => paperApple(), [])
  useEffect(() => () => apple.dispose(), [apple])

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
    // the grass and the apple only show for the eat clip (not under the frozen standing pose)
    grass.mesh.visible = apple.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      // the shadow tightens a touch as the body dips
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.cerdo.pos} rotation-y={cfg.cerdo.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      <primitive object={apple.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          cerdo.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.9, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/**
 * A cerdo standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/stress). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function CerdoPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: CerdoMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, cerdo: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <CerdoBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} wire={false} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
export const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function CerdoStage({
  view,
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
  view: CerdoView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CerdoMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | trot | idle | eat) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** a camera position and target of its own (the view's otherwise) */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], ...(cam && { cam }), ...(target && { target }) }), [view, cam, target])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(CERDO_ANIM, { hidden: freeze, clip })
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
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CerdoBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
