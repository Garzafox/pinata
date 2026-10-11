// PROTOTYPE — el pingüino on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|flap|slide,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// Same paper, lights and eye as the gallina and the fox so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=…; ?mesh=simple (default) | full.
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
import {
  BARE_REGIONS,
  BODY_BONE,
  BONE_PARENT,
  BONES,
  FISH,
  FROZEN,
  type FlipperRig,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PALETTE,
  type Pinguino,
  type PinguinoAmount,
  type PinguinoPose,
  type PinguinoRig,
  REGIONS,
  SHAPE,
  applyPose,
  blinkAt,
  eatPose,
  fishAt,
  flapPose,
  flipperRig,
  idlePose,
  pinguinoInk,
  pinguinoPaper,
  pinguinoRig,
  slidePose,
  walkPose,
} from './pinguino'
import s from './Pinguino.module.css'

export type PinguinoView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string | null
  cam: V3
  target: V3
  fov: number
  /** where the pingüino stands (world) and its heading (rad about y; 0 = bill toward +x) */
  bird: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size on the head (× the shape's own eyeSize) */
const EYE_SCALE = 0.42

/**
 * A small round eye (the gallina's build): a slim single rim hugging the eyeball, a dark iris, with an upper lid in the
 * face's colour tucked up out of sight at rest that comes down to blink. Merged, half the segments, front halves only.
 */
const eyeStyle = (scale: number, iris: string, rim: [string, string], lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.7,
  rim: 'pink',
  gaze: 'forward',
  rimColors: rim,
  rimTube: 0.0036,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: iris,
  pupil: 0.46,
  pupilLift: 0.012,
  lid: { color: lid, cover: 0.12, depth: 1 },
  slide: 0.6,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, sparse: the flippers' edges and the tail's tip. */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.028, length: 0.03, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = -0.22

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** the views for a bird of height h (bg null: the palette's background) */
function viewsFor(h: number): Record<PinguinoView, ViewConfig> {
  const k = h / 1.0
  return {
    side: { bg: null, cam: [0.02, 0.55 * k, 3.3 * k], target: [0.02, 0.5 * k, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
    threequarter: { bg: null, cam: [2.05 * k, 1.2 * k, 2.3 * k], target: [0, 0.48 * k, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0.15 },
    front: { bg: null, cam: [3.3 * k, 0.7 * k, 0], target: [0, 0.5 * k, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
    // the gallina's withfox framing, so the two read at the same scale
    withfox: {
      bg: '#8ec9f0',
      cam: [2.1, 2.1, -4.5],
      target: [-0.62, 0.66, -0.95],
      fov: 39,
      bird: { pos: [0.35, 0, -0.55], yaw: 0 },
      fox: [-1.35, 0, -1.3],
      headYaw: -0.2,
    },
  }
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

/** The fish: a flat crepe-paper fish (the garza's: a silver-blue body, a marigold band and forked tail), its length
 * along +x (the head at +x), its height along y, thin across z; about 0.15 long. */
function fishGeometry() {
  const sh = new THREE.Shape()
  sh.moveTo(0.08, 0)
  sh.bezierCurveTo(0.075, 0.026, 0.02, 0.03, -0.03, 0.02)
  sh.lineTo(-0.058, 0.008)
  sh.lineTo(-0.085, 0.03)
  sh.lineTo(-0.078, 0)
  sh.lineTo(-0.085, -0.03)
  sh.lineTo(-0.058, -0.008)
  sh.lineTo(-0.03, -0.02)
  sh.bezierCurveTo(0.02, -0.03, 0.075, -0.026, 0.08, 0)
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, curveSegments: 10 })
  g.translate(0, 0, -0.005)
  g.scale(0.92, 0.92, 1)
  const pos = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const body = new THREE.Color('#8fb8d8')
  const band = new THREE.Color('#f4a81c')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const c = x < -0.05 || (x > 0.0 && x < 0.016) ? band : body
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** A flat-topped paper rock (the fish's table), its top at `top`. */
function rockGeometry(top: number) {
  const pts = [
    new THREE.Vector2(0, top),
    new THREE.Vector2(0.11, top),
    new THREE.Vector2(0.15, top - 0.02),
    new THREE.Vector2(0.17, top * 0.55),
    new THREE.Vector2(0.18, 0.01),
    new THREE.Vector2(0.17, 0),
  ]
  const g = new THREE.LatheGeometry(pts, 11)
  g.scale(1, 1, 0.8)
  return g.toNonIndexed()
}

function pinguinoSkin(bird: Pinguino, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = pinguinoPaper()
  const flippers = tileMaterial(bird.flippers.tiles, tiles, colors)
  if (paper === 'strips') {
    const keepOff = bird.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(bird.tiles, strips, colors, { keepOff, bare: BARE })
    return {
      material: p.base as THREE.Material,
      shells: p.shells as THREE.Material[],
      flippers: flippers.material as THREE.Material,
      dispose: () => {
        p.dispose()
        flippers.material.dispose()
        flippers.texture.dispose()
      },
    }
  }
  const { material, texture } = tileMaterial(bird.tiles, tiles, colors, { bare: BARE, ink: pinguinoInk(), shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    flippers: flippers.material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
      flippers.material.dispose()
      flippers.texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion. */
const PINGUINO_ANIM: AnimSpec = {
  pinata: 'pinguino',
  clips: [
    { key: 'walk', label: 'Waddle (walk)' },
    { key: 'idle', label: 'Idle (preen, shake)' },
    { key: 'eat', label: 'Swallow a fish (eat)' },
    { key: 'flap', label: 'Flap & bray' },
    { key: 'slide', label: 'Belly slide' },
  ],
  duration: 7.2,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'slide'] },
    { key: 'head', label: 'Head & bill', value: 1 },
    { key: 'flippers', label: 'Flippers', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: PinguinoAmount | undefined, R: PinguinoRig) => PinguinoPose
const CLIPS: Record<string, ClipFn> = {
  walk: (t, y, a) => walkPose(t, y, a),
  idle: (t, y, a) => idlePose(t, y, a),
  eat: eatPose,
  flap: (t, y, a) => flapPose(t, y, a),
  slide: slidePose,
}

export type PinguinoMesh = 'simple' | 'full'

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

function PinguinoBody({ mesh, ...props }: BodyProps & { mesh: PinguinoMesh }) {
  const bird = useBaked('pinguino', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return bird ? <PinguinoModel {...props} bird={bird} /> : null
}

const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _inv = new THREE.Matrix4()
const X_AXIS = new THREE.Vector3(1, 0, 0)

function PinguinoModel({ cfg, freeze, at, bird, paper, flaps, look, tileLook, anim }: BodyProps & { bird: Pinguino }) {
  const R = useMemo(() => pinguinoRig(), [])
  const eyeScale = EYE_SCALE * SHAPE.eyeSize
  const pal = PALETTE
  const EYE = useMemo(() => {
    const [r, g, b] = pal.colors.back
    return eyeStyle(eyeScale, pal.eye.iris, pal.eye.rim, `rgb(${r},${g},${b})`)
  }, [eyeScale, pal])
  const rig = useMemo(() => {
    const skin = pinguinoSkin(bird, paper, look, tileLook, eyeScale)
    const pivots = R.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(bird.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(bird.body, m)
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
    // the flippers: each laid on its flank in rest-pose space, turned about the shoulder's hinge (see flipperRig)
    const h = bird.flippers.hinge
    const flippers = ([0, 1] as const).map((side) => {
      const hinge = new THREE.Group()
      const mesh = new THREE.Mesh(bird.flippers.pieces[side], skin.flippers)
      mesh.position.set(-h[0], -h[1], side ? h[2] : -h[2])
      hinge.add(mesh)
      attach[BODY_BONE]!.add(hinge)
      const w: FlipperRig = { pos: new THREE.Vector3(), q: new THREE.Quaternion() }
      return { side, hinge, mesh, at: w }
    })
    const flapMeshes = flaps
      ? riggedFlaps([
          ...bones.map((_, i) => ({ flaps: bird.flaps[i]!, look: OUTLINE.look, parent: attach[i]! as THREE.Object3D })),
          ...flippers.map((f) => ({ flaps: bird.flippers.flaps[f.side]!, look: OUTLINE.look, parent: f.mesh as THREE.Object3D })),
        ])
      : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, flippers, headAttach: attach[HEAD_BONE]!, dispose }
  }, [bird, paper, flaps, look, tileLook, eyeScale, R])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => bird.body.dispose(), [bird])

  // the catch, for the eat clip only: a flat paper rock under the bill's pick and a paper fish lying on it, placed by
  // putting the pick's pose on the rig; the fish is then held in the bill (its place in the head's frame at the pick),
  // tossed and turned head first, and slid into the gape
  const catchProps = useMemo(() => {
    applyPose(rig.bones, eatPose(FISH.pick, 0, undefined, R), R)
    rig.group.updateMatrixWorld(true)
    const toGroup = new THREE.Matrix4().copy(rig.group.matrixWorld).invert()
    const head = new THREE.Matrix4().multiplyMatrices(toGroup, rig.headAttach.matrixWorld)
    const grip = new THREE.Vector3(...R.grip).applyMatrix4(head)
    // lying on its side across the bill's path, its head to the bird's left
    const lying = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, -Math.PI / 2, 0, 'YXZ'))
    const ground = new THREE.Matrix4().compose(grip, lying, new THREE.Vector3(1, 1, 1))
    const held = new THREE.Matrix4().copy(head).invert().multiply(ground)
    const q0 = new THREE.Quaternion()
    const p0 = new THREE.Vector3()
    held.decompose(p0, q0, new THREE.Vector3())
    // aligned in the bill for the swallow: its length along the bill, its head toward the throat, upright in the gape
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1)))
    const fishMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
    const fish = new THREE.Mesh(fishGeometry(), fishMat)
    fish.matrixAutoUpdate = false
    fish.frustumCulled = false
    const rockGeo = rockGeometry(grip.y - 0.012)
    const rockMat = new THREE.MeshStandardMaterial({ color: '#9aa4ae', roughness: 0.95, flatShading: true })
    const rock = new THREE.Mesh(rockGeo, rockMat)
    rock.position.set(grip.x, 0, grip.z)
    const dispose = () => {
      fish.geometry.dispose()
      fishMat.dispose()
      rockGeo.dispose()
      rockMat.dispose()
    }
    return { fish, rock, ground, p0, q0, q1, grip: new THREE.Vector3(...R.grip), dispose }
  }, [rig, R])
  useEffect(() => () => catchProps.dispose(), [catchProps])
  /** the fish at clip time t, in the rig group's space */
  const placeFish = (t: number, rate: number, visible: boolean) => {
    const c = catchProps
    const f = fishAt(t, rate)
    c.fish.visible = visible && f.shown
    c.rock.visible = visible
    if (!c.fish.visible) return
    if (!f.held) {
      c.fish.matrix.copy(c.ground)
      return
    }
    // tossed: up out of the bill in an arc, turning head first (with a roll), back into the gape; then slid in
    const k = f.toss
    _p.copy(c.p0).lerp(c.grip, k)
    _p.y += 0.16 * Math.sin(Math.PI * k)
    _q.copy(c.q0).slerp(c.q1, k)
    _q2.setFromAxisAngle(X_AXIS, 2 * Math.PI * k)
    _q.multiply(_q2)
    _p.x -= (c.grip.x - (R.S.gape - 0.02)) * f.slide
    _s.setScalar(1 - 0.6 * f.slide)
    _m.compose(_p, _q, _s)
    rig.group.updateMatrixWorld()
    _inv.copy(rig.group.matrixWorld).invert()
    c.fish.matrix.multiplyMatrices(_inv, rig.headAttach.matrixWorld).multiply(_m)
  }

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.bird.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.bird.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it (and its lid with it), every frame against the
  // live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    bird.eyes.forEach((e, i) => {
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

  const shadow = useRef<THREE.Mesh>(null)
  const shadowRoot = useRef<THREE.Group>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: PinguinoAmount = { legs: v.legs ?? 1, head: v.head ?? 1, flippers: v.flippers ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const pose: PinguinoPose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(at, cfg.headYaw, undefined, R)) : fn(anim.time, cfg.headYaw, amount, R)
    applyPose(rig.bones, pose, R)
    for (const f of rig.flippers) {
      flipperRig(pose, f.side, bird.flippers, f.at)
      f.hinge.position.copy(f.at.pos)
      f.hinge.quaternion.copy(f.at.q)
    }
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    placeFish(time, freeze ? 1 : amount.rate, clip === 'eat' && !(freeze && at === undefined))
    if (shadow.current) {
      const k = 1 - pose.bob * 2 - pose.hop * 0.5
      shadow.current.scale.set(k, k, k)
    }
    if (shadowRoot.current) shadowRoot.current.position.x = pose.lunge
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.bird.pos} rotation-y={cfg.bird.yaw}>
      <primitive object={rig.group} />
      <primitive object={catchProps.rock} />
      <primitive object={catchProps.fish} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          bird.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <group ref={shadowRoot}>
        <mesh ref={shadow} position={[0, 0.003, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.1, 0.9]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
        </mesh>
      </group>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function PinguinoStage({
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
}: {
  view: PinguinoView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: PinguinoMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | slide) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = viewsFor(SHAPE.headC[1] + SHAPE.headR[1])[view]
  const bg = cfg.bg ?? PALETTE.bg
  const { controls: anim, panel } = useAnimControls(PINGUINO_ANIM, { hidden: freeze, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <PinguinoBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
