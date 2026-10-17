// PROTOTYPE — which of a landmark's near meshes cast shadows (Landmark.tsx), real and painted (../parque/sunShade.ts):
// every one did, 141 meshes over the 17 landmarks of which 38 are 2-triangle printed quads (signs, logos, lettering) and
// 29 are ground sheets (plaza paving, paths, ramps, lawn banks laid a few cm to 0.3 m over the ground), each a draw call
// in the shadow map near the gardener and in the sun-shade pass for a shadow that is hardly seen: a print stands 4–6 cm
// off a wall whose own shadow covers it, and a sheet this low casts at most a short strip off its edges at a low sun (the
// issue's "flat sheets ≤ 0.3 m" accepts that; the painted map's 0.3 m depth bias had dropped it there already).
import { DoubleSide } from 'three'
import type * as THREE from 'three'
import type { BuildingBuilt } from './types'

/** a sheet this thin (m), lying within this of the ground, casts none (the issue's "flat sheets ≤ 0.3 m") */
export const FLAT = 0.3

/** how much of the first triangle's normal points up or down (0 a wall, 1 a floor or a roof) */
function horizontal(g: THREE.BufferGeometry) {
  const p = g.attributes.position!
  const at = (k: number) => (g.index ? g.index.getX(k) : k)
  const [a, b, c] = [at(0), at(1), at(2)]
  const ux = p.getX(b) - p.getX(a)
  const uy = p.getY(b) - p.getY(a)
  const uz = p.getZ(b) - p.getZ(a)
  const vx = p.getX(c) - p.getX(a)
  const vy = p.getY(c) - p.getY(a)
  const vz = p.getZ(c) - p.getZ(a)
  const nx = uy * vz - uz * vy
  const ny = uz * vx - ux * vz
  const nz = ux * vy - uy * vx
  return Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1)
}

/**
 * Whether a near mesh casts a shadow: what its builder said (`shadow`), else no for a 2-triangle quad that stands (a
 * sign's print: never a floor or a canopy, which is a quad too, nor a double-sided one, a banner hung off its wall on
 * brackets) and for a sheet whose whole height is FLAT and that lies within FLAT of the ground (y = 0 is the ground in
 * a building's frame). A deck or a terrace raised above that, however thin, keeps casting (Cintermex's at 0.49 m), and
 * so does a mesh that spins.
 */
export function castsShadow(m: BuildingBuilt['meshes'][number]) {
  if (m.shadow !== undefined) return m.shadow
  if (m.spin) return true
  const g = m.geometry
  const triangles = (g.index ? g.index.count : g.attributes.position!.count) / 3
  if (triangles <= 2) return horizontal(g) > 0.5 || (!Array.isArray(m.material) && m.material.side === DoubleSide)
  g.boundingBox ?? g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  // (a millimetre over: the sheets' positions are Float32, and the ground layers are built to exactly 0.3)
  return !(max.y - min.y <= FLAT + 1e-3 && max.y <= FLAT + 1e-3)
}
