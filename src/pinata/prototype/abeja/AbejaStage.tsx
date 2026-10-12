// PROTOTYPE — la abeja (a bumblebee's shape in the honeybee's colours) on a plain stage (?view=side|threequarter|front|
// withfox, ?clip=fly|walk|idle|eat|flap|waggle, ?freeze=1 [&at=<s>]), with the animation panel. Same paper,
// lights and world as the fox, the monarca and the libélula; `withfox` hovers it beside the fox at its back's height,
// at its real size. The wings are translucent tissue (the libélula's: their tiles' paper see-through, the veins inked
// solid); the compound eyes are the head's own domes drawn glossy; the abdomen's tiles run round it in rings (ABD_FRAME).
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 the fuzz; ?knobs=relief:0.7,… look overrides; ?mesh=simple (default) | full;
// ?cam=x,y,z&target=x,y,z a camera of its own (close-ups).
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  ABD_FRAME,
  type Abeja,
  type AbejaAmount,
  type AbejaPose,
  BARE_REGIONS,
  BUZZ_HZ,
  EAT_OPEN_AT,
  FLAP_WIDE_AT,
  FLOWER_H,
  GROUND,
  MESH_SIMPLIFY,
  COLOURS,
  PROB_FOLD,
  REGIONS,
  WAGGLE_AT,
  abejaPaper,
  eatPose,
  flapPose,
  flyPose,
  frozenPose,
  idlePose,
  legQuaternions,
  walkPose,
  wagglePose,
  wingInk,
  wingQuaternion,
} from './abeja'
import s from './Abeja.module.css'

export type AbejaView = 'side' | 'threequarter' | 'front' | 'withfox'
export type AbejaClip = 'fly' | 'walk' | 'idle' | 'eat' | 'flap' | 'waggle'
export type AbejaMesh = 'simple' | 'full'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the bee hovers (world) and its heading (rad about y; 0 = head toward +x) */
  at: V3
  yaw: number
  /** whether the ground (its soft shadow, the flower's foot) shows */
  ground: boolean
  headYaw: number
  fox: V3 | null
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the wings' relief, tile lift and wobble, relative to the body's: a thin card stays a clean sheet edge-on */
const WING_RELIEF = 0.3
/** a pale sky behind it, so the clear wings read */
const BG = '#e6eff5'

/** Silhouette flaps on the thorax and the head (the fuzz), tile-sized at the fox's paper. */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.32,
  liftJitter: 0.12,
  spinJitter: 0.3,
  tilt: [0.5, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.14, silhouette: { lo: 0.2, hi: 0.38, min: 0 } },
}

