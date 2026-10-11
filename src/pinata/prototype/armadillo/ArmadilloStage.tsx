// PROTOTYPE — el armadillo on a plain stage (?variant=CB|AB|BB — the three kept variants, also picked in the panel,
// which swaps the model in the running canvas; ?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|bolita,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the
// animation panel.
// Same paper, lights and eye as the burro and the fox so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?mesh=simple (default) | full; ?wire=1.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  type Armadillo,
  type ArmadilloAmount,
  type ArmadilloPose,
  type ArmadilloVariant,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  FROZEN,
  GRUB_GONE,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  PALETTE,
  REGIONS,
  SHAPE_OF,
  applyPose,
  armadilloPaper,
  bolitaPose,
  eatPose,
  idlePose,
  walkPose,
} from './armadillo'
import s from './Armadillo.module.css'

export type ArmadilloView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  at: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** small, cool eyes (a digger, not a cute plump toy): a dark iris filling most of the eye, one slim rim */
const eyeStyle = (variant: ArmadilloVariant): EyeStyle => ({
  scale: SHAPE_OF[variant] === 'B' ? 0.74 : 0.56,
  mound: false,
  iris: 0.84,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#3a2a26', '#e9b0a4'],
  rimTube: 0.0034,
  rimRadius: 0.06,
  innerTube: 0,
  irisColor: '#24140e',
  slide: 0.6,
  converge: 0.2,
  detail: 0.5,
  front: true,
})

/** sparse paper hairs at the belly's outline only */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.024, length: 0.03, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.0

/** The three kept variants (the user's picks: each shape in B's colours): the panel's names. */
export const ARMADILLO_VARIANTS: { key: ArmadilloVariant; label: string }[] = [
  { key: 'CB', label: 'CB · Bolita' },
  { key: 'AB', label: 'AB · Nueve bandas' },
  { key: 'BB', label: 'BB · Juguete' },
]

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<ArmadilloView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [-0.25, 0.62, 4.4], target: [-0.25, 0.3, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.1 },
  threequarter: { bg: '#ffffff', cam: [2.5, 1.55, -2.75], target: [-0.18, 0.28, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: '#ffffff', cam: [3.0, 0.75, 0], target: [0, 0.32, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.6, 2.8, -5.2],
    target: [-0.8, 0.6, -1.05],
    fov: 39,
    at: { pos: [0.45, 0, -0.6], yaw: 0 },
    fox: [-1.85, 0, -1.45],
    headYaw: -0.2,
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

/** The deepest mouth ink drawn flat, after the lights (the burro's flatMouth): the open mouth's walls stretch into
 * sheets, and any shading on them reads as a shape in there. */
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

function skinOf(a: Armadillo, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const p = stripPaper(a.tiles, strips, armadilloPaper(), { keepOff: a.eyes.map((e) => ({ p: e.p, r: 0.06 })), bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(a.tiles, tiles, armadilloPaper(), { bare: BARE, ink: MOUTH_INK, shade: true })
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

const ARMADILLO_ANIM: AnimSpec = {
  pinata: 'armadillo',
  clips: [
    { key: 'walk', label: 'Walk (scurry)' },
    { key: 'idle', label: 'Idle (sit up)' },
    { key: 'eat', label: 'Eat (dig a grub)' },
    { key: 'bolita', label: 'Bolita (roll up)' },
  ],
  duration: 6.4,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'bolita'] },
  ],
}
type ClipKey = 'walk' | 'idle' | 'eat' | 'bolita'
const CLIP_KEYS: ClipKey[] = ['walk', 'idle', 'eat', 'bolita']

/** The tongue: a long, slim pink cone along +x from its root, drawn only while it is out. */
function tongueGeometry(len: number, r: number) {
  const g = new THREE.CylinderGeometry(r * 0.45, r, len, 10, 6, false)
  g.translate(0, len / 2, 0)
  g.rotateZ(-Math.PI / 2)
  return g
}

/** A paper grub: a curled row of beads, cream with a darker band each, merged into one mesh with vertex colours. */
function grubGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const n = 6
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1)) * 2.2 - 1.1
    const r = 0.022 * (1 - Math.abs(i - 2) * 0.09)
    const g = new THREE.SphereGeometry(r, 10, 8)
    g.scale(1, 0.9, 1)
    g.translate(Math.sin(a) * 0.05, r * 0.9, Math.cos(a) * 0.05 - 0.03)
    const c = new THREE.Color(i === 0 ? '#c8783c' : i % 2 ? '#f6e7c8' : '#ead2a6')
    const col = new Float32Array(g.attributes.position!.count * 3)
    for (let v = 0; v < col.length; v += 3) col.set([c.r, c.g, c.b], v)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(g.toNonIndexed())
  }
  return mergeGeometries(parts)!
}

