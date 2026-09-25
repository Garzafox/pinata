// PROTOTYPE — el jaguar prowling on a plain stage (?view=side|threequarter|front|withfox|rear|top, ?freeze=1, ?panel=0).
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` stands it next
// to the fox. The collar is its own tile-paper piece on the same skeleton (see Collar in ./jaguar.ts); the nose pad and
// the fangs are vertex-coloured pieces riding the head. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips);
// ?knobs=relief:0.7,… look overrides. Not frozen, an animation panel (../paper/AnimPanel.tsx) drives the prowl (?panel=0
// hides it, for clean walk captures).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, flapMesh } from '../paper/flaps'
import { type AnimControls, type AnimSpec, type PinataKey, advance, useAnimControls } from '../paper/AnimPanel'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { useBaked } from '../paper/bake'
import { bakers } from '../paper/bakers'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  COLLAR_PAPER,
  FROZEN,
  HEAD_BONE,
  JAGUAR_PAPER,
  type Jaguar,
  MOUTH_INK,
  REGIONS,
  STRIDE,
  WALK_AMOUNT,
  applyPose,
  walkPose,
} from './jaguar'
import s from './Jaguar.module.css'

export type JaguarView = 'side' | 'threequarter' | 'front' | 'withfox' | 'rear' | 'top'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the jaguar stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  jaguar: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the bare regions (the nose is its own piece; the mouth and whisker dots are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the lids: the coat's golden orange, a touch deeper than the paper's so it matches the lit tiles */
const LID_COLOR = '#e8962a'
const EYE: EyeStyle = {
  // smaller than a baby-faced cartoon's
  scale: 0.8,
  mound: false,
  // the iris fills almost the whole opening between the lids, and round it the eyeball is a deeper amber, not white:
  // no white shows (an intense stare, not a googly eye)
  iris: 0.72,
  ball: '#c7801a',
  rim: 'pink',
  gaze: 'camera',
  // one slim rim, a deep brown (the rosettes' colour), lying right on the eyeball's visible edge in its socket (see
  // EYE_SINK in ./jaguar.ts), like a lid, with no coat showing between them
  // (the coat's orange: the almond's lash lines outline the eye, not a round dark ring)
  rimColors: [LID_COLOR, '#f4c4b8'],
  rimTube: 0.0032,
  rimRadius: 0.0555,
  innerTube: 0,
  // a golden-yellow iris with a clear dark pupil (≈40% of the iris, a touch taller than wide, lifted in front of the
  // domed iris so all of it shows), the glint inside the iris at the pupil's upper edge (clear of both lids)
  irisColor: '#f5c61c',
  pupil: 0.4,
  pupilLift: 0.015,
  pupilAspect: 1.15,
  glint: [0.28, 0.24],
  slide: 1.2,
  converge: 0.5,
  // lids of the head's own golden coat: the upper one slanting down toward the nose (the frown, under the sculpted
  // brow that overhangs it) with a thin dark lash line along its edge, the lower one rising toward the outer corner.
  // Both are arched (see EyeLid), so they meet at the corners: an almond opening about half the eye's height, its
  // corners on one slanting line (the tilt) — an intense stare, not a sleepy slit. (Just deep enough that the iris
  // never pokes through them.)
  lid: { color: LID_COLOR, cover: 0.28, tilt: 0.36, arch: 0.42, line: { color: '#2a1c14', width: 0.14 }, depth: 0.8 },
  lowerLid: { color: LID_COLOR, cover: 0.22, tilt: 0.36, arch: 0.3, line: { color: '#2a1c14', width: 0.1 }, depth: 0.8 },
}

/** Square, tile-sized paper flaps at the silhouette only (see FLAP_KEEP in ./jaguar.ts for how few are kept). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes face well forward, so the far
 * one is hidden before its rim can stick out past the head's outline in three-quarter views) */
const EYE_HIDE = 0.18

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<JaguarView, ViewConfig> = {
  // (the head turned a little toward the camera, so the forward-looking eye shows under its brow in profile)
  side: { bg: '#ffffff', cam: [-0.08, 0.82, 4.8], target: [-0.08, 0.58, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: 0.32 },
  threequarter: { bg: '#ffffff', cam: [3.05, 1.72, -2.9], target: [-0.02, 0.62, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: -0.15 },
  // head-on at about the eyes' height, so the collar's front under the chin isn't seen edge-on from above; from further
  // off with a longer lens, so the head (well forward of the legs) isn't blown up by the perspective
  front: { bg: '#ffffff', cam: [5.4, 0.92, 0], target: [0, 0.6, 0], fov: 19, jaguar: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // in profile from their left, as the side view, square on to the line they stand on and centred between them, so
    // both are the same distance from the camera
    cam: [-1.3, 1.3, 7.2],
    target: [-1.3, 0.7, -1.0],
    fov: 34,
    // side by side at the same depth, both facing the same way (right): the fox, in its own side pose, a body length
    // behind the jaguar's tail
    jaguar: { pos: [0.45, 0, -1.0], yaw: 0 },
    fox: [-2.25, 0, -1.0],
    headYaw: 0.32,
  },
  // from behind its left haunch, a little above: the ear backs' cream spots and the tail's S
  rear: { bg: '#ffffff', cam: [-3.3, 1.9, 2.7], target: [-0.15, 0.62, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: 0.2 },
  // from above, for the tail's swing
  top: { bg: '#ffffff', cam: [-0.15, 5.6, 0.9], target: [-0.15, 0.5, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: 0 },
}

/** The animation panel's sliders: how much of each motion (see walkPose), and the stride's length. */
const JAGUAR_ANIM: AnimSpec = {
  // (not in the panel's piñata switcher yet: ../paper/AnimPanel.tsx's PINATAS lists the other studies)
  pinata: 'jaguar' as PinataKey,
  clips: [{ key: 'prowl', label: 'Prowl' }],
  duration: STRIDE * 6,
  channels: [
    { key: 'breathe', label: 'Breathing', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'knees', label: 'Knees', value: 1 },
    { key: 'stride', label: 'Stride', value: STRIDE, min: 0.5, max: 3, step: 0.05, unit: ' s' },
  ],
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
function jaguarSkin(jaguar: Jaguar, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = jaguar.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(jaguar.tiles, strips, JAGUAR_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(jaguar.tiles, tiles, JAGUAR_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

interface ModelProps {
  cfg: ViewConfig
  freeze: boolean
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function JaguarBody(props: ModelProps) {
  const jaguar = useBaked('jaguar', bakers.jaguar, EYE.scale, OUTLINE)
  return jaguar ? <JaguarModel {...props} jaguar={jaguar} /> : null
}

function JaguarModel({ cfg, freeze, jaguar, paper, flaps, look, tileLook, anim }: ModelProps & { jaguar: Jaguar }) {
  const rig = useMemo(() => {
    const skin = jaguarSkin(jaguar, paper, look, tileLook)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(jaguar.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(jaguar.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // the collar: its own paper piece in its own frame (so its tile rows run round the neck), riding the same
    // skeleton: the bind matrix takes its frame to the body's rest pose
    // (its tiles' relief a little flatter than the coat's: round a ring, each row's lifted lip reads as a coiled hoop)
    const collarMat = tileMaterial(jaguar.collar.tiles, { ...tileLook, lift: (tileLook.lift ?? 0) * 0.5 }, COLLAR_PAPER(), { bias: true })
    const collar = new THREE.SkinnedMesh(jaguar.collar.geometry, collarMat.material)
    collar.bind(skeleton, new THREE.Matrix4().fromArray(jaguar.collar.frame))
    collar.frustumCulled = false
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
        const list = jaguar.flaps[i]!
        if (!list.length) return
        const m = flapMesh(list, OUTLINE.look)
        attach[i]!.add(m)
        flapMeshes.push(m)
      })
    // the nose piece rides the head
    // (a little glossy, so the domed pad catches a highlight)
    const nose = new THREE.Mesh(jaguar.nose.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }))
    attach[HEAD_BONE]!.add(nose)
    // the fangs, cream-white and a little glossy
    const teeth = new THREE.Mesh(jaguar.teeth.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }))
    attach[HEAD_BONE]!.add(teeth)
    const group = new THREE.Group()
    group.add(body, collar, ...shells)
    const dispose = () => {
      skin.dispose()
      collarMat.material.dispose()
      collarMat.texture.dispose()
      ;(nose.material as THREE.Material).dispose()
      ;(teeth.material as THREE.Material).dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [jaguar, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      jaguar.body.dispose()
      jaguar.nose.geometry.dispose()
      jaguar.teeth.geometry.dispose()
      jaguar.collar.geometry.dispose()
    },
    [jaguar],
  )

  // the camera in the jaguar's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.jaguar.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.jaguar.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it so its iris can't poke out past the outline
  // (the socket hides the rest of it by then). Checked every frame against the live camera, so orbiting and head turns
  // never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    jaguar.eyes.forEach((e, i) => {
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
  useFrame((state) => {
    const v = anim.values
    const pose = freeze
      ? { ...FROZEN, headYaw: cfg.headYaw }
      : walkPose(anim.time, cfg.headYaw, {
          breathe: v.breathe ?? WALK_AMOUNT.breathe,
          head: v.head ?? WALK_AMOUNT.head,
          ears: v.ears ?? WALK_AMOUNT.ears,
          tail: v.tail ?? WALK_AMOUNT.tail,
          legs: v.legs ?? WALK_AMOUNT.legs,
          knees: v.knees ?? WALK_AMOUNT.knees,
          stride: v.stride ?? WALK_AMOUNT.stride,
        })
    applyPose(rig.bones, pose)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    if (shadow.current) {
      // the shadow tightens a touch as the body dips
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.jaguar.pos} rotation-y={cfg.jaguar.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          jaguar.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.1, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.5, 1.0]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#3a2410" />
      </mesh>
    </group>
  )
}

/** Advances the panel's clock (the models only read it). */
function Clock({ anim }: { anim: AnimControls }) {
  useFrame((_, dt) => void advance(anim, dt))
  return null
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function JaguarStage({
  view,
  freeze,
  paper,
  flaps,
  knobs,
  showPanel = true,
}: {
  view: JaguarView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  knobs?: string
  showPanel?: boolean
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the fixed pose
  const { controls: anim, panel } = useAnimControls(JAGUAR_ANIM, { hidden: freeze || !showPanel })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its side pose (standing, not its run), seen from this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const at = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - at[0], cfg.cam[1] - at[1], cfg.cam[2] - at[2]]
    return withPaper({ ...FOX_VIEWS.side, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <JaguarBody cfg={cfg} freeze={freeze} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} />
        {!freeze && <Clock anim={anim} />}
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="side" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} anim={freeze ? undefined : anim} clip="idle" />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
      </Canvas>
      {panel}
    </div>
  )
}
