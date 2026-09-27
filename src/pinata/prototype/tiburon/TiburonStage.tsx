// PROTOTYPE — el tiburón on a plain stage (?view=side|threequarter|front|withfox|face,
// ?clip=swim|idle|eat|breach, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the cocodrilo so they read as one world; it hovers in the
// garden air, a soft shadow on the ground under it; `withfox` sets it beside the fox. ?paper=relief (default: the tile
// mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts); ?flaps=1|0 turns the
// silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default: the thinned body) | full.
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
import { paperFish } from '../cocodrilo/CocodriloStage'
import {
  BANDS,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT_FISH,
  GROW,
  FISH_SLIDE,
  FROZEN,
  type GillSpec,
  HEAD_BONE,
  HEAD_INK,
  JAW_BONE,
  JAW_INK,
  MESH_SIMPLIFY,
  REGIONS,
  TIBURON_PAPER,
  TILE_H,
  type Tiburon,
  applyPose,
  breachPose,
  eatPose,
  idlePose,
  swimPose,
} from './tiburon'
import s from './Tiburon.module.css'

export type TiburonView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the tiburón swims (world) and its heading (rad about y; 0 = snout toward +x) */
  shark: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** The eyes: a cool shark's look, not a friendly one: small (~1/7 of the head's height), a big near-black iris with
 * little white round it, one slim slate rim, a level slate upper lid over the top fifth, looking where it swims.
 * Merged, half detail, front halves only. */
const EYE: EyeStyle = {
  // (sized on the shape grown by 1.16, then grown with it)
  scale: 0.43 * GROW,
  mound: false,
  iris: 0.86,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2c3c56', '#f59cc8'],
  rimTube: 0.0052,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#10141c',
  pupil: 0.55,
  ball: '#dfe6ec',
  slide: 0.3,
  lid: { color: '#5a7da4', cover: 0.2, depth: 0.7, line: { color: '#2c3c56', width: 0.05 } },
  detail: 0.5,
  front: true,
  merge: true,
}

/** an eye shows while its facing · the direction to the camera is above this (set on the head's sides, it still shows
 * from the front: see the front view) */
const EYE_HIDE = -0.25
/** a membrane at the mouth's corner shows only while the camera isn't on its side (see the cocodrilo's CHEEK_HIDE) */
const CHEEK_HIDE = 0.15
const TOOTH_LOOK = { color: '#fcf4e2', roughness: 0.6 }
/** the gill slits' ink */
const GILL_INK = '#26283a'

/** Square, tile-sized paper flaps at the silhouette only — sparse (see FLAP_KEEP in ./tiburon.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a pale aqua: the cream belly needs a tinted background */
const BG = '#d6edf0'

