// PROTOTYPE — la libélula hovering on a plain stage (?view=side|threequarter|front|withfox, ?variant=CA|CB|CC the kept
// variants: the damselfly in each colour set, ?clip=hover|idle|eat|flap|perch, ?freeze=1 [&at=<s>]), with the animation
// panel. Same paper, lights and world as the fox, the monarca and the colibrí; `withfox` hovers it by the fox's head, at
// its real size. The wings are translucent tissue (their tiles' paper see-through, the veins and pterostigma inked solid); the
// eyes are the head's own domes drawn glossy.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 the thorax's fuzz; ?knobs=relief:0.7,… look overrides; ?mesh=simple (default) | full;
// ?cam=x,y,z&target=x,y,z a camera of its own (close-ups).
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  ABD_SHARE,
  BARE_REGIONS,
  BEAT_HZ,
  EAT_OPEN_AT,
  FLAP_WIDE_AT,
  type Libelula,
  type LibelulaAmount,
  type LibelulaPose,
  MESH_SIMPLIFY,
  PERCH_AT,
  REGIONS,
  type Variant,
  abdomenFrame,
  eatPose,
  flapPose,
  frozenPose,
  hoverPose,
  idlePose,
  libelulaPaper,
  paletteOf,
  perchPose,
  wingInk,
  wingQuaternion,
} from './libelula'
import s from './Libelula.module.css'

export type LibelulaView = 'side' | 'threequarter' | 'front' | 'withfox'
export type LibelulaClip = 'hover' | 'idle' | 'eat' | 'flap' | 'perch'
export type LibelulaMesh = 'simple' | 'full'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the dragonfly hovers (world), its heading (rad about y; 0 = head toward +x) */
  at: V3
  yaw: number
  /** the ground under it (model units below its thorax) for the soft shadow and the reed's foot; null = none */
  ground: number | null
  headYaw: number
  fox: V3 | null
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the wings' relief, tile lift and wobble, relative to the body's: a thin card stays a clean sheet edge-on */
const WING_RELIEF = 0.3
/** the wings' see-through paper per region: the clear tissue, the tinted base (more colour) */
const WING_ALPHA: Partial<Record<(typeof REGIONS)[number], number>> = { wing: 0.26, wingBase: 0.52 }
/** the ground: the dragonfly hovers about at the fox's head height */
const GROUND = -1.0
/** a pale sky behind it, so the clear wings read */
const BG = '#e6eff5'

/** Silhouette flaps on the thorax (its fuzz), tile-sized at the fox's paper. */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.12,
  spinJitter: 0.3,
  tilt: [0.5, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.14, silhouette: { lo: 0.2, hi: 0.38, min: 0 } },
}

const VIEWS: Record<LibelulaView, ViewConfig> = {
  side: { bg: BG, cam: [-0.3, 0.25, 3.5], target: [-0.3, 0.0, 0], fov: 30, at: [0, 0, 0], yaw: 0, ground: GROUND, headYaw: 0, fox: null },
  threequarter: { bg: BG, cam: [1.75, 1.65, 2.45], target: [-0.25, -0.05, 0], fov: 30, at: [0, 0, 0], yaw: 0, ground: GROUND, headYaw: 0.15, fox: null },
  front: { bg: BG, cam: [3.5, 0.6, 0], target: [0, -0.02, 0], fov: 30, at: [0, 0, 0], yaw: 0, ground: GROUND, headYaw: 0, fox: null },
  withfox: {
    bg: '#8ec9f0',
    cam: [3.0, 2.3, -5.2],
    target: [1.25, 0.8, 0],
    fov: 37,
    // hovering at the fox's snout, its thorax at about the fox's head height, facing the fox, a little toward the camera
    at: [1.85, 1.05, -0.3],
    yaw: 2.8,
    ground: null,
    headYaw: 0,
    fox: [0, 0, 0],
  },
}

