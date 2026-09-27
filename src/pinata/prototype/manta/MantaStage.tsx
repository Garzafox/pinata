// PROTOTYPE — la manta on a plain stage (?view=side|threequarter|front|top|withfox|face,
// ?clip=swim|idle|eat|somersault, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the tiburón so they read as one world; it flies slowly through
// the garden air, a soft shadow on the ground under it; `withfox` sets it beside the fox. ?paper=relief (default: the
// tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts); ?flaps=1|0 turns the
// silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default: the thinned body) | full.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BONE_PARENT,
  BONES,
  EAT_TIMES,
  FROZEN,
  type GillSpec,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INKS,
  type Manta,
  applyPose,
  BACK_HEX,
  blinkAt,
  eatPose,
  idlePose,
  mantaPaper,
  somersaultPose,
  swimPose,
  YC,
} from './manta'
import s from './Manta.module.css'

export type MantaView = 'side' | 'threequarter' | 'front' | 'top' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the manta flies (world), its heading (rad about y; 0 = head toward +x) and, for a framing, a glide's pitch
   * (rad, about its middle; − = nose down) */
  manta: { pos: V3; yaw: number; pitch?: number }
  fox: V3 | null
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/** the eye's size (a build input: the sockets are carved to it) */
const EYE_SCALE = 0.5

/** The eyes: calm and knowing, medium-small (about a quarter of the head's height), a dark amber-brown iris with a
 * little white round it, one slim ink rim, a level lid in the back's colour over the top fifth that comes down to blink,
 * looking where it flies. Merged, half detail, front halves only. */
const EYE_STYLE: EyeStyle = {
  scale: EYE_SCALE,
  mound: false,
  iris: 0.84,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#1a1830', '#f59cc8'],
  rimTube: 0.005,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#3a2412',
  pupil: 0.5,
  ball: '#e8e8ee',
  slide: 0.3,
  // (full depth: flattened, a lid sits inside the eyeball and never shows when it turns down to blink)
  lid: { color: BACK_HEX, cover: 0.2, depth: 1 },
  detail: 0.5,
  front: true,
  merge: true,
}

/** an eye shows while its facing · the direction to the camera is above this (set on the head's sides, it still shows
 * from the front and over the head from above) */
const EYE_HIDE = -0.3
/** the upper lid's turn over the eye (rad): at rest (level over the top fifth: calm, not wide-eyed), and shut */
const LID_TURN = { open: 0, shut: 1.3 }
/** the gill slits' ink */
const GILL_INK = '#2a2440'
/** the gill rakers' paper (a pale greyish pink: bright white slats read as teeth) */
const RAKER_COLOR = '#c8b2ae'

/** Square, tile-sized paper flaps at the silhouette only — sparse (see FLAP_KEEP in ./manta.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a pale aqua: the cream belly needs a tinted background */
const BG = '#d6edf0'

