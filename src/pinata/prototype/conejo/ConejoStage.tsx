// PROTOTYPE — el conejo on a plain stage (?view=side|threequarter|front|withfox, ?clip=hop|walk|idle|eat, ?freeze=1, ?at=<s>), with the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` sits it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and the pom-pom's cards on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 draws the body's triangle edges.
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
  BLADE_DIR,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  CONEJO_PAPER,
  type Conejo,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  TAIL_BONE,
  TUFT,
  applyPose,
  eatPose,
  hopPose,
  idlePose,
  walkPose,
} from './conejo'
import s from './Conejo.module.css'

export type ConejoView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the conejo sits (world) and its heading (rad about y; 0 = nose toward +x) */
  conejo: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const EYE: EyeStyle = {
  scale: 1.08,
  mound: false,
  iris: 0.66,
  rim: 'pink',
  gaze: 'forward',
  // one slim rim, a deep blue (the coat's hue, darker), hugging the eyeball
  rimColors: ['#2f5a9a', '#f59cc8'],
  rimTube: 0.0036,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#3a1c10',
  // a full slide toward the head's front: from the front the pupils look ahead, not out to the sides
  slide: 1.05,
  converge: 0,
}

/** Square, tile-sized paper flaps at the silhouette only (the burro's). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the pom-pom's fluff: fixed paper cards, smaller than a tile, short and well curled (a dense round puff) */
const CARD_LOOK: FlapLook = { width: 0.024, length: 0.032, curl: 0.6, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this: any less and its ball pokes out past
 * the head's outline (the far eye in a three-quarter view) */
const EYE_HIDE = 0.15

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<ConejoView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [0.02, 0.7, 4.1], target: [0.0, 0.64, 0], fov: 30, conejo: AT_ORIGIN, fox: null, headYaw: -0.1 },
  threequarter: { bg: '#ffffff', cam: [2.55, 1.55, -2.65], target: [0.02, 0.63, 0], fov: 30, conejo: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: '#ffffff', cam: [3.85, 0.93, 0], target: [0, 0.66, 0], fov: 30, conejo: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.4, 2.3, -4.6],
    target: [-0.4, 0.62, -1.1],
    fov: 39,
    // side by side at the same distance from the camera, so their sizes compare fairly
    conejo: { pos: [0.15, 0, -0.65], yaw: 0 },
    fox: [-0.9, 0, -1.55],
    headYaw: -0.2,
  },
}

const _dir = new THREE.Vector3()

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

/** the open mouth: its dark and the plum rim round it */
const LIP_DARK = '#0c0407'
const LIP_RIM = '#5a243c'
/**
 * The open mouth, drawn flat after the lights: where the body's `lip` attribute (0 on the row of triangles the jaw
 * stretches open, else the distance to the mouth's line) is under a threshold that rises with `open` (0 … 1), near
 * black, with a thin plum rim. At 0 nothing shows, so the shut face is the carved face with its ω alone.
 */