const VIEWS: Record<AbejaView, ViewConfig> = {
  side: { bg: BG, cam: [-0.1, -0.02, 2.7], target: [-0.1, -0.06, 0], fov: 30, at: [0, 0, 0], yaw: 0, ground: true, headYaw: 0, fox: null },
  threequarter: { bg: BG, cam: [1.55, 1.05, 2.05], target: [-0.08, -0.08, 0], fov: 30, at: [0, 0, 0], yaw: 0, ground: true, headYaw: 0.15, fox: null },
  front: { bg: BG, cam: [2.9, 0.35, 0], target: [0, -0.06, 0], fov: 30, at: [0, 0, 0], yaw: 0, ground: true, headYaw: 0, fox: null },
  withfox: {
    bg: '#8ec9f0',
    cam: [3.0, 2.3, -5.2],
    target: [1.15, 0.7, 0],
    fov: 37,
    // hovering beside the fox at its back's height, turned to it, a little toward the camera
    at: [1.75, 0.74, -0.5],
    yaw: 2.6,
    ground: false,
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
const ABEJA_ANIM: AnimSpec = {
  pinata: 'abeja',
  clips: [
    { key: 'fly', label: 'Fly (hover)' },
    { key: 'walk', label: 'Walk (six legs)' },
    { key: 'idle', label: 'Idle (grooming)' },
    { key: 'eat', label: 'Eat (a flower)' },
    { key: 'flap', label: 'Flap (wings open)' },
    { key: 'waggle', label: 'Waggle dance' },
  ],
  duration: 8,
  channels: [
    { key: 'wings', label: 'Wing stroke', value: 1 },
    { key: 'buzz', label: 'Wing buzz', value: BUZZ_HZ, min: 2, max: 40, step: 1, unit: ' Hz', only: ['fly', 'eat', 'flap', 'waggle'] },
    { key: 'body', label: 'Body (bob)', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'abdomen', label: 'Abdomen', value: 1 },
    { key: 'antennae', label: 'Antennae', value: 1 },
    { key: 'mouth', label: 'Mouth', value: 1, only: ['eat'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.2, max: 2 },
  ],
}

/** ?freeze=1 with a ?clip= (and no ?at=): that clip held at its telling moment */
const FREEZE_AT: Record<AbejaClip, number> = { fly: 0, walk: 0.15, idle: 0.9, eat: EAT_OPEN_AT, flap: FLAP_WIDE_AT, waggle: WAGGLE_AT }

// ── materials ───────────────────────────────────────────────────────────────
/**
 * Makes a wing's tile material translucent tissue (the libélula's): its alpha per fragment from the tile's region, a
 * little per tile, more where a tile's lip overlaps the next and toward the silhouette; the inked veins stay solid.
 * Patches the tile shader's source (as the medusa's glass), so ../paper/tileMaterial stays as every animal has it.
 */
function tissue(material: THREE.Material, alpha: { wing: number; wingBase: number }) {
  material.transparent = true
  material.depthWrite = false
  const alphas = REGIONS.map((r) => (r === 'wing' ? alpha.wing : r === 'wingBase' ? alpha.wingBase : 1))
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
  tongue: THREE.Material
  mand: THREE.Material
  dispose: () => void
}

function abejaSkin(m: Abeja, paper: PaperMode, strips: StripLook, tiles: TileLook): Skin {
  const pp = abejaPaper()
  const P = COLOURS
  // the compound eyes: glossy domes, a sharp highlight, a touch of their own glow so they never go flat black
  const eye = new THREE.MeshPhysicalMaterial({
    color: P.eye,
    roughness: 0.22,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    sheen: 0.4,
    sheenColor: new THREE.Color('#9aa6c8'),
    emissive: new THREE.Color(P.eye).multiplyScalar(0.15),
  })
  const plainOf = (rgb: readonly number[], roughness: number) =>
    new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...(rgb.map((c) => c / 255) as [number, number, number]), THREE.SRGBColorSpace), roughness })
  const tongue = plainOf(P.colors.tongue, 0.6)
  // the mandibles: plain chitin (off the region grid, so the dark mouth between them stays dark)
  const mand = plainOf(P.colors.mand, 0.55)
  const wingLook: TileLook = tiles.relief ? { ...tiles, relief: tiles.relief * WING_RELIEF, lift: (tiles.lift ?? 0.35) * WING_RELIEF, tilt: tiles.tilt * WING_RELIEF } : tiles
  const wing = tileMaterial(m.tiles, wingLook, pp, { ink: wingInk() })
  tissue(wing.material, { wing: P.wingAlpha, wingBase: P.wingBaseAlpha })
  if (paper === 'strips') {
    const p = stripPaper(m.tiles, strips, pp, { bare: BARE })
    return {
      body: p.base,
      shells: p.shells,
      eye,
      wing: wing.material,
      tongue,
      mand,
      dispose: () => {
        p.dispose()
        eye.dispose()
        tongue.dispose()
        mand.dispose()
        wing.material.dispose()
        wing.texture.dispose()
      },
    }
  }
  const body = tileMaterial(m.tiles, tiles, pp, { bare: BARE, frame: ABD_FRAME })
  return {
    body: body.material,
    shells: [],
    eye,
    wing: wing.material,
    tongue,
    mand,
    dispose: () => {
      body.material.dispose()
      body.texture.dispose()
      eye.dispose()
      tongue.dispose()
      mand.dispose()
      wing.material.dispose()
      wing.texture.dispose()
    },
  }
}

// ── props: the paper flower ─────────────────────────────────────────────────
/** A paper flower (a cosmos): a domed golden disc, a ring of pink petals, a green stem down to the ground. */
function paperFlower(centre: V3, top: number, ground: number) {
  const g = new THREE.Group()
  const disc = new THREE.MeshStandardMaterial({ color: '#f2b51c', roughness: 1, flatShading: true })
  const petal = new THREE.MeshStandardMaterial({ color: '#f47fb0', roughness: 1, flatShading: true, side: THREE.DoubleSide })
  const green = new THREE.MeshStandardMaterial({ color: '#4f9c45', roughness: 1, flatShading: true })
  const R = 0.28
  const discGeo = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  const d = new THREE.Mesh(discGeo, disc)
  d.scale.set(R, 0.04, R)
  d.position.set(centre[0], top - 0.04, centre[2])
  const petalGeo = new THREE.CircleGeometry(1, 10)
  const petals: THREE.Mesh[] = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const p = new THREE.Mesh(petalGeo, petal)
    p.scale.set(0.17, 0.085, 1)
    p.position.set(centre[0] + Math.cos(a) * (R + 0.1), top - 0.05, centre[2] + Math.sin(a) * (R + 0.1))
    p.rotation.set(-Math.PI / 2, 0, -a, 'XYZ')
    p.rotateX(0.12)
    petals.push(p)
  }
  const h = top - 0.05 - ground
  const stemGeo = new THREE.CylinderGeometry(0.016, 0.026, h, 7, 4)
  const stem = new THREE.Mesh(stemGeo, green)
  stem.position.set(centre[0], ground + h / 2, centre[2])
  const leafGeo = new THREE.ConeGeometry(0.04, h * 0.45, 3, 1)
  const leaf = new THREE.Mesh(leafGeo, green)
  leaf.scale.set(1, 1, 0.25)
  leaf.position.set(centre[0] + 0.06, ground + h * 0.3, centre[2] + 0.02)
  leaf.rotation.z = -0.5
  g.add(d, ...petals, stem, leaf)
  return {
    group: g,
    dispose: () => {
      disc.dispose()
      petal.dispose()
      green.dispose()
      discGeo.dispose()
      petalGeo.dispose()
      stemGeo.dispose()
      leafGeo.dispose()
    },
  }
}