const VIEWS: Record<MantaView, ViewConfig> = {
  side: { bg: BG, cam: [-0.45, 1.25, 5.9], target: [-0.45, 0.74, 0], fov: 30, manta: AT_ORIGIN, fox: null },
  // from the front-left and a little above, so the back and its pattern show
  threequarter: { bg: BG, cam: [3.9, 2.9, 3.5], target: [-0.2, 0.7, 0], fov: 30, manta: AT_ORIGIN, fox: null },
  // head-on from a little under the eye line: the mouth and the lobes
  front: { bg: BG, cam: [4.5, 0.64, 0], target: [0.3, 0.78, 0], fov: 30, manta: AT_ORIGIN, fox: null },
  // from above: the diamond (the head up the frame)
  top: { bg: BG, cam: [-0.36, 7.4, 0], target: [-0.35, 0.78, 0], fov: 30, manta: AT_ORIGIN, fox: null },
  face: { bg: BG, cam: [2.0, 1.12, 1.25], target: [0.52, 0.76, 0.0], fov: 30, manta: AT_ORIGIN, fox: null },
  withfox: {
    bg: '#a8dbe6',
    cam: [0.0, 3.8, 9.0],
    target: [0.0, 0.6, 0],
    fov: 34,
    // gliding toward the camera and the fox, nose a little down, so its span and its back read beside the fox's length
    // (level and edge-on, the thin wings read as a sliver next to the fox; straight head-on, the shoulder mark read as
    // a smile)
    manta: { pos: [1.85, 0, 0.1], yaw: -1.12, pitch: -0.36 },
    fox: [-1.75, 0, 0],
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

/**
 * The gill slits, per fragment over the paper (the tiburón's, laid on the underside): the rest-pose position is exact per
 * pixel, so five curved lines measured from it have smooth, even edges at any size, where tile-painted they'd step. Only
 * where the body's `gill` attribute is on (the chest's underside behind the mouth).
 */
function withGills(m: THREE.MeshStandardMaterial, g: GillSpec, relief: boolean) {
  const inner = m.onBeforeCompile
  const key = m.customProgramCacheKey
  m.onBeforeCompile = (shader, renderer) => {
    inner.call(m, shader, renderer)
    shader.uniforms.uGillA = { value: new THREE.Vector4(g.x0, g.step, g.z0, g.z1) }
    shader.uniforms.uGillB = { value: new THREE.Vector4(g.bend, g.width, 0, 0) }
    shader.uniforms.uGillInk = { value: new THREE.Color(GILL_INK) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute float gill;\n        varying float vGill;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vGill = gill;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n        varying float vGill;\n        uniform vec4 uGillA;\n        uniform vec4 uGillB;\n        uniform vec3 uGillInk;`)
      .replace(
        '#include <alphamap_fragment>',
        `if (vGill > 0.01) {
          float gm = 0.0;
          float az = abs(vObjPos.z);
          float zc = 0.5 * (uGillA.z + uGillA.w);
          float hz = 0.5 * (uGillA.w - uGillA.z);
          float dz = az - zc;
          for (int i = 0; i < 5; i++) {
            float fi = float(i);
            // each a little shorter than the one in front; bowed back at its ends
            float hl = hz * (1.0 - 0.08 * fi);
            float dx = vObjPos.x - (uGillA.x - uGillA.y * fi - uGillB.x * dz * dz);
            float w = uGillB.y * smoothstep(hl, hl * 0.6, abs(dz));
            float aa = fwidth(dx) * 0.8 + 1e-5;
            gm = max(gm, 1.0 - smoothstep(w - aa, w + aa, abs(dx)));
          }
          gm *= clamp(vGill, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uGillInk, gm);
          inkMask = max(inkMask, gm);
          ${relief ? 'reliefN = normalize(mix(reliefN, normalize(vObjN), gm));' : ''}
        }
        #include <alphamap_fragment>`,
      )
  }
  m.customProgramCacheKey = () => `${key.call(m)}-mantagills`
  return m
}

/** The deepest mouth ink drawn flat, after the lights (the burro's): the open mouth's palate and floor stretch across the
 * gape, and any shading on them reads as an object inside. */
function flatMouth(material: THREE.Material) {
  const deepest = MOUTH_INKS.length - 1
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      {
        float aa = fwidth(vInk) * 0.75 + 1e-5;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor[${deepest}], 1.0 - smoothstep(uInkBelow[${deepest}] - aa, uInkBelow[${deepest}] + aa, vInk));
      }`,
    )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-flatmouth`
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function mantaSkin(manta: Manta, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = manta.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE_SCALE }))
    const p = stripPaper(manta.tiles, strips, mantaPaper(), { keepOff })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(manta.tiles, tiles, mantaPaper(), { ink: MOUTH_INKS, bias: true })
  withGills(material, manta.gills, (tiles.relief ?? 0) > 0)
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

