// PROTOTYPE — el pulpo on a plain stage (?view=side|threequarter|front|withfox|below|face|mouth,
// ?variant=CB|AA|BA|CA|BB|AB (the six kept shape × colours pairings, default CB; see VARIANTS in ./pulpo.ts, each baked
// on its own, also picked in the panel, which swaps the model in place), ?clip=swim|idle|eat|tinta, ?freeze=1,
// ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the burro and the medusa so they read as one world; it floats through the
// garden air, a soft shadow on the ground under it; `withfox` sets it beside the fox. No face on the mantle: the eyes
// and brows give it its look, and its mouth is under the arm crown (see it from ?view=below or ?view=mouth), the parrot
// beak seated inside.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default: the thinned
// body) | full.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, paletteColors, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  EAT_TIMES,
  FRONT_ARMS,
  FROZEN,
  INK_TIMES,
  MOUTH_INKS,
  type Palette,
  type Pulpo,
  type PulpoVariant,
  ROOT_BONE,
  SUCKER_PIT,
  VARIANTS,
  applyPose,
  backgroundOf,
  blinkAt,
  eatPose,
  eyeColors,
  idlePose,
  inkPose,
  meshSimplify,
  paletteOf,
  pulpoPaper,
  suckerColors,
  swimPose,
} from './pulpo'
import s from './Pulpo.module.css'

export type PulpoView = 'side' | 'threequarter' | 'front' | 'withfox' | 'below' | 'face' | 'mouth'

interface ViewConfig {
  cam: V3
  target: V3
  fov: number
  /** where the pulpo floats (world) and its heading (rad about y; 0 = its front toward +x) */
  pulpo: { pos: V3; yaw: number }
  fox: V3 | null
  /** a background other than the palette's (withfox: the fox needs the garden's sky) */
  bg?: string
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/** Square, tile-sized paper flaps at the silhouette only — sparse (see the flaps in ./pulpo.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (set high on the head: below zero, so
 * they still show over the crown from above) */
const EYE_HIDE = -0.3

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<PulpoView, ViewConfig> = {
  // the left side (the siphon's), whole
  side: { cam: [0.0, 1.4, 6.6], target: [0.0, 1.28, 0], fov: 30, pulpo: AT_ORIGIN, fox: null },
  // from the front-left and a little above
  threequarter: { cam: [4.4, 2.6, 3.8], target: [0.0, 1.28, 0], fov: 30, pulpo: AT_ORIGIN, fox: null },
  // head-on at eye level
  front: { cam: [6.6, 1.6, 0], target: [0.0, 1.28, 0], fov: 30, pulpo: AT_ORIGIN, fox: null },
  // from under and in front: the arm crown's underside, the sucker rows and the mouth
  below: { cam: [2.9, 0.2, 1.4], target: [0.0, 1.05, 0], fov: 36, pulpo: AT_ORIGIN, fox: null },
  // close on the eyes and brows, from the front-left
  face: { cam: [1.9, 1.75, 1.25], target: [0.0, 1.42, 0.02], fov: 30, pulpo: AT_ORIGIN, fox: null },
  // low and close under the crown's front: the lips and the beak
  mouth: { cam: [1.15, 0.45, 0.55], target: [0.0, 1.1, 0], fov: 30, pulpo: AT_ORIGIN, fox: null },
  withfox: {
    cam: [0.0, 1.9, 9.4],
    target: [0.0, 1.0, 0],
    fov: 34,
    pulpo: { pos: [1.75, 0, 0], yaw: -0.5 },
    fox: [-1.85, 0, 0],
    bg: '#a8dbe6',
  },
}

const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * The reef octopus's eye: an amber iris filling most of the eyeball with a horizontal bar pupil, a cream ball, one slim
 * rim a shade of the body, looking ahead, a level upper lid in the body's colour hooding the iris a little (cool and
 * calm, not cute) that comes down to blink. Half the segments, front halves only, merged.
 */
