// PROTOTYPE — la vaca on a plain stage (?view=side|threequarter|front|back|withfox, ?clip=walk|idle|eat|moo,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// Same paper, lights and eye as the fox and the colibrí so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and the tail switch's cards on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid); ?wire=1 draws the
// body's triangle edges over the paper.
// ?variant=A|B|C (PROTOTYPE v3): three head-and-neck answers — A hung head (a clear neck, the head hung from it, face
// ~45° down, cream head with an eye patch), B toy head (a raised collar ruff over a short neck, a compact dome with a
// short upright face and a forelock), C proud head (a long neck rising ~30°, the head high, a chocolate head with a
// white blaze). A floating bar (◀ ▶, or ←/→) flips between them (dev only; hidden with ?freeze=1).
// The cencerro (cowbell) is a lathe mesh hung from the collar under the throat, riding the neck bone and swinging as a
// damped pendulum driven by its hanging point's motion, kept within a cone clear of the throat and the dewlap.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { useNavigate } from '@tanstack/react-router'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, flapMesh } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { grassTuft } from '../paper/grass'
import { bakers } from '../paper/bakers'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  VACA_PAPER,
  type Vaca,
  FROZEN,
  GRASS,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  NECK_BONE,
  REGIONS,
  VACA_SCALE,
  applyPose,
  eatPose,
  idlePose,
  mooPose,
  walkPose,
  vacaHeadScale,
  setVacaVariant,
  VACA_VARIANTS,
  type VacaVariant,
} from './vaca'
import s from './Vaca.module.css'
import sw from '../Switcher.module.css'

export type VacaView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the vaca stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  vaca: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera, and its nod (rad, + = the muzzle up; default 0) */
  headYaw: number
  nod?: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the hooves and horns (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the eye's size on the drawn head (the model's sockets are cut for it); drawn VACA_SCALE bigger */
const EYE_DRAWN = 1.5
/**
 * Big soft dark-brown eyes with one slim chocolate rim lining the socket's lip (vaca.ts's SOCKET: the rim's outer edge
 * where the crater breaks out, so no shadowed wall shows outside it), looking ahead. No lid: on an eye turned this far
 * to the side a lid's edge reads as a drooping arc head-on (worried, sleepy), and at this size a thicker rim read as
 * spectacles.
 */
