// PROTOTYPE — el pez linterna on a plain stage (?variant=A|B|C the shape, ?palette=A|B|C its colours: all nine
// pairings are kept as permanent options, picked in the panel's Shape and Colours menus;
// ?view=side|threequarter|front|withfox, ?clip=swim|idle|eat|flash, ?freeze=1, ?at=<s>: with freeze, the clip held at
// that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the tiburón and the koi so they read as one world; it hangs in the garden air
// about the fox's head height, a soft shadow on the ground under it; `withfox` sets it beside the fox. ?paper=relief
// (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts); ?flaps=1|0
// turns the paper flaps on or off. ?mesh=simple (default: the thinned body) | full.
// The lure is a mesh of its own on the rod's last bone, emissive (it shines at night too), with a soft halo; its glow
// follows the pose's `glow`.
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
  EAT_SHRIMP,
  EYE_SCALE,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  type Linterna,
  MESH_SIMPLIFY,
  PALETTES,
  ROD_BONES,
  type Variant,
  applyPose,
  eatPose,
  flashPose,
  idlePose,
  linternaPaper,
  mouthInk,
  swimPose,
} from './linterna'
import s from './Linterna.module.css'

export type LinternaView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where it hangs (world) and its heading (rad about y; 0 = nose toward +x) */
  fish: { pos: V3; yaw: number }
  fox: V3 | null
}

/** the panel's Shape and Colours menus (all nine pairings are kept) */
const SHAPES = [
  { key: 'A', label: 'A · Melanocetus (humpback)' },
  { key: 'B', label: 'B · Juguete (toy)' },
  { key: 'C', label: 'C · Rape (goosefish)' },
]
const COLOURINGS = [
  { key: 'A', label: 'A · Abismo (indigo)' },
  { key: 'B', label: 'B · Chicle (pastel lilac)' },
  { key: 'C', label: 'C · Fiesta (teal)' },
]

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/** The eyes: a predator's, small and cool (A, C), set in sockets high on the head; the toy's (B) bigger and rounder
 * with less lid. Merged, half detail, front halves only; the iris moves (it looks round) and the upper lid blinks. */
const eyeStyle = (variant: Variant, palette: Variant): EyeStyle => {
  const P = PALETTES[palette].eye
  const toy = variant === 'B'
  return {
    scale: EYE_SCALE[variant],
    mound: false,
    iris: toy ? 0.66 : 0.82,
    rim: 'pink',
    gaze: 'forward',
    rimColors: P.rim,
    rimTube: toy ? 0.0065 : 0.0055,
    rimRadius: 0.061,
    innerTube: 0,
    irisColor: P.iris,
    pupil: toy ? 0.55 : 0.42,
    ball: P.ball,
    slide: 0.3,
    lid: { color: P.lid, cover: toy ? 0.08 : 0.22, depth: 1, line: { color: P.rim[0], width: 0.05 } },
    detail: 0.5,
    front: true,
    merge: true,
  }
}

/** an eye shows while its facing · the direction to the camera is above this (set high on the head, it still shows
 * over the crown from three-quarter and above) */