const VIEWS: Record<TiburonView, ViewConfig> = {
  side: { bg: BG, cam: [0, 0.76, 5.43], target: [-0.02, 0.69, 0], fov: 30, shark: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: BG, cam: [3.5, 1.81, 3.62], target: [0.0, 0.64, 0], fov: 30, shark: AT_ORIGIN, fox: null, headYaw: 0 },
  // head-on from a little under the eye line, so the mouth's U reads under the snout
  front: { bg: BG, cam: [4.47, 0.54, 0], target: [0.24, 0.66, 0], fov: 30, shark: AT_ORIGIN, fox: null, headYaw: FROZEN.spine[0] },
  face: { bg: BG, cam: [2.11, 0.74, 1.27], target: [0.68, 0.57, 0], fov: 30, shark: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#a8dbe6',
    cam: [0.3, 2.0, 8.6],
    target: [0.0, 0.65, 0],
    fov: 34,
    shark: { pos: [1.45, 0, 0], yaw: 0 },
    fox: [-1.45, 0, 0],
    headYaw: 0,
  },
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

/**
 * The gill slits, per fragment over the paper (the monarca's veins' idea): the rest-pose position is exact per pixel, so
 * five curved lines measured from it have smooth, even edges at any size, where tile-painted they'd step. Only where
 * the body's `gill` attribute is on (the flanks behind the mouth, off the pectorals).
 */
function withGills(m: THREE.MeshStandardMaterial, g: GillSpec, relief: boolean) {
  const inner = m.onBeforeCompile
  const key = m.customProgramCacheKey
  m.onBeforeCompile = (shader, renderer) => {
    inner.call(m, shader, renderer)
    shader.uniforms.uGillA = { value: new THREE.Vector4(g.x0, g.step, g.y, g.bend) }
    shader.uniforms.uGillB = { value: new THREE.Vector4(g.half, g.taper, g.width, 0) }
    shader.uniforms.uGillInk = { value: new THREE.Color(GILL_INK) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute float gill;\n        varying float vGill;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vGill = gill;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n        varying float vGill;\n        uniform vec4 uGillA;\n        uniform vec4 uGillB;\n        uniform vec3 uGillInk;`)
      .replace(
        '#include <alphamap_fragment>',
        `if (vGill > 0.01) {
          float gm = 0.0;
          float dy = vObjPos.y - uGillA.z;
          for (int i = 0; i < 5; i++) {
            float fi = float(i);
            float hl = uGillB.x * (1.0 - uGillB.y * fi);
            // bowed: the ends forward of the middle
            float dx = vObjPos.x - (uGillA.x - uGillA.y * fi + uGillA.w * dy * dy);
            float w = uGillB.z * smoothstep(hl, hl * 0.55, abs(dy));
            float aa = fwidth(dx) * 0.8 + 1e-5;
            gm = max(gm, 1.0 - smoothstep(w - aa, w + aa, abs(dx)));
          }
          gm *= clamp(vGill, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uGillInk, gm);
          inkMask = max(inkMask, gm);
          ${relief ? 'reliefN = normalize(mix(reliefN, normalize(vObjN), gm));' : ''}
        }
        #include <alphamap_fragment>`,
      )
  }
  m.customProgramCacheKey = () => `${key.call(m)}-gills`
  return m
}

/**
 * The bands (see Band in ./tiburon.ts) on whole rows of tiles. The flanks' tiles lie on the side plane in rows up the
 * body, so a band's edge across them would step tile by tile; where a band runs (and only on the torso and the head,
 * the vertex attribute `band`) the paper is laid again with the side plane's rows turned to run along x, like the back's
 * and the belly's already do, and every row is one colour: a band's edges are straight row edges all round. The tiles
 * each side of it end at its edge, as paper laid over them would.
 */
function withBands(m: THREE.MeshStandardMaterial) {
  const inner = m.onBeforeCompile
  const key = m.customProgramCacheKey
  const n = BANDS.length
  m.onBeforeCompile = (shader, renderer) => {
    inner.call(m, shader, renderer)
    shader.uniforms.uBand = { value: BANDS.map((b) => new THREE.Vector4(b.rows[0] * TILE_H, b.rows[1] * TILE_H, REGIONS.indexOf(b.color), b.low ?? -1)) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute float band;\n        varying float vBand;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vBand = band;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n        varying float vBand;\n        uniform vec4 uBand[${n}];`)
      .replace(
        'float v = 1.0 + (tileHash(tileId + 5.1)',
        `int bi = -1;
          for (int i = 0; i < ${n}; i++) if (vObjPos.x < uBand[i].x && vObjPos.x >= uBand[i].y) bi = i;
          if (bi >= 0 && vBand > 0.5) {
            // the planes again, the side plane's rows turned to run along x (its plane coordinates as (y, x))
            float bs = -1.0;
            for (int i = 0; i < 3; i++) {
              float a = float(i);
              vec2 uv = planeUv(a, vObjPos);
              if (i == 2) uv = uv.yx;
              vec2 f2; float w2; vec2 ctr2;
              vec2 ci2 = brickCell(uv, f2, w2, ctr2);
              float score = an[i] + (tileHash(vec4(ci2, a, 9.0)) - 0.5) * 0.3 + vPlaneBias[i];
              if (score > bs) { bs = score; ax = a; c = ci2; tf = f2; tw = w2; cc = i == 2 ? ctr2.yx : ctr2; }
            }
            na = ax == 0.0 ? on.x : ax == 1.0 ? on.y : on.z;
            vec3 P = paperLift(ax, cc, vObjPos, on);
            vec4 B = uBand[0];
            for (int i = 0; i < ${n}; i++) if (i == bi) B = uBand[i];
            region = P.y >= B.w ? int(B.z + 0.5) : paperRegion(P);
            tileId = vec4(c, ax + (na > 0.0 ? 10.0 : 13.0), float(region));
            tT = ax == 2.0 ? vec3(0.0, 1.0, 0.0) : ax == 1.0 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, 1.0);
            tB = ax == 0.0 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          }
          float v = 1.0 + (tileHash(tileId + 5.1)`,
      )
  }
  m.customProgramCacheKey = () => `${key.call(m)}-bands${n}`
  return m
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function sharkSkin(shark: Tiburon, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle) {
  if (paper === 'strips') {
    const keepOff = shark.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const p = stripPaper(shark.tiles, strips, TIBURON_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, jaw: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(shark.tiles, tiles, TIBURON_PAPER(), { bare: BARE, ink: HEAD_INK, shade: true, bias: true, line: true })
  withBands(withGills(material, shark.gills, (tiles.relief ?? 0) > 0))
  const jaw = tileMaterial(shark.tiles, tiles, TIBURON_PAPER(), { bare: BARE, ink: JAW_INK, shade: true, bias: true, line: true })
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

/** The animation panel: which clip, and how much of each motion (see swimPose / idlePose / eatPose / breachPose). */
const TIBURON_ANIM: AnimSpec = {
  pinata: 'tiburon',
  clips: [
    { key: 'swim', label: 'Swim (cruise)' },
    { key: 'idle', label: 'Idle (hover)' },
    { key: 'eat', label: 'Eat' },
    { key: 'breach', label: 'Breach' },
  ],
  duration: 8,
  channels: [
    { key: 'tail', label: 'Tail sweep', value: 1 },
    { key: 'body', label: 'Body wave', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'fins', label: 'Pectorals', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1, only: ['idle', 'eat', 'breach'] },
    { key: 'bob', label: 'Bob / lift', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

/** the fish: its size; where it starts swimming in from (model units from the bite, rest frame) */
const FISH = { scale: 1.45, from: [0.75, -0.2, 0.45] as V3 }

const CLIPS = { swim: swimPose, idle: idlePose, eat: eatPose, breach: breachPose } as const

export type TiburonMesh = 'simple' | 'full'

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

function TiburonBody({ mesh, ...props }: BodyProps & { mesh: TiburonMesh }) {
  const shark = useBaked('tiburon', EYE.scale, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return shark ? <TiburonModel {...props} shark={shark} /> : null
}

function TiburonModel({ cfg, freeze, at, shark, paper, flaps, look, tileLook, anim }: BodyProps & { shark: Tiburon }) {
  const eye = EYE
  const rig = useMemo(() => {
    const skin = sharkSkin(shark, paper, look, tileLook, eye)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = shark.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : shark.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(shark.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(shark.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = shark.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: shark.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const jaw = new THREE.SkinnedMesh(shark.jaw, skin.jaw)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    const cheekMaterials = [0, 1].map(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide }))
    const cheeks = new THREE.SkinnedMesh(shark.cheeks, cheekMaterials)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    const toothMaterial = new THREE.MeshStandardMaterial({ color: TOOTH_LOOK.color, roughness: TOOTH_LOOK.roughness, metalness: 0, vertexColors: true, side: THREE.DoubleSide })
    const teeth = new THREE.SkinnedMesh(shark.teeth, toothMaterial)
    teeth.bind(skeleton, body.bindMatrix)
    teeth.frustumCulled = false
    // the fish swims in toward the mouth nose first, then rides the jaw (placed per frame, in the model's space)
    const fish = paperFish()
    fish.group.scale.setScalar(FISH.scale)
    const group = new THREE.Group()
    group.add(body, jaw, teeth, cheeks, fish.group, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      toothMaterial.dispose()
      for (const m of cheekMaterials) m.dispose()
      fish.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, jawAttach: attach[JAW_BONE]!, fish: fish.group, cheekMaterials, dispose }
  }, [shark, paper, flaps, look, tileLook, eye])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      shark.body.dispose()
      shark.jaw.dispose()
      shark.cheeks.dispose()
      shark.teeth.dispose()
    },
    [shark],
  )

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.shark.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.shark.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), side: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3() }), [])
  // Each eye is hidden only once it has turned well away from the live camera, checked every frame (orbiting and
  // head turns never leave an eye missing); the far membrane likewise.
  const updateEyes = (camera: THREE.Camera) => {
    const w = tmp
    rig.headAttach.getWorldQuaternion(w.q)
    shark.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
    w.p.set(...shark.bite).applyMatrix4(rig.headAttach.matrixWorld)
    w.to.copy(camera.position).sub(w.p).normalize()
    const side = w.to.dot(w.side.set(0, 0, 1).applyQuaternion(w.q))
    rig.cheekMaterials[0]!.visible = side < CHEEK_HIDE
    rig.cheekMaterials[1]!.visible = side > -CHEEK_HIDE
  }

  /** the fish: swimming in from ahead of the mouth until the snap, then held in the jaws, sliding in, until swallowed */
  const placeFish = (clip: string, u: number, show: boolean) => {
    const f = rig.fish
    f.visible = show && clip === 'eat' && u < EAT_FISH.gone
    if (!f.visible) return
    const w = tmp
    const bite = shark.bite
    if (u < EAT_FISH.snap) {
      // where the bite will be at the snap: the mouth as it is now (it moves little), approached along a curve
      w.a.set(...bite).applyMatrix4(rig.headAttach.matrixWorld)
      rig.group.worldToLocal(w.a)
      const k = u / EAT_FISH.snap
      const e = 1 - (1 - k) ** 2
      w.b.set(...FISH.from).multiplyScalar(1 - e)
      w.b.y += 0.05 * Math.sin(k * Math.PI)
      f.position.copy(w.a).add(w.b)
      // nose first, toward the mouth, wriggling
      f.rotation.set(0, -Math.PI / 2 + 0.5 * (1 - e) + 0.25 * Math.sin(u * 14) * (1 - e), 0)
    } else {
      const k = Math.min(1, (u - EAT_FISH.snap) / (EAT_FISH.gone - EAT_FISH.snap))
      // held between the jaws at the front, sliding in head first
      w.a.set(bite[0] - FISH_SLIDE * k, bite[1] - 0.004, bite[2]).applyMatrix4(rig.jawAttach.matrixWorld)
      rig.group.worldToLocal(w.a)
      f.position.copy(w.a)
      f.rotation.set(0, -Math.PI / 2 + 0.12 * Math.sin(u * 18) * (1 - k), 0)
    }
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
    applyPose(rig.bones, pose, shark.pivots)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    const u = (time * (freeze ? 1 : amount.rate)) % EAT_FISH.period
    placeFish(clip, u, !still)
    if (shadow.current && shadowMat.current) {
      // the shadow fades and spreads as it rises (the breach)
      const k = 1 + pose.bob * 0.8
      shadow.current.scale.set(k, 1, k)
      shadowMat.current.opacity = 0.2 / (1 + pose.bob * 2.5)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.shark.pos} rotation-y={cfg.shark.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          shark.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.0, 0.9]} />
        <meshBasicMaterial ref={shadowMat} map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function TiburonStage({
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
  view: TiburonView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: TiburonMesh
  knobs?: string
  /** the animation to start with (swim | idle | eat | breach) */
  clip?: string
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = VIEWS[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  const { controls: anim, panel } = useAnimControls(TIBURON_ANIM, { hidden: freeze, clip })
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
        <TiburonBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