function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,1)')
  grad.addColorStop(0.45, 'rgba(0,0,0,0.5)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The animation panel: which clip, and how much of each motion. */
const LIBELULA_ANIM: AnimSpec = {
  pinata: 'libelula',
  clips: [
    { key: 'hover', label: 'Hover & dart' },
    { key: 'idle', label: 'Idle (look about)' },
    { key: 'eat', label: 'Eat (a mosquito)' },
    { key: 'flap', label: 'Flap (wings open)' },
    { key: 'perch', label: 'Perch (obelisk)' },
  ],
  duration: 8,
  channels: [
    { key: 'wings', label: 'Wing stroke', value: 1 },
    { key: 'beat', label: 'Wingbeat', value: BEAT_HZ, min: 1, max: 14, step: 0.5, unit: ' Hz', only: ['hover', 'idle', 'eat', 'perch'] },
    { key: 'body', label: 'Body (dart, bob)', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'abdomen', label: 'Abdomen', value: 1 },
    { key: 'mouth', label: 'Mouth', value: 1, only: ['eat'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.2, max: 2 },
  ],
}

/** ?freeze=1 with a ?clip= (and no ?at=): that clip held at its telling moment */
const FREEZE_AT: Record<LibelulaClip, number> = { hover: 1.75, idle: 0.5, eat: EAT_OPEN_AT, flap: FLAP_WIDE_AT, perch: PERCH_AT }

/** The three kept variants (the user's picks: the damselfly, then the colours it wears): the panel's names. */
const LIBELULA_VARIANTS: { key: Variant; label: string }[] = [
  { key: 'CA', label: 'CA · Green darner' },
  { key: 'CB', label: 'CB · Pastel peach & lilac' },
  { key: 'CC', label: 'CC · Fiesta flame' },
]

// ── materials ───────────────────────────────────────────────────────────────
/**
 * Makes a wing's tile material translucent tissue: its alpha per fragment from the tile's region, a little per tile,
 * more where a tile's lip overlaps the next and toward the silhouette; the inked veins and pterostigma stay solid.
 * Patches the tile shader's source (as the medusa's glass), so ../paper/tileMaterial stays as every animal has it.
 */
function tissue(material: THREE.Material) {
  material.transparent = true
  material.depthWrite = false
  const alphas = REGIONS.map((r) => WING_ALPHA[r] ?? 1)
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.uAlpha = { value: alphas }
    shader.fragmentShader = shader.fragmentShader
      .replace('vec4 tileId;', `vec4 tileId;\n        vec2 tileF;\n        int tileRegion;\n        uniform float uAlpha[${REGIONS.length}];`)
      .replace('diffuseColor.rgb = uPal[region]', 'tileF = tf;\n          tileRegion = region;\n          diffuseColor.rgb = uPal[region]')
      .replace(
        '#include <opaque_fragment>',
        `{
          float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
          float a = uAlpha[tileRegion] + (tileHash(tileId + 41.7) - 0.5) * 0.08;
          float edgeD = min(min(tileF.x, 1.0 - tileF.x), min(tileF.y, 1.0 - tileF.y));
          float lap = max(1.0 - smoothstep(0.06, 0.2, tileF.y), 1.0 - smoothstep(0.0, 0.05, edgeD));
          a += (1.0 - a) * 0.25 * lap;
          a = mix(a, 1.0, 0.55 * pow(1.0 - ndv, 2.5));
          a = mix(a, 1.0, inkMask);
          diffuseColor.a = clamp(a, 0.0, 1.0);
        }
        #include <opaque_fragment>`,
      )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-tissue`
}

interface Skin {
  body: THREE.Material
  shells: THREE.Material[]
  eye: THREE.Material
  wing: THREE.Material
  dispose: () => void
}

function libelulaSkin(m: Libelula, paper: PaperMode, strips: StripLook, tiles: TileLook): Skin {
  const pp = libelulaPaper(m.variant)
  const P = paletteOf(m.variant)
  // the compound eyes: glossy domes, a soft broad highlight, a touch of their own glow so they never go black
  const eye = new THREE.MeshPhysicalMaterial({
    color: P.eye,
    roughness: 0.3,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    emissive: new THREE.Color(P.eye).multiplyScalar(0.12),
  })
  const wingLook: TileLook = tiles.relief ? { ...tiles, relief: tiles.relief * WING_RELIEF, lift: (tiles.lift ?? 0.35) * WING_RELIEF, tilt: tiles.tilt * WING_RELIEF } : tiles
  const wing = tileMaterial(m.tiles, wingLook, pp, { ink: wingInk(m.variant) })
  tissue(wing.material)
  if (paper === 'strips') {
    const p = stripPaper(m.tiles, strips, pp, { bare: BARE })
    return {
      body: p.base,
      shells: p.shells,
      eye,
      wing: wing.material,
      dispose: () => {
        p.dispose()
        eye.dispose()
        wing.material.dispose()
        wing.texture.dispose()
      },
    }
  }
  const body = tileMaterial(m.tiles, tiles, pp, { bare: BARE, frame: abdomenFrame(m.variant) })
  return {
    body: body.material,
    shells: [],
    eye,
    wing: wing.material,
    dispose: () => {
      body.material.dispose()
      body.texture.dispose()
      eye.dispose()
      wing.material.dispose()
      wing.texture.dispose()
    },
  }
}

// ── props: the paper mosquito and the reed ──────────────────────────────────
/** A paper mosquito (the eat clip's prey): a slim grey-brown body, a small head, two clear wings, six long legs. */
function mosquito() {
  const g = new THREE.Group()
  const dark = new THREE.MeshStandardMaterial({ color: '#4a4038', roughness: 0.9 })
  const pale = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  const sphere = new THREE.SphereGeometry(1, 10, 8)
  const part = (sx: number, sy: number, sz: number, x: number, y: number) => {
    const p = new THREE.Mesh(sphere, dark)
    p.scale.set(sx, sy, sz)
    p.position.set(x, y, 0)
    g.add(p)
  }
  part(0.022, 0.018, 0.018, 0.0, 0.0)
  part(0.05, 0.011, 0.011, -0.065, -0.006)
  part(0.012, 0.012, 0.012, 0.03, 0.002)
  const wingGeo = new THREE.CircleGeometry(1, 12)
  for (const side of [1, -1]) {
    const w = new THREE.Mesh(wingGeo, pale)
    w.scale.set(0.045, 0.013, 1)
    w.rotation.set(-Math.PI / 2 + 0.25 * side, 0, 0.2 * side)
    w.position.set(-0.04, 0.012, 0.022 * side)
    w.rotation.order = 'XYZ'
    w.rotateZ(-0.5 * side)
    g.add(w)
    for (let k = 0; k < 3; k++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0018, 0.09, 4), dark)
      leg.position.set(0.012 - k * 0.014, -0.035, 0.03 * side)
      leg.rotation.set(0.55 * side, 0, 0.35 - k * 0.3)
      g.add(leg)
    }
  }
  return {
    group: g,
    dispose: () => {
      dark.dispose()
      pale.dispose()
      sphere.dispose()
      wingGeo.dispose()
    },
  }
}

/** A paper reed stem from the ground up to `top`, with one leaf, for the perch. */
function reed(top: V3, ground: number) {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: '#6f9c45', roughness: 1, flatShading: true })
  const h = top[1] - ground
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, h, 7, 6), mat)
  stem.position.set(top[0], ground + h / 2, top[2])
  // a slight lean, so it isn't a pole
  stem.rotation.z = 0.025
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 7, 5), mat)
  tip.position.set(top[0] - 0.0, top[1], top[2])
  const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.035, h * 0.55, 3, 1), mat)
  leaf.scale.set(1, 1, 0.25)
  leaf.position.set(top[0] + 0.08, ground + h * 0.32, top[2] + 0.02)
  leaf.rotation.z = -0.35
  g.add(stem, tip, leaf)
  return {
    group: g,
    dispose: () => {
      mat.dispose()
      stem.geometry.dispose()
      tip.geometry.dispose()
      leaf.geometry.dispose()
    },
  }
}

// ── the model ───────────────────────────────────────────────────────────────
interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  freezeClip: LibelulaClip | null
  at: number | undefined
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function LibelulaBody({ variant, mesh, ...props }: BodyProps & { variant: Variant; mesh: LibelulaMesh }) {
  const m = useBaked('libelula', variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return m ? <LibelulaModel {...props} m={m} /> : null
}

const CLIPS = (clip: LibelulaClip, t: number, a: LibelulaAmount, m: Libelula): LibelulaPose => {
  switch (clip) {
    case 'hover':
      return hoverPose(t, a)
    case 'idle':
      return idlePose(t, a)
    case 'eat':
      return eatPose(t, a, m)
    case 'flap':
      return flapPose(t, a)
    case 'perch':
      return perchPose(t, a)
  }
}
const isClip = (c: string): c is LibelulaClip => ['hover', 'idle', 'eat', 'flap', 'perch'].includes(c)

function LibelulaModel({ cfg, freeze, freezeClip, at, m, paper, flaps, look, tileLook, anim }: BodyProps & { m: Libelula }) {
  const rig = useMemo(() => {
    const skin = libelulaSkin(m, paper, look, tileLook)
    // bones: root (thorax, legs), head at the neck, the abdomen's chain of four
    const bones = Array.from({ length: 6 }, () => new THREE.Bone())
    const [root, head, a0, a1, a2, a3] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
    head.position.set(...m.neck)
    const ab = m.abdBones
    a0.position.set(...ab[0]!)
    a1.position.set(ab[1]![0] - ab[0]![0], ab[1]![1] - ab[0]![1], ab[1]![2] - ab[0]![2])
    a2.position.set(ab[2]![0] - ab[1]![0], ab[2]![1] - ab[1]![1], ab[2]![2] - ab[1]![2])
    a3.position.set(ab[3]![0] - ab[2]![0], ab[3]![1] - ab[2]![1], ab[3]![2] - ab[2]![2])
    root.add(head, a0)
    a0.add(a1)
    a1.add(a2)
    a2.add(a3)
    // the eye domes' triangles (sorted last) take the glossy material
    const geo = m.body
    geo.clearGroups()
    geo.addGroup(0, m.eyeStart, 0)
    geo.addGroup(m.eyeStart, geo.index!.count - m.eyeStart, 1)
    const body = new THREE.SkinnedMesh(geo, [skin.body, skin.eye])
    body.add(root)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((mat) => {
      const sm = new THREE.SkinnedMesh(geo, [mat, skin.eye])
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = (bone: THREE.Object3D, pivot: V3) => {
      const g = new THREE.Group()
      g.position.set(-pivot[0], -pivot[1], -pivot[2])
      bone.add(g)
      return g
    }
    const headAttach = attach(head, m.neck)
    // the mouthparts: rigid, each hinged on the head
    const hinged = (geo: THREE.BufferGeometry, hinge: V3, material: THREE.Material, parent: THREE.Object3D) => {
      const pivot = new THREE.Group()
      pivot.position.set(...hinge)
      const mesh = new THREE.Mesh(geo, material)
      mesh.position.set(-hinge[0], -hinge[1], -hinge[2])
      pivot.add(mesh)
      parent.add(pivot)
      return { pivot, mesh }
    }
    const mouth = m.mouth.map((g, i) => hinged(g, m.mouthHinges[i]!, skin.body, headAttach).pivot)
    // the wings: fore left, hind left, fore right, hind right, hinged on the thorax (the root)
    const wings = m.wings.map((g, i) => {
      const w = hinged(g, m.hinges[i]!, skin.wing, root)
      // drawn after the body; the far ones first
      w.mesh.renderOrder = 2
      return { pivot: w.pivot, side: (i < 2 ? 1 : -1) as 1 | -1, fore: i % 2 === 0 }
    })
    const flapMeshes = flaps ? riggedFlaps([{ flaps: m.flaps, look: OUTLINE.look, parent: root }]) : []
    const prey = mosquito()
    prey.group.visible = false
    const scene = new THREE.Group()
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    scene.add(group, prey.group)
    const stem = cfg.ground === null ? null : reed(m.feet, cfg.ground)
    if (stem) {
      stem.group.visible = false
      scene.add(stem.group)
    }
    const dispose = () => {
      skin.dispose()
      prey.dispose()
      stem?.dispose()
      for (const fm of flapMeshes) {
        fm.geometry.dispose()
        ;(fm.material as THREE.Material).dispose()
      }
    }
    return { scene, group, root, head, abd: [a0, a1, a2, a3], headAttach, mouth, wings, prey: prey.group, reed: stem?.group ?? null, dispose }
  }, [m, cfg, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      m.body.dispose()
      m.wings.forEach((g) => g.dispose())
      m.mouth.forEach((g) => g.dispose())
    },
    [m],
  )

  const v3 = useMemo(() => new THREE.Vector3(), [])
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: LibelulaAmount = {
      wings: v.wings ?? 1,
      beat: v.beat ?? BEAT_HZ,
      body: v.body ?? 1,
      head: v.head ?? 1,
      abdomen: v.abdomen ?? 1,
      mouth: v.mouth ?? 1,
      rate: v.rate ?? 1,
    }
    const clip: LibelulaClip = isClip(anim.clip) ? anim.clip : 'hover'
    let pose: LibelulaPose
    if (freeze && freezeClip) pose = CLIPS(freezeClip, at ?? FREEZE_AT[freezeClip], amount, m)
    else if (freeze) pose = { ...frozenPose(), headYaw: cfg.headYaw }
    else pose = CLIPS(clip, anim.time, amount, m)
    rig.group.position.set(pose.x, pose.y, 0)
    rig.group.rotation.set(pose.roll, 0, pose.pitch)
    rig.head.rotation.set(0, pose.headYaw, pose.headPitch, 'YZX')
    rig.abd.forEach((b, i) => b.rotation.set(0, pose.abdYaw * ABD_SHARE[i]!, -pose.abd * ABD_SHARE[i]!, 'YZX'))
    // the mandibles part sideways (each turning out about its outer hinge, a little down), the labium drops
    rig.mouth[0]!.rotation.set(0, -pose.mand, -0.2 * pose.mand)
    rig.mouth[1]!.rotation.set(0, pose.mand, -0.2 * pose.mand)
    rig.mouth[2]!.rotation.set(0, 0, -pose.lab)
    for (const w of rig.wings) wingQuaternion(w.fore ? pose.fore : pose.hind, w.side, w.pivot.quaternion)
    rig.scene.updateMatrixWorld()
    // the mosquito, in the space the clip names
    const pr = pose.prey
    rig.prey.visible = pr.on
    if (pr.on) {
      v3.set(...pr.at)
      if (pr.space === 'root') v3.applyMatrix4(rig.group.matrix)
      else if (pr.space === 'head') rig.scene.worldToLocal(v3.applyMatrix4(rig.headAttach.matrixWorld))
      rig.prey.position.copy(v3)
      rig.prey.rotation.set(0, pr.space === 'model' ? Math.PI : pr.space === 'head' ? Math.PI : 0, pr.space === 'head' ? 0.55 : pr.space === 'root' ? -0.6 : 0)
      rig.prey.scale.setScalar(pr.scale * 0.75)
    }
    if (rig.reed) rig.reed.visible = pose.reed
    if (shadow.current) {
      const k = 1 + pose.y * 0.6
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => (cfg.ground === null ? null : shadowTexture()), [cfg])
  useEffect(() => () => shadowTex?.dispose(), [shadowTex])

  return (
    <group position={cfg.at} rotation-y={cfg.yaw}>
      <primitive object={rig.scene} />
      {shadowTex && cfg.ground !== null && (
        <mesh ref={shadow} position={[-0.3, cfg.ground, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.2, 1.6]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.16} depthWrite={false} color="#2c3a44" />
        </mesh>
      )}
    </group>
  )
}

/** the fox keeps its own silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, density: 700, lift: 0.46, look: { ...OUTLINE.look, width: 0.05, length: 0.056 } }

const vec3 = (s: string | undefined): V3 | null => {
  const v = s?.split(/[,_]/).map(Number)
  return v && v.length === 3 && v.every(Number.isFinite) ? (v as V3) : null
}

export function LibelulaStage({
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
  cam,
  target,
}: {
  view: LibelulaView
  variant: Variant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: Variant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: LibelulaMesh
  knobs?: string
  clip?: LibelulaClip
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const base = VIEWS[view]
    return { ...base, cam: vec3(cam) ?? base.cam, target: vec3(target) ?? base.target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: LIBELULA_VARIANTS, value: variant, onChange: (k) => onVariant(k as Variant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(LIBELULA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: V3 = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        {/* (not keyed by the variant: a recolour swaps the model inside the running canvas) */}
        <LibelulaBody
          cfg={cfg}
          variant={variant}
          freeze={freeze}
          freezeClip={freeze && clip ? clip : null}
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
