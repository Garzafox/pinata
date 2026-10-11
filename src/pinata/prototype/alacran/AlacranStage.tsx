// PROTOTYPE — el alacrán on a plain stage (?variant=AA|CA, ?view=side|threequarter|front|withfox|face,
// ?clip=walk|idle|eat|sting, ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// Same paper, lights and eye as the burro and the fox so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the legs' outline flaps and CA's streamers on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  type Alacran,
  type AlacranAmount,
  type AlacranVariant,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EAT_AT,
  EYE_SCALE,
  FROZEN,
  MESH_SIMPLIFY,
  MOUTH_INK,
  PALETTE,
  PALP_BONE,
  REGIONS,
  alacranPaper,
  applyPose,
  blinkAt,
  cricketGrab,
  cricketHeld,
  cricketLeft,
  eatPose,
  idlePose,
  stingPose,
  walkPose,
} from './alacran'
import s from './Alacran.module.css'

export type AlacranView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the alacrán stands (world) and its heading (rad about y; 0 = pincers toward +x) */
  alacran: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the stinger (the mouth is ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const hex = (rgb: [number, number, number]) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`

/**
 * Small, cool eyes (a predator's, the tiburón's lesson): a dark iris filling most of the eyeball, one slim rim a shade
 * darker than the eye patch, looking ahead, and a level upper lid in the patch's colour hooding the iris a little (it
 * comes down to blink). Half the segments, front halves only, merged.
 */
const eyeStyle = (variant: AlacranVariant): EyeStyle => {
  const patch = PALETTE.stripe
  const rim = hex([patch[0] * 0.55, patch[1] * 0.55, patch[2] * 0.55])
  return {
    scale: EYE_SCALE[variant],
    mound: false,
    iris: 0.8,
    pupil: 0.48,
    lid: { color: hex(patch), cover: 0.22, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [rim, '#4a3a40'],
    rimTube: 0.0036,
    rimRadius: 0.06,
    innerTube: 0,
    irisColor: '#24140e',
    slide: 0.5,
    converge: 0.25,
    detail: 0.5,
    front: true,
  }
}
/** the lid's turn about its hinge: open (a little hood) and shut (blinking) */
const LID_TURN = { open: -0.04, shut: 1.4 }

/** Short, square outline flaps on the legs only (fine hairs; see legFlaps in ./alacran.ts), lying close. */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.28,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.026, length: 0.03, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** C's crepe streamers off the telson: long thin curled strips */
const STREAMER_LOOK: FlapLook = { width: 0.026, length: 0.11, curl: 0.35, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this (the eyes sit on top: they still show
 * over the carapace from a little behind) */
const EYE_HIDE = -0.15

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<AlacranView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [0.12, 0.5, 2.5], target: [0.1, 0.17, 0], fov: 30, alacran: AT_ORIGIN, fox: null },
  threequarter: { bg: '#ffffff', cam: [1.6, 1.1, -1.7], target: [0.1, 0.13, 0], fov: 30, alacran: AT_ORIGIN, fox: null },
  front: { bg: '#ffffff', cam: [2.0, 0.6, 0], target: [0.05, 0.15, 0], fov: 30, alacran: AT_ORIGIN, fox: null },
  // the head close, from the front-right and a little above: the eyes, the mound and the chelicerae
  face: { bg: '#ffffff', cam: [1.12, 0.62, -0.3], target: [0.36, 0.1, 0], fov: 30, alacran: AT_ORIGIN, fox: null },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.0, 2.2, -4.9],
    target: [-0.55, 0.62, -1.1],
    fov: 36,
    // a little nearer the camera than the fox, so it reads at its real size next to it
    alacran: { pos: [0.25, 0, -0.85], yaw: 0 },
    fox: [-1.35, 0, -1.4],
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

/** The deepest band of MOUTH_INK (the back of the mouth's pocket) drawn flat, after the lights, as the burro's: any
 * shading in there reads as a shape inside rather than a hollow. */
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
function alacranSkin(model: Alacran, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  if (paper === 'strips') {
    const keepOff = model.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(model.tiles, strips, alacranPaper(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(model.tiles, tiles, alacranPaper(), { bare: BARE, ink: MOUTH_INK })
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

/**
 * The eat clip's paper cricket: a little green-brown body, a round head, two folded jumping legs and two long
 * antennae, plain paper colour, one draw call. Built facing −x (its head toward the alacrán's mouth), its middle at
 * the origin.
 */
function paperCricket() {
  const parts: THREE.BufferGeometry[] = []
  const add = (g: THREE.BufferGeometry, color: string, m: THREE.Matrix4) => {
    const geo = g.index ? g.toNonIndexed() : g
    geo.deleteAttribute('uv')
    geo.applyMatrix4(m)
    const c = new THREE.Color(color)
    const n = (geo.attributes.position as THREE.BufferAttribute).count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(geo)
  }
  const M = (pos: V3, rot: V3, scale: V3) =>
    new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale))
  add(new THREE.SphereGeometry(1, 12, 8), '#6b8a34', M([0.01, 0, 0], [0, 0, 0], [0.075, 0.03, 0.032]))
  add(new THREE.SphereGeometry(1, 10, 8), '#55702a', M([-0.07, 0.008, 0], [0, 0, 0], [0.028, 0.026, 0.027]))
  for (const z of [1, -1]) {
    // the jumping legs: a thigh up and back, a shin back down
    add(new THREE.CylinderGeometry(0.009, 0.006, 0.08, 6), '#7d9a3c', M([0.04, 0.03, z * 0.03], [z * 0.3, 0, -1.0], [1, 1, 1]))
    add(new THREE.CylinderGeometry(0.005, 0.004, 0.075, 5), '#4c6224', M([0.075, 0.0, z * 0.04], [z * 0.2, 0, 0.7], [1, 1, 1]))
    // an antenna sweeping back over the body
    add(new THREE.CylinderGeometry(0.0025, 0.0018, 0.12, 4), '#3e2e1c', M([-0.07, 0.05, z * 0.03], [z * 0.5, 0, -0.5], [1, 1, 1]))
  }
  const geo = mergeGeometries(parts)!
  // a little under its built size: small enough that the parted jaws show round its head
  geo.scale(0.85, 0.85, 0.85)
  geo.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
  const mesh = new THREE.Mesh(geo, material)
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      material.dispose()
      for (const p of parts) p.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / stingPose). */
const ALACRAN_ANIM: AnimSpec = {
  pinata: 'alacran',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'sting', label: 'Sting strike' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'palps', label: 'Pincers', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'mouth', label: 'Chelicerae', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'sting'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, sting: stingPose } as const

export type AlacranMesh = 'simple' | 'full'

const VARIANTS: { key: AlacranVariant; label: string }[] = [
  { key: 'AA', label: 'AA · Rayado' },
  { key: 'CA', label: 'CA · De fiesta (rayado)' },
]

interface BodyProps {
  cfg: ViewConfig
  variant: AlacranVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function AlacranBody({ mesh, ...props }: BodyProps & { mesh: AlacranMesh }) {
  const model = useBaked('alacran', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return model ? <AlacranModel {...props} model={model} /> : null
}

function AlacranModel({ cfg, variant, freeze, at, model, paper, flaps, look, tileLook, anim }: BodyProps & { model: Alacran }) {
  const eye = useMemo(() => eyeStyle(variant), [variant])
  const rig = useMemo(() => {
    const skin = alacranSkin(model, paper, look, tileLook, eye.scale)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = model.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : model.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(model.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(model.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = model.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) => [
            { flaps: model.flaps[i]!, look: OUTLINE.look, parent: attach[i]! },
            { flaps: model.cards[i]!, look: STREAMER_LOOK, parent: attach[i]! },
          ]),
        )
      : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, attach, dispose }
  }, [model, paper, flaps, look, tileLook, eye.scale])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => model.body.dispose(), [model])

  // the camera in the alacrán's rest space (the eyes' gaze)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.alacran.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.alacran.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // an eye turned well away from the camera hides (checked every frame against the live camera)
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    const head = rig.attach[0]!
    model.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      head.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(head.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  // the eat clip's cricket: on the ground where the claws close on it, then carried in the claws to the mouth
  const cricket = useMemo(() => paperCricket(), [])
  useEffect(() => () => cricket.dispose(), [cricket])
  const claws = useMemo(() => {
    const tip = new THREE.Vector3()
    const mid = new THREE.Vector3()
    /** the claws' midpoint now, in the rig group's space */
    const at = (out: THREE.Vector3) => {
      out.set(0, 0, 0)
      model.clawTips.forEach((t, i) => {
        tip.set(...t).applyMatrix4(rig.attach[PALP_BONE + i * 4 + 2]!.matrixWorld)
        out.add(rig.group.worldToLocal(tip))
      })
      return out.multiplyScalar(0.5)
    }
    // where they close on the cricket: posed at the grab, once
    applyPose(rig.bones, eatPose(EAT_AT.grab), model.legDir, model.palpDir)
    rig.group.updateMatrixWorld(true)
    const spot = at(new THREE.Vector3()).clone()
    spot.y = 0.03
    return { at, mid, spot, mouth: new THREE.Vector3() }
  }, [rig, model])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: AlacranAmount = { legs: v.legs ?? 1, palps: v.palps ?? 1, tail: v.tail ?? 1, mouth: v.mouth ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const standing = freeze && at === undefined
    const time = freeze ? (at ?? 0) : anim.time
    const pose = standing ? FROZEN : freeze ? CLIPS[clip](time) : CLIPS[clip](time, amount)
    applyPose(rig.bones, pose, model.legDir, model.palpDir)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(standing ? 0 : blinkAt(time))
    // the cricket: only in the eat clip, carried from its spot to the claws, shrinking as it's eaten
    const u = ((time * (freeze ? 1 : amount.rate)) % EAT + EAT) % EAT
    const left = cricketLeft(u)
    cricket.mesh.visible = clip === 'eat' && !standing && left > 0.02
    if (cricket.mesh.visible) {
      claws.at(claws.mid)
      // held: its tail end in the claws, its head pushed in between the chelicerae (the mouth rides the body)
      const held = cricketHeld(u)
      claws.mid.lerp(claws.mouth.set(model.mouth[0] + 0.055, model.mouth[1] - 0.012 + pose.bob, 0), 0.65 * held)
      cricket.mesh.position.lerpVectors(claws.spot, claws.mid, cricketGrab(u))
      cricket.mesh.scale.set(left, 0.6 + 0.4 * left, 0.6 + 0.4 * left)
    }
    if (shadow.current) {
      const k = 1 - pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.alacran.pos} rotation-y={cfg.alacran.yaw}>
      <primitive object={rig.group} />
      <primitive object={cricket.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would otherwise strand the eyes */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          model.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.attach[0]!,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.25, 0.95]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps: the burro's settings, key for key, so its bake is shared */
const FOX_OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.46,
  liftJitter: 0.12,
  spinJitter: 0.25,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

export function AlacranStage({
  view,
  variant,
  onVariant,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
}: {
  view: AlacranView
  variant: AlacranVariant
  onVariant?: (v: AlacranVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: AlacranMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | sting) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = VIEWS[view]
  const { controls: anim, panel } = useAnimControls(ALACRAN_ANIM, {
    hidden: freeze,
    clip,
    variants: onVariant ? { options: VARIANTS, value: variant, onChange: (k) => onVariant(k as AlacranVariant) } : undefined,
  })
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
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.03, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <AlacranBody
          cfg={cfg}
          variant={variant}
          freeze={freeze}
          at={at}
          paper={paper}
          flaps={showFlaps}
          mesh={mesh}
          look={look}
          tileLook={tileLook}
          anim={anim}
        />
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