const EYE: EyeStyle = {
  scale: EYE_DRAWN * VACA_SCALE,
  mound: false,
  iris: 0.8,
  pupil: 0.56,
  lid: { color: '#3e2216', cover: 0.06, depth: 0.62 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#3e2216', '#f4a7b9'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#3a1c10',
  slide: 0.35,
  converge: 0.15,
}

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept, see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the tail switch: thin paper strips, a little longer than a tile */
const CARD_LOOK: FlapLook = { width: 0.026, length: 0.075, curl: 0.25, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this (just above zero: the far eye goes as it
 * turns edge-on, before its rim pokes out past the forehead's outline as a lump with a stray glint) */
const EYE_HIDE = 0.02

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** a view framed on the drawn cow, its camera and target scaled to the built size */
const sized = (v: V3): V3 => [v[0] * VACA_SCALE, v[1] * VACA_SCALE, v[2] * VACA_SCALE]

const VIEWS: Record<VacaView, ViewConfig> = {
  // (a little right of centre, so the animation panel doesn't cover the hind legs in the live walk)
  side: { bg: '#dcebf6', cam: sized([0.0, 0.95, 5.9]), target: sized([0.0, 0.82, 0]), fov: 30, vaca: AT_ORIGIN, fox: null, headYaw: -0.12 },
  // (the muzzle lifted a touch toward the camera above, so the smile under the pad shows)
  threequarter: { bg: '#dff1e4', cam: sized([3.9, 2.1, -3.9]), target: sized([0.25, 0.8, 0]), fov: 30, vaca: AT_ORIGIN, fox: null, headYaw: -0.12, nod: 0.1 },
  // (from further off with a narrower lens, so the head, nearer the camera, doesn't swell to hide the barrel)
  front: { bg: '#e6e2f4', cam: sized([9.4, 1.2, 0]), target: sized([0, 0.8, 0]), fov: 17.5, vaca: AT_ORIGIN, fox: null, headYaw: 0 },
  // (the head turned a little away from the camera's side, so the muzzle doesn't poke out past the neck)
  back: { bg: '#f3e6d6', cam: sized([-5.0, 1.55, -1.1]), target: sized([-0.1, 0.72, 0]), fov: 30, vaca: AT_ORIGIN, fox: null, headYaw: 0.16 },
  withfox: {
    bg: '#8ec9f0',
    // near eye level, so their heights compare honestly
    cam: [1.0, 1.7, -8.6],
    target: [-0.75, 0.85, -0.5],
    fov: 40,
    vaca: { pos: [0.3, 0, -0.5], yaw: 0 },
    // beside the vaca's hindquarters, at the same depth, both facing the same way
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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function vacaSkin(vaca: Vaca, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = vaca.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(vaca.tiles, strips, VACA_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(vaca.tiles, tiles, VACA_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

// ── the cencerro ────────────────────────────────────────────────────────────
/** the bell's size: its height from the loop to the lip, and the lip's radius (drawn on the cow's drawn scale) */
const BELL = { h: 0.12, lip: 0.056, strap: 0.03 }
/** and built this much bigger again: a cencerro for the heaviest animal in the garden (at 1 it read hoof-sized) */
const BELL_SIZE = 1.45
/** the pendulum: its length (s), gravity (a toy's, slower than real), damping, and how far it may swing from the
 * throat's normal: back toward the dewlap, forward (less since the face grew longer: the bell swung up under the chin at
 * the walk's lowest nod), and to either side (rad) */
const SWING = { len: 0.1 * BELL_SIZE * VACA_SCALE, g: 4.5, damp: 2.6, back: 0.2, fwd: 0.38, side: 0.55 }
/** as the neck lowers to graze, the forward swing's limit closes to this (rad from the throat's normal) by `neck`
 * (rad, lowered): the bell then lies back along the throat, clear of the lowered jaw */
const GRAZE_SWING = { fwd: 0.6, neck: -0.6 }

/** A flared bell (a lathe of its wall, out and back in, so its mouth is open), its clapper and its loop. */
function bellMesh() {
  const outer: [number, number][] = [
    [0.006, 0],
    [0.024, -0.004],
    [0.031, -0.018],
    [0.033, -0.045],
    [0.038, -0.075],
    [0.047, -0.1],
    [BELL.lip, -BELL.h + 0.004],
    [BELL.lip + 0.002, -BELL.h],
  ]
  const inner: [number, number][] = [
    [BELL.lip - 0.006, -BELL.h + 0.002],
    [0.041, -0.098],
    [0.032, -0.074],
    [0.027, -0.045],
    [0.024, -0.02],
    [0.001, -0.012],
  ]
  const profile = [...outer, ...inner].map(([r, y]) => new THREE.Vector2(r, y - BELL.strap))
  const brass = new THREE.MeshStandardMaterial({ color: '#d6a93e', metalness: 0.55, roughness: 0.38, side: THREE.DoubleSide })
  const bronze = new THREE.MeshStandardMaterial({ color: '#6a4a24', metalness: 0.4, roughness: 0.5 })
  const strapMat = new THREE.MeshStandardMaterial({ color: '#1cbdbd', roughness: 0.9 })
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 36), brass)
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 10), bronze)
  clapper.position.y = -BELL.strap - BELL.h + 0.016
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, BELL.h - 0.02, 6), bronze)
  rod.position.y = -BELL.strap - BELL.h / 2
  // the strap: a short turquoise tab from the collar down to the bell's crown, and a brass ring through it
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.024, BELL.strap + 0.01, 0.008), strapMat)
  strap.position.y = -BELL.strap / 2 + 0.004
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 8, 20), brass)
  ring.position.y = -BELL.strap + 0.004
  g.add(body, clapper, rod, strap, ring)
  const dispose = () => {
    g.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    brass.dispose()
    bronze.dispose()
    strapMat.dispose()
  }
  return { group: g, dispose }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / mooPose). */
