// PROTOTYPE — el dragón de Komodo on a plain stage (?view=side|threequarter|front|withfox|face, ?variant=AA|AC (the two
// kept variants: the real dragon's shape in its own colours or the alebrije's; each baked on its own, also picked in the
// panel's Variant menu, which swaps the model in place); ?clip=walk|idle|eat|taste, ?freeze=1, ?at=<s>: with freeze,
// the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the burro and the iguana so they read as one world; `withfox` sets it beside
// the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT_EGG,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  type Komodo,
  type KomodoAmount,
  type KomodoPalette,
  type KomodoVariant,
  KOMODO_AMOUNT,
  KOMODO_PAPER,
  MESH_SIMPLIFY,
  PALETTES,
  REGIONS,
  TONGUE_BONE,
  TONGUE_LEN,
  applyPose,
  eatPose,
  headInk,
  idlePose,
  jawInk,
  paletteOf,
  tastePose,
  walkPose,
} from './komodo'
import s from './Komodo.module.css'

export type KomodoView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the dragon stands (world) and its heading (rad about y; 0 = snout toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the claws (the mouth and nostrils are ink) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size: small, cool predator's eyes */
const EYE_SCALE = 0.56

/** The two kept variants (the user's picks: the real dragon's shape, then the colours it wears): the panel's names. */
export const KOMODO_VARIANTS: { key: KomodoVariant; label: string }[] = [
  { key: 'AA', label: 'AA · Komodo dragon' },
  { key: 'AC', label: 'AC · Alebrije' },
]

/**
 * A reptile's eye: an amber iris filling most of the eyeball, a dark round pupil, one slim rim a shade darker than the
 * skin, looking ahead, a level lid in the skin's colour hooding the iris's top (cool, calm) that comes down to blink.
 * Half the segments, front halves only, merged.
 */
const eyeStyle = (scale: number, palette: KomodoPalette): EyeStyle => {
  const e = PALETTES[palette].eye
  return {
    scale,
    mound: false,
    iris: 0.94,
    pupil: 0.4,
    lid: { color: e.lid, cover: 0.3, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [e.rim, e.rim],
    rimTube: 0.0042,
    rimRadius: 0.058,
    innerTube: 0,
    irisColor: e.iris,
    slide: 0.4,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (the hood), and shut */
const LID_TURN = { open: -0.04, shut: 1.4 }
/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating). */
const BLINKS = [1.3, 4.6, 8.1, 8.42, 11.6]
const BLINK_PERIOD = 14
const BLINK = { close: 0.08, hold: 0.05, open: 0.15 }
/** how shut the eyes are at time t (0 open … 1 shut) */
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

/** A membrane at the mouth's side shows only while the camera isn't on its side of the head (the cocodrilo's) */
const CHEEK_HIDE = 0.15
const TOOTH_LOOK = { color: '#f6eedc', roughness: 0.62 }

/** Square, tile-sized paper flaps at the silhouette only (a few along the topline: see bodyFlaps). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes sit on the head's sides, under
 * the brows, and still show past the snout from the front and three-quarter views) */
const EYE_HIDE = -0.2

/** where the dragon's middle is (x), so the views frame it, its head (x, y) for the face view, its length's framing
 * (× the views' distance) */
const FRAME = { mid: -0.62, head: [1.7, 0.5] as [number, number], zoom: 1.55, len: 5.5, tail: -3.37 }
/** withfox: the fox stands here (x), its nose about FOX_NOSE ahead of it; the dragon's head this far behind the fox */
const FOX_AT = 2.6
const FOX_NOSE = 1.3
const BG = '#efeee2'

function views(): Record<KomodoView, ViewConfig> {
  const F = FRAME
  const z = F.zoom
  const at = { pos: [-F.mid, 0, 0] as V3, yaw: 0 }
  const hx = F.head[0] - F.mid
  const hy = F.head[1]
  // withfox: the fox a little ahead of the snout, both facing the same way at the same depth, framed to fit both
  const wAt = -0.1 - F.head[0]
  const left = wAt + F.tail
  const right = FOX_AT + FOX_NOSE
  const wx = (left + right) / 2
  const wz = ((right - left) / 2 / 0.41) * 1.08
  return {
    side: { bg: BG, cam: [0, 0.3 + 0.6 * z, 5.5 * z], target: [0, 0.3, 0], fov: 30, at, fox: null, headYaw: 0.1 },
    threequarter: { bg: BG, cam: [3.3 * z, 0.3 + 1.7 * z, 3.4 * z], target: [0.3 * z, 0.18, 0], fov: 30, at, fox: null, headYaw: 0.15 },
    front: { bg: BG, cam: [hx + 2.2 * Math.max(z, 1), hy + 0.45, 0], target: [hx - 0.3, hy - 0.1, 0], fov: 30, at, fox: null, headYaw: 0 },
    face: { bg: BG, cam: [hx + 0.8, hy + 0.25, 0.8], target: [hx + 0.02, hy - 0.05, 0], fov: 30, at, fox: null, headYaw: 0.15 },
    withfox: {
      bg: '#8ec9f0',
      cam: [wx, 2.0, wz],
      target: [wx, 0.5, 0],
      fov: 34,
      at: { pos: [wAt, 0, 0], yaw: 0 },
      fox: [FOX_AT, 0, 0],
      headYaw: 0.15,
    },
  }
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
function komodoSkin(m: Komodo, palette: KomodoPalette, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle) {
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const p = stripPaper(m.tiles, strips, KOMODO_PAPER(palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, jaw: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(m.tiles, tiles, KOMODO_PAPER(palette), { bare: BARE, ink: headInk(), shade: true, bias: true, line: true })
  const jaw = tileMaterial(m.tiles, tiles, KOMODO_PAPER(palette), { bare: BARE, ink: jawInk(palette), shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    jaw: jaw.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      for (const m2 of [material, jaw.material]) m2.dispose()
      for (const t of [texture, jaw.texture]) t.dispose()
    },
  }
}

/**
 * The long forked tongue, on its own bone: a flat stem from its root (the group's origin, deep in the mouth) forward
 * `len`, then two slim prongs splayed apart on a pivot at the stem's front (`fork`, which the stage turns to flick).
 * Plain colour, like the real thing's bare skin.
 */
function forkedTongue(len: number, color: THREE.ColorRepresentation) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 })
  const stemR = 0.009 * (len / 0.45)
  const stemLen = len * 0.7
  const stemGeo = new THREE.CapsuleGeometry(stemR, stemLen, 3, 8)
  stemGeo.rotateZ(Math.PI / 2)
  stemGeo.scale(1, 0.55, 1)
  stemGeo.translate(stemLen / 2, 0, 0)
  const prongLen = len * 0.3
  const prongGeo = new THREE.CapsuleGeometry(stemR * 0.75, prongLen, 3, 6)
  prongGeo.rotateZ(Math.PI / 2)
  prongGeo.scale(1, 0.55, 1)
  prongGeo.translate(prongLen / 2, 0, 0)
  const group = new THREE.Group()
  group.add(new THREE.Mesh(stemGeo, mat))
  const fork = new THREE.Group()
  fork.position.x = stemLen
  for (const side of [1, -1]) {
    const prong = new THREE.Mesh(prongGeo, mat)
    prong.rotation.y = side * 0.2
    fork.add(prong)
  }
  group.add(fork)
  const dispose = () => {
    stemGeo.dispose()
    prongGeo.dispose()
    mat.dispose()
  }
  return { group, fork, dispose }
}

/** A paper egg for the eat clip: cream with brown flecks, on a low paper stone if the bite is above the ground. */
function paperEgg(r: number, stone: number) {
  const group = new THREE.Group()
  const shell = new THREE.MeshStandardMaterial({ color: '#f4ead2', roughness: 0.85 })
  const fleck = new THREE.MeshStandardMaterial({ color: '#9a6a3e', roughness: 0.9 })
  const rock = new THREE.MeshStandardMaterial({ color: '#a59c8c', roughness: 1 })
  const eggGeo = new THREE.SphereGeometry(r, 16, 12)
  eggGeo.scale(1.25, 1, 1)
  const egg = new THREE.Mesh(eggGeo, shell)
  const fleckGeo = new THREE.SphereGeometry(r * 0.12, 6, 4)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const b = (i / 9) * Math.PI - Math.PI / 2
    const f = new THREE.Mesh(fleckGeo, fleck)
    f.position.set(Math.cos(a) * Math.cos(b) * r * 1.22, Math.sin(b) * r * 0.97, Math.sin(a) * Math.cos(b) * r * 0.97)
    f.scale.set(1, 0.35, 1)
    f.lookAt(0, 0, 0)
    egg.add(f)
  }
  group.add(egg)
  const stoneGeo = new THREE.SphereGeometry(1, 14, 8)
  const base = new THREE.Mesh(stoneGeo, rock)
  base.scale.set(r * 2.2, Math.max(0.001, stone / 2), r * 1.9)
  base.position.y = -r - stone / 2
  base.visible = stone > 0.01
  group.add(base)
  const dispose = () => {
    for (const g of [eggGeo, fleckGeo, stoneGeo]) g.dispose()
    for (const m of [shell, fleck, rock]) m.dispose()
  }
  return { group, egg, dispose }
}

/** The animation panel: which clip, and how much of each motion. */
const KOMODO_ANIM: AnimSpec = {
  pinata: 'komodo',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle (tongue flicks)' },
    { key: 'eat', label: 'Eat (lunge & gulp)' },
    { key: 'taste', label: 'Tongue-flick taste' },
  ],
  duration: 6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'body', label: 'Body S-bend', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'tongue', label: 'Tongue', value: 1, only: ['walk', 'idle', 'taste'] },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, taste: tastePose } as const
