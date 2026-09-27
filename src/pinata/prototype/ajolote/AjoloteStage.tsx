// PROTOTYPE — el ajolote on a plain stage (?view=side|threequarter|front|top|withfox, ?clip=walk|swim|idle|eat, ?freeze=1;
// ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` sets it next to
// the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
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
import {
  AJOLOTE_PAPER,
  type Ajolote,
  BARE_REGIONS,
  type Filament,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  EAT,
  FROZEN,
  HEAD_BONE,
  HEAD_K,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  WORM,
  WORM_MOUTH,
  applyPose,
  eatPose,
  eatWorm,
  idlePose,
  swimPose,
  walkPose,
} from './ajolote'
import s from './Ajolote.module.css'

export type AjoloteView = 'side' | 'threequarter' | 'front' | 'top' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the ajolote stands (world) and its heading (rad about y; 0 = snout toward +x) */
  ajolote: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the head's turn for this camera (+ = toward its left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the gill stalks (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** Small shiny beads, nearly all dark iris with a sliver of white, set back toward the gills (see EYE_SPOT in
 * ./ajolote.ts); they shrink with the head (HEAD_K). */
const EYE: EyeStyle = {
  scale: 0.62 * HEAD_K,
  mound: false,
  iris: 0.86,
  rim: 'pink',
  // looking where it goes, so orbiting never leaves the pupils rolled toward where the camera started
  gaze: 'forward',
  // one slim rim, a deep berry (the body's hue, darker), hugging the eyeball
  rimColors: ['#8a2458', '#f59cc8'],
  rimTube: 0.0055,
  rimRadius: 0.06,
  innerTube: 0,
  irisColor: '#1c0a14',
  slide: 0.25,
}

/** Square, tile-sized paper flaps at the silhouette only — the burro's: a sparse, aligned fringe (see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** how much of the gill filaments' own colour they give off: thin strips seen from any side stay bright magenta,
 * coral and yellow instead of darkening to olive in shade */
const GILL_GLOW = 0.5

/**
 * The gills' filaments: one instanced mesh of thin paper strips. The strip is a unit ribbon along +y (x across it),
 * widest a little above its root and tapering to a fine point, bent along z by y² (its curl); each instance's matrix
 * is its frame's columns (see Filament), so the bend can point anywhere. Both sides are lit as the outer face, and
 * each strip gives off part of its own colour, so thin strips seen from any side stay bright magenta, coral and yellow
 * instead of darkening to olive in shade.
 */