const EYE_HIDE = -0.3
/** the blink: the upper lid's turn, open → shut */
const LID_TURN = { open: 0, shut: 1.4 }
/** how far the iris slides as it looks round (eye units) */
const IRIS_LOOK = 0.012
const BLINKS = [0.9, 4.1, 4.38, 8.2, 11.6]
const BLINK_PERIOD = 13.1
const BLINK = { close: 0.07, hold: 0.05, open: 0.14 }
function blinkAt(t: number): number {
  const u = ((t % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD
  let shut = 0
  for (const b of BLINKS) {
    const d = u - b
    if (d < 0 || d > BLINK.close + BLINK.hold + BLINK.open) continue
    const k = d < BLINK.close ? d / BLINK.close : d < BLINK.close + BLINK.hold ? 1 : 1 - (d - BLINK.close - BLINK.hold) / BLINK.open
    shut = Math.max(shut, k * k * (3 - 2 * k))
  }
  return shut
}

/** Square, tile-sized paper flaps at the silhouette only: on the toy's fin edges, along the goosefish's jaw and head
 * rim (its fringe of skin flaps); none on the humpback. */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a pale aqua (the garden's air, the tiburón's) */
const BG = '#d6edf0'

const VIEWS: Record<LinternaView, ViewConfig> = {
  side: { bg: BG, cam: [-0.1, 1.15, 5.6], target: [-0.1, 1.05, 0], fov: 30, fish: AT_ORIGIN, fox: null },
  threequarter: { bg: BG, cam: [3.3, 2.0, 3.6], target: [0.0, 1.0, 0], fov: 30, fish: AT_ORIGIN, fox: null },
  // head-on, a little above (the goosefish's eyes are on top of its head)
  front: { bg: BG, cam: [4.8, 1.3, 0], target: [0.2, 1.02, 0], fov: 30, fish: AT_ORIGIN, fox: null },
  withfox: { bg: '#a8dbe6', cam: [0.3, 2.0, 8.6], target: [0.0, 0.85, 0], fov: 34, fish: { pos: [1.45, 0, 0], yaw: 0 }, fox: [-1.45, 0, 0] },
}

function radialTexture(stops: [number, string][]) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [o, col] of stops) grad.addColorStop(o, col)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function fishSkin(fish: Linterna, palette: Variant, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = fish.eyes.map((e) => ({ p: e.p, r: 0.085 }))
    const p = stripPaper(fish.tiles, strips, linternaPaper(palette), { keepOff })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(fish.tiles, tiles, linternaPaper(palette), { ink: mouthInk(palette) })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** A paper shrimp for the eat clip: a curled body of pink segments with cream bands, a fan tail, feelers and black eyes. */
function paperShrimp() {
  const group = new THREE.Group()
  const pink = new THREE.MeshStandardMaterial({ color: '#ff8466', roughness: 0.9 })
  const cream = new THREE.MeshStandardMaterial({ color: '#ffd8bf', roughness: 0.9 })
  const black = new THREE.MeshBasicMaterial({ color: '#1a0c08' })
  const geos: THREE.BufferGeometry[] = []
  // the body: segments along a curl in the xy-plane, head at +x
  const seg = new THREE.SphereGeometry(1, 12, 8)
  geos.push(seg)
  const N = 6
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1)
    const a = -0.3 - 1.7 * t
    const r = 0.03 * (1 - 0.55 * t)
    const m = new THREE.Mesh(seg, i % 2 ? cream : pink)
    m.position.set(0.055 * Math.cos(a) - 0.01, 0.055 * Math.sin(a) + 0.05, 0)
    m.scale.set(r * 1.05, r * 0.9, r * 0.85)
    group.add(m)
  }
  const head = new THREE.Mesh(seg, pink)
  head.position.set(0.055, 0.035, 0)
  head.scale.set(0.038, 0.026, 0.026)
  group.add(head)
  // the fan tail
  const fan = new THREE.ConeGeometry(0.022, 0.035, 8)
  fan.scale(1, 1, 0.3)
  geos.push(fan)
  const tail = new THREE.Mesh(fan, pink)
  tail.position.set(-0.03, -0.03, 0)
  tail.rotation.z = 2.6
  group.add(tail)
  // feelers
  const feeler = new THREE.CylinderGeometry(0.0018, 0.0012, 0.12, 4)
  feeler.translate(0, 0.06, 0)
  geos.push(feeler)
  for (const side of [1, -1]) {
    const f = new THREE.Mesh(feeler, cream)
    f.position.set(0.085, 0.04, 0.008 * side)
    f.rotation.set(0.25 * side, 0, -1.0)
    group.add(f)
    const e = new THREE.Mesh(seg, black)
    e.position.set(0.075, 0.05, 0.016 * side)
    e.scale.setScalar(0.007)
    group.add(e)
  }
  const dispose = () => {
    for (const g of geos) g.dispose()
    for (const m of [pink, cream, black]) m.dispose()
  }
  return { group, dispose }
}