/** The animation panel: which clip, and how much of each motion (see swimPose / idlePose / eatPose / somersaultPose). */
const MANTA_ANIM: AnimSpec = {
  pinata: 'manta',
  clips: [
    { key: 'swim', label: 'Swim (fly)' },
    { key: 'idle', label: 'Idle (hover)' },
    { key: 'eat', label: 'Eat (plankton)' },
    { key: 'somersault', label: 'Somersault' },
  ],
  duration: 8,
  channels: [
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'wave', label: 'Wave (tip lag)', value: 1 },
    { key: 'body', label: 'Body', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'lobes', label: 'Lobes', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { swim: swimPose, idle: idlePose, eat: eatPose, somersault: somersaultPose } as const

/** the plankton: paper confetti specks in a cloud ahead of the mouth (rest frame, from the mouth), drawn in over the
 * feed, each at its own moment */
const PLANKTON = { count: 70, size: 0.02, ahead: 0.45, radius: [0.22, 0.08, 0.22] as V3, rush: 0.45, colors: ['#ee2a8a', '#1cbdbd', '#fb9a1a', '#fdf6e4', '#8fd14f'] }

function planktonMesh() {
  const geo = new THREE.PlaneGeometry(PLANKTON.size, PLANKTON.size * 0.8)
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  const mesh = new THREE.InstancedMesh(geo, mat, PLANKTON.count)
  mesh.frustumCulled = false
  const rand = (i: number, k: number) => {
    const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  const color = new THREE.Color()
  const specks = Array.from({ length: PLANKTON.count }, (_, i) => {
    mesh.setColorAt(i, color.set(PLANKTON.colors[i % PLANKTON.colors.length]!))
    // a point in the cloud (a squashed ball), when it's drawn in, and its tumble
    const a = rand(i, 1) * Math.PI * 2
    const b = Math.acos(2 * rand(i, 2) - 1)
    const r = Math.cbrt(rand(i, 3))
    return {
      p: new THREE.Vector3(Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r, Math.sin(b) * Math.sin(a) * r),
      at: EAT_TIMES.from + (EAT_TIMES.to - EAT_TIMES.from - PLANKTON.rush) * rand(i, 4),
      spin: new THREE.Euler(rand(i, 5) * 6, rand(i, 6) * 6, rand(i, 7) * 6),
    }
  })
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return { mesh, specks, dispose: () => (geo.dispose(), mat.dispose()) }
}

export type MantaMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function MantaBody({ mesh, ...props }: BodyProps & { mesh: MantaMesh }) {
  const manta = useBaked('manta', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return manta ? <MantaModel {...props} manta={manta} /> : null
}

function MantaModel({ cfg, freeze, at, manta, paper, flaps, look, tileLook, anim }: BodyProps & { manta: Manta }) {
  const rig = useMemo(() => {
    const skin = mantaSkin(manta, paper, look, tileLook)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = manta.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : manta.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(manta.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(manta.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = manta.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: manta.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the lower jaw: the same paper, its own solid on the jaw bone
    const jaw = new THREE.SkinnedMesh(manta.jaw, skin.material)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    const rakerMaterial = new THREE.MeshBasicMaterial({ color: RAKER_COLOR, side: THREE.DoubleSide })
    const rakers = new THREE.SkinnedMesh(manta.rakers, rakerMaterial)
    rakers.bind(skeleton, body.bindMatrix)
    rakers.frustumCulled = false
    const plankton = planktonMesh()
    const group = new THREE.Group()
    group.add(body, jaw, rakers, plankton.mesh, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      rakerMaterial.dispose()
      plankton.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, plankton, dispose }
  }, [manta, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      manta.body.dispose()
      manta.jaw.dispose()
      manta.rakers.dispose()
    },
    [manta],
  )

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.manta.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.manta.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    const glide = new THREE.Matrix4().makeTranslation(0, YC, 0).multiply(new THREE.Matrix4().makeRotationZ(cfg.manta.pitch ?? 0)).multiply(new THREE.Matrix4().makeTranslation(0, -YC, 0))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.multiply(glide).invert())
  }, [cfg])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(
    () => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), m: new THREE.Matrix4(), e: new THREE.Quaternion(), s: new THREE.Vector3(), eu: new THREE.Euler() }),
    [],
  )
  // Each eye is hidden only once it has turned well away from the live camera, checked every frame (orbiting and
  // turns never leave an eye missing); its lid goes with it (it's inside the eye's group).
  const updateEyes = (camera: THREE.Camera) => {
    const w = tmp
    rig.headAttach.getWorldQuaternion(w.q)
    manta.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  /** the plankton: a cloud drifting in ahead of the mouth, each speck rushing into it at its own moment */
  const placePlankton = (clip: string, u: number, show: boolean) => {
    const pk = rig.plankton
    pk.mesh.visible = show && clip === 'eat' && u < EAT_TIMES.to + 0.2
    if (!pk.mesh.visible) return
    const w = tmp
    // the mouth (it rides the head), in the model's space
    w.a.set(...manta.mouth).applyMatrix4(rig.headAttach.matrixWorld)
    rig.group.worldToLocal(w.a)
    // the cloud drifts toward the mouth as the manta swims into it
    const near = 1 - Math.min(1, u / EAT_TIMES.from)
    const cx = w.a.x + PLANKTON.ahead + 0.5 * near * near
    pk.specks.forEach((sp, i) => {
      const k = Math.min(1, Math.max(0, (u - sp.at) / PLANKTON.rush))
      const e = k * k
      w.p.set(cx + sp.p.x * PLANKTON.radius[0], w.a.y + sp.p.y * PLANKTON.radius[1], w.a.z + sp.p.z * PLANKTON.radius[2])
      // swirling a little in the cloud, then drawn in (into the mouth, past its lips)
      w.p.y += 0.015 * Math.sin(u * 2.3 + i)
      w.p.lerp(w.s.set(w.a.x - 0.08, w.a.y, w.a.z * 0.6), e)
      const sc = k >= 1 ? 0.0001 : 1 - 0.5 * e
      w.e.setFromEuler(w.eu.set(sp.spin.x + u * 3, sp.spin.y + u * 2, sp.spin.z))
      w.m.compose(w.p, w.e, w.to.set(sc, sc, sc))
      pk.mesh.setMatrixAt(i, w.m)
    })
    pk.mesh.instanceMatrix.needsUpdate = true
  }

  const shadow = useRef<THREE.Mesh>(null)
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { wings: v.wings ?? 1, wave: v.wave ?? 1, body: v.body ?? 1, tail: v.tail ?? 1, lobes: v.lobes ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'swim'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? FROZEN : CLIPS[clip](time, freeze ? undefined : amount)
    applyPose(rig.bones, pose, manta.pivots)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen pose keeps them open
    updateLids(still ? 0 : blinkAt(time))
    const u = (time * (freeze ? 1 : amount.rate)) % EAT_TIMES.period
    placePlankton(clip, u, !still)
    if (shadow.current && shadowMat.current) {
      // the shadow fades and spreads as it rises (the somersault), and follows it forward
      const k = 1 + pose.bob * 0.6
      shadow.current.scale.set(k, 1, k)
      shadow.current.position.x = -0.25 + pose.fwd
      shadowMat.current.opacity = 0.2 / (1 + pose.bob * 2)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.manta.pos} rotation-y={cfg.manta.yaw}>
      <group position-y={YC} rotation-z={cfg.manta.pitch ?? 0}>
        <group position-y={-YC}>
          <primitive object={rig.group} />
          {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old head */}
          <Fragment key={rig.group.uuid}>
            {createPortal(
              manta.eyes.map((e, i) => (
                <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
                  <Eye e={e} cam={camLocal} style={EYE_STYLE} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
                </group>
              )),
              rig.headAttach,
            )}
          </Fragment>
        </group>
      </group>
      <mesh ref={shadow} position={[-0.25, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.3, manta.span * 1.9]} />
        <meshBasicMaterial ref={shadowMat} map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function MantaStage({
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
  cam,
  target,
}: {
  view: MantaView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: MantaMesh
  knobs?: string
  /** the animation to start with (swim | idle | eat | somersault) */
  clip?: string
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = VIEWS[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  const { controls: anim, panel } = useAnimControls(MANTA_ANIM, { hidden: freeze, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <MantaBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
