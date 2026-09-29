// PROTOTYPE — el pavorreal on a plain stage (?view=side|threequarter|front|withfox|display, ?clip=walk|idle|eat|flap|
// display, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: a camera of its
// own), with the animation panel. ?variant=real|dulce|fiesta picks one of the three kept colourings on the one shape
// (PAVORREAL_VARIANTS, each baked on its own, see ./pavorreal.ts); the panel's Variant menu swaps it in place.
// Same paper, lights and eye as the fox and the gallo so they read as one world; `withfox` stands it next to the fox;
// `display` frames the open fan from the front three-quarter (frozen at the full fan).
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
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
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { grassTuft } from '../paper/grass'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BODY_BONE,
  BONE_PARENT,
  BONES,
  DISPLAY_HOLD,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PALETTES,
  PAVO_AMOUNT,
  type PavoAmount,
  type PavoPose,
  type PavoRig,
  type PavoPaletteKey,
  type Pavorreal,
  REGIONS,
  TILE_H,
  TILE_W,
  WING_FOLD_Q,
  type WingRig,
  applyPose,
  blinkAt,
  displayPose,
  eatPose,
  flapPose,
  idlePose,
  pavoInk,
  pavoPaper,
  poseTrain,
  walkPose,
  wingRig,
} from './pavorreal'
import { trainMaterial, withFaceInk } from './trainPaper'
import s from './Pavorreal.module.css'

export type PavoView = 'side' | 'threequarter' | 'front' | 'withfox' | 'display'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the pavorreal stands (world) and its heading (rad about y; 0 = bill toward +x) */
  pavo: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** a moderate eye (not bug-eyed) with a dark brown iris and one slim rim, sitting in the dark mask; an upper lid in the
 * mask's colour tucked up out of sight, coming down to blink */
