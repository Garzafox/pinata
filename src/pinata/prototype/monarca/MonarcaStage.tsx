// PROTOTYPE — la monarca hovering on a plain stage (?view=side|threequarter|front|top|withfox, ?clip=flutter|glide|perch,
// ?freeze=1), with the animation panel. Same paper, lights and eye as the fox, the colibrí and the burro so they read as
// one world; `withfox` hovers it by the fox, at its real size.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (the thorax's ruff and the wings' rim tabs; default: on, except with
// strips). ?rate= starts the clip slowed down or sped up (the panel's Rate).
// ?mesh=simple (default: the thinned body and wings, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, disposeRiggedFlaps, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { isHidden } from '../paper/hidden'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  ABD_PAPER,
  BARE_REGIONS,
  BEAT_HZ,
  FROZEN,
  MESH_SIMPLIFY,
  MODEL_SCALE,
  MONARCA_PAPER,
  type Monarca,
  type MonarcaPose,
  NECK,
  REGIONS,
  SHOULDER,
  WAIST,
  WING_INK,
  flutterPose,
  glidePose,
  headEuler,
  perchPose,
  wingQuaternion,
} from './monarca'
import s from './Monarca.module.css'

export type MonarcaView = 'side' | 'threequarter' | 'front' | 'top' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the butterfly hovers (world), its heading (rad about y; 0 = head toward +x), nose-down tilt and size */
  monarca: { pos: V3; yaw: number; tilt?: number; scale: number }
  /** ground height (world) for the soft shadow; null = none */
  ground: number | null
  /** tile size multiplier (1: the fox's own tile size in the world, see TILE_W) */
  tileScale: number
  /** the frozen pose's head turn for this camera */
  headYaw: number
  /** the fox's position next to it, or null */
  fox: V3 | null
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the legs and proboscis */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const EYE: EyeStyle = {
  scale: 1.08,
  mound: false,
  iris: 0.64,
  rim: 'pink',
  gaze: 'forward',
  // one slim rim, a deep burnt orange (the wings' hue, darker), hugging the eyeball
  rimColors: ['#a4431a', '#f59cc8'],
  rimTube: 0.0038,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#3a1c10',
  slide: 1.2,
  converge: 0.3,
  // seated in its socket: half the segments and only the domes' front halves (the gallo's and venado's), the same look
  detail: 0.5,
  front: true,
}
/** an eye shows while its facing · the direction to the camera is above this (set high on a round head, the far eye
 * still shows over the crown from above) */
const EYE_HIDE = -0.2
/** the body tiles' edge shade (TileLook.shingle: 1 = no darker edge) */
const BODY_GROUT = 0.84
/** the wings' relief, tile lift and wobble, relative to the body's */
const WING_RELIEF = 0.3
/** the antennae: bare charcoal, no paper */
const ANTENNA_COLOR = '#2b2522'

/** Square, tile-sized paper flaps at the silhouette only (see ../paper/flaps.ts, outline mode): the thorax's ruff, cut
 * about the fox's flap size in the world (the model is built 1/MODEL_SCALE bigger). */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.34,
  liftJitter: 0.14,
  spinJitter: 0.3,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.05, length: 0.056, curl: 0.14, silhouette: { lo: 0.2, hi: 0.38, min: 0 } },
}
/** the wings' rim tabs: smaller and flatter, lying along the edge */
const TAB_LOOK: FlapLook = { mode: 'outline', width: 0.036, length: 0.042, curl: 0.1, silhouette: { lo: 0.16, hi: 0.3, min: 0 } }
/** flaps cut k× larger, and k² sparser, so they cover the same share of the surface */
const scaled = (o: OutlineFlapSettings, k: number): OutlineFlapSettings => ({
  ...o,
  density: o.density / (k * k),
  look: { ...o.look, width: o.look.width * k, length: o.look.length * k },
})

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0, scale: 1 }