function lipInk(material: THREE.Material) {
  const open = { value: 0 }
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.uLipOpen = open
    shader.uniforms.uLipDark = { value: new THREE.Color(LIP_DARK) }
    shader.uniforms.uLipRim = { value: new THREE.Color(LIP_RIM) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute float lip;\n        varying float vLip;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vLip = lip;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n        varying float vLip;\n        uniform float uLipOpen;\n        uniform vec3 uLipDark;\n        uniform vec3 uLipRim;`)
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
      if (uLipOpen > 0.0) {
        float aa = fwidth(vLip) * 0.75 + 1e-5;
        float core = uLipOpen * 0.004;
        float rim = core + uLipOpen * 0.003;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uLipRim, 1.0 - smoothstep(rim - aa, rim + aa, vLip));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uLipDark, 1.0 - smoothstep(core - aa, core + aa, vLip));
      }`,
      )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-lip`
  return open
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function conejoSkin(conejo: Conejo, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = conejo.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(conejo.tiles, strips, CONEJO_PAPER(), { keepOff, bare: BARE })
    return { lipOpen: { value: 0 }, material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(conejo.tiles, tiles, CONEJO_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  const lipOpen = lipInk(material)
  return {
    lipOpen,
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see hopPose / walkPose / idlePose / eatPose). */
const CONEJO_ANIM: AnimSpec = {
  pinata: 'conejo',
  clips: [
    { key: 'hop', label: 'Hop' },
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
  ],
  duration: 6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'mouth', label: 'Mouth', value: 1, only: ['eat'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['hop', 'walk', 'eat'] },
  ],
}

const CLIPS = { hop: hopPose, walk: walkPose, idle: idlePose, eat: eatPose } as const

/** the blade of grass it chews: its length out of the mouth, and the grass's green */
const BLADE = { len: 0.24, w: 0.012, color: '#3cb44a' }
/** A thin tapered paper blade along +x from 0 to 1 (scaled to BLADE.len), its face across z. */
function bladeGeometry() {
  const pos: number[] = []
  const n = 5
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const w = BLADE.w * (1 - 0.85 * t)
    // flat to the side (the side view sees its face), curling a little outward
    pos.push(t, -w, 0.03 * t * t, t, w, 0.03 * t * t)
  }
  const idx: number[] = []
  for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export type ConejoMesh = 'simple' | 'full'

interface ModelProps {
  cfg: ViewConfig
  freeze: boolean
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  /** hold the clip at this time (s) instead of playing it */
  at?: number
}

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function ConejoBody({ mesh, ...props }: ModelProps & { mesh: ConejoMesh }) {
  const conejo = useBaked('conejo', EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return conejo ? <ConejoModel {...props} conejo={conejo} /> : null
}

function ConejoModel({ cfg, freeze, conejo, paper, flaps, wire, look, tileLook, anim, at }: ModelProps & { conejo: Conejo }) {
  const rig = useMemo(() => {
    const skin = conejoSkin(conejo, paper, look, tileLook)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(conejo.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(conejo.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#1c3050', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(conejo.body, wireMaterial)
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
    // the nose piece rides the head
    const noseMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 })
    attach[HEAD_BONE]!.add(new THREE.Mesh(conejo.nose.geometry, noseMaterial))
    // the blade of grass it chews rides the jaw, sliding in along itself as it's eaten (the part inside is hidden in
    // the head)
    const bladeGeo = bladeGeometry()
    const bladeMaterial = new THREE.MeshStandardMaterial({ color: BLADE.color, roughness: 1, flatShading: true, side: THREE.DoubleSide })
    const blade = new THREE.Mesh(bladeGeo, bladeMaterial)
    blade.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...BLADE_DIR))
    // (along its length only: its width and curl are in model units)
    blade.scale.set(BLADE.len, 1, 1)
    blade.visible = false
    attach[JAW_BONE]!.add(blade)
    // every bone's flaps and cards in one mesh per look, each riding its bone
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [conejo.flaps[i]!, OUTLINE.look],
                [conejo.cards[i]!, CARD_LOOK],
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
      noseMaterial.dispose()
      bladeGeo.dispose()
      bladeMaterial.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, blade, lipOpen: skin.lipOpen, dispose }
  }, [conejo, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      conejo.body.dispose()
      conejo.nose.geometry.dispose()
    },
    [conejo],
  )

  // the camera in the conejo's rest space
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.conejo.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.conejo.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve: hide it, checked every frame against the live
  // camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    conejo.eyes.forEach((e, i) => {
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

  // the grass it eats, shown for the eat clip only
  const tuft = useMemo(() => grassTuft(TUFT), [])
  useEffect(() => () => tuft.dispose(), [tuft])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1, mouth: v.mouth ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'hop'
    tuft.mesh.visible = !freeze && clip === 'eat'
    const pose = freeze ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](at ?? anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose)
    // the open mouth's dark, in as the jaw drops
    rig.lipOpen.value = Math.min(1, Math.max(0, (pose.jaw ?? 0) / 0.05))
    const out = pose.blade ?? 0
    rig.blade.visible = out > 0.01
    rig.blade.position.set(...conejo.bladeRoot).addScaledVector(_dir.set(...BLADE_DIR), -BLADE.len * (1 - out))
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    if (shadow.current) {
      // the shadow shrinks as the bunny leaves the ground
      const k = 1 / (1 + pose.bob * 2.5)
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.conejo.pos} rotation-y={cfg.conejo.yaw}>
      <primitive object={rig.group} />
      <primitive object={tuft.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would otherwise strand the eyes */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          conejo.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.04, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.05, 0.8]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#1c3050" />
      </mesh>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/**
 * A conejo standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/zoo). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function ConejoPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: ConejoMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, conejo: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <ConejoBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} wire={false} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

export function ConejoStage({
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
  view: ConejoView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: ConejoMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (hop | walk | idle | eat) */
  clip?: string
  /** hold the clip at this time (s): a motion frame for screenshots */
  at?: number
}) {
  const cfg = VIEWS[view]
  const { controls: anim, panel } = useAnimControls(CONEJO_ANIM, { hidden: freeze || at !== undefined, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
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
        <ConejoBody cfg={cfg} freeze={freeze} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} at={at} />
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