const eyeStyle = (scale: number, palette: PavoPaletteKey): EyeStyle => {
  const p = PALETTES[palette]
  return {
    scale,
    mound: false,
    iris: 0.8,
    pupil: 0.5,
    lid: { color: hex(p.regions.mask), cover: 0.14, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: p.rim,
    rimTube: 0.0032,
    rimRadius: 0.06,
    innerTube: 0,
    irisColor: p.iris,
    slide: 0.6,
    converge: 0.2,
    detail: 0.5,
    front: true,
  }
}
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (the breast, the back and the neck's base: see
 * FLAP_KEEP in ./pavorreal.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 600,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: the head is narrow, so the far eye
 * still peeks past the bill some way round from head-on */
const EYE_HIDE = -0.22

/** The three kept variants (the user's picks): the one shape in each colouring, and the panel's names. */
export const PAVORREAL_VARIANTS: { key: PavoPaletteKey; label: string }[] = [
  { key: 'real', label: 'Real' },
  { key: 'dulce', label: 'Dulce' },
  { key: 'fiesta', label: 'Fiesta' },
]

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const SKY = '#d3e8f5'

const VIEWS: Record<PavoView, ViewConfig> = {
  side: { bg: SKY, cam: [-0.85, 1.0, 6.6], target: [-0.85, 0.9, 0], fov: 30, pavo: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: SKY, cam: [4.0, 2.6, -5.2], target: [-0.6, 0.8, 0], fov: 30, pavo: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: SKY, cam: [6.4, 1.3, 0], target: [0, 0.95, 0], fov: 30, pavo: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [-0.3, 2.6, -8.6],
    target: [-1.4, 0.95, -0.3],
    fov: 39,
    pavo: { pos: [1.1, 0, -0.3], yaw: 0 },
    fox: [-3.1, 0, -0.3],
    headYaw: -0.2,
  },
  display: { bg: SKY, cam: [5.8, 2.3, -3.6], target: [-0.4, 1.35, 0], fov: 34, pavo: AT_ORIGIN, fox: null, headYaw: -0.25 },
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

/** The body paper (the tile mosaic with the bill's and face's ink, or the strip paper), the wings' (always the
 * mosaic), the crest's plain colours and the train's cards. */
function pavoSkin(pavo: Pavorreal, palette: PavoPaletteKey, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = pavoPaper(palette)
  const wings = tileMaterial(pavo.wings.tiles, tiles, colors)
  const crest = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
  const train = trainMaterial(PALETTES[palette], tiles, [TILE_W, TILE_H])
  const rest = [wings.material, crest, train] as THREE.Material[]
  const disposeRest = () => {
    for (const m of rest) m.dispose()
    wings.texture.dispose()
  }
  if (paper === 'strips') {
    const keepOff = pavo.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(pavo.tiles, strips, colors, { keepOff, bare: BARE })
    return {
      material: p.base as THREE.Material,
      shells: p.shells as THREE.Material[],
      wings: wings.material as THREE.Material,
      crest,
      train,
      dispose: () => {
        p.dispose()
        disposeRest()
      },
    }
  }
  const { material, texture } = tileMaterial(pavo.tiles, tiles, colors, { bare: BARE, ink: pavoInk(palette), shade: true, line: true })
  withFaceInk(material, PALETTES[palette].white)
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    wings: wings.material as THREE.Material,
    crest,
    train,
    dispose: () => {
      material.dispose()
      texture.dispose()
      disposeRest()
    },
  }
}

/** The animation panel: which clip, and how much of each motion. */
const PAVO_ANIM: AnimSpec = {
  pinata: 'pavorreal',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Peck (eat)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'display', label: 'Display (fan)' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'train', label: 'Train', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'flap', 'display'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, flap: flapPose, display: displayPose } as const
type ClipKey = keyof typeof CLIPS

export type PavoMesh = 'simple' | 'full'

interface ModelProps {
  cfg: ViewConfig
  view: PavoView
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function PavoBody({ mesh, palette, ...props }: ModelProps & { mesh: PavoMesh; palette: PavoPaletteKey }) {
  const baked = useBaked('pavorreal', palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // while a new variant bakes, keep showing the last one (never blank)
  const last = useRef<{ pavo: Pavorreal; palette: PavoPaletteKey } | null>(null)
  if (baked && last.current?.pavo !== baked) last.current = { pavo: baked, palette }
  const shown = last.current
  return shown ? <PavoModel {...props} pavo={shown.pavo} palette={shown.palette} /> : null
}

function PavoModel({ cfg, view, freeze, at, pavo, palette, paper, flaps, look, tileLook, anim }: ModelProps & { pavo: Pavorreal; palette: PavoPaletteKey }) {
  const eye = useMemo(() => eyeStyle(pavo.eyeScale, palette), [pavo, palette])
  const rig = useMemo(() => {
    const skin = pavoSkin(pavo, palette, paper, look, tileLook, pavo.eyeScale)
    const pivots = pavo.rig.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(pavo.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(pavo.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: pavo.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the wings: each an arm hinged on the body (its folded rest undone, so it turns in its own open frame) and a hand
    // hinged on the arm's wrist (see wingRig)
    const f = pavo.wings.fold
    const unfold = WING_FOLD_Q.clone().invert()
    const wings = ([0, 1] as const).map((side) => {
      const m = side ? -1 : 1
      const arm = new THREE.Group()
      const undo = new THREE.Group()
      undo.quaternion.set(unfold.x * m, unfold.y * m, unfold.z, unfold.w)
      const armMesh = new THREE.Mesh(pavo.wings.pieces[side * 2], skin.wings)
      armMesh.position.set(-f[0], -f[1], -f[2] * m)
      undo.add(armMesh)
      const hand = new THREE.Group()
      const handMesh = new THREE.Mesh(pavo.wings.pieces[side * 2 + 1], skin.wings)
      handMesh.position.set(0, 0, -pavo.wings.dims.arm * m)
      hand.add(handMesh)
      arm.add(undo, hand)
      attach[BODY_BONE]!.add(arm)
      const at: WingRig = { armPos: new THREE.Vector3(), armQ: new THREE.Quaternion(), handPos: new THREE.Vector3(), handQ: new THREE.Quaternion() }
      return { side, arm, hand, at }
    })
    // the crest: plain geometry on the head, turning about its root on the crown (the quiver)
    const crestPivot = pavo.rig.crest
    const crest = new THREE.Group()
    crest.position.set(...crestPivot)
    const crestMesh = new THREE.Mesh(pavo.crest, skin.crest)
    crestMesh.position.set(-crestPivot[0], -crestPivot[1], -crestPivot[2])
    crest.add(crestMesh)
    attach[HEAD_BONE]!.add(crest)
    // the train: its own skeleton on the body (a root at the rump, per feather a root and a mid bone), rest turns as
    // built, inverses from the rest pose
    const tr = pavo.train
    const trainRoot = new THREE.Bone()
    trainRoot.position.set(...tr.root)
    attach[BODY_BONE]!.add(trainRoot)
    const trainBones: THREE.Bone[] = [trainRoot]
    const inverses: THREE.Matrix4[] = [new THREE.Matrix4().makeTranslation(-tr.root[0], -tr.root[1], -tr.root[2])]
    for (const fe of tr.feathers) {
      const rb = new THREE.Bone()
      rb.position.set(fe.pivot[0] - tr.root[0], fe.pivot[1] - tr.root[1], fe.pivot[2] - tr.root[2])
      rb.quaternion.set(...fe.rest)
      trainRoot.add(rb)
      const mb = new THREE.Bone()
      mb.position.set(fe.mid, 0, fe.h)
      rb.add(mb)
      trainBones.push(rb, mb)
      const restRoot = new THREE.Matrix4().compose(new THREE.Vector3(...fe.pivot), new THREE.Quaternion(...fe.rest), new THREE.Vector3(1, 1, 1))
      const restMid = restRoot.clone().multiply(new THREE.Matrix4().makeTranslation(fe.mid, 0, fe.h))
      inverses.push(restRoot.clone().invert(), restMid.invert())
    }
    const train = new THREE.SkinnedMesh(tr.geo, skin.train)
    train.bind(new THREE.Skeleton(trainBones, inverses), new THREE.Matrix4())
    train.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, train, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, crest, trainBones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [pavo, palette, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.pavo.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.pavo.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head: hide it (and its lid with it), every frame against the
  // live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    pavo.eyes.forEach((e, i) => {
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
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const pose = (clip: ClipKey, t: number, yaw: number, a: PavoAmount, r: PavoRig) => CLIPS[clip](t, yaw, a, r)
  // a tuft of grass to peck in, only for the eat clip: under the bill's tip at the first peck (the pose put on the rig
  // once to find it)
  const grass = useMemo(() => {
    applyPose(rig.bones, pose('eat', 0.89, 0, PAVO_AMOUNT, pavo.rig), pavo.rig)
    rig.group.updateMatrixWorld(true)
    const tip = new THREE.Vector3(...pavo.rig.billTip).applyMatrix4(rig.headAttach.matrixWorld)
    return grassTuft({ x: tip.x - 0.01, h: Math.max(0.07, tip.y + 0.05) })
  }, [pavo, rig])
  useEffect(() => () => grass.dispose(), [grass])

  const looks = useRef<[number, number]>([0, 0])
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    const step = advance(anim, dt)
    const v = anim.values
    const amount: PavoAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, train: v.train ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip: ClipKey = anim.clip in CLIPS ? (anim.clip as ClipKey) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    let p: PavoPose
    if (freeze) {
      if (at !== undefined) p = pose(clip, at, cfg.headYaw, PAVO_AMOUNT, pavo.rig)
      else if (view === 'display') p = pose('display', DISPLAY_HOLD, cfg.headYaw, PAVO_AMOUNT, pavo.rig)
      else p = { ...FROZEN, headYaw: cfg.headYaw }
    } else {
      p = pose(clip, anim.time, cfg.headYaw, amount, pavo.rig)
      if (clip === 'idle') {
        const k = anim.playing ? 1 - Math.exp(-step * 7) : 1
        const l = looks.current
        looks.current = [l[0] + (p.headYaw - l[0]) * k, l[1] + (p.nod - l[1]) * k]
        p = { ...p, headYaw: looks.current[0], nod: looks.current[1] }
      }
    }
    applyPose(rig.bones, p, pavo.rig)
    poseTrain(rig.trainBones, p, pavo.train)
    rig.crest.rotation.set(0, 0, p.crest)
    for (const w of rig.wings) {
      wingRig(p, w.side, pavo.wings, w.at)
      w.arm.position.copy(w.at.armPos)
      w.arm.quaternion.copy(w.at.armQ)
      w.hand.position.copy(w.at.handPos)
      w.hand.quaternion.copy(w.at.handQ)
    }
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    grass.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      const k = 1 - p.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.pavo.pos} rotation-y={cfg.pavo.yaw}>
      <primitive object={rig.group} />
      <primitive object={grass.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, a new variant) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          pavo.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.8, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.8, 1.3]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function PavorrealStage({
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
  view: PavoView
  variant: PavoPaletteKey
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: PavoPaletteKey) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: PavoMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | display) */
  clip?: string
  at?: number
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], cam: cam ?? VIEWS[view].cam, target: target ?? VIEWS[view].target }), [view, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: PAVORREAL_VARIANTS, value: variant, onChange: (k) => onVariant(k as PavoPaletteKey) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(PAVO_ANIM, { hidden: freeze, clip: clip ?? (view === 'display' ? 'display' : undefined), variants })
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
      <Canvas key={`${view}-${paper}-${knobs}-${cfg.cam.join(',')}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <PavoBody
          cfg={cfg}
          view={view}
          freeze={freeze}
          at={at}
          palette={variant}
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