const VIEWS: Record<MonarcaView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [0.0, 0.4, 3.6], target: [-0.02, 0.1, 0], fov: 30, monarca: AT_ORIGIN, ground: -0.85, tileScale: 1, headYaw: 0, fox: null },
  threequarter: {
    bg: '#ffffff',
    cam: [1.85, 2.75, -2.4],
    target: [0.0, 0.1, 0],
    fov: 30,
    monarca: AT_ORIGIN,
    ground: -0.85,
    tileScale: 1,
    headYaw: -0.22,
    fox: null,
  },
  front: { bg: '#ffffff', cam: [3.7, 1.5, 0], target: [0, 0.1, 0], fov: 30, monarca: AT_ORIGIN, ground: -0.85, tileScale: 1, headYaw: 0, fox: null },
  // high above, a little in front and to one side: the whole upper pattern, both wings nearly square on (the monarch's
  // money shot)
  top: { bg: '#ffffff', cam: [1.25, 4.15, -0.4], target: [-0.1, 0.0, 0], fov: 30, monarca: AT_ORIGIN, ground: -0.85, tileScale: 1, headYaw: -0.05, fox: null },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.4, 2.2, -4.3],
    target: [0.4, 0.72, 0],
    fov: 37,
    // hovering by the fox's snout, at its real size, body at about the fox's head height, facing the camera and
    // tipped nose-down a little so the upper pattern shows
    monarca: { pos: [1.45, 0.88, -0.15], yaw: 1.3, tilt: -0.5, scale: MODEL_SCALE },
    ground: null,
    tileScale: 1,
    headYaw: -0.3,
    fox: [0, 0, 0],
  },
}

