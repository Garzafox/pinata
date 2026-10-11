// PROTOTYPE — el delfín on a plain stage (?variant=AA|AC: the bottlenose in grey or in orca fiesta, also in the panel,
// ?view=side|threequarter|front|withfox|face, ?clip=swim|idle|eat|leap, ?freeze=1, ?at=<s>: with freeze, the clip held
// at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the tiburón and the koi so they read as one world; it swims in the garden air
// at about the fox's head height, a soft shadow on the ground under it; `withfox` sets it beside the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default) | full.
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
import { paperFish } from '../cocodrilo/CocodriloStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  DELFIN_PAPER,
  type Delfin,
  EAT_FISH,
  FACE_AT,
  FROZEN,
  HEAD_BONE,
  HEAD_INK,
  IDLE,
  JAW_BONE,
  JAW_INK,
  MESH_SIMPLIFY,
  REGIONS,
  type DelfinVariant,
  coloursOf,
  applyPose,
  eatPose,
  idlePose,
  leapPose,
  swimPose,
} from './delfin'
import s from './Delfin.module.css'

export type DelfinView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the delfín swims (world) and its heading (rad about y; 0 = beak toward +x) */
  at: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** The eyes: calm and smart, small (about a sixth of the head's height), a dark brown-black iris with a little white
 * round it, one slim rim, a level lid over the top fifth, looking ahead. Merged, half detail, front halves only. The rim
 * and lid colours by the variant's colours. */
const EYE_SCALE = 0.58
const EYE_COLORS: Record<'A' | 'C', { rim: string; lid: string }> = {
  A: { rim: '#323a4c', lid: '#62708a' },
  C: { rim: '#1a2470', lid: '#243ea6' },
}
const eyeStyle = (variant: DelfinVariant): EyeStyle => {
  const c = EYE_COLORS[coloursOf(variant)]
  return {
    scale: EYE_SCALE,
    mound: false,
    iris: 0.84,
    rim: 'pink',
    gaze: 'forward',
    rimColors: [c.rim, '#f59cc8'],
    rimTube: 0.0052,
    rimRadius: 0.061,
    innerTube: 0,
    irisColor: '#22140e',
    pupil: 0.55,
    ball: '#f2eee6',
    slide: 0.3,
    lid: { color: c.lid, cover: 0.2, depth: 0.7, line: { color: c.rim, width: 0.05 } },
    detail: 0.5,
    front: true,
    merge: true,
  }
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = -0.25
/** a membrane at the mouth's corner shows only while the camera isn't on its side (see the cocodrilo's CHEEK_HIDE) */
const CHEEK_HIDE = 0.15
const TOOTH_LOOK = { color: '#fcf6ea', roughness: 0.6 }

/** Square, tile-sized paper flaps at the silhouette only — sparse (see FLAP_KEEP in ./delfin.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a pale aqua: the pale belly needs a tinted background */
const BG = '#d6edf0'

const VIEWS: Record<DelfinView, ViewConfig> = (() => {
  const f = FACE_AT
  const dir = new THREE.Vector3(0.6, 0.18, 0.78).normalize().multiplyScalar(f.dist)
  return {
    side: { bg: BG, cam: [0, 1.15, 6.6], target: [-0.05, 1.05, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    threequarter: { bg: BG, cam: [4.3, 2.25, 4.55], target: [0.05, 1.0, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    // head-on from a little under the eye line, so the beak and the smile read
    front: { bg: BG, cam: [4.8, 0.95, 0], target: [0.3, 1.02, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    face: { bg: BG, cam: [f.target[0] + dir.x, f.target[1] + dir.y, f.target[2] + dir.z], target: f.target, fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    withfox: {
      bg: '#a8dbe6',
      cam: [0.1, 2.4, 11.4],
      target: [0.0, 0.85, 0],
      fov: 34,
      at: { pos: [2.1, 0, 0], yaw: 0 },
      fox: [-2.6, 0, 0],
      headYaw: 0,
    },
  }
})()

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
function dolphinSkin(model: Delfin, variant: DelfinVariant, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle) {
  if (paper === 'strips') {
    const keepOff = model.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const p = stripPaper(model.tiles, strips, DELFIN_PAPER(variant), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, jaw: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(model.tiles, tiles, DELFIN_PAPER(variant), { bare: BARE, ink: HEAD_INK, shade: true, bias: true, line: true })
  const jaw = tileMaterial(model.tiles, tiles, DELFIN_PAPER(variant), { bare: BARE, ink: JAW_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    jaw: jaw.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      for (const m of [material, jaw.material]) m.dispose()
      for (const t of [texture, jaw.texture]) t.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see swimPose / idlePose / eatPose / leapPose). */
const DELFIN_ANIM: AnimSpec = {
  pinata: 'delfin',
  clips: [
    { key: 'swim', label: 'Swim' },
    { key: 'idle', label: 'Idle (hover, blow, chirp)' },
    { key: 'eat', label: 'Eat (catch a fish)' },
    { key: 'leap', label: 'Leap and spin' },
  ],
  duration: 8,
  channels: [
    { key: 'tail', label: 'Fluke beat', value: 1 },
    { key: 'body', label: 'Body wave / turn', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'fins', label: 'Pectorals', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1, only: ['idle', 'eat'] },
    { key: 'bob', label: 'Bob / lift', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

/** The two kept variants (the user's picks: the bottlenose, then the colours it wears): the panel's names. */
const VARIANT_OPTIONS: { key: DelfinVariant; label: string }[] = [
  { key: 'AA', label: 'AA · Nariz de botella, gris' },
  { key: 'AC', label: 'AC · Nariz de botella, orca fiesta' },
]

/** the fish: its size; where it starts drifting in from (model units from the bite, rest frame: ahead and to its left) */
const FISH = { scale: 2.3, from: [0.7, -0.05, 0.65] as V3, slide: 0.09 }
/** the blowhole's spray: paper flecks rising and spreading as it puffs */
const SPRAY = { count: 14, rise: 0.42, spread: 0.12, size: 0.032 }

const CLIPS = { swim: swimPose, idle: idlePose, eat: eatPose, leap: leapPose } as const

export type DelfinMesh = 'simple' | 'full'

interface BodyProps {
  variant: DelfinVariant
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function DelfinBody({ mesh, ...props }: BodyProps & { mesh: DelfinMesh }) {
  const model = useBaked('delfin', props.variant, EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return model ? <DelfinModel {...props} model={model} /> : null
}

function DelfinModel({ variant, cfg, freeze, at, model, paper, flaps, look, tileLook, anim }: BodyProps & { model: Delfin }) {
  const eye = useMemo(() => eyeStyle(variant), [variant])
  const rig = useMemo(() => {
    const skin = dolphinSkin(model, variant, paper, look, tileLook, eye)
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
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = model.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: model.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const jaw = new THREE.SkinnedMesh(model.jaw, skin.jaw)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    const cheekMaterials = [0, 1].map(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide }))
    const cheeks = new THREE.SkinnedMesh(model.cheeks, cheekMaterials)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    const toothMaterial = new THREE.MeshStandardMaterial({ color: TOOTH_LOOK.color, roughness: TOOTH_LOOK.roughness, metalness: 0, vertexColors: true, side: THREE.DoubleSide })
    const teeth = new THREE.SkinnedMesh(model.teeth, toothMaterial)
    teeth.bind(skeleton, body.bindMatrix)
    teeth.frustumCulled = false
    // the fish drifts in, then rides the jaw (placed per frame, in the model's space)
    const fish = paperFish()
    fish.group.scale.setScalar(FISH.scale)
    // the spray: small paper flecks on the head, placed per frame from the blowhole
    const sprayGeo = new THREE.PlaneGeometry(SPRAY.size, SPRAY.size)
    const sprayMat = new THREE.MeshStandardMaterial({ color: '#eaf8ff', roughness: 1, side: THREE.DoubleSide })
    const spray = new THREE.InstancedMesh(sprayGeo, sprayMat, SPRAY.count)
    spray.frustumCulled = false
    spray.visible = false
    attach[HEAD_BONE]!.add(spray)
    const group = new THREE.Group()
    group.add(body, jaw, teeth, cheeks, fish.group, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      toothMaterial.dispose()
      for (const m of cheekMaterials) m.dispose()
      fish.dispose()
      sprayGeo.dispose()
      sprayMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, jawAttach: attach[JAW_BONE]!, fish: fish.group, spray, cheekMaterials, dispose }
  }, [model, variant, paper, flaps, look, tileLook, eye])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      model.body.dispose()
      model.jaw.dispose()
      model.cheeks.dispose()
      model.teeth.dispose()
    },
    [model],
  )

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.at.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(
    () => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), side: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), m: new THREE.Matrix4(), e: new THREE.Euler() }),
    [],
  )
  // Each eye is hidden only once it has turned well away from the live camera, checked every frame; the far membrane
  // likewise.
  const updateEyes = (camera: THREE.Camera) => {
    const w = tmp
    rig.headAttach.getWorldQuaternion(w.q)
    model.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
    w.p.set(...model.bite).applyMatrix4(rig.headAttach.matrixWorld)
    w.to.copy(camera.position).sub(w.p).normalize()
    const side = w.to.dot(w.side.set(0, 0, 1).applyQuaternion(w.q))
    rig.cheekMaterials[0]!.visible = side < CHEEK_HIDE
    rig.cheekMaterials[1]!.visible = side > -CHEEK_HIDE
  }

  /** the fish: drifting in from ahead on the left until the snap, held crosswise in the beak, tossed so it turns head
   * first, then sliding in until swallowed */
  const placeFish = (clip: string, u: number, show: boolean) => {
    const f = rig.fish
    f.visible = show && clip === 'eat' && u < EAT_FISH.gone
    if (!f.visible) return
    const w = tmp
    const bite = model.bite
    if (u < EAT_FISH.snap) {
      w.a.set(...bite).applyMatrix4(rig.headAttach.matrixWorld)
      rig.group.worldToLocal(w.a)
      const k = u / EAT_FISH.snap
      const e = 1 - (1 - k) ** 2
      w.b.set(...FISH.from).multiplyScalar(1 - e)
      w.b.y += 0.05 * Math.sin(k * Math.PI)
      f.position.copy(w.a).add(w.b)
      // drifting across, nose first, wriggling
      f.rotation.set(0, -2.3 + 0.25 * Math.sin(u * 14) * (1 - e), 0)
    } else {
      // crosswise in the beak until the toss flips it head first, then sliding in
      const flip = Math.min(1, Math.max(0, (u - EAT_FISH.toss) / (EAT_FISH.catch - EAT_FISH.toss)))
      const k = Math.min(1, Math.max(0, (u - EAT_FISH.catch) / (EAT_FISH.gone - EAT_FISH.catch)))
      const lift = Math.sin(flip * Math.PI) * 0.08
      w.a.set(bite[0] - FISH.slide * k, bite[1] - 0.004 + lift, bite[2]).applyMatrix4(rig.jawAttach.matrixWorld)
      rig.group.worldToLocal(w.a)
      f.position.copy(w.a)
      w.q.copy(rig.jawAttach.getWorldQuaternion(w.q))
      const yaw = -Math.PI + (Math.PI / 2) * flip * flip * (3 - 2 * flip)
      f.rotation.set(0, yaw + 0.12 * Math.sin(u * 18) * (1 - flip), flip * (1 - flip) * 2)
    }
  }

  /** the spray: flecks rising from the blowhole through the idle's puff, spreading and tumbling, then gone */
  const placeSpray = (clip: string, u: number, show: boolean) => {
    const sp = rig.spray
    const on = show && clip === 'idle' && u > IDLE.puff[0] && u < IDLE.puff[1]
    sp.visible = on
    if (!on) return
    const k = (u - IDLE.puff[0]) / (IDLE.puff[1] - IDLE.puff[0])
    const b = model.blow
    const w = tmp
    for (let i = 0; i < SPRAY.count; i++) {
      // each fleck its own start (staggered), angle and speed
      const own = (k - (i % 5) * 0.08) / 0.7
      const life = Math.min(1, Math.max(0, own))
      const ang = i * 2.39996
      const out = SPRAY.spread * life * (0.6 + 0.4 * ((i * 7) % 3))
      const sc = life > 0 && life < 1 ? 1 - life * 0.6 : 0
      w.p.set(b[0] + Math.cos(ang) * out, b[1] + SPRAY.rise * (1 - (1 - life) ** 2) * (0.7 + 0.1 * (i % 4)), b[2] + Math.sin(ang) * out)
      w.e.set(life * 4 + i, life * 3 + i * 0.7, 0)
      w.q.setFromEuler(w.e)
      w.m.compose(w.p, w.q, w.b.set(sc, sc, sc))
      sp.setMatrixAt(i, w.m)
    }
    sp.instanceMatrix.needsUpdate = true
  }

  const shadow = useRef<THREE.Mesh>(null)
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { tail: v.tail ?? 1, body: v.body ?? 1, head: v.head ?? 1, fins: v.fins ?? 1, jaw: v.jaw ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'swim'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, model.pivots)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    const rate = freeze ? 1 : amount.rate
    placeFish(clip, (time * rate) % EAT_FISH.period, !still)
    placeSpray(clip, (time * rate) % IDLE.period, !still)
    if (shadow.current && shadowMat.current) {
      // the shadow fades and spreads as it rises (the leap)
      const k = 1 + pose.bob * 0.6
      shadow.current.scale.set(k, 1, k)
      shadowMat.current.opacity = 0.18 / (1 + pose.bob * 2.5)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          model.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.0, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.0, 1.1]} />
        <meshBasicMaterial ref={shadowMat} map={shadowTex} transparent opacity={0.18} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function DelfinStage({
  variant,
  onVariant,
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
  variant: DelfinVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: DelfinVariant) => void
  view: DelfinView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: DelfinMesh
  knobs?: string
  /** the animation to start with (swim | idle | eat | leap) */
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
  const variants = useMemo<AnimVariants>(
    () => ({ options: VARIANT_OPTIONS, value: variant, onChange: (k) => onVariant(k as DelfinVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(DELFIN_ANIM, { hidden: freeze, clip, variants })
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
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <DelfinBody variant={variant} cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