/** the egg's radius (× the head's scale), and how far past the bite it sits (along the head's forward, world) */
const EGG = { r: 0.032, ahead: 0.0 }

export type KomodoMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: KomodoVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function KomodoBody({ mesh, ...props }: BodyProps & { mesh: KomodoMesh }) {
  const m = useBaked('komodo', props.variant, EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return m ? <KomodoModel {...props} m={m} /> : null
}

function KomodoModel({ cfg, variant, freeze, at, m, paper, flaps, look, tileLook, anim }: BodyProps & { m: Komodo }) {
  const palette = paletteOf(variant)
  const eye = useMemo(() => eyeStyle(EYE_SCALE, palette), [palette])
  const rig = useMemo(() => {
    const skin = komodoSkin(m, palette, paper, look, tileLook, eye)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = m.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : m.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(m.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((mat) => {
      const sm = new THREE.SkinnedMesh(m.body, mat)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = m.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: m.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const jaw = new THREE.SkinnedMesh(m.jaw, skin.jaw)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    const cheekMaterials = [0, 1].map(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide }))
    const cheeks = new THREE.SkinnedMesh(m.cheeks, cheekMaterials)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    const toothMaterial = new THREE.MeshStandardMaterial({ color: TOOTH_LOOK.color, roughness: TOOTH_LOOK.roughness, metalness: 0, vertexColors: true })
    const teeth = new THREE.SkinnedMesh(m.teeth, toothMaterial)
    teeth.bind(skeleton, body.bindMatrix)
    teeth.frustumCulled = false
    // the forked tongue on its own bone: its root at the bone, hidden while it is in
    const [tr, tg, tb] = PALETTES[palette].tongue
    const tongue = forkedTongue(TONGUE_LEN * m.headK, new THREE.Color(`rgb(${tr},${tg},${tb})`))
    const tongueRoot = m.pivots[TONGUE_BONE]!
    tongue.group.position.set(...tongueRoot)
    attach[TONGUE_BONE]!.add(tongue.group)
    const group = new THREE.Group()
    group.add(body, jaw, teeth, cheeks, ...shells, ...flapMeshes)
    // the egg: placed where the jaws close at the bite (the eat clip's pose then, by forward kinematics), on a stone
    // as high as the bite is off the ground
    applyPose(bones, eatPose(EAT_EGG.bite, 0), m)
    group.updateMatrixWorld(true)
    const biteW = new THREE.Vector3(...m.bite).applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    const eggR = EGG.r * m.headK
    const egg = paperEgg(eggR, Math.max(0, biteW.y - eggR))
    egg.group.position.copy(biteW)
    group.add(egg.group)
    // the egg in the mouth after the bite rides the jaw, crosswise between the jaws
    const held = paperEgg(eggR, 0)
    held.group.position.set(m.bite[0] - eggR * 0.6, m.bite[1] - eggR * 0.2, m.bite[2])
    attach[JAW_BONE]!.add(held.group)
    applyPose(bones, FROZEN, m)
    const dispose = () => {
      skin.dispose()
      toothMaterial.dispose()
      tongue.dispose()
      egg.dispose()
      held.dispose()
      for (const mat of cheekMaterials) mat.dispose()
      for (const fm of flapMeshes) {
        fm.geometry.dispose()
        ;(fm.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, cheekMaterials, tongue, egg, held, dispose }
  }, [m, palette, paper, flaps, look, tileLook, eye])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      m.body.dispose()
      m.jaw.dispose()
      m.cheeks.dispose()
      m.teeth.dispose()
    },
    [m],
  )

  // the camera in the dragon's rest space (the Eye needs one; its gaze is 'forward')
  const camLocal = useMemo(() => {
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(mat.invert())
  }, [cfg])

  // An eye turned well away from the camera is hidden, checked every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), side: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    m.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
    const w = eyeWorld
    rig.headAttach.getWorldQuaternion(w.q)
    w.p.set(...m.bite).applyMatrix4(rig.headAttach.matrixWorld)
    w.to.copy(camera.position).sub(w.p).normalize()
    const side = w.to.dot(w.side.set(0, 0, 1).applyQuaternion(w.q))
    rig.cheekMaterials[0]!.visible = side < CHEEK_HIDE
    rig.cheekMaterials[1]!.visible = side > -CHEEK_HIDE
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: KomodoAmount = { ...KOMODO_AMOUNT, ...Object.fromEntries(Object.keys(KOMODO_AMOUNT).map((k) => [k, v[k] ?? 1])) }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, m)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(still ? 0 : blinkAt(time))
    rig.tongue.group.visible = pose.tongue > 0.02
    rig.tongue.fork.rotation.z = pose.flick
    // the egg only for the eat clip: on the ground until the bite, then in the jaws until the last gulp
    const eating = clip === 'eat' && !still
    const u = (time * (freeze ? 1 : amount.rate)) % EAT_EGG.period
    rig.egg.group.visible = eating && u < EAT_EGG.bite + 0.02
    rig.held.group.visible = eating && u >= EAT_EGG.bite + 0.02 && u < EAT_EGG.gone
    if (shadow.current) {
      const k = 1 - pose.bob * 1.5
      shadow.current.scale.set(k, 1, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const len = FRAME.len

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would otherwise leave the eyes on the
          old, detached head (a hot reload, a new variant) */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          m.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[FRAME.mid, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[len + 0.6, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function KomodoStage({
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
  view: KomodoView
  variant: KomodoVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: KomodoVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: KomodoMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | taste) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = views()[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: KOMODO_VARIANTS, value: variant, onChange: (k) => onVariant(k as KomodoVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(KOMODO_ANIM, { hidden: freeze, clip, variants })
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
      {/* (not keyed by the variant: both share the framing, so a pick swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <KomodoBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