/** Soft round shadow texture (radial falloff). */
function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,1)')
  grad.addColorStop(0.45, 'rgba(0,0,0,0.55)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The animation panel: which clip, and how much of each motion (see flutterPose / glidePose / perchPose). */
const MONARCA_ANIM: AnimSpec = {
  pinata: 'monarca',
  clips: [
    { key: 'flutter', label: 'Flutter' },
    { key: 'glide', label: 'Glide' },
    { key: 'perch', label: 'Perch (bask)' },
  ],
  duration: 6,
  channels: [
    { key: 'wings', label: 'Wing stroke', value: 1 },
    { key: 'beat', label: 'Wingbeat', value: BEAT_HZ, min: 0.5, max: 6, step: 0.25, unit: ' Hz', only: ['flutter'] },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'antennae', label: 'Antennae', value: 1 },
    { key: 'abdomen', label: 'Abdomen', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { flutter: flutterPose, glide: glidePose, perch: perchPose } as const
/** ?freeze=1 with a ?clip=: that clip's pose held at this time (perch: the wings closed together above the back) */
const FREEZE_T: Record<keyof typeof CLIPS, number> = { flutter: 0.1, glide: 0.5, perch: 0.3 }

export type MonarcaMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function MonarcaBody({
  mesh,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  freezeClip: keyof typeof CLIPS | null
  paper: PaperMode
  flaps: boolean
  mesh: MonarcaMesh
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const m = useBaked('monarca', EYE.scale, scaled(OUTLINE, props.cfg.tileScale), mesh === 'full' ? null : MESH_SIMPLIFY)
  return m ? <MonarcaModel {...props} m={m} /> : null
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function monarcaSkin(m: Monarca, cfg: ViewConfig, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(m.tiles, strips, MONARCA_PAPER(cfg.tileScale), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, wingMaterial: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  // the body's charcoal tiles with a lighter grout (dark edges on dark paper read as a stone ball)
  const bodyLook: TileLook = { ...tiles, shingle: Math.max(tiles.shingle, BODY_GROUT), lipShadow: (tiles.lipShadow ?? 0.15) * 0.6 }
  const { material, texture } = tileMaterial(m.tiles, bodyLook, MONARCA_PAPER(cfg.tileScale), { bare: BARE, bias: true })
  // the wings: the same mosaic with a gentler relief, so a wing seen edge-on stays a clean slab (no tile lips
  // catching the light as shards)
  const wingLook: TileLook = tiles.relief ? { ...tiles, relief: tiles.relief * WING_RELIEF, lift: (tiles.lift ?? 0.35) * WING_RELIEF, tilt: tiles.tilt * WING_RELIEF } : tiles
  // and the veins inked on (smooth black piping), the underside lifted (the wings' `shade`)
  const wing = tileMaterial(m.tiles, wingLook, MONARCA_PAPER(cfg.tileScale), { bare: BARE, bias: true, ink: WING_INK, shade: true })
  return {
    material: material as THREE.Material,
    wingMaterial: wing.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
      wing.material.dispose()
      wing.texture.dispose()
    },
  }
}

function MonarcaModel({
  cfg,
  freeze,
  freezeClip,
  m,
  paper,
  flaps,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  freezeClip: keyof typeof CLIPS | null
  m: Monarca
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const rig = useMemo(() => {
    const skin = monarcaSkin(m, cfg, paper, look, tileLook)
    const material = skin.material
    const fs = cfg.tileScale
    // bones: root, head (at the neck), abdomen (at the waist, bound in its paper frame) and the waist (the body just in
    // front of the waist's cut, bound at rest; it turns with the abdomen, so the cut never opens)
    const root = new THREE.Bone()
    const head = new THREE.Bone()
    head.position.set(...NECK)
    const abdomen = new THREE.Bone()
    const waist = new THREE.Bone()
    waist.position.set(...WAIST)
    root.add(head, abdomen, waist)
    const body = new THREE.SkinnedMesh(m.body, material)
    body.add(root)
    const skeleton = new THREE.Skeleton([root, head, abdomen, waist])
    // the abdomen's vertices are stored in its paper frame (turned to hang straight down and moved aside, see ABD_PAPER):
    // bound there, the bone carries them back to the waist
    abdomen.position.set(...(WAIST.map((v, i) => v + ABD_PAPER.off[i]!) as V3))
    abdomen.rotation.set(0, 0, ABD_PAPER.turn)
    body.bind(skeleton)
    abdomen.position.set(...WAIST)
    abdomen.rotation.set(0, 0, 0)
    body.frustumCulled = false
    const shells = skin.shells.map((mat) => {
      const sm = new THREE.SkinnedMesh(m.body, mat)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = (bone: THREE.Object3D, pivot: V3) => {
      const g = new THREE.Group()
      g.position.set(-pivot[0], -pivot[1], -pivot[2])
      bone.add(g)
      return g
    }
    const headAttach = attach(head, NECK)
    const abdomenAttach = attach(abdomen, WAIST)
    // the thorax's, head's and abdomen's flaps in one mesh, each riding its part
    const bodyLook = scaled(OUTLINE, fs).look
    const flapMeshes = flaps ? riggedFlaps([root, headAttach, abdomenAttach].map((parent, i) => ({ flaps: m.flaps[i]!, look: bodyLook, parent }))) : []
    // the antennae: rigid, each hinged at its root on the head
    const antennaMaterial = new THREE.MeshStandardMaterial({ color: ANTENNA_COLOR, roughness: 0.7 })
    const antennae = m.antennae.map((geo, i) => {
      const r = m.antennaRoots[i as 0 | 1]
      const pivot = new THREE.Group()
      pivot.position.set(...r)
      const mesh = new THREE.Mesh(geo, antennaMaterial)
      mesh.position.set(-r[0], -r[1], -r[2])
      pivot.add(mesh)
      headAttach.add(pivot)
      return { pivot, side: i === 0 ? 1 : -1 }
    })
    const wings = ([1, -1] as const).map((side, i) => {
      const pivot = new THREE.Group()
      pivot.position.set(SHOULDER[0], SHOULDER[1], SHOULDER[2] * side)
      const mesh = new THREE.Mesh(m.wings[i as 0 | 1], skin.wingMaterial)
      mesh.position.set(-SHOULDER[0], -SHOULDER[1], -SHOULDER[2] * side)
      for (const sm of skin.shells) mesh.add(new THREE.Mesh(m.wings[i as 0 | 1], sm))
      pivot.add(mesh)
      return { pivot, side, mesh }
    })
    // both wings' tabs in one mesh, each riding its wing
    if (flaps) {
      const tabLook = { ...TAB_LOOK, width: TAB_LOOK.width * fs, length: TAB_LOOK.length * fs }
      flapMeshes.push(...riggedFlaps(wings.map((w, i) => ({ flaps: m.wingFlaps[i as 0 | 1], look: tabLook, parent: w.mesh }))))
    }
    const group = new THREE.Group()
    group.add(body, ...shells, ...wings.map((w) => w.pivot), ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      antennaMaterial.dispose()
      disposeRiggedFlaps(flapMeshes)
    }
    return { group, head, abdomen, waist, wings, antennae, headAttach, dispose }
  }, [m, cfg, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      m.body.dispose()
      m.wings.forEach((g) => g.dispose())
      m.antennae.forEach((g) => g.dispose())
    },
    [m],
  )

  // the camera in the butterfly's rest space (the eyes' `cam`; they gaze forward)
  const camLocal = useMemo(() => {
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.monarca.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.monarca.yaw),
      new THREE.Vector3().setScalar(cfg.monarca.scale),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(mat.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it so its rim can't poke through the outline.
  // Checked every frame against the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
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
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    if (isHidden(anim)) return
    const v = anim.values
    const amount = {
      wings: v.wings ?? 1,
      beat: v.beat ?? BEAT_HZ,
      bob: v.bob ?? 1,
      antennae: v.antennae ?? 1,
      abdomen: v.abdomen ?? 1,
      rate: v.rate ?? 1,
    }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'flutter'
    const live = freeze && freezeClip ? CLIPS[freezeClip](FREEZE_T[freezeClip], amount) : CLIPS[clip](anim.time, amount)
    const pose: MonarcaPose = freeze && !freezeClip ? { ...FROZEN, headYaw: cfg.headYaw } : { ...live, headYaw: live.headYaw + cfg.headYaw }
    rig.group.position.y = pose.bob
    rig.group.rotation.set(pose.roll, 0, pose.pitch)
    rig.head.quaternion.setFromEuler(headEuler(pose))
    rig.abdomen.rotation.set(0, 0, pose.abdomen)
    rig.waist.rotation.set(0, 0, pose.abdomen)
    for (const w of rig.wings) wingQuaternion(pose, w.side, w.pivot.quaternion)
    // + about z tips an antenna back; + about x (left) spreads it outward
    for (const a of rig.antennae) a.pivot.rotation.set(pose.antOut * a.side, 0, pose.antBack)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    if (shadow.current) {
      // the shadow tightens and darkens a touch as the butterfly dips
      const k = 1 - pose.bob * 1.5
      shadow.current.scale.set(k, k, k)
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.18 / k
    }
  })

  const shadowTex = useMemo(() => (cfg.ground === null ? null : shadowTexture()), [cfg])
  useEffect(() => () => shadowTex?.dispose(), [shadowTex])

  return (
    <group position={cfg.monarca.pos} rotation-y={cfg.monarca.yaw} scale={cfg.monarca.scale}>
      <group rotation-z={cfg.monarca.tilt ?? 0}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          m.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      </group>
      {shadowTex && cfg.ground !== null && (
        <mesh ref={shadow} position={[-0.05, cfg.ground, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.6, 2.2]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.18} depthWrite={false} color="#3b2a1c" />
        </mesh>
      )}
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, density: 700, lift: 0.46 }

/**
 * A monarca hovering over the ground spot `at` (world) at its real size beside the fox, turned `yaw` about y, on its
 * own clock `anim` (it advances it), its eyes toward the camera at `cam`: for scenes with many piñatas
 * (/prototype/zoo). Built with the side-by-side page's arguments, so it shares that page's baked model.
 */
export function MonarcaPinata({ at, yaw, cam, anim, flaps, mesh }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: MonarcaMesh }) {
  const base = VIEWS.withfox
  // the model's ground sits `ground` below its origin, in model units: lift it by as much (scaled) over the spot
  const cfg = useMemo<ViewConfig>(
    () => ({ ...base, cam, monarca: { pos: [at[0], at[1] + 0.85 * MODEL_SCALE, at[2]], yaw, tilt: -0.3, scale: MODEL_SCALE }, ground: -0.85, headYaw: 0 }),
    [base, at, yaw, cam],
  )
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <MonarcaBody cfg={cfg} freeze={false} freezeClip={null} paper="relief" flaps={flaps} mesh={mesh} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}

export function MonarcaStage({
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  rate,
}: {
  view: MonarcaView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: MonarcaMesh
  knobs?: string
  /** the animation to start with (flutter | glide | perch) */
  clip?: string
  /** the clip's starting rate (the panel's Rate): slowed down, a walk strip catches every phase of a wingbeat */
  rate?: number
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the fixed pose
  const { controls: anim, panel } = useAnimControls(MONARCA_ANIM, { hidden: freeze, clip })
  // before the panel's first render, so its slider starts there too
  useMemo(() => {
    if (rate) anim.values = { ...anim.values, rate }
  }, [anim, rate])
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const at = cfg.fox ?? [0, 0, 0]
    const cam: V3 = [cfg.cam[0] - at[0], cfg.cam[1] - at[1], cfg.cam[2] - at[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <MonarcaBody cfg={cfg} freeze={freeze} freezeClip={freeze && clip && clip in CLIPS ? (clip as keyof typeof CLIPS) : null} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
