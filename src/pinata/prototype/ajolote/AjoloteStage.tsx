// PROTOTYPE — el ajolote on a plain stage (?view=side|threequarter|front|top|withfox, ?clip=walk|swim|idle, ?freeze=1), with
// the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` sets it next to
// the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with strips).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, flapMesh } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { bakers } from '../paper/bakers'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  AJOLOTE_PAPER,
  type Ajolote,
  BARE_REGIONS,
  type Filament,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  FROZEN,
  HEAD_BONE,
  HEAD_K,
  type HeadKey,
  MOUTH_INK,
  REGIONS,
  applyPose,
  idlePose,
  swimPose,
  walkPose,
} from './ajolote'
import s from './Ajolote.module.css'
import { HeadSwitcher } from './HeadSwitcher'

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
const EYE: EyeStyle = {
  // smaller than the burro's: bright, not bug-eyed, on the wide head
  scale: 1.08,
  mound: false,
  iris: 0.66,
  rim: 'pink',
  // looking where it goes, so orbiting never leaves the pupils rolled toward where the camera started
  gaze: 'forward',
  // one slim rim, a deep berry (the body's hue, darker), hugging the eyeball
  rimColors: ['#8a2458', '#f59cc8'],
  rimTube: 0.0038,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#2a0e1c',
  slide: 0.55,
}

/** PROTOTYPE — each head variant's eyes (see HEADS in ./ajolote.ts; ?variant= picks one). */
/** small shiny beads: nearly all dark iris, a sliver of white */
const BEADY: EyeStyle = { ...EYE, scale: 0.62, iris: 0.86, irisColor: '#1c0a14', rimTube: 0.0055, rimRadius: 0.06, slide: 0.25 }

const EYE_LOOKS: Record<HeadKey, EyeStyle> = {
  A: EYE,
  B: BEADY,
  // big round side eyes, a green iris like the game's
  C: { ...EYE, scale: 1.38, iris: 0.6, irisColor: '#2f7d6a', rimTube: 0.0032, slide: 0.45 },
  // medium, dark blue-grey, round and soft, looking out
  D: { ...EYE, scale: 0.86, iris: 0.76, irisColor: '#1d1a33', rimTube: 0.0045, slide: 0.35 },
  // B's beads on C's dome and D's ball, in each placement
  E: BEADY,
  F: BEADY,
  G: BEADY,
  H: BEADY,
  I: BEADY,
  J: BEADY,
  K: BEADY,
  L: BEADY,
}
/** the eyes shrink with the head (HEAD_K), so they keep their size on the face */
const EYES = Object.fromEntries(Object.entries(EYE_LOOKS).map(([k, e]) => [k, { ...e, scale: e.scale * HEAD_K }])) as Record<HeadKey, EyeStyle>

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
  ],
  duration: 6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'body', label: 'Body bend', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'gills', label: 'Gills', value: 1 },
    { key: 'bob', label: 'Bob / breath', value: 1 },
    { key: 'rate', label: 'Stride rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'swim'] },
  ],
}

const CLIPS = { walk: walkPose, swim: swimPose, idle: idlePose } as const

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
function AjoloteBody(props: {
  cfg: ViewConfig
  freeze: boolean
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  head: HeadKey
}) {
  const ajolote = useBaked('ajolote', bakers.ajolote, EYES[props.head].scale, OUTLINE, props.head)
  return ajolote ? <AjoloteModel {...props} ajolote={ajolote} /> : null
}

function AjoloteModel({
  cfg,
  freeze,
  ajolote,
  paper,
  flaps,
  look,
  tileLook,
  anim,
  head,
}: {
  cfg: ViewConfig
  freeze: boolean
  ajolote: Ajolote
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  head: HeadKey
}) {
  const eye = EYES[head]
  const rig = useMemo(() => {
    const skin = ajoloteSkin(ajolote, paper, look, tileLook, eye.scale)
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
    const flapMeshes: THREE.InstancedMesh[] = []
    if (flaps)
      bones.forEach((_, i) => {
        const meshes = [
          ajolote.flaps[i]!.length ? flapMesh(ajolote.flaps[i]!, OUTLINE.look) : null,
          ajolote.cards[i]!.length ? filamentMesh(ajolote.cards[i]!) : null,
        ]
        for (const m of meshes)
          if (m) {
            attach[i]!.add(m)
            flapMeshes.push(m)
          }
      })
    const group = new THREE.Group()
    group.add(body, ...shells)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [ajolote, paper, flaps, look, tileLook, eye.scale])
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

  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, body: v.body ?? 1, tail: v.tail ?? 1, head: v.head ?? 1, gills: v.gills ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const pose = freeze ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.ajolote.pos} rotation-y={cfg.ajolote.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          ajolote.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} />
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
  variant = 'A',
}: {
  view: AjoloteView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  knobs?: string
  /** the animation to start with (walk | swim | idle) */
  clip?: string
  /** PROTOTYPE: which head and eyes (see HEADS) */
  variant?: HeadKey
}) {
  const cfg = VIEWS[view]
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
      <Canvas key={`${view}-${paper}-${knobs}-${variant}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <AjoloteBody cfg={cfg} freeze={freeze} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} head={variant} />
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
      <HeadSwitcher current={variant} />
    </div>
  )
}