/** The animation panel: which clip, and how much of each motion (see swimPose / idlePose / eatPose / flashPose). */
const LINTERNA_ANIM: AnimSpec = {
  pinata: 'linterna',
  clips: [
    { key: 'swim', label: 'Swim (scull)' },
    { key: 'idle', label: 'Idle (lure 8)' },
    { key: 'eat', label: 'Eat (shrimp)' },
    { key: 'flash', label: 'Lure flash' },
  ],
  duration: 8,
  channels: [
    { key: 'tail', label: 'Tail scull', value: 1 },
    { key: 'fins', label: 'Pectorals', value: 1 },
    { key: 'rod', label: 'Rod', value: 1 },
    { key: 'glow', label: 'Glow', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1, only: ['swim', 'idle', 'eat'] },
    { key: 'body', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { swim: swimPose, idle: idlePose, eat: eatPose, flash: flashPose } as const

/** the shrimp: its size, and where it drifts in from (model units along the open mouth's way out, and up, and aside) */
const SHRIMP = { scale: 1.3, out: 0.75, up: -0.15, side: 0.35 }

export type LinternaMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: Variant
  palette: Variant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function LinternaBody({ mesh, ...props }: BodyProps & { mesh: LinternaMesh }) {
  const fish = useBaked('linterna', props.variant, props.palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return fish ? <LinternaModel {...props} fish={fish} /> : null
}

function LinternaModel({ cfg, variant, palette, freeze, at, fish, paper, flaps, look, tileLook, anim }: BodyProps & { fish: Linterna }) {
  const eye = useMemo(() => eyeStyle(variant, palette), [variant, palette])
  const pal = PALETTES[palette]
  const rig = useMemo(() => {
    const skin = fishSkin(fish, palette, paper, look, tileLook)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = fish.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : fish.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(fish.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const bound = (geo: THREE.BufferGeometry, m: THREE.Material) => {
      const sm = new THREE.SkinnedMesh(geo, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    }
    const shells = skin.shells.map((m) => bound(fish.body, m))
    const jaw = bound(fish.jaw, skin.material)
    const toothMaterial = new THREE.MeshStandardMaterial({ color: pal.tooth, roughness: 0.45, metalness: 0 })
    const teeth = bound(fish.teeth, toothMaterial)
    const rodMaterial = new THREE.MeshStandardMaterial({ color: pal.rod, roughness: 0.85, metalness: 0 })
    const rod = bound(fish.rod, rodMaterial)
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = fish.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // the lure: a bulb on the rod's tip, emissive, with a soft halo of its glow round it
    const lureGeo = new THREE.SphereGeometry(fish.lure.r, 20, 14)
    const lureMaterial = new THREE.MeshStandardMaterial({ color: pal.lure, emissive: pal.glow, emissiveIntensity: 0.9, roughness: 0.35 })
    const lure = new THREE.Mesh(lureGeo, lureMaterial)
    lure.position.set(...fish.lure.p)
    const haloTex = radialTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.25, 'rgba(255,255,255,0.55)'],
      [1, 'rgba(255,255,255,0)'],
    ])
    const haloMaterial = new THREE.SpriteMaterial({ map: haloTex, color: pal.glow, transparent: true, opacity: 0.45, depthWrite: false })
    const halo = new THREE.Sprite(haloMaterial)
    halo.position.copy(lure.position)
    halo.scale.setScalar(fish.lure.r * 6)
    attach[ROD_BONES[2]!]!.add(lure, halo)
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: fish.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const shrimp = paperShrimp()
    shrimp.group.scale.setScalar(SHRIMP.scale)
    const group = new THREE.Group()
    group.add(body, jaw, teeth, rod, shrimp.group, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      for (const m of [toothMaterial, rodMaterial, lureMaterial, haloMaterial]) m.dispose()
      lureGeo.dispose()
      haloTex.dispose()
      shrimp.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, jawAttach: attach[JAW_BONE]!, lure, lureMaterial, halo, haloMaterial, shrimp: shrimp.group, dispose }
  }, [fish, palette, pal, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      fish.body.dispose()
      fish.jaw.dispose()
      fish.teeth.dispose()
      fish.rod.dispose()
    },
    [fish],
  )

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.fish.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.fish.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const irisGroups = useRef<({ g: THREE.Group; x: number; y: number } | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }), [])
  // Each eye is hidden only once it has turned well away from the live camera, checked every frame.
  const updateEyes = (camera: THREE.Camera, shut: number, lookAt: [number, number]) => {
    const w = tmp
    rig.headAttach.getWorldQuaternion(w.q)
    fish.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
    irisGroups.current.forEach((ir, i) => {
      if (!ir) return
      // (the eye's x runs toward the head's front on the left eye, its back on the right: mirrored)
      ir.g.position.x = ir.x + lookAt[0] * IRIS_LOOK * (i === 0 ? 1 : -1)
      ir.g.position.y = ir.y + lookAt[1] * IRIS_LOOK
    })
  }

  /** the shrimp: drifting in to the lure until the snap, then sucked into the open mouth; gone at the gulp */
  const placeShrimp = (clip: string, u: number, show: boolean) => {
    const f = rig.shrimp
    f.visible = show && clip === 'eat' && u < EAT_SHRIMP.gone
    if (!f.visible) return
    const w = tmp
    // the lure (world → the rig's group), the mouth's middle and its way out (rest → the head's world)
    rig.lure.getWorldPosition(w.a)
    rig.group.worldToLocal(w.a)
    w.b.set(...fish.mouth.c).applyMatrix4(rig.headAttach.matrixWorld)
    rig.group.worldToLocal(w.b)
    w.c.set(...fish.mouth.open).transformDirection(rig.headAttach.matrixWorld)
    if (u < EAT_SHRIMP.snap) {
      const k = Math.min(1, u / (EAT_SHRIMP.snap - 0.1))
      const e = 1 - (1 - k) ** 2
      // from out ahead of the mouth, aside and below, to just under the lure
      const start = w.p.copy(w.b).addScaledVector(w.c, SHRIMP.out)
      start.y += SHRIMP.up
      start.z += SHRIMP.side
      const end = w.to.copy(w.a)
      end.y -= fish.lure.r * 1.6
      f.position.copy(start).lerp(end, e)
      f.position.y += 0.03 * Math.sin(u * 5)
      f.rotation.set(0, Math.PI + 0.5 * (1 - e) + 0.2 * Math.sin(u * 6), 0.15 * Math.sin(u * 4))
      f.scale.setScalar(SHRIMP.scale)
    } else {
      // sucked in: from under the lure into the mouth's middle, shrinking a little as it goes in
      const k = Math.min(1, (u - EAT_SHRIMP.snap) / (EAT_SHRIMP.gone - EAT_SHRIMP.snap - 0.08))
      const e = k * k
      const from = w.to.copy(w.a)
      from.y -= fish.lure.r * 1.6
      f.position.copy(from).lerp(w.b, e)
      f.rotation.set(0, Math.PI + 2.5 * e, 0)
      f.scale.setScalar(SHRIMP.scale * (1 - 0.35 * e))
    }
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { tail: v.tail ?? 1, fins: v.fins ?? 1, rod: v.rod ?? 1, glow: v.glow ?? 1, jaw: v.jaw ?? 1, body: v.body ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'swim'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? FROZEN : CLIPS[clip](time, freeze ? undefined : amount)
    applyPose(rig.bones, pose, fish.pivots)
    rig.group.updateMatrixWorld(true)
    updateEyes(state.camera, still ? 0 : blinkAt(time), pose.look)
    rig.lureMaterial.emissiveIntensity = 0.9 * pose.glow
    rig.haloMaterial.opacity = Math.min(0.9, 0.45 * pose.glow)
    rig.halo.scale.setScalar(fish.lure.r * (5 + 2 * pose.glow))
    const u = (time * (freeze ? 1 : amount.rate)) % EAT_SHRIMP.period
    placeShrimp(clip, u, !still)
    if (shadow.current) {
      const k = 1 + pose.bob * 0.8
      shadow.current.scale.set(k, 1, k)
    }
  })

  const shadowTex = useMemo(
    () =>
      radialTexture([
        [0, 'rgba(0,0,0,1)'],
        [0.5, 'rgba(0,0,0,0.5)'],
        [1, 'rgba(0,0,0,0)'],
      ]),
    [],
  )
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.fish.pos} rotation-y={cfg.fish.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          fish.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye
                e={e}
                cam={camLocal}
                style={eye}
                lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))}
                irisRef={(g) => void (irisGroups.current[i] = g ? { g, x: g.position.x, y: g.position.y } : null)}
              />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[variant === 'C' ? 2.2 : 1.6, variant === 'C' ? 1.2 : 1.0]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function LinternaStage({
  view,
  variant,
  palette,
  onPick,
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
  view: LinternaView
  /** the shape: A humpback · B toy · C goosefish */
  variant: Variant
  /** the colours (default the shape's own) */
  palette: Variant
  /** the panel's Shape / Colours menus: the page writes the pick to its route */
  onPick?: (pick: { variant?: Variant; palette?: Variant }) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: LinternaMesh
  knobs?: string
  /** the animation to start with (swim | idle | eat | flash) */
  clip?: string
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[ ,_]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = VIEWS[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  const variants = onPick
    ? [
        { label: 'Shape', options: SHAPES, value: variant, onChange: (k: string) => onPick({ variant: k as Variant }) },
        { label: 'Colours', options: COLOURINGS, value: palette, onChange: (k: string) => onPick({ palette: k as Variant }) },
      ]
    : undefined
  const { controls: anim, panel } = useAnimControls(LINTERNA_ANIM, { hidden: freeze, clip, variants })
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
        <LinternaBody cfg={cfg} variant={variant} palette={palette} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
