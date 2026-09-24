// PROTOTYPE — shared by the piñata studies: the big layered cartoon eye (rim, white, iris, pupil, glint).
import { useMemo } from 'react'
import * as THREE from 'three'
import type { V3 } from './sdf'

export interface EyeSpec {
  p: V3
  /** outward surface normal */
  n: V3
  /** head up, for orienting the glint */
  up: V3
  /** head forward, for aiming the iris */
  fwd: V3
}

export interface EyeStyle {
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
  /** override the rim's [outer, inner] colours (defaults per rim kind) */
  rimColors?: [string, string]
  /** iris colour (default warm brown) */
  irisColor?: string
  /** outer rim tube radius (default: 0.014 'pink', 0.013 'maroon') and ring radius */
  rimTube?: number
  rimRadius?: number
  /** the 'pink' rim's inner ring tube radius (default 0.008; 0 = no inner ring, a single slim rim) */
  innerTube?: number
  /** how far the iris may slide toward the gaze (1 = default) */
  slide?: number
  /** bias the gaze toward the head's forward (pupils turn in toward the beak/snout from the front) */
  converge?: number
  /** an upper lid in this colour, covering `cover` of the iris's height */
  lid?: { color: string; cover: number }
}

export const EYEBALL = 0.058

/** `cam` is the camera position in the same space as the eye spec. */
export function Eye({ e, cam, style }: { e: EyeSpec; cam: THREE.Vector3; style: EyeStyle }) {
  const { quaternion, iris } = useMemo(() => {
    const z = new THREE.Vector3(...e.n)
    const up = new THREE.Vector3(...e.up)
    const x = new THREE.Vector3().crossVectors(up, z).normalize()
    const y = new THREE.Vector3().crossVectors(z, x)
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    const target = style.gaze === 'camera' ? cam.clone().sub(new THREE.Vector3(...e.p)).normalize() : new THREE.Vector3(...e.fwd)
    if (style.converge) target.addScaledVector(new THREE.Vector3(...e.fwd), style.converge).normalize()
    // iris slides across the eyeball toward where it's looking
    const slide = EYEBALL * (1 - style.iris) * 0.9 * (style.slide ?? 1)
    const iris: [number, number] = [target.dot(x) * slide, target.dot(y) * slide]
    return { quaternion, iris }
  }, [e, cam, style])
  const ir = EYEBALL * style.iris
  return (
    <group position={e.p} quaternion={quaternion} scale={style.scale}>
      {style.rim === 'pink' ? (
        <>
          <mesh position-z={0.014}>
            <torusGeometry args={[style.rimRadius ?? 0.07, style.rimTube ?? 0.014, 12, 40]} />
            <meshStandardMaterial color={style.rimColors?.[0] ?? '#b3262f'} roughness={0.8} />
          </mesh>
          {(style.innerTube ?? 0.008) > 0 && (
            <mesh position-z={0.02}>
              <torusGeometry args={[0.057, style.innerTube ?? 0.008, 10, 40]} />
              <meshStandardMaterial color={style.rimColors?.[1] ?? '#f3a6b0'} roughness={0.8} />
            </mesh>
          )}
        </>
      ) : (
        <>
          <mesh position-z={0.016} scale={[1, 1, 1.3]}>
            <torusGeometry args={[style.rimRadius ?? 0.068, style.rimTube ?? 0.013, 12, 40]} />
            <meshStandardMaterial color={style.rimColors?.[0] ?? '#6e1420'} roughness={0.75} />
          </mesh>
          <mesh position-z={0.024}>
            <torusGeometry args={[0.0585, 0.0035, 8, 40]} />
            <meshStandardMaterial color={style.rimColors?.[1] ?? '#f2d2cf'} roughness={0.8} />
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
          <meshStandardMaterial color={style.irisColor ?? '#5b2410'} roughness={0.45} />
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
      {style.lid && <Lid ir={ir} irisY={iris[1]} lid={style.lid} />}
    </group>
  )
}

/** A cap over the top of the eyeball, its lower edge across the top of the iris. */
function Lid({ ir, irisY, lid }: { ir: number; irisY: number; lid: { color: string; cover: number } }) {
  const r = EYEBALL * 1.04
  const edge = Math.min(r * 0.95, irisY + ir * (1 - 2 * lid.cover))
  const theta = Math.acos(edge / r)
  return (
    <mesh scale={[1, 1, 0.9]}>
      <sphereGeometry args={[r, 32, 10, 0, Math.PI * 2, 0, theta]} />
      <meshStandardMaterial color={lid.color} roughness={0.9} />
    </mesh>
  )
}
