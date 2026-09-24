// PROTOTYPE — Pretztail on a plain stage, framed like each reference image (?view=side|threequarter|fringe).
// ?paper=tiles (default: the tile mosaic) | strips (strip texture + shells, ../paper/stripPaper.ts); ?flaps=1|0 turns
// the old fringe strips / silhouette flaps on or off (default: on with tiles, off with strips).
import { useEffect, useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, flapMesh, outlineFlaps } from '../paper/flaps'
import { RELIEF, tileMaterial, type Paper, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, type StripOptions, stripPaper, withKnobs } from '../paper/stripPaper'
import { useBaked } from '../paper/bake'
import { bakers } from '../paper/bakers'
import { type Fox as FoxData, type Nose, PALETTE, REGIONS, type StripSettings, TILE_H, TILE_W, type View, VOX, regionAt } from './fox'
import s from './Pretztail.module.css'

export interface FoxViewConfig {
  bg: string
  /** camera position and look-at target, fox space */
  cam: [number, number, number]
  target: [number, number, number]
  fov: number
  look: TileLook
  /** the look with ?paper=strips */
  stripLook: StripLook
  strips: StripSettings | null
  eye: EyeStyle
}

/** the fox's paper: its palette, tile size and region grid */
const FOX_PAPER: Paper = { colors: REGIONS.map((r) => PALETTE[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX }

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/** the strip paper (?paper=strips): a strip is ~1/15 of the head's width */
export const FOX_STRIPS: StripLook = {
  stripTile: 0.26,
  normalStrength: 0.7,
  aoStrength: 1,
  value: 0.15,
  roughness: 1,
  sharpness: 4,
  // no shells by default: face-on they read as a second, floating layer; ?knobs=shells:3 brings them back
  shells: 0,
  shellStep: 0.006,
  shellSag: 0.008,
  silhouette: 0.35,
  shellFace: [0.3, 0.6],
  shellCut: [0.45, 0.8],
  shellRise: 0.1,
  shellDrop: 0.2,
  alpha: 'cutout',
  flaps: false,
}

export const FOX_VIEWS: Record<View, FoxViewConfig> = {
  side: {
    bg: '#ffffff',
    cam: [-0.4, 0.95, 5.0],
    target: [-0.4, 0.62, 0],
    fov: 30,
    look: PAPER,
    stripLook: FOX_STRIPS,
    strips: null,
    eye: { scale: 1.35, mound: true, iris: 0.66, rim: 'pink', gaze: 'forward' },
  },
  threequarter: {
    bg: '#ffffff',
    cam: [3.4, 2.0, -3.0],
    target: [-0.35, 1.0, 0],
    fov: 30,
    look: PAPER,
    stripLook: FOX_STRIPS,
    strips: null,
    eye: { scale: 1, mound: false, iris: 0.68, rim: 'maroon', gaze: 'camera' },
  },
  fringe: {
    bg: '#8ec9f0',
    // ~10° off pure profile
    cam: [0.88, 0.94, 5.05],
    target: [0.0, 1.0, 0],
    fov: 30,
    look: PAPER,
    stripLook: FOX_STRIPS,
    strips: { density: 1050, lift: 0.62, width: 0.05, length: 0.04 },
    eye: { scale: 1.75, mound: true, iris: 0.62, rim: 'pink', gaze: 'forward' },
  },
}

/** The dark nose piece on the cut-off snout tip, nostrils and all (vertex-coloured, see fox.ts). */
function NoseCap({ nose }: { nose: Nose }) {
  return (
    <mesh geometry={nose.geometry}>
      <meshStandardMaterial vertexColors roughness={0.85} />
    </mesh>
  )
}

/** Where the strip shells stay off: the eyes, the nose and along the mouth. */
function foxKeepOff(fox: FoxData, cfg: FoxViewConfig): NonNullable<StripOptions['keepOff']> {
  const mouth = fox.mouth.line.map((p) => ({ p, r: 0.055 }))
  return [...fox.eyes.map((e) => ({ p: e.p, r: 0.085 * cfg.eye.scale })), { p: fox.nose.p, r: 0.06 }, ...mouth]
}

/**
 * The fox model alone (no canvas), so other stages can pose it next to their own models. `outline` adds
 * silhouette-only paper flaps (../paper/flaps.ts outline mode), to match another model's paper next to it.
 * `paper` picks the paper look; `flaps` overrides whether the old flaps / fringe strips show.
 */
export function Fox({
  view,
  cfg,
  outline,
  paper = 'tiles',
  flaps,
}: {
  view: View
  cfg: FoxViewConfig
  outline?: OutlineFlapSettings
  paper?: PaperMode
  flaps?: boolean
}) {
  // built once on the dev server and downloaded (see ../paper/bake.ts)
  const fox = useBaked('fox', bakers.fox, view, cfg.strips, cfg.eye.scale, cfg.eye.mound)
  const showFlaps = flaps ?? (paper !== 'strips' || cfg.stripLook.flaps)
  return fox ? <FoxModel view={view} cfg={cfg} outline={showFlaps ? outline : undefined} fox={fox} paper={paper} showStrips={showFlaps} /> : null
}

function FoxModel({
  cfg,
  outline,
  fox,
  paper,
  showStrips,
}: {
  view: View
  cfg: FoxViewConfig
  outline?: OutlineFlapSettings
  fox: FoxData
  paper: PaperMode
  showStrips: boolean
}) {
  const skin = useMemo(() => {
    if (paper === 'strips') {
      const p = stripPaper(fox.tiles, cfg.stripLook, FOX_PAPER, { keepOff: foxKeepOff(fox, cfg) })
      return { material: p.base as THREE.Material, shells: p.shells, dispose: p.dispose }
    }
    // the mouth is inked per fragment over the tiles (smooth edge, plain colour inside the groove)
    const { material, texture } = tileMaterial(fox.tiles, cfg.look, FOX_PAPER, { ink: fox.mouth.ink, bias: true })
    return {
      material: material as THREE.Material,
      shells: [] as THREE.Material[],
      dispose: () => {
        material.dispose()
        texture.dispose()
      },
    }
  }, [fox, cfg, paper])
  useEffect(() => () => skin.dispose(), [skin])
  useEffect(
    () => () => {
      fox.body.dispose()
      fox.nose.geometry.dispose()
      fox.strips?.geometry.dispose()
    },
    [fox],
  )
  const fringe = useMemo(() => {
    if (!outline) return null
    const keepOff = [...fox.eyes.map((e) => ({ p: e.p, r: 0.1 * cfg.eye.scale })), { p: fox.nose.p, r: 0.08 }]
    const flaps = outlineFlaps(
      fox.body,
      outline,
      (p) => (keepOff.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r) ? null : PALETTE[regionAt(fox.tiles, p)]),
      () => [-0.55, -1, 0],
    )
    return flapMesh(flaps, outline.look)
  }, [fox, cfg, outline])
  useEffect(
    () => () => {
      fringe?.geometry.dispose()
      ;(fringe?.material as THREE.Material | undefined)?.dispose()
    },
    [fringe],
  )
  const cam = useMemo(() => new THREE.Vector3(...cfg.cam), [cfg])
  return (
    <group>
      <mesh geometry={fox.body} material={skin.material} />
      {skin.shells.map((m, i) => (
        <mesh key={`shell${i}`} geometry={fox.body} material={m} />
      ))}
      {fringe && <primitive object={fringe} />}
      {fox.eyes.map((e, i) => (
        <Eye key={i} e={e} cam={cam} style={cfg.eye} />
      ))}
      <NoseCap nose={fox.nose} />
      {showStrips && fox.strips && <primitive object={fox.strips} />}
    </group>
  )
}

/** A view's config with the paper mode's look and the URL's knob overrides applied (to both looks). */
export function withPaper(cfg: FoxViewConfig, paper: PaperMode, knobs: string | undefined): FoxViewConfig {
  const look = paper === 'relief' ? { ...cfg.look, ...RELIEF } : cfg.look
  return { ...cfg, look: withKnobs(look, knobs), stripLook: withKnobs(cfg.stripLook, knobs) }
}

/** `cam`: "x,y,z,tx,ty,tz", a camera position and target overriding the view's (for close-ups). */
export function PretztailStage({ view, paper, flaps, knobs, cam }: { view: View; paper: PaperMode; flaps?: boolean; knobs?: string; cam?: string }) {
  const cfg = useMemo(() => {
    const c = withPaper(FOX_VIEWS[view], paper, knobs)
    const v = cam?.split(',').map(Number)
    return v?.length === 6 && v.every(Number.isFinite) ? { ...c, cam: [v[0]!, v[1]!, v[2]!] as FoxViewConfig['cam'], target: [v[3]!, v[4]!, v[5]!] as FoxViewConfig['target'] } : c
  }, [view, paper, knobs, cam])
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* opaque: the paper shells' cut fragments keep alpha < 1, which would let the page show through */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <Fox view={view} cfg={cfg} paper={paper} flaps={flaps} />
        <OrbitControls target={cfg.target} enableDamping />
      </Canvas>
    </div>
  )
}
