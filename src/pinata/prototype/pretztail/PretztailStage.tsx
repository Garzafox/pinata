// PROTOTYPE — Pretztail on a plain stage, framed like each reference image (?view=side|threequarter|fringe).
import { useEffect, useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, flapMesh, outlineFlaps } from '../paper/flaps'
import { tileMaterial, type Paper, type TileLook } from '../paper/tileMaterial'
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
  strips: StripSettings | null
  eye: EyeStyle
}

/** the fox's paper: its palette, tile size and region grid */
const FOX_PAPER: Paper = { colors: REGIONS.map((r) => PALETTE[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX }

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

export const FOX_VIEWS: Record<View, FoxViewConfig> = {
  side: {
    bg: '#ffffff',
    cam: [-0.4, 0.95, 5.0],
    target: [-0.4, 0.62, 0],
    fov: 30,
    look: PAPER,
    strips: null,
    eye: { scale: 1.35, mound: true, iris: 0.66, rim: 'pink', gaze: 'forward' },
  },
  threequarter: {
    bg: '#ffffff',
    cam: [3.4, 2.0, -3.0],
    target: [-0.35, 1.0, 0],
    fov: 30,
    look: PAPER,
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
    strips: { density: 1050, lift: 0.62, width: 0.05, length: 0.04 },
    eye: { scale: 1.75, mound: true, iris: 0.62, rim: 'pink', gaze: 'forward' },
  },
}

/** Flat, angled cap on the cut-off snout tip. */
function NoseCap({ nose }: { nose: Nose }) {
  const quaternion = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...nose.n)), [nose])
  return (
    <mesh position={nose.p} quaternion={quaternion}>
      {/* thin disc, sitting almost flush on the cut */}
      <cylinderGeometry args={[nose.r, nose.r, 0.006, 32]} />
      <meshStandardMaterial color="#a8464f" roughness={0.95} />
    </mesh>
  )
}

/**
 * The fox model alone (no canvas), so other stages can pose it next to their own models. `outline` adds
 * silhouette-only paper flaps (../paper/flaps.ts outline mode), to match another model's paper next to it.
 */
export function Fox({ view, cfg, outline }: { view: View; cfg: FoxViewConfig; outline?: OutlineFlapSettings }) {
  // built once on the dev server and downloaded (see ../paper/bake.ts)
  const fox = useBaked('fox', bakers.fox, view, cfg.strips, cfg.eye.scale, cfg.eye.mound)
  return fox ? <FoxModel view={view} cfg={cfg} outline={outline} fox={fox} /> : null
}

function FoxModel({ view, cfg, outline, fox }: { view: View; cfg: FoxViewConfig; outline?: OutlineFlapSettings; fox: FoxData }) {
  const { material, texture } = useMemo(() => tileMaterial(fox.tiles, cfg.look, FOX_PAPER), [fox, cfg])
  useEffect(
    () => () => {
      fox.body.dispose()
      ;[...fox.mouth.lips, ...fox.mouth.inside].forEach((g) => g.dispose())
      fox.strips?.geometry.dispose()
      material.dispose()
      texture.dispose()
    },
    [fox, material, texture],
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
      <mesh geometry={fox.body} material={material} />
      {fringe && <primitive object={fringe} />}
      {fox.eyes.map((e, i) => (
        <Eye key={i} e={e} cam={cam} style={cfg.eye} />
      ))}
      <NoseCap nose={fox.nose} />
      {fox.mouth.inside.map((g, i) => (
        <mesh key={`in${i}`} geometry={g}>
          <meshStandardMaterial color={fox.mouth.open ? '#d8707c' : '#6e161b'} roughness={1} />
        </mesh>
      ))}
      {fox.mouth.lips.map((g, i) => (
        <mesh key={`lip${i}`} geometry={g}>
          <meshStandardMaterial color="#7d1b20" roughness={1} />
        </mesh>
      ))}
      {fox.strips && <primitive object={fox.strips} />}
    </group>
  )
}

export function PretztailStage({ view }: { view: View }) {
  const cfg = FOX_VIEWS[view]
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={view} flat dpr={[1, 2]} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <Fox view={view} cfg={cfg} />
        <OrbitControls target={cfg.target} enableDamping />
      </Canvas>
    </div>
  )
}
