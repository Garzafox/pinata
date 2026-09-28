// PROTOTYPE — el elefante on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|trumpet,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera; ";"
// separates too, for the shoot script), with the animation panel.
// ?variant=A|B|C picks the shape (also picked in the panel, which swaps the model in place) and ?palette=A|B|C the
// colours (default: the variant's own), each pairing baked on its own (see ./elefante.ts).
// Same paper, lights and eye as the fox, the vaca and the oso so they read as one world; `withfox` stands it next to
// the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
// The eat clip's grass is a paper tuft (../paper/grass.ts) in front of the fore feet, shown only for that clip, and a
// bunch of it rides the trunk's tip from the grasp to the mouth.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import { grassTuft } from '../paper/grass'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EAT_T,
  ELEFANTE_VARIANTS,
  type Elefante,
  type ElefanteAmount,
  type ElefantePose,
  type ElefanteVariant,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  TRUNK_BONE,
  TRUNK_BONES,
  TUFT_H,
  applyPose,
  blinkAt,
  eatPose,
  elefantePalette,
  elefantePaper,
  idlePose,
  trumpetPose,
  walkPose,
} from './elefante'
import s from './Elefante.module.css'

export type ElefanteView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the elefante stands (world) and its heading (rad about y; 0 = trunk toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the elefante's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the tusks, toenails and soles (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * Small, calm eyes (an elephant's are small for its head): a warm brown iris filling most of the eyeball, one slim rim
 * a shade darker than the skin, looking ahead, with an upper lid in the skin's colour tucked up out of sight at rest
 * that comes down to blink. Half the segments, front halves only, merged.
 */
