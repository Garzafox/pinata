// PROTOTYPE — the park's simple shapes, built from its data: vertical paper strips along a line (fences), flat strips
// (avenues), and prisms raised from footprints (the placeholder buildings). Pure geometry, no React.
import * as THREE from 'three'
import type { Ring, XZ } from './geo'
import type { Height } from './height'

/** a vertical paper strip along a line, from a little under the ground to `top` above it */
export function ribbon(line: XZ[], closed: boolean, height: Height, top: number) {
  const pts = closed ? [...line, line[0]!] : line
  const pos: number[] = []
  const idx: number[] = []
  pts.forEach(([x, z], k) => {
    const y = height(x, z)
    pos.push(x, y - 0.3, z, x, y + top, z)
    if (k > 0) {
      const a = (k - 1) * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** a flat strip `width` wide along a line, just over the ground */
export function strip(line: XZ[], width: number, height: Height) {
  const pos: number[] = []
  const idx: number[] = []
  line.forEach(([x, z], k) => {
    const a = line[Math.max(0, k - 1)]!
    const b = line[Math.min(line.length - 1, k + 1)]!
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const l = Math.hypot(dx, dz) || 1
    const nx = (-dz / l) * (width / 2)
    const nz = (dx / l) * (width / 2)
    pos.push(x + nx, height(x + nx, z + nz) + 0.06, z + nz, x - nx, height(x - nx, z - nz) + 0.06, z - nz)
    if (k > 0) {
      const v = (k - 1) * 2
      idx.push(v, v + 2, v + 1, v + 2, v + 3, v + 1)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(idx)
  return g
}

/** a footprint raised from y by h (the shape is drawn in x, −z, extruded up +z, then stood up) */
export function prism(ring: Ring, h: number, y: number) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  g.translate(0, y, 0)
  g.clearGroups()
  g.deleteAttribute('uv')
  return g
}
