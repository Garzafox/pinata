// PROTOTYPE — el gorila on a plain stage (?view=side|threequarter|front|withfox, ?palette=lomo|azul|ciruela,
// ?clip=walk|idle|eat|chestbeat, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z:
// any camera), with the animation panel. Same paper, lights and eye as the fox and the burro so they read as one world;
// `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
// The eat clip's leafy stem is a small paper prop (two draw calls), shown for that clip only: it stands on the ground
// until the right fist grips it, then rides the fist up to the mouth and back down. The upper canines (one draw call)
// ride the head and grow out of the upper lip only while the jaw is open.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, flapMesh } from '../paper/flaps'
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
  EAT,
  EAT_T,
  FROZEN,
  GORILA_PAPER,
  type Gorila,
  type GorilaAmount,
  type GorilaPose,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  CANINE,
  type PaletteKey,
  type Pivots,
  REGIONS,
  SPEC,
  STEM,
  applyPose,
  beatPose,
  blinkAt,
  eatPose,
  gorilaPivots,
  idlePose,
  walkPose,
} from './gorila'
import s from './Gorila.module.css'

export type GorilaView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the gorila stands (world) and its heading (rad about y; 0 = face toward +x) */
  gorila: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the gorila's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/**
 * Big warm-brown cartoon eyes under the brow shelf, one slim plum rim lining the socket's lip (the vaca's seating),
 * looking ahead, with a small level lid in the face's dark (calm, not sleepy). Half the segments, front halves only,
 * merged: 2 draw calls each.
 */
/** the iris's colour: honey (miel), the user's pick (?iris=<hex> tries another) */
const IRIS = '#a8641c'

const eyeStyle = (scale: number, iris = IRIS): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.9,
  pupil: 0.56,
  // the upper lid, in the face's turquoise: tucked up under the brow at rest, it comes down over the eye to blink
  // (full depth: flattened, it sat inside the eyeball and never showed)
  lid: { color: '#1cbdbd', cover: 0.14, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#3a2438', '#f4a7b9'],
  rimTube: 0.0028,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: iris,
  slide: 1,
  converge: 0.35,
  detail: 0.5,
  front: true,
})

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.02
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const GREEN = '#e3efd6'