const eyeStyle = (scale: number, skin: string, rim: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.86,
  pupil: 0.5,
  lid: { color: skin, cover: 0.16, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: [rim, '#6a5560'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#4a2a18',
  slide: 0.5,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 500,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (low: the eyes sit high on the head's
 * sides and still show over the face from three-quarter views) */
const EYE_HIDE = -0.12

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a warm pale savanna straw the grey, pink and turquoise papers all read against */
const STRAW = '#efe8d4'

const VIEWS: Record<ElefanteView, ViewConfig> = {
  side: { bg: STRAW, cam: [0.3, 1.55, 11.2], target: [0.3, 1.12, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0.1 },
  threequarter: { bg: STRAW, cam: [7.6, 3.6, -7.2], target: [0.3, 1.05, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: STRAW, cam: [13.5, 1.9, 0], target: [0, 1.12, 0], fov: 21, at: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#e9e5d3',
    // near eye level, so their heights compare honestly
    cam: [-0.6, 1.9, -13.2],
    target: [-0.9, 1.15, -0.5],
    fov: 38,
    at: { pos: [0.9, 0, -0.5], yaw: 0 },
    // beside the elefante's hindquarters, at the same depth, both facing the same way
    fox: [-3.2, 0, -0.5],
    headYaw: -0.12,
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

/**
 * The deepest band of MOUTH_INK (the back of the open mouth) drawn flat, after the lights: when the jaw drops, that
 * part of the skin stretches into sheets across the mouth, and any shading on them (even near black) reads as a shape
 * in there (the burro's).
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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function elefanteSkin(e: Elefante, palette: ElefanteVariant, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = e.eyes.map((q) => ({ p: q.p, r: 0.085 * e.eyeScale }))
    const p = stripPaper(e.tiles, strips, elefantePaper(palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(e.tiles, tiles, elefantePaper(palette), { bare: BARE, ink: MOUTH_INK })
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

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / trumpetPose). */
const ELEFANTE_ANIM: AnimSpec = {
  pinata: 'elefante',
  clips: [
    { key: 'walk', label: 'Walk (amble)' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat grass' },
    { key: 'trumpet', label: 'Trumpet' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head & jaw', value: 1 },
    { key: 'trunk', label: 'Trunk', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'trumpet'] },
  ],
}

type Clip = (t: number, headYaw: number, a: ElefanteAmount | undefined, v: ElefanteVariant) => ElefantePose
const CLIPS: Record<string, Clip> = {
  walk: (t, y, a) => walkPose(t, y, a),
  idle: (t, y, a) => idlePose(t, y, a),
  eat: (t, y, a, v) => eatPose(t, y, a, v),
  trumpet: (t, y, a) => trumpetPose(t, y, a),
}

export type ElefanteMesh = 'simple' | 'full'

interface ModelProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function ElefanteBody({ variant, palette, mesh, ...props }: ModelProps & { variant: ElefanteVariant; palette: ElefanteVariant; mesh: ElefanteMesh }) {
  const baked = useBaked('elefante', variant, palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model, with its own shape and colours, stays up until the new one has baked)
  const last = useRef<{ e: Elefante; variant: ElefanteVariant; palette: ElefanteVariant } | null>(null)
  if (baked && last.current?.e !== baked) last.current = { e: baked, variant, palette }
  const shown = last.current
  return shown ? <ElefanteModel {...props} e={shown.e} variant={shown.variant} palette={shown.palette} /> : null
}

function ElefanteModel({ cfg, freeze, at, e, variant, palette, paper, flaps, look, tileLook, anim }: ModelProps & { e: Elefante; variant: ElefanteVariant; palette: ElefanteVariant }) {
  const colors = elefantePalette(palette)
  const eye = useMemo(() => eyeStyle(e.eyeScale, hex(colors.body), hex(colors.body.map((c) => c * 0.45) as [number, number, number])), [e, colors])
  const rig = useMemo(() => {
    const skin = elefanteSkin(e, palette, paper, look, tileLook)
    const pv = e.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(e.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(e.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: e.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    applyPose(bones, FROZEN, e)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, tipAttach: attach[TRUNK_BONE + TRUNK_BONES - 1]!, dispose }
  }, [e, palette, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => e.body.dispose(), [e])

  // the camera in the elefante's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    e.eyes.forEach((q, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...q.n).applyQuaternion(w.q)
      w.p.set(...q.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  // the eat clip's grass: a tuft in front of the fore feet where the trunk's tip reaches it, and a bunch riding the tip
  const grass = useMemo(() => {
    const tuft = grassTuft({ x: e.tip[0] + 0.02, h: TUFT_H[variant] })
    const bunch = grassTuft({ x: 0, h: 0.2 })
    // the bunch sticks out of the curled tip, its blades along the tip's end (rest pose)
    const holder = new THREE.Group()
    holder.position.set(e.tip[0] + 0.02, e.tip[1] - 0.02, e.tip[2])
    holder.rotation.z = -0.7
    holder.add(bunch.mesh)
    bunch.mesh.position.y = -0.08
    holder.visible = false
    const dispose = () => {
      tuft.dispose()
      bunch.dispose()
    }
    return { tuft, bunch, holder, dispose }
  }, [e, variant])
  // (attached in an effect, not the memo: a memo run twice would leave a stray bunch on the tip)
  useEffect(() => {
    rig.tipAttach.add(grass.holder)
    return () => void grass.holder.removeFromParent()
  }, [rig, grass])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: ElefanteAmount = { legs: v.legs ?? 1, head: v.head ?? 1, trunk: v.trunk ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount, variant)
    applyPose(rig.bones, pose, e)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the grass only grows for the eat clip; the bunch rides the tip from the grasp until it's fed in
    const eating = clip === 'eat' && !(freeze && at === undefined)
    grass.tuft.mesh.visible = eating
    const u = (time * (freeze ? 1 : amount.rate)) % EAT
    grass.holder.visible = eating && u > EAT_T.grasp - 0.1 && u < EAT_T.fed - 0.15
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
      <primitive object={grass.tuft.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          e.eyes.map((q, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={q} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.15, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[4.8, 2.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** A soft round shadow under the fox. */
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

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, density: 700, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function ElefanteStage({
  view,
  variant,
  onVariant,
  palette,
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
  view: ElefanteView
  variant: ElefanteVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: ElefanteVariant) => void
  /** the colours (default: the variant's own) */
  palette?: ElefanteVariant
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: ElefanteMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | trumpet) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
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
  const variants = useMemo<AnimVariants>(() => ({ options: ELEFANTE_VARIANTS, value: variant, onChange: (k) => onVariant(k as ElefanteVariant) }), [variant, onVariant])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(ELEFANTE_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const fat = cfg.fox ?? [0, 0, 0]
    const fcam: [number, number, number] = [cfg.cam[0] - fat[0], cfg.cam[1] - fat[1], cfg.cam[2] - fat[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: fcam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 80 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <ElefanteBody cfg={cfg} freeze={freeze} at={at} variant={variant} palette={palette ?? variant} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