const VACA_ANIM: AnimSpec = {
  pinata: 'vaca',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle (cud)' },
    { key: 'eat', label: 'Eat' },
    { key: 'moo', label: 'Moo' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'bell', label: 'Bell swing', value: 1, max: 2 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'moo'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, moo: mooPose } as const

export type VacaMesh = 'simple' | 'full'

function VacaBody({
  mesh,
  variant = 'A',
  ...props
}: {
  variant?: VacaVariant
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  mesh: VacaMesh
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  // (the rig's pivots and the grass are module state: set the variant before anything reads them)
  setVacaVariant(variant)
  const vaca = useBaked('vaca', bakers.vaca, EYE_DRAWN, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY, variant)
  return vaca ? <VacaModel {...props} vaca={vaca} /> : null
}

function VacaModel({
  cfg,
  freeze,
  at,
  vaca,
  paper,
  flaps,
  wire,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  vaca: Vaca
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eyeStyle = useMemo(() => ({ ...EYE, scale: EYE.scale * vacaHeadScale() }), [vaca])
  const rig = useMemo(() => {
    const skin = vacaSkin(vaca, paper, look, tileLook)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(vaca.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(vaca.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // ?wire=1: the triangles' edges, riding the same skeleton
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(vaca.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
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
        for (const [list, flook] of [
          [vaca.flaps[i]!, OUTLINE.look],
          [vaca.cards[i]!, CARD_LOOK],
        ] as const) {
          if (!list.length) continue
          const m = flapMesh(list, flook)
          attach[i]!.add(m)
          flapMeshes.push(m)
        }
      })
    // the bell: its pivot at the strap's top, just off the collar under the throat, riding the neck
    const bell = bellMesh()
    bell.group.scale.setScalar(VACA_SCALE * BELL_SIZE)
    const bellPivot = new THREE.Group()
    const bp = vaca.bell.p
    const bn = vaca.bell.n
    const off = 0.006 * VACA_SCALE
    bellPivot.position.set(bp[0] + bn[0] * off, bp[1] + bn[1] * off, bp[2] + bn[2] * off)
    bellPivot.add(bell.group)
    attach[NECK_BONE]!.add(bellPivot)
    const group = new THREE.Group()
    group.add(body, ...shells)
    const dispose = () => {
      skin.dispose()
      bell.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, bellPivot, dispose }
  }, [vaca, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => vaca.body.dispose(), [vaca])

  // the camera in the vaca's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.vaca.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.vaca.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head's curve; hide it so its iris can't poke out past the
  // outline as a lump. Checked every frame against the live camera, so orbiting and head turns never leave an eye
  // missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    vaca.eyes.forEach((e, i) => {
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

  // the bell's pendulum: forward swing φ and sideways swing ψ (world, from hanging straight down), driven by its
  // pivot's acceleration, clamped into a cone round the throat's normal so it never swings into the throat or dewlap
  const swing = useMemo(
    () => ({
      phi: 0,
      psi: 0,
      dphi: 0,
      dpsi: 0,
      prev: [] as THREE.Vector3[],
      p: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      qt: new THREE.Quaternion(),
      e: new THREE.Euler(0, 0, 0, 'ZXY'),
      rest: Math.atan2(vaca.bell.n[0], -vaca.bell.n[1]),
    }),
    [vaca],
  )
  const updateBell = (dt: number, neck: number, amount: number, still: boolean) => {
    const w = swing
    // the throat's normal turns with the neck; the bell stays within its cone
    const centre = w.rest + neck
    const lo = centre - SWING.back
    const hi = centre + SWING.fwd + (GRAZE_SWING.fwd - SWING.fwd) * Math.min(1, Math.max(0, neck / GRAZE_SWING.neck))
    rig.bellPivot.getWorldPosition(w.p)
    if (still) {
      w.phi = Math.min(hi, Math.max(lo, 0))
      w.psi = 0
      w.dphi = w.dpsi = 0
      w.prev = []
    } else {
      w.prev.push(w.p.clone())
      if (w.prev.length > 3) w.prev.shift()
      const h = Math.min(dt, 1 / 30)
      let ax = 0
      let az = 0
      if (w.prev.length === 3 && h > 0) {
        const [a, b, c] = w.prev as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
        ax = ((c.x - 2 * b.x + a.x) / (h * h)) * amount
        az = ((c.z - 2 * b.z + a.z) / (h * h)) * amount
      }
      // clamp the drive so a hitch in frame times can't fling it
      ax = Math.max(-6, Math.min(6, ax))
      az = Math.max(-6, Math.min(6, az))
      const n = 4
      for (let i = 0; i < n; i++) {
        const k = h / n
        w.dphi += (-(SWING.g * Math.sin(w.phi) + ax * Math.cos(w.phi)) / SWING.len - SWING.damp * w.dphi) * k
        w.dpsi += (-(SWING.g * Math.sin(w.psi) - az * Math.cos(w.psi)) / SWING.len - SWING.damp * w.dpsi) * k
        w.phi += w.dphi * k
        w.psi += w.dpsi * k
      }
      if (w.phi < lo || w.phi > hi) {
        w.phi = Math.min(hi, Math.max(lo, w.phi))
        w.dphi *= -0.3
      }
      if (Math.abs(w.psi) > SWING.side) {
        w.psi = Math.sign(w.psi) * SWING.side
        w.dpsi *= -0.3
      }
    }
    // the bell's world orientation (in the vaca's frame), into its parent's frame
    w.e.set(w.psi, 0, w.phi)
    w.qt.setFromEuler(w.e)
    rig.group.getWorldQuaternion(w.q)
    w.qt.premultiply(w.q)
    rig.bellPivot.parent!.getWorldQuaternion(w.q)
    rig.bellPivot.quaternion.copy(w.q.invert().multiply(w.qt))
  }

  // a tuft the cow's size: built at the drawn size and scaled up with it
  const grass = useMemo(() => {
    const g = grassTuft({ x: GRASS.x / VACA_SCALE, h: GRASS.h / VACA_SCALE })
    g.mesh.scale.setScalar(VACA_SCALE)
    return g
  }, [])
  useEffect(() => () => grass.dispose(), [grass])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw, nod: cfg.nod ?? 0 } : CLIPS[clip](at, cfg.headYaw)) : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, pose)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateBell(dt, pose.neck, v.bell ?? 1, freeze)
    // the grass only grows for the eat clip (not under the frozen standing pose)
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      // the shadow tightens a touch as the body dips
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.vaca.pos} rotation-y={cfg.vaca.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          vaca.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eyeStyle} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.15 * VACA_SCALE, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.6 * VACA_SCALE, 1.2 * VACA_SCALE]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** A soft round shadow on the ground under the fox (its paws stand on y = 0, but with no shadow it read as floating
 * beside the vaca's). */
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
export const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/**
 * A vaca standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (it advances it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/zoo). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function VacaPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: VacaMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, vaca: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <VacaBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} mesh={mesh} wire={false} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

const VARIANT_KEYS = Object.keys(VACA_VARIANTS) as VacaVariant[]

/** The prototype's variant switcher: ◀ key · name ▶ (and ←/→), keeping the view and the clip in the URL. */
function VariantBar({ variant, view, clip }: { variant: VacaVariant; view: VacaView; clip?: string }) {
  const navigate = useNavigate()
  const i = VARIANT_KEYS.indexOf(variant)
  const go = (d: number) =>
    navigate({
      to: '/prototype/vaca',
      search: (prev: Record<string, unknown>) => ({ ...prev, view, clip: clip as 'walk' | 'idle' | 'eat' | 'moo' | undefined, variant: VARIANT_KEYS[(i + d + VARIANT_KEYS.length) % VARIANT_KEYS.length]! }),
      replace: true,
    } as never)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement | null)?.isContentEditable) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  if (!import.meta.env.DEV) return null
  return (
    <div className={sw.bar}>
      <button type="button" onClick={() => go(-1)} aria-label="Previous variant">
        ◀
      </button>
      <span>
        {variant} · {VACA_VARIANTS[variant].name}
      </span>
      <button type="button" onClick={() => go(1)} aria-label="Next variant">
        ▶
      </button>
    </div>
  )
}

export function VacaStage({
  variant = 'A',
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  wire = false,
  knobs,
  clip,
  at,
  panel: showPanel = true,
}: {
  variant?: VacaVariant
  view: VacaView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: VacaMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | moo) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the animation panel (off for walk strips) */
  panel?: boolean
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(VACA_ANIM, { hidden: freeze || !showPanel, clip })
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
        {/* (a warm but near-neutral bounce from the ground: a peach one tinted the cream belly's underside pink, a streak
            running forward from the udder) */}
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <VacaBody key={variant} variant={variant} cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} />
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
      {!freeze && <VariantBar variant={variant} view={view} clip={anim.clip} />}
    </div>
  )
}