const VIEWS: Record<GorilaView, ViewConfig> = {
  side: { bg: GREEN, cam: [0.1, 0.92, 5.4], target: [0.12, 0.7, 0], fov: 30, gorila: AT_ORIGIN, fox: null, headYaw: 0.15 },
  threequarter: { bg: GREEN, cam: [3.4, 2.0, -3.5], target: [0.16, 0.7, 0], fov: 30, gorila: AT_ORIGIN, fox: null, headYaw: -0.2 },
  front: { bg: GREEN, cam: [5.8, 1.2, 0], target: [0, 0.72, 0], fov: 27, gorila: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#9fd0ee',
    // near eye level, so their heights compare honestly
    cam: [-1.0, 1.4, -7.4],
    target: [-1.0, 0.65, -0.5],
    fov: 37,
    gorila: { pos: [0.3, 0, -0.5], yaw: 0 },
    // beside the gorila's hindquarters, at the same depth, both facing the same way
    fox: [-2.3, 0, -0.5],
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

/** The deepest band of MOUTH_INK (the inside of the open mouth) drawn flat, after the lights: opened, the slab's walls
 * stretch, and any shading on them reads as a shape in there (the burro's lesson). */
function flatMouth(material: THREE.Material) {
  const deepest = MOUTH_INK.length - 1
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
function gorilaSkin(g: Gorila, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const bare = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
  const colors = GORILA_PAPER(g.palette)
  if (paper === 'strips') {
    const keepOff = g.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(g.tiles, strips, colors, { keepOff, bare })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(g.tiles, tiles, colors, { bare, ink: MOUTH_INK, shade: true, bias: true, line: true })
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

/** The upper canines: two small ivory cones (few segments, one draw call) hanging from their roots inside the upper
 * lip (rest pose; the head is level, so down is −y); the stage slides them up into the lip as the jaw shuts. */
function canineMesh(roots: V3[]) {
  const parts = roots.map((r) => {
    const g = new THREE.ConeGeometry(CANINE.r, CANINE.len, 6, 1)
    // tip down, root at r
    g.rotateX(Math.PI)
    g.translate(r[0], r[1] - CANINE.len / 2, r[2])
    return g
  })
  const geo = mergeGeometries(parts)!
  for (const g of parts) g.dispose()
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#f3ead2', roughness: 0.6 }))
  return mesh
}

/** Leaf and stalk greens (paper colours). */
const STEM_GREENS = ['#3cb44a', '#2e9a45', '#62c85a', '#9ad34a']

/**
 * The eat clip's leafy stem, its origin where the fist grips it (STEM.grip above its foot): a slim stalk (two crossed
 * tapering ribbons) and paper leaves in pairs up it; the top tuft of leaves (the part the gorila strips off) is its
 * own mesh, hidden once eaten. Plain paper colour, both faces; one draw call each.
 */
function leafyStem() {
  const stalk: number[] = []
  const stalkCol: number[] = []
  const top: number[] = []
  const topCol: number[] = []
  const c = new THREE.Color()
  let seed = 11
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const y0 = -STEM.grip
  const y1 = STEM.h - STEM.grip
  const push = (pos: number[], col: number[], vs: THREE.Vector3[], color: string, k = 1) => {
    c.set(color).multiplyScalar(k)
    for (const v of vs) {
      pos.push(v.x, v.y, v.z)
      col.push(c.r, c.g, c.b)
    }
  }
  for (const a of [0, Math.PI / 2]) {
    const sx = Math.cos(a)
    const sz = Math.sin(a)
    const w0 = 0.008
    const w1 = 0.004
    const A = new THREE.Vector3(-sx * w0, y0, -sz * w0)
    const B = new THREE.Vector3(sx * w0, y0, sz * w0)
    const C = new THREE.Vector3(sx * w1, y1, sz * w1)
    const D = new THREE.Vector3(-sx * w1, y1, -sz * w1)
    push(stalk, stalkCol, [A, B, C, A, C, D], '#4f8f3a')
  }
  // leaves: a diamond each, from the stalk out and up, in pairs turning round the stem
  const leaves = 11
  for (let i = 0; i < leaves; i++) {
    const t = i / (leaves - 1)
    const y = y1 - STEM.leaves * 1.4 + t * STEM.leaves * 1.4 + (i === leaves - 1 ? 0.01 : 0)
    const th = i * 2.4 + rand() * 0.4
    const out = new THREE.Vector3(Math.cos(th), 0, Math.sin(th))
    const up = 0.55 + rand() * 0.5 + (i === leaves - 1 ? 1.5 : 0)
    const len = 0.07 + rand() * 0.035
    const dir = out.clone().multiplyScalar(1).add(new THREE.Vector3(0, up, 0)).normalize()
    const across = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(0.018 + rand() * 0.008)
    const base = new THREE.Vector3(0, y, 0)
    const mid = base.clone().addScaledVector(dir, len * 0.45)
    const tip = base.clone().addScaledVector(dir, len)
    const color = STEM_GREENS[i % STEM_GREENS.length]!
    const k = 0.9 + rand() * 0.16
    // the top tuft (the part it eats) is its own mesh
    const [pos, col] = y > y1 - STEM.leaves ? [top, topCol] : [stalk, stalkCol]
    push(pos, col, [base, mid.clone().add(across), tip, base, tip, mid.clone().sub(across)], color, k)
  }
  const mesh = (pos: number[], col: number[]) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.computeVertexNormals()
    return geo
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 })
  const group = new THREE.Group()
  const stalkMesh = new THREE.Mesh(mesh(stalk, stalkCol), material)
  const topMesh = new THREE.Mesh(mesh(top, topCol), material)
  group.add(stalkMesh, topMesh)
  return {
    group,
    top: topMesh,
    dispose: () => {
      stalkMesh.geometry.dispose()
      topMesh.geometry.dispose()
      material.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / beatPose). */
const GORILA_ANIM: AnimSpec = {
  pinata: 'gorila',
  clips: [
    { key: 'walk', label: 'Knuckle-walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'chestbeat', label: 'Chest-beat' },
  ],
  duration: 7,
  channels: [
    { key: 'arms', label: 'Arms', value: 1 },
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'sway', label: 'Shoulder sway', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: GorilaAmount | undefined, pv: Pivots) => GorilaPose
const CLIPS: Record<string, ClipFn> = {
  walk: (t, y, a) => walkPose(t, y, a),
  idle: (t, y, a) => idlePose(t, y, a),
  eat: (t, y, a, pv) => eatPose(t, y, a, pv),
  chestbeat: (t, y, a, pv) => beatPose(t, y, a, pv),
}

export type GorilaMesh = 'simple' | 'full'

interface BodyProps {
  palette: PaletteKey
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: GorilaMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  /** the iris's colour, or the default */
  iris?: string
}

function GorilaBody({ mesh, ...props }: BodyProps) {
  const g = useBaked('gorila', props.palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return g ? <GorilaModel {...props} gorila={g} /> : null
}

function GorilaModel({ cfg, freeze, at, gorila, paper, flaps, wire, look, tileLook, anim, iris }: Omit<BodyProps, 'mesh'> & { gorila: Gorila }) {
  const spec = SPEC
  const pv = useMemo(() => gorilaPivots(spec), [spec])
  const eye = useMemo(() => eyeStyle(spec.eye.scale, iris), [spec, iris])
  const rig = useMemo(() => {
    const skin = gorilaSkin(gorila, paper, look, tileLook, spec.eye.scale)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv.pivot[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv.pivot[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(gorila.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(gorila.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(gorila.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const grp = new THREE.Group()
      const p = pv.pivot[i]!
      grp.position.set(-p[0], -p[1], -p[2])
      bone.add(grp)
      return grp
    })
    const flapMeshes: THREE.InstancedMesh[] = []
    if (flaps)
      bones.forEach((_, i) => {
        const list = gorila.flaps[i]!
        if (!list.length) return
        const m = flapMesh(list, OUTLINE.look)
        attach[i]!.add(m)
        flapMeshes.push(m)
      })
    const canines = canineMesh(gorila.canines)
    attach[HEAD_BONE]!.add(canines)
    const group = new THREE.Group()
    group.add(body, ...shells)
    const dispose = () => {
      canines.geometry.dispose()
      ;(canines.material as THREE.Material).dispose()
      skin.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, handAttach: attach[10]!, canines, dispose }
  }, [gorila, paper, flaps, wire, look, tileLook, pv, spec])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => gorila.body.dispose(), [gorila])

  // the camera in the gorila's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.gorila.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.gorila.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    gorila.eyes.forEach((e, i) => {
      const grp = eyeGroups.current[i]
      if (!grp) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      grp.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const stem = useMemo(() => leafyStem(), [])
  useEffect(() => () => stem.dispose(), [stem])
  const fist = useMemo(() => ({ v: new THREE.Vector3(), rest: new THREE.Vector3(...pv.fist[1]) }), [pv])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount: GorilaAmount = {
      arms: v.arms ?? 1,
      legs: v.legs ?? 1,
      head: v.head ?? 1,
      jaw: v.jaw ?? 1,
      sway: v.sway ?? 1,
      bob: v.bob ?? 1,
      rate: v.rate ?? 1,
    }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount, pv)
    applyPose(rig.bones, pose, pv)
    // the canines out of the upper lip only as the jaw opens (shut, they are slid up inside it)
    const open = THREE.MathUtils.smoothstep(pose.jaw, 0.06, 0.26)
    rig.canines.visible = open > 0
    rig.canines.position.y = (1 - open) * CANINE.len
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the stem: only for the eat clip; on the ground until gripped, then in the right fist, its eaten top gone
    const eating = clip === 'eat' && !(freeze && at === undefined)
    stem.group.visible = eating
    if (eating) {
      const u = (time * (freeze ? 1 : amount.rate)) % EAT
      const held = u > EAT_T.grip && u < EAT_T.down
      if (held) {
        fist.v.copy(fist.rest).applyMatrix4(rig.handAttach.matrixWorld)
        rig.group.worldToLocal(fist.v)
        stem.group.position.copy(fist.v)
        // the stalk leans back a little toward the mouth as it comes up
        stem.group.rotation.set(0, 0, 0.2 * THREE.MathUtils.smoothstep(u, EAT_T.grip, EAT_T.mouth))
      } else {
        stem.group.position.set(STEM.at[0], STEM.grip, STEM.at[2])
        stem.group.rotation.set(0, 0, 0)
      }
      stem.top.visible = !(u > EAT_T.pull - 0.1)
    }
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.gorila.pos} rotation-y={cfg.gorila.yaw}>
      <primitive object={rig.group} />
      <primitive object={stem.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          gorila.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.9, 1.2]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function GorilaStage({
  view,
  palette = 'lomo',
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
  iris,
}: {
  view: GorilaView
  palette?: PaletteKey
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: GorilaMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | chestbeat) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
  /** the iris's colour as a hex (no #), to try colours */
  iris?: string
}) {
  const cfg = useMemo(() => {
    const v = (s: string | undefined) => {
      const n = s?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(GORILA_ANIM, { hidden: freeze, clip })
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
      <Canvas key={`${view}-${palette}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <GorilaBody palette={palette} cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} iris={iris && /^[0-9a-f]{6}$/i.test(iris) ? `#${iris}` : undefined} />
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
