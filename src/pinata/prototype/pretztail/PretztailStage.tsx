// PROTOTYPE — Pretztail on a plain stage, framed like each reference image (?view=side|threequarter|fringe).
import { useEffect, useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { buildFox, type EyeSpec, type Nose, type StripSettings, type View } from './fox'
import { tileMaterial, type TileLook } from './tileMaterial'
import s from './Pretztail.module.css'

interface EyeStyle {
  /** overall size (the socket grows with it) */
  scale: number
  /** seat the eye on a raised mound */
  mound: boolean
  /** iris radius as a fraction of the eyeball's */
  iris: number
  /** 'pink': dark-red ring + pink inner ring · 'maroon': raised maroon rim with a thin light inner edge */
  rim: 'pink' | 'maroon'
  /** where the eyes look */
  gaze: 'camera' | 'forward'
}

interface ViewConfig {
  bg: string
  /** camera position and look-at target, fox space */
  cam: [number, number, number]
  target: [number, number, number]
  fov: number
  look: TileLook
  strips: StripSettings | null
  eye: EyeStyle
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

const VIEWS: Record<View, ViewConfig> = {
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

const EYEBALL = 0.058

function Eye({ e, cam, style }: { e: EyeSpec; cam: THREE.Vector3; style: EyeStyle }) {
  const { quaternion, iris } = useMemo(() => {
    const z = new THREE.Vector3(...e.n)
    const up = new THREE.Vector3(...e.up)
    const x = new THREE.Vector3().crossVectors(up, z).normalize()
    const y = new THREE.Vector3().crossVectors(z, x)
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    const target = style.gaze === 'camera' ? cam.clone().sub(new THREE.Vector3(...e.p)).normalize() : new THREE.Vector3(...e.fwd)
    // iris slides across the eyeball toward where it's looking
    const slide = EYEBALL * (1 - style.iris) * 0.9
    const iris: [number, number] = [target.dot(x) * slide, target.dot(y) * slide]
    return { quaternion, iris }
  }, [e, cam, style])
  const ir = EYEBALL * style.iris
  return (
    <group position={e.p} quaternion={quaternion} scale={style.scale}>
      {style.rim === 'pink' ? (
        <>
          <mesh position-z={0.014}>
            <torusGeometry args={[0.07, 0.014, 12, 40]} />
            <meshStandardMaterial color="#b3262f" roughness={0.8} />
          </mesh>
          <mesh position-z={0.02}>
            <torusGeometry args={[0.057, 0.008, 10, 40]} />
            <meshStandardMaterial color="#f3a6b0" roughness={0.8} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position-z={0.016} scale={[1, 1, 1.3]}>
            <torusGeometry args={[0.068, 0.013, 12, 40]} />
            <meshStandardMaterial color="#6e1420" roughness={0.75} />
          </mesh>
          <mesh position-z={0.024}>
            <torusGeometry args={[0.0585, 0.0035, 8, 40]} />
            <meshStandardMaterial color="#f2d2cf" roughness={0.8} />
          </mesh>
        </>
      )}
      <mesh scale={[1, 1, 0.5]}>
        <sphereGeometry args={[EYEBALL, 32, 16]} />
        <meshStandardMaterial color="#ffffff" roughness={0.5} />
      </mesh>
      <group position={[iris[0], iris[1], 0.024]}>
        <mesh scale={[1, 1, 0.35]}>
          <sphereGeometry args={[ir, 32, 16]} />
          <meshStandardMaterial color="#5b2410" roughness={0.45} />
        </mesh>
        <mesh position-z={0.009} scale={[1, 1, 0.35]}>
          <sphereGeometry args={[ir * 0.5, 24, 12]} />
          <meshStandardMaterial color="#0c0605" roughness={0.4} />
        </mesh>
        <mesh position={[ir * 0.32, ir * 0.36, 0.017]}>
          <sphereGeometry args={[ir * 0.2, 12, 8]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      </group>
    </group>
  )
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

function Fox({ view, cfg }: { view: View; cfg: ViewConfig }) {
  const fox = useMemo(() => buildFox(view, cfg.strips, cfg.eye.scale, cfg.eye.mound), [view, cfg])
  const { material, texture } = useMemo(() => tileMaterial(fox.tiles, cfg.look), [fox, cfg])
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
  const cam = useMemo(() => new THREE.Vector3(...cfg.cam), [cfg])
  return (
    <group>
      <mesh geometry={fox.body} material={material} />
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
  const cfg = VIEWS[view]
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