// ── the model ───────────────────────────────────────────────────────────────
interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  freezeClip: AbejaClip | null
  at: number | undefined
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function AbejaBody({ mesh, ...props }: BodyProps & { mesh: AbejaMesh }) {
  const m = useBaked('abeja', OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return m ? <AbejaModel {...props} m={m} /> : null
}

const CLIPS = (clip: AbejaClip, t: number, a: AbejaAmount, m: Abeja): AbejaPose => {
  switch (clip) {
    case 'fly':
      return flyPose(t, a)
    case 'walk':
      return walkPose(t, a, m)
    case 'idle':
      return idlePose(t, a, m)
    case 'eat':
      return eatPose(t, a, m)
    case 'flap':
      return flapPose(t, a, m)
    case 'waggle':
      return wagglePose(t, a, m)
  }
}
const isClip = (c: string): c is AbejaClip => ['fly', 'walk', 'idle', 'eat', 'flap', 'waggle'].includes(c)

function AbejaModel({ cfg, freeze, freezeClip, at, m, paper, flaps, look, tileLook, anim }: BodyProps & { m: Abeja }) {
  const rig = useMemo(() => {
    const skin = abejaSkin(m, paper, look, tileLook)
    // bones: root (thorax), head at the neck, the abdomen's two, a femur and a tibia per leg
    const root = new THREE.Bone()
    const head = new THREE.Bone()
    const a0 = new THREE.Bone()
    const a1 = new THREE.Bone()
    head.position.set(...m.neck)
    a0.position.set(...m.abd[0])
    a1.position.set(m.abd[1][0] - m.abd[0][0], m.abd[1][1] - m.abd[0][1], m.abd[1][2] - m.abd[0][2])
    root.add(head, a0)
    a0.add(a1)
    const legBones = m.legs.map((l) => {
      const femur = new THREE.Bone()
      const tibia = new THREE.Bone()
      femur.position.set(...l.hip)
      tibia.position.set(l.knee[0] - l.hip[0], l.knee[1] - l.hip[1], l.knee[2] - l.hip[2])
      root.add(femur)
      femur.add(tibia)
      return { femur, tibia }
    })
    const bones = [root, head, a0, a1, ...legBones.flatMap((l) => [l.femur, l.tibia])]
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
    const abdAttach = attach(a0, m.abd[0])
    // rigid hinged pieces: each mesh under a pivot at its hinge (rest coordinates)
    const hinged = (g: THREE.BufferGeometry, hinge: V3, material: THREE.Material, parent: THREE.Object3D, parentAt: V3 = [0, 0, 0]) => {
      const pivot = new THREE.Group()
      pivot.position.set(hinge[0] - parentAt[0], hinge[1] - parentAt[1], hinge[2] - parentAt[2])
      const mesh = new THREE.Mesh(g, material)
      mesh.position.set(-hinge[0], -hinge[1], -hinge[2])
      pivot.add(mesh)
      parent.add(pivot)
      return { pivot, mesh }
    }
    // (the mouthparts in plain colour: small pieces the tile grid can't paint cleanly)
    const mouth = m.mouth.map((g, i) => hinged(g, m.mouthHinges[i]!, i === 2 ? skin.tongue : skin.mand, headAttach))
    // the antennae: the scape on the head, the flagellum on the scape at the elbow
    const antennae = [0, 1].map((side) => {
      const root = m.antHinges[side * 2]!
      const elbow = m.antHinges[side * 2 + 1]!
      const scape = hinged(m.antennae[side * 2]!, root, skin.body, headAttach)
      const flag = hinged(m.antennae[side * 2 + 1]!, elbow, skin.body, scape.pivot, root)
      return { scape: scape.pivot, flag: flag.pivot, side: (side === 0 ? 1 : -1) as 1 | -1 }
    })
    // the wings: fore left, hind left, fore right, hind right, hinged on the thorax (the root)
    const wings = m.wings.map((g, i) => {
      const w = hinged(g, m.hinges[i]!, skin.wing, root)
      // drawn after the body; the far ones first
      w.mesh.renderOrder = 2
      return { pivot: w.pivot, side: (i < 2 ? 1 : -1) as 1 | -1, fore: i % 2 === 0 }
    })
    const flapMeshes = flaps
      ? riggedFlaps([
          { flaps: m.flaps, look: OUTLINE.look, parent: root },
          { flaps: m.headFlaps, look: OUTLINE.look, parent: headAttach },
          { flaps: m.abdFlaps, look: OUTLINE.look, parent: abdAttach },
        ])
      : []
    const scene = new THREE.Group()
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    scene.add(group)
    // the flower stands under the landed bee, its disc under the head and thorax
    const flower = cfg.ground ? paperFlower([-0.01, 0, 0], GROUND + FLOWER_H, GROUND) : null
    if (flower) {
      flower.group.visible = false
      scene.add(flower.group)
    }
    const dispose = () => {
      skin.dispose()
      flower?.dispose()
      for (const fm of flapMeshes) {
        fm.geometry.dispose()
        ;(fm.material as THREE.Material).dispose()
      }
    }
    return { scene, group, root, head, abd: [a0, a1], legBones, mouth, antennae, wings, flower: flower?.group ?? null, dispose }
  }, [m, cfg, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      m.body.dispose()
      m.wings.forEach((g) => g.dispose())
      m.mouth.forEach((g) => g.dispose())
      m.antennae.forEach((g) => g.dispose())
    },
    [m],
  )

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: AbejaAmount = {
      wings: v.wings ?? 1,
      buzz: v.buzz ?? BUZZ_HZ,
      body: v.body ?? 1,
      head: v.head ?? 1,
      legs: v.legs ?? 1,
      abdomen: v.abdomen ?? 1,
      antennae: v.antennae ?? 1,
      mouth: v.mouth ?? 1,
      rate: v.rate ?? 1,
    }
    const clip: AbejaClip = isClip(anim.clip) ? anim.clip : 'fly'
    let pose: AbejaPose
    if (freeze && freezeClip) pose = CLIPS(freezeClip, at ?? FREEZE_AT[freezeClip], amount, m)
    else if (freeze) pose = { ...frozenPose(), headYaw: cfg.headYaw }
    else pose = CLIPS(clip, anim.time, amount, m)
    rig.group.position.set(pose.x, pose.y, pose.z)
    rig.group.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX')
    rig.head.rotation.set(0, pose.headYaw, pose.headPitch, 'YZX')
    rig.abd.forEach((b) => b.rotation.set(0, pose.abdYaw * 0.5, pose.abd * 0.5, 'YZX'))
    rig.legBones.forEach((b, i) => legQuaternions(pose.legs[i]!, m.legs[i]!, b.femur.quaternion, b.tibia.quaternion))
    // the mandibles part sideways (each swinging its tip out about its outer hinge); the proboscis swings out
    const [mandL, mandR, prob] = rig.mouth
    mandL!.pivot.rotation.set(-pose.mand, -0.3 * pose.mand, 0)
    mandR!.pivot.rotation.set(pose.mand, 0.3 * pose.mand, 0)
    prob!.pivot.rotation.set(0, 0, PROB_FOLD * (1 - pose.prob) + pose.lap)
    prob!.pivot.visible = pose.prob > 0.04
    for (const a of rig.antennae) {
      const p = pose.ant[a.side === 1 ? 0 : 1]
      a.scape.rotation.set(0, -p.spread * a.side, p.pitch, 'YZX')
      a.flag.rotation.set(0, 0, -p.elbow)
    }
    for (const w of rig.wings) wingQuaternion(w.fore ? pose.fore : pose.hind, w.side, w.pivot.quaternion)
    if (rig.flower) rig.flower.visible = pose.flower
    if (shadow.current) {
      shadow.current.position.set(pose.x - 0.1, GROUND + 0.002, pose.z)
      const k = 1 + Math.max(0, pose.y) * 0.6
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => (cfg.ground ? shadowTexture() : null), [cfg])
  useEffect(() => () => shadowTex?.dispose(), [shadowTex])

  return (
    <group position={cfg.at} rotation-y={cfg.yaw}>
      <primitive object={rig.scene} />
      {shadowTex && (
        <mesh ref={shadow} position={[-0.1, GROUND, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.5, 1.0]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.18} depthWrite={false} color="#2c3a44" />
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

export function AbejaStage({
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
  view: AbejaView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: AbejaMesh
  knobs?: string
  clip?: AbejaClip
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const base = VIEWS[view]
    return { ...base, cam: vec3(cam) ?? base.cam, target: vec3(target) ?? base.target }
  }, [view, cam, target])
  const { controls: anim, panel } = useAnimControls(ABEJA_ANIM, { hidden: freeze, clip })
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
        <AbejaBody
          cfg={cfg}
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
