// PROTOTYPE — el cisne on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|swim|idle|eat|flap|busk,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: a camera of its own), with
// the animation panel. ?variant=BA (default) | BB | BC — the kept variants (the user's picks: the black swan's build in
// white, pearl pink and the black swan's charcoal), each baked on its own (see ./cisne.ts), also picked in the panel's
// Variant menu, which swaps the model in place.
// Same paper, lights and eye as the fox, the pato and the garza so they read as one world; `withfox` stands it next to
// the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, type Rgb, riggedFlaps } from '../paper/flaps'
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
  type Cisne,
  type CisneAmount,
  type CisnePose,
  type CisneRig,
  type CisneVariant,
  EAT,
  EYE_SCALE,
  HEAD_BONE,
  MESH_SIMPLIFY,
  REGIONS,
  WING_BONES,
  applyPose,
  billTipOf,
  blinkAt,
  buskPose,
  cisneInk,
  cisnePaper,
  eatPose,
  flapPose,
  idlePose,
  paletteOf,
  restPose,
  swimPose,
  walkPose,
  wingPose,
} from './cisne'
import s from './Cisne.module.css'

export type CisneView = 'side' | 'threequarter' | 'front' | 'withfox'

/** The kept variants (the user's picks: the black swan's build, then the colours it wears): the panel's names. */
const CISNE_VARIANTS: { key: CisneVariant; label: string }[] = [
  { key: 'BA', label: 'Cisne blanco (BA)' },
  { key: 'BB', label: 'Cisne perla (BB)' },
  { key: 'BC', label: 'Cisne negro (BC)' },
]

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the cisne stands (world) and its heading (rad about y; 0 = bill toward +x) */
  cisne: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the bill and its nail (the bill's colour, nostril, gape and mouth are ink: see cisneInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: Rgb) => `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`

/**
 * Small dark eyes sitting flush in the lore (a swan's eye is a dark bead at the back of its black lore): an iris filling
 * the eye in the palette's colour, a small black pupil, a slim rim in the lore's colour, looking ahead down the bill with
 * a small slide; an upper lid in the lore's colour tucked up out of sight at rest that comes down to blink. Half the
 * segments, front halves only, merged.
 */
const eyeStyle = (variant: CisneVariant): EyeStyle => {
  const P = paletteOf(variant)
  return {
    scale: EYE_SCALE,
    mound: false,
    iris: 0.92,
    pupil: 0.5,
    pupilLift: 0.012,
    ball: '#2a2224',
    lid: { color: hex(P.colors.lore), cover: 0.1, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [hex(P.colors.lore), '#4a4448'],
    rimTube: 0.0026,
    rimRadius: 0.058,
    innerTube: 0,
    irisColor: P.iris,
    slide: 0.4,
    converge: 0.25,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (kept only along the folded wings' edges and on
 * the tail: see FLAP_KEEP in ./cisne.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** the black swan's curly coverts: small fixed cards lying back along the folded wing, curled up at the tip */
const CURL_LOOK: FlapLook = { mode: 'surface', width: 0.06, length: 0.085, curl: 0.8, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this: the eyes are turned a little forward,
 * so the far one still shows past the bill from the front and some way round */
const EYE_HIDE = -0.2

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const viewsFor = (sky: string): Record<CisneView, ViewConfig> => ({
  side: { bg: sky, cam: [0.05, 1.2, 8.4], target: [0, 1.08, 0], fov: 30, cisne: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: sky, cam: [4.8, 2.7, -5.4], target: [0.05, 1.0, 0], fov: 30, cisne: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: sky, cam: [7.8, 1.45, 0], target: [0, 1.1, 0], fov: 30, cisne: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [3.0, 2.7, -7.6],
    target: [-0.7, 1.0, -1.0],
    fov: 40,
    // a little nearer the camera than the fox, so the two read at their real sizes
    cisne: { pos: [0.65, 0, -0.35], yaw: 0 },
    fox: [-2.1, 0, -1.55],
    headYaw: -0.2,
  },
})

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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper. */
function cisneSkin(cisne: Cisne, variant: CisneVariant, eyeScale: number, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const colors = cisnePaper(variant)
  if (paper === 'strips') {
    const keepOff = cisne.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(cisne.tiles, strips, colors, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: () => p.dispose() }
  }
  const { material, texture } = tileMaterial(cisne.tiles, tiles, colors, { bare: BARE, ink: cisneInk(variant), shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The wings' paper: always the tile mosaic (they are rigid pieces of their own, see CisneWings in ./cisne.ts). */
function wingSkin(cisne: Cisne, variant: CisneVariant, tiles: TileLook) {
  const { material, texture } = tileMaterial(cisne.wings.tiles, tiles, cisnePaper(variant), { bare: BARE, shade: true })
  return {
    material: material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / swimPose / idlePose / eatPose /
 * flapPose / buskPose). */
const CISNE_ANIM: AnimSpec = {
  pinata: 'cisne',
  clips: [
    { key: 'walk', label: 'Walk (waddle)' },
    { key: 'swim', label: 'Swim (glide)' },
    { key: 'idle', label: 'Idle (preen, neck curls)' },
    { key: 'eat', label: 'Eat (dabble a weed)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'busk', label: 'Busk (wings arched)' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'swim', 'flap', 'busk'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body (roll, bob)', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { walk: walkPose, swim: swimPose, idle: idlePose, eat: eatPose, flap: flapPose, busk: buskPose } as const

export type CisneMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function CisneBody({ mesh, variant, ...props }: BodyProps & { mesh: CisneMesh; variant: CisneVariant }) {
  const baked = useBaked('cisne', variant, EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return baked ? <CisneModel {...props} cisne={baked} variant={variant} /> : null
}

function CisneModel({ cfg, freeze, at, cisne, variant, paper, flaps, look, tileLook, anim }: BodyProps & { cisne: Cisne; variant: CisneVariant }) {
  const R: CisneRig = cisne.rig
  const eye = useMemo(() => eyeStyle(variant), [variant])
  const rig = useMemo(() => {
    const skin = cisneSkin(cisne, variant, eye.scale, paper, look, tileLook)
    const pivots = R.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(cisne.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(cisne.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone; the curls in one more
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: cisne.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const curlMeshes = riggedFlaps(bones.map((_, i) => ({ flaps: cisne.curls[i]!, look: CURL_LOOK, parent: attach[i]! })))
    // the wings, one mesh: each folded plate rides its wing bone (in rest-pose coordinates, about the bone's pivot); each
    // open wing a bone of its own on the body at the shoulder (its pieces in the open frame, the midsurface on openY),
    // its hand a bone on it at the wrist (see wingPose)
    const wingPaper = wingSkin(cisne, variant, tileLook)
    const oy = cisne.wings.openY
    const open: [THREE.Bone, THREE.Bone] = [new THREE.Bone(), new THREE.Bone()]
    const hand: [THREE.Bone, THREE.Bone] = [new THREE.Bone(), new THREE.Bone()]
    open.forEach((o, i) => {
      bones[BODY_BONE]!.add(o)
      o.add(hand[i]!)
    })
    const tr = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
    const wingBones = WING_BONES.map((n) => (n === 'openL' ? open[0] : n === 'openR' ? open[1] : n === 'handL' ? hand[0] : n === 'handR' ? hand[1] : bones[BONES.indexOf(n)]!))
    const inverses = WING_BONES.map((n) => {
      if (n === 'wingL' || n === 'wingR') {
        const pv = pivots[BONES.indexOf(n)]!
        return tr(-pv[0], -pv[1], -pv[2])
      }
      if (n === 'openL' || n === 'openR') return tr(0, -oy, 0)
      return tr(0, -oy, n === 'handL' ? -R.wrist : R.wrist)
    })
    const wings = new THREE.SkinnedMesh(cisne.wings.geo, wingPaper.material)
    // (bound as is: each vertex lands at its bone's world matrix × its inverse, i.e. rides the bone from its rest place)
    wings.bind(new THREE.Skeleton(wingBones, inverses), new THREE.Matrix4())
    wings.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, wings, ...shells, ...flapMeshes, ...curlMeshes)
    const dispose = () => {
      skin.dispose()
      wingPaper.dispose()
      for (const m of [...flapMeshes, ...curlMeshes]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, open, hand, headAttach: attach[HEAD_BONE]!, dispose }
  }, [cisne, R, variant, eye.scale, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => cisne.body.dispose(), [cisne])

  // the camera in the cisne's rest space (the eyes look forward, but Eye takes it)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.cisne.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.cisne.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it (and its lid with it), every frame against
  // the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    cisne.eyes.forEach((e, i) => {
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

  // the paper weed for the eat clip: a tuft where the dabbling bill's tip lands (the dabble's pose put on the rig), its
  // top just over the tip so the bill dips into it
  const weed = useMemo(() => {
    applyPose(rig.bones, eatPose(2.0, 0, { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }, R), R)
    rig.group.updateMatrixWorld(true)
    const toGroup = new THREE.Matrix4().copy(rig.group.matrixWorld).invert()
    const tip = new THREE.Vector3(...billTipOf(R)).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toGroup, rig.headAttach.matrixWorld))
    return grassTuft({ x: tip.x - 0.01, h: Math.max(0.12, tip.y + 0.07) })
  }, [rig, R])
  useEffect(() => () => weed.dispose(), [weed])

  // the idle's looks: the head turns toward each new target and holds (damped by time; paused or scrubbed, straight
  // to it)
  const looks = useRef<[number, number]>([0, 0])
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    const step = advance(anim, dt)
    const v = anim.values
    const amount: CisneAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    let pose: CisnePose
    if (freeze) pose = at === undefined ? { ...restPose(R), headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw, { ...amount, rate: 1 }, R)
    else {
      pose = CLIPS[clip](anim.time, cfg.headYaw, amount, R)
      if (clip === 'idle') {
        const k = anim.playing ? 1 - Math.exp(-step * 6) : 1
        const l = looks.current
        looks.current = [l[0] + (pose.headYaw - l[0]) * k, l[1] + (pose.tilt - l[1]) * k]
        pose = { ...pose, headYaw: looks.current[0], tilt: looks.current[1] }
      }
    }
    applyPose(rig.bones, pose, R)
    wingPose(rig.bones, rig.open, rig.hand, pose, R)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the weed shows for the eat clip only, until the head has lifted out of it
    const u = (((time * (freeze ? 1 : amount.rate)) % EAT) + EAT) % EAT
    weed.mesh.visible = clip === 'eat' && !(freeze && at === undefined) && u > 0.3 && u < 5.6
    if (shadow.current) {
      const k = 1 + Math.min(0, pose.bob) * 1.5 - Math.max(0, pose.bob) * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.cisne.pos} rotation-y={cfg.cisne.yaw}>
      <primitive object={rig.group} />
      <primitive object={weed.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs, another
          variant) would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          cisne.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.9, 1.25]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function CisneStage({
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
  view: CisneView
  variant: CisneVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: CisneVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CisneMesh
  knobs?: string
  /** the animation to start with (walk | swim | idle | eat | flap | busk) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => {
    const base = viewsFor(paletteOf(variant).sky)[view]
    return { ...base, cam: cam ?? base.cam, target: target ?? base.target }
  }, [view, variant, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: CISNE_VARIANTS, value: variant, onChange: (k) => onVariant(k as CisneVariant) }),
    [variant, onVariant],
  )
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(CISNE_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const f = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - f[0], cfg.cam[1] - f[1], cfg.cam[2] - f[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (not keyed by the variant: a recolour swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cfg.cam.join(',')}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CisneBody cfg={cfg} freeze={freeze} at={at} variant={variant} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