export type ArmadilloMesh = 'simple' | 'full'

interface BodyProps {
  variant: ArmadilloVariant
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: ArmadilloMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function ArmadilloBody({ mesh, ...props }: BodyProps) {
  const style = useMemo(() => eyeStyle(props.variant), [props.variant])
  const a = useBaked('armadillo', props.variant, style.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY[props.variant])
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return a ? <ArmadilloModel {...props} a={a} style={style} /> : null
}

function ArmadilloModel({ variant, cfg, freeze, at, a, style, paper, flaps, wire, look, tileLook, anim }: Omit<BodyProps, 'mesh'> & { a: Armadillo; style: EyeStyle }) {
  const rig = useMemo(() => {
    const skin = skinOf(a, paper, look, tileLook)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = a.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : a.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(a.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(a.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(a.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = a.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: a.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the tongue rides the jaw: a cone from its root along the head's forward, a little down
    const tongueGeo = tongueGeometry(1, a.tongue.r)
    const tongueMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(...PALETTE.colors.nose.map((c) => c / 255)).convertSRGBToLinear(), roughness: 0.7 })
    const tongue = new THREE.Mesh(tongueGeo, tongueMat)
    // (a little up the head: the open jaw tips it down to the soil)
    const tongueDir = new THREE.Vector3(...a.fwd).addScaledVector(new THREE.Vector3(...a.up), 0.12).normalize()
    tongue.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tongueDir)
    tongue.position.set(...a.tongue.root)
    tongue.visible = false
    attach[JAW_BONE]!.add(tongue)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      tongueGeo.dispose()
      tongueMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, skeleton, headAttach: attach[HEAD_BONE]!, tongue, dispose }
  }, [a, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => a.body.dispose(), [a])

  /** the jaw bone's rest offset under the head, slid up to shut the mouth */
  const jawRest = useMemo<V3>(() => {
    const j = a.pivots[JAW_BONE]!
    const h = a.pivots[HEAD_BONE]!
    return [j[0] - h[0] + a.jawShut[0], j[1] - h[1] + a.jawShut[1], j[2] - h[2] + a.jawShut[2]]
  }, [a])

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    a.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      rig.headAttach.getWorldQuaternion(tmp.q)
      tmp.n.set(...e.n).applyQuaternion(tmp.q)
      tmp.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      tmp.to.copy(camera.position).sub(tmp.p).normalize()
      g.visible = tmp.to.dot(tmp.n) > EYE_HIDE
    })
  }
  /** the lowest point of the posed mesh (in the rig group's space), from its probes' dominant bones */
  const lowest = () => {
    let min = Infinity
    const inv = rig.skeleton.boneInverses
    const toGroup = tmp.m.copy(rig.group.matrixWorld).invert()
    for (let i = 0; i < a.probes.p.length; i++) {
      const b = a.probes.bone[i]!
      tmp.p.set(...a.probes.p[i]!).applyMatrix4(inv[b]!).applyMatrix4(rig.bones[b]!.matrixWorld).applyMatrix4(toGroup)
      if (tmp.p.y < min) min = tmp.p.y
    }
    return min
  }

  const pose = (clip: ClipKey, t: number, headYaw: number, amount?: ArmadilloAmount): ArmadilloPose => {
    if (clip === 'idle') return idlePose(t, headYaw, amount, a.hindHip)
    if (clip === 'eat') return eatPose(t, headYaw, amount)
    if (clip === 'bolita') return bolitaPose(t, headYaw, amount, a.ball)
    return walkPose(t, headYaw, amount)
  }

  // the grub: where the nose reaches as the tongue flicks (posed once per rig by forward kinematics)
  const grub = useMemo(() => {
    const geo = grubGeometry()
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
    const mesh = new THREE.Mesh(geo, mat)
    // at a flick's full reach the tongue's tip just touches the soil, where the grub lies: its reach is solved from the
    // posed root and direction (in the rig group's space)
    applyPose(rig.bones, eatPose(2.875), a.pivots, jawRest)
    rig.tongue.scale.set(1, 1, 1)
    rig.group.updateMatrixWorld(true)
    const root = new THREE.Vector3(0, 0, 0).applyMatrix4(rig.tongue.matrixWorld)
    const end = new THREE.Vector3(1, 0, 0).applyMatrix4(rig.tongue.matrixWorld)
    rig.group.worldToLocal(root)
    rig.group.worldToLocal(end)
    const dir = end.sub(root)
    const reach = dir.y < -0.05 ? Math.min(a.tongue.len * 2.2, Math.max(a.tongue.len, (0.016 - root.y) / dir.y)) : a.tongue.len * 1.4
    const tip = root.clone().addScaledVector(dir, reach)
    mesh.position.set(tip.x + 0.01, 0, tip.z)
    applyPose(rig.bones, FROZEN, a.pivots, jawRest)
    return { mesh, reach, dispose: () => (geo.dispose(), mat.dispose()) }
  }, [rig, a, jawRest])
  useEffect(() => () => grub.dispose(), [grub])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: ArmadilloAmount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip: ClipKey = (CLIP_KEYS as string[]).includes(anim.clip) ? (anim.clip as ClipKey) : 'walk'
    const still = freeze && at === undefined
    const t = freeze ? (at ?? 0) : anim.time
    const p = still ? { ...FROZEN, headYaw: cfg.headYaw } : pose(clip, t, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, p, a.pivots, jawRest)
    rig.group.updateMatrixWorld()
    // curled up (or tipped down to dig), the lowest point rests on the ground
    if (!still && (clip === 'bolita' || clip === 'eat')) {
      const low = lowest()
      if (low < 0 || clip === 'bolita') {
        rig.bones[0]!.position.y -= low
        rig.group.updateMatrixWorld()
      }
    }
    // the tongue: out along the head's forward by its reach, only while the mouth is open
    const reach = p.tongue
    rig.tongue.visible = reach > 0.02 && p.jaw > 0.08
    rig.tongue.scale.set(a.tongue.len * 0.35 + (grub.reach - a.tongue.len * 0.35) * reach, 1, 1)
    updateEyes(state.camera)
    const tt = ((freeze ? (at ?? 0) : anim.time) * amount.rate) % EAT
    grub.mesh.visible = clip === 'eat' && !still && tt < GRUB_GONE
    if (shadow.current) {
      const k = clip === 'bolita' ? 0.8 : 1
      shadow.current.scale.set(k, 1, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      <primitive object={grub.mesh} />
      <Fragment key={rig.group.uuid}>
        {createPortal(
          a.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={style} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.15, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[SHAPE_OF[variant] === 'A' ? 2.4 : 1.8, 0.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25, look: { ...OUTLINE.look, width: 0.03, length: 0.034 } }

export function ArmadilloStage({
  variant,
  onVariant,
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
  variant: ArmadilloVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: ArmadilloVariant) => void
  view: ArmadilloView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: ArmadilloMesh
  wire?: boolean
  knobs?: string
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
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: ARMADILLO_VARIANTS, value: variant, onChange: (k) => onVariant(k as ArmadilloVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(ARMADILLO_ANIM, { hidden: freeze, clip, variants })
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
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <ArmadilloBody
          variant={variant}
          cfg={cfg}
          freeze={freeze}
          at={at}
          paper={paper}
          flaps={showFlaps}
          mesh={mesh}
          wire={wire}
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