function filamentMesh(list: Filament[]) {
  const g = new THREE.PlaneGeometry(1, 1, 1, 8)
  g.translate(0, 0.5, 0)
  const pos = g.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const k = pos.getY(i)
    // a slim feather-barb outline: full just above the root, a fine point at the tip
    pos.setX(i, pos.getX(i) * (0.8 + 0.9 * k * (1 - k) * 2) * (1 - 0.85 * k ** 1.6))
    pos.setZ(i, k * k)
    const shade = 0.86 + 0.2 * k
    colors.set([shade, shade, shade], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'),
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n        totalEmissiveRadiance += diffuseColor.rgb * ${GILL_GLOW.toFixed(3)};`,
      )
  }
  material.customProgramCacheKey = () => `ajolote-filaments-${GILL_GLOW}`
  const mesh = new THREE.InstancedMesh(g, material, Math.max(1, list.length))
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  list.forEach((f, i) => {
    m.set(f.x[0], f.y[0], f.z[0], f.p[0], f.x[1], f.y[1], f.z[1], f.p[1], f.x[2], f.y[2], f.z[2], f.p[2], 0, 0, 0, 1)
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, c.setRGB(f.color[0] / 255, f.color[1] / 255, f.color[2] / 255, THREE.SRGBColorSpace))
  })
  mesh.count = list.length
  mesh.frustumCulled = false
  return mesh
}

/** an eye shows while its facing · the direction to the camera is above this. Below zero: the eyes sit on the head's
 * top sides, so from three-quarter and above the far eye still shows over the crown (the head hides the rest of it);
 * only once it has turned well away is it hidden, so its iris can't poke through the far outline */
const EYE_HIDE = -0.3

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<AjoloteView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [-0.12, 0.5, 3.15], target: [-0.12, 0.27, 0], fov: 30, ajolote: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: '#ffffff', cam: [2.3, 1.35, 2.5], target: [-0.06, 0.24, 0], fov: 30, ajolote: AT_ORIGIN, fox: null, headYaw: 0.1 },
  front: { bg: '#ffffff', cam: [2.9, 0.62, 0], target: [0.1, 0.3, 0], fov: 30, ajolote: AT_ORIGIN, fox: null, headYaw: 0 },
  top: { bg: '#ffffff', cam: [1.1, 3.3, 0.35], target: [-0.12, 0.2, 0], fov: 30, ajolote: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [1.35, 1.8, 5.7],
    target: [-0.6, 0.5, 0],
    fov: 34,
    // at the same depth (the same distance from the camera), both facing the same way, seen three-quarter from the
    // front-left: the ajolote a little ahead of the fox
    ajolote: { pos: [0.6, 0, -0.56], yaw: 0 },
    fox: [-1.35, 0, 0],
    headYaw: 0.1,
  },
}

/** The animation panel: which clip, and how much of each motion (see walkPose / swimPose / idlePose). */
const AJOLOTE_ANIM: AnimSpec = {
  pinata: 'ajolote',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'swim', label: 'Swim' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
  ],
  duration: EAT,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'body', label: 'Body bend', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'gills', label: 'Gills', value: 1 },
    { key: 'bob', label: 'Bob / breath', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'swim', 'eat'] },
  ],
}

const CLIPS = { walk: walkPose, swim: swimPose, idle: idlePose, eat: eatPose } as const

/** the worm's segments, head (the end nearest the mouth, sucked in first) to tail */
const WORM_SEGS = 14
/** its paper colours: an earthworm's red-brown, the saddle band a paler pink */
const WORM_COLORS = ['#b8455c', '#a93c52']
const WORM_SADDLE = '#e0788c'

/**
 * The worm for the eat clip: a chain of small faceted beads (paper balls, flat shaded) lying on the ground in front of
 * the ajolote, crawling on the spot. `update` lays it out for the meal's moment: each bead slides into the mouth
 * (`mouth`, ajolote space) along its own share of the slurp, head first, shrinking as it goes in, like a noodle.
 */
function wormMesh() {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const material = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true })
  const mesh = new THREE.InstancedMesh(g, material, WORM_SEGS)
  const c = new THREE.Color()
  for (let i = 0; i < WORM_SEGS; i++) mesh.setColorAt(i, c.set(i === 4 || i === 5 ? WORM_SADDLE : WORM_COLORS[i % 2]!))
  mesh.frustumCulled = false
  const along = new THREE.Vector3(Math.cos(WORM.heading), 0, Math.sin(WORM.heading))
  const across = new THREE.Vector3(-along.z, 0, along.x)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const p = new THREE.Vector3()
  const sc = new THREE.Vector3()
  const update = (slurp: number, size: number, wriggle: number, mouth: THREE.Vector3) => {
    for (let i = 0; i < WORM_SEGS; i++) {
      const k = i / (WORM_SEGS - 1)
      // an S on the ground, crawling (the wave runs down it)
      p.set(...WORM.c)
        .addScaledVector(along, WORM.len * (0.5 - k))
        .addScaledVector(across, 0.018 * Math.sin(2 * Math.PI * 1.1 * k - wriggle))
      // plump in the middle, a blunt head, a thin tail
      const r = WORM.r * size * (0.75 + 0.35 * Math.sin(Math.PI * Math.min(1, k * 1.15))) * (1 - 0.3 * k)
      p.y = r * 0.85
      // its own share of the slurp: the head goes first, the tail last
      const s = Math.min(1, Math.max(0, slurp * 1.8 - k * 0.8))
      const e = s * s * (3 - 2 * s)
      p.lerp(mouth, e)
      sc.setScalar(r * (1 - 0.7 * e) * (s >= 1 ? 0 : 1))
      m.compose(p, q, sc)
      mesh.setMatrixAt(i, m)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update, dispose: () => (g.dispose(), material.dispose()) }
}

/**
 * The deepest band of MOUTH_INK (the back of the open mouth) drawn flat, after the lights: when the jaw drops, that
 * part of the skin stretches into sheets across the mouth, and any shading on them (even near black) reads as a shape
 * in there. Flat, it is just the dark of a hollow. (The burro's.)
 */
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
function ajoloteSkin(ajolote: Ajolote, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  if (paper === 'strips') {
    const keepOff = ajolote.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(ajolote.tiles, strips, AJOLOTE_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(ajolote.tiles, tiles, AJOLOTE_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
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
export type AjoloteMesh = 'simple' | 'full'

function AjoloteBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  mesh: AjoloteMesh
}) {
  const ajolote = useBaked('ajolote', EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return ajolote ? <AjoloteModel {...props} ajolote={ajolote} /> : null
}

function AjoloteModel({
  cfg,
  freeze,
  at,
  ajolote,
  paper,
  flaps,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  ajolote: Ajolote
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const rig = useMemo(() => {
    const skin = ajoloteSkin(ajolote, paper, look, tileLook, EYE.scale)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(ajolote.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(ajolote.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = BONE_PIVOT[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone; the gills' filaments hang under their own bones
    const flapMeshes: THREE.InstancedMesh[] = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: ajolote.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    if (flaps)
      bones.forEach((_, i) => {
        if (!ajolote.cards[i]!.length) return
        const m = filamentMesh(ajolote.cards[i]!)
        attach[i]!.add(m)
        flapMeshes.push(m)
      })
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [ajolote, paper, flaps, look, tileLook, EYE.scale])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => ajolote.body.dispose(), [ajolote])

  // the camera in the ajolote's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.ajolote.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.ajolote.yaw),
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
    ajolote.eyes.forEach((e, i) => {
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

  const worm = useMemo(() => wormMesh(), [])
  useEffect(() => () => worm.dispose(), [worm])
  const mouth = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, body: v.body ?? 1, tail: v.tail ?? 1, head: v.head ?? 1, gills: v.gills ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    // frozen: the rest pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? at : anim.time
    const pose = time === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // the worm only shows for the eat clip (not under the frozen rest pose); the strike sucks it into the mouth, which
    // rides the head (the ajolote's own space is the rig group's)
    worm.mesh.visible = clip === 'eat' && time !== undefined
    if (worm.mesh.visible) {
      const w = eatWorm(time!, freeze ? undefined : amount)
      mouth.set(...WORM_MOUTH).applyMatrix4(rig.headAttach.matrixWorld)
      rig.group.worldToLocal(mouth)
      worm.update(w.slurp, w.size, w.wriggle, mouth)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.ajolote.pos} rotation-y={cfg.ajolote.yaw}>
      <primitive object={rig.group} />
      <primitive object={worm.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          ajolote.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh position={[-0.12, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.9, 0.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#40203a" />
      </mesh>
    </group>
  )
}

/** A soft round shadow on the ground under the fox, so it stands on the same ground as the ajolote. */
/**
 * An ajolote standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its
 * eyes toward the camera at `cam`: for scenes with many piñatas (/prototype/stress). Built with the three-quarter
 * page's arguments, so it shares that page's baked model.
 */
export function AjolotePinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: AjoloteMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, ajolote: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <AjoloteBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

function FoxShadow() {
  const tex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[-0.3, 0.003, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[2.4, 1.1]} />
      <meshBasicMaterial map={tex} transparent opacity={0.22} depthWrite={false} color="#40203a" />
    </mesh>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function AjoloteStage({
  view,
  freeze,
  paper,
  flaps,
  knobs,
  clip,
  mesh = 'simple',
  at,
  cam,
  target,
}: {
  view: AjoloteView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: AjoloteMesh
  knobs?: string
  /** the animation to start with (walk | swim | idle | eat) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (s: string | undefined) => {
      const n = s?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  // frozen (screenshots): no panel, the rest pose
  const { controls: anim, panel } = useAnimControls(AJOLOTE_ANIM, { hidden: freeze, clip })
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
        <AjoloteBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} mesh={mesh} />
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