const eyeStyle = (scale: number, palette: Palette): EyeStyle => {
  const c = eyeColors(palette)
  return {
    scale,
    mound: false,
    iris: 0.8,
    pupil: 0.66,
    pupilAspect: 0.34,
    pupilLift: 0.013,
    lid: { color: hex(c.lid), cover: 0.22, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [c.rim, '#5a4a50'],
    rimTube: 0.003,
    rimRadius: 0.06,
    innerTube: 0,
    irisColor: c.iris,
    ball: '#fbf2de',
    slide: 0.5,
    converge: 0.25,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (the hood), and shut */
const LID_TURN = { open: -0.04, shut: 1.4 }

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

/** The deepest mouth ink drawn flat, after the lights (the burro's): the open mouth's walls stretch across the gape, and
 * any shading on them reads as an object inside. */
function flatMouth(material: THREE.Material) {
  const deepest = MOUTH_INKS.length - 1
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      {
        float aa = fwidth(vInk) * 0.75 + 1e-5;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor[${deepest}], 1.0 - smoothstep(uInkBelow[${deepest}] - aa, uInkBelow[${deepest}] + aa, vInk));
      }`,
    )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-flatmouth`
}

/**
 * The suckers: per-fragment ink of their own over the paper (the body's `sucker` attribute, 0 at a sucker's rim and
 * negative inside): a plain cream disc with a darker pit in its middle, smooth-edged, no tiles or relief inside (like
 * the mouth's ink, which is drawn over it).
 */
function suckerInk(material: THREE.Material, palette: Palette) {
  const [a, b] = paletteColors({ ...pulpoPaper(palette), colors: suckerColors(palette) })
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.uSuckerA = { value: a }
    shader.uniforms.uSuckerB = { value: b }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute float sucker;\n        varying float vSucker;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vSucker = sucker;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n        varying float vSucker;\n        uniform vec3 uSuckerA;\n        uniform vec3 uSuckerB;`)
      .replace(
        'inkMask = 0.0;',
        `inkMask = 0.0;
          {
            float sAa = fwidth(vSucker) * 0.75 + 1e-5;
            float sw = 1.0 - smoothstep(-sAa, sAa, vSucker);
            diffuseColor.rgb = mix(diffuseColor.rgb, uSuckerA, sw);
            float pw = 1.0 - smoothstep(${SUCKER_PIT.toFixed(5)} - sAa, ${SUCKER_PIT.toFixed(5)} + sAa, vSucker);
            diffuseColor.rgb = mix(diffuseColor.rgb, uSuckerB, pw);
            inkMask = sw;
          }`,
      )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-suckers`
}

/** The paper: the body's tiles with the mouth's and the suckers' ink, the streamers' plain tiles; or the strip paper. */
function pulpoSkin(m: Pulpo, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const pp = pulpoPaper(m.palette)
  if (paper === 'strips') {
    const p = stripPaper(m.tiles, strips, pp)
    return { body: p.base as THREE.Material, ribbons: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const body = tileMaterial(m.tiles, tiles, pp, { ink: MOUTH_INKS })
  suckerInk(body.material, m.palette)
  flatMouth(body.material)
  const ribbons = tileMaterial(m.tiles, tiles, pp)
  ribbons.material.side = THREE.DoubleSide
  return {
    body: body.material as THREE.Material,
    ribbons: ribbons.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      for (const t of [body, ribbons]) {
        t.material.dispose()
        t.texture.dispose()
      }
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see swimPose / idlePose / eatPose / inkPose). */
const PULPO_ANIM: AnimSpec = {
  pinata: 'pulpo',
  clips: [
    { key: 'swim', label: 'Swim (jet)' },
    { key: 'idle', label: 'Idle (hover)' },
    { key: 'eat', label: 'Eat (crab)' },
    { key: 'tinta', label: 'Ink escape (tinta)' },
  ],
  duration: 7.4,
  channels: [
    { key: 'arms', label: 'Arms', value: 1 },
    { key: 'mantle', label: 'Mantle', value: 1 },
    { key: 'drift', label: 'Bob / drift', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { swim: swimPose, idle: idlePose, eat: eatPose, tinta: inkPose } as const

/** The parrot beak, seated in the mouth's pocket: two dark hooked mandibles (front and back), pointing down, that part
 * as it opens. Its own frame: the hinge at the origin, the tips toward −y. */
function beakMesh() {
  const mat = new THREE.MeshStandardMaterial({ color: '#6a4430', roughness: 0.3 })
  const half = (side: number) => {
    const g = new THREE.ConeGeometry(0.026, 0.052, 10, 1)
    g.translate(0, -0.026, 0)
    g.rotateX(Math.PI)
    g.scale(0.62, 1, 1)
    // (a hook: the tip leans toward the other half)
    g.rotateZ(-side * 0.22)
    g.translate(side * 0.008, 0, 0)
    const pivot = new THREE.Group()
    const mesh = new THREE.Mesh(g, mat)
    mesh.frustumCulled = false
    pivot.add(mesh)
    return { pivot, g }
  }
  const front = half(1)
  const back = half(-1)
  const drop = new THREE.Group()
  drop.add(front.pivot, back.pivot)
  const group = new THREE.Group()
  group.add(drop)
  return {
    group,
    open: (k: number) => {
      front.pivot.rotation.z = 0.42 * k
      back.pivot.rotation.z = -0.42 * k
      drop.position.y = -0.014 * k
    },
    dispose: () => {
      front.g.dispose()
      back.g.dispose()
      mat.dispose()
    },
  }
}

/** The paper crab (the eat clip's food): a flat round shell, two claws, six legs and two eye stalks, in coral paper.
 * Its own frame: front toward +x, about 0.17 across. */
function crabMesh() {
  const parts: THREE.BufferGeometry[] = []
  const shell = new THREE.SphereGeometry(0.06, 12, 8)
  shell.scale(1, 0.42, 1.25)
  parts.push(shell)
  for (const z of [-1, 1]) {
    const claw = new THREE.SphereGeometry(0.022, 8, 6)
    claw.scale(1.4, 0.8, 1)
    claw.translate(0.085, 0.004, z * 0.045)
    parts.push(claw)
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.CylinderGeometry(0.006, 0.004, 0.07, 5)
      leg.rotateX(z * 1.0)
      leg.translate(-0.02 + i * 0.022, -0.012, z * 0.085)
      parts.push(leg)
    }
  }
  const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()))
  for (const p of parts) p.dispose()
  const eyesG = mergeGeometries(
    [-1, 1].map((z) => {
      const e = new THREE.SphereGeometry(0.009, 6, 5)
      e.translate(0.05, 0.03, z * 0.02)
      return e.toNonIndexed()
    }),
  )
  const mat = new THREE.MeshStandardMaterial({ color: '#ec6a3c', roughness: 0.9 })
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1a1014', roughness: 0.4 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.add(new THREE.Mesh(eyesG, eyeMat))
  mesh.frustumCulled = false
  return { mesh, dispose: () => (geo.dispose(), eyesG.dispose(), mat.dispose(), eyeMat.dispose()) }
}

/** The ink cloud (the tinta clip's): a puff of dark paper balls let out at the siphon, swelling and fading where it
 * was let out. */
const PUFFS = 18
function inkCloud() {
  const geo = new THREE.IcosahedronGeometry(1, 1)
  const mat = new THREE.MeshStandardMaterial({ color: '#2a2442', roughness: 1, flatShading: true, transparent: true, depthWrite: false })
  const mesh = new THREE.InstancedMesh(geo, mat, PUFFS)
  mesh.frustumCulled = false
  const seeds = Array.from({ length: PUFFS }, (_, i) => {
    const h = (k: number) => {
      const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
      return x - Math.floor(x)
    }
    return { dir: new THREE.Vector3(h(1) * 2 - 1 + 0.6, h(2) * 1.4 - 0.4, h(3) * 2 - 1).normalize(), far: 0.15 + 0.45 * h(4), size: 0.07 + 0.11 * h(5) }
  })
  return { mesh, mat, seeds, dispose: () => (geo.dispose(), mat.dispose()) }
}

export type PulpoMesh = 'simple' | 'full'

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

function PulpoBody({ mesh, variant, ...props }: BodyProps & { mesh: PulpoMesh; variant: PulpoVariant }) {
  const baked = useBaked('pulpo', variant, OUTLINE, mesh === 'full' ? null : meshSimplify(variant))
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<Pulpo | null>(null)
  if (baked) last.current = baked
  return last.current ? <PulpoModel {...props} pulpo={last.current} /> : null
}

const smooth01 = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

function PulpoModel({ cfg, freeze, at, pulpo: m, paper, flaps, look, tileLook, anim }: BodyProps & { pulpo: Pulpo }) {
  const rig = useMemo(() => {
    const skin = pulpoSkin(m, paper, look, tileLook)
    const bones = m.bones.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = m.parent[i]!
      const pv = m.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : m.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(m.body, skin.body)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const extra: THREE.Object3D[] = []
    if (m.ribbons) {
      const rb = new THREE.SkinnedMesh(m.ribbons, skin.ribbons)
      rb.bind(skeleton, body.bindMatrix)
      rb.frustumCulled = false
      extra.push(rb)
    }
    for (const mat of skin.shells) {
      const sm = new THREE.SkinnedMesh(m.body, mat)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      extra.push(sm)
    }
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = m.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: m.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the beak in the mouth's pocket, on the crown (it stays put as the lips swing apart round it)
    const beak = beakMesh()
    beak.group.position.set(m.mouth[0], m.mouth[1] + 0.052, m.mouth[2])
    const beakSeat = new THREE.Group()
    beakSeat.add(beak.group)
    attach[ROOT_BONE]!.add(beakSeat)
    const crab = crabMesh()
    const cloud = inkCloud()
    const group = new THREE.Group()
    group.add(body, ...extra, ...flapMeshes, crab.mesh, cloud.mesh)
    const dispose = () => {
      skin.dispose()
      beak.dispose()
      crab.dispose()
      cloud.dispose()
      for (const f of flapMeshes) {
        f.geometry.dispose()
        ;(f.material as THREE.Material).dispose()
      }
    }
    const fronts = FRONT_ARMS.map((k) => {
      const arm = m.arms[k]!
      return { attach: attach[arm.bones[arm.bones.length - 1]!]!, tip: arm.tip }
    })
    return { group, bones, rootAttach: attach[ROOT_BONE]!, beak, crab, cloud, fronts, dispose }
  }, [m, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      m.body.dispose()
      m.ribbons?.dispose()
    },
    [m],
  )

  // the camera in the pulpo's rest space, for the eyes
  const camLocal = useMemo(() => {
    const mm = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.pulpo.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.pulpo.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(mm.invert())
  }, [cfg])
  const style = useMemo(() => eyeStyle(m.eyeScale, m.palette), [m])

  // An eye turned well away from the camera is behind the head's curve: hide it (checked every frame against the live
  // camera, so orbiting never leaves one missing).
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const w = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Matrix4() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    m.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      rig.rootAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.rootAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  /** the crab: drifting in from the front to the front pair's tips, held there as they curl in under the crown, then
   * up into the mouth (all in the rig group's space, from the bones' live matrices) */
  const placeCrab = (clip: string, u: number, show: boolean) => {
    const cr = rig.crab.mesh
    const T = EAT_TIMES
    cr.visible = show && clip === 'eat' && u < T.mouth[1]
    if (!cr.visible) return
    const local = (o: THREE.Object3D, p: V3, out: THREE.Vector3) => rig.group.worldToLocal(o.localToWorld(out.set(...p)))
    const tA = local(rig.fronts[0]!.attach, rig.fronts[0]!.tip, w.a)
    const tB = local(rig.fronts[1]!.attach, rig.fronts[1]!.tip, w.b)
    const tips = tA.add(tB).multiplyScalar(0.5)
    const mouth = local(rig.rootAttach, m.mouth, w.c)
    let scale = 1
    if (u < T.drift[1]) {
      const k = smooth01(u / T.drift[1])
      w.p.set(tips.x + 0.9 * (1 - k), tips.y + 0.15 * (1 - k) + 0.03 * Math.sin(u * 3), tips.z + 0.25 * (1 - k))
    } else if (u < T.mouth[0]) {
      w.p.copy(tips)
    } else {
      const k = smooth01((u - T.mouth[0]) / (T.mouth[1] - T.mouth[0]))
      w.p.copy(tips).lerp(w.to.copy(mouth).add(w.n.set(0, 0.03, 0)), k)
      scale = 1 - 0.6 * k
    }
    cr.position.copy(w.p)
    cr.rotation.set(0.3 * Math.sin(u * 1.7), -0.4 + 0.3 * Math.sin(u * 2), 0.2 * Math.sin(u * 1.3))
    cr.scale.setScalar(scale)
  }

  /** the ink cloud: let out at the siphon's rest opening, swelling and fading */
  const placeCloud = (clip: string, u: number, show: boolean) => {
    const c = rig.cloud
    const T = INK_TIMES
    c.mesh.visible = show && clip === 'tinta' && u >= T.burst && u < T.gone
    if (!c.mesh.visible) return
    const grow = smooth01((u - T.burst) / (T.full - T.burst))
    c.mat.opacity = 0.92 * (1 - smooth01((u - T.full - 0.4) / (T.gone - T.full - 0.4)))
    const [sx, sy, sz] = m.siphon.p
    c.seeds.forEach((sd, i) => {
      w.p.set(sx, sy, sz).addScaledVector(sd.dir, sd.far * (0.25 + 0.75 * grow)).add(w.to.set(0.12 * grow, 0.12 * (u - T.burst) * 0.4, 0))
      const r = sd.size * (0.35 + 0.65 * Math.sqrt(grow))
      w.d.compose(w.p, w.q.identity(), w.n.set(r, r * 0.85, r))
      c.mesh.setMatrixAt(i, w.d)
    })
    c.mesh.instanceMatrix.needsUpdate = true
  }

  const shadow = useRef<THREE.Mesh>(null)
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { arms: v.arms ?? 1, mantle: v.mantle ?? 1, drift: v.drift ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'swim'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? FROZEN : CLIPS[clip](time, freeze ? undefined : amount)
    applyPose(rig.bones, pose, m)
    rig.beak.open(pose.beak)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(still ? 0 : blinkAt(time))
    const rate = freeze ? 1 : amount.rate
    placeCrab(clip, (time * rate) % EAT_TIMES.period, !still)
    placeCloud(clip, (time * rate) % INK_TIMES.period, !still)
    if (shadow.current && shadowMat.current) {
      const k = 1 + pose.bob * 0.5
      shadow.current.scale.set(k, 1, k)
      shadow.current.position.x = pose.fwd
      shadowMat.current.opacity = 0.2 / (1 + pose.bob * 2)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.pulpo.pos} rotation-y={cfg.pulpo.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would otherwise strand the eyes */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          m.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={style} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.rootAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[m.reach * 1.9, m.reach * 1.9]} />
        <meshBasicMaterial ref={shadowMat} map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function PulpoStage({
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
  view: PulpoView
  variant: PulpoVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: PulpoVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: PulpoMesh
  knobs?: string
  /** the animation to start with (swim | idle | eat | tinta) */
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
  const bg = cfg.bg ?? backgroundOf(paletteOf(variant))
  const variants = useMemo<AnimVariants>(() => ({ options: VARIANTS, value: variant, onChange: (k) => onVariant(k as PulpoVariant) }), [variant, onVariant])
  const { controls: anim, panel } = useAnimControls(PULPO_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <PulpoBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
