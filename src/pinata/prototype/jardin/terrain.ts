// PROTOTYPE — the garden's ground as a heightfield you sculpt like clay: a round brush with a soft falloff raises,
// digs, flattens or smooths it, a little every frame the button is held. A quarter-metre grid over the 20 m plot and a
// metre round it (the land beyond is skirt.ts), smooth-shaded so mounds and pond banks read as soft paper-mâché rather
// than steps. Each vertex also carries how far it's been dug below where it began (`dug`), so dug ground can show soil,
// and what its walls are faced with (`wall`: 0 soil, the default, 1 cantera), painted with the Tierra / Cantera brushes.
import * as THREE from 'three'

export const SPAN = 22
export const PLOT = 20
export const RES = 0.25
export const WATER = -0.3
const N = SPAN / RES // cells a side
const V = N + 1 // vertices a side
const HALF = SPAN / 2

export type Brush = 'raise' | 'dig' | 'flatten' | 'smooth' | 'cantera' | 'tierra'

const hash = (x: number, z: number) => {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
/** smooth value noise, for the lawn's gentle roll and the painted ground's blotches */
export function noise(x: number, z: number) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  return (hash(ix, iz) * (1 - ux) + hash(ix + 1, iz) * ux) * (1 - uz) + (hash(ix, iz + 1) * (1 - ux) + hash(ix + 1, iz + 1) * ux) * uz
}

/**
 * The park's ground outside the plot (0 inside it): low hills just past its edge, rising to broad rises far off, so the
 * plot sits in a landscape. Shared by the shaped ground and the land around it (see skirt.ts), which meet on it
 * exactly. Never below 0, so no hollow outside the plot dips under the water line.
 */
export function hills(x: number, z: number) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - PLOT / 2
  const k = THREE.MathUtils.smoothstep(d, 0, 2.5)
  const r = Math.hypot(x, z)
  const near = noise(x * 0.18, z * 0.18) * 1.3 + noise(x * 0.5 + 9, z * 0.5) * 0.25
  const far = THREE.MathUtils.smoothstep(r, 22, 140) * (noise(x * 0.022 + 5, z * 0.022) * 14 + noise(x * 0.07 + 3, z * 0.07) * 3)
  return k * (near + far)
}

/** the hills' normal at a point (central differences) */
export function hillNormal(x: number, z: number, e = 0.25) {
  return new THREE.Vector3(hills(x - e, z) - hills(x + e, z), 2 * e, hills(x, z - e) - hills(x, z + e)).normalize()
}

/** is a world point inside the plot you may shape and build on */
export const inPlot = (x: number, z: number) => Math.abs(x) < PLOT / 2 && Math.abs(z) < PLOT / 2

export class Heightfield {
  h = new Float32Array(V * V)
  /** the heights it began with (dug = how far below these it's gone) */
  h0 = new Float32Array(V * V)
  geometry = new THREE.BufferGeometry()
  /** bumped on every change, so decorations know to follow */
  version = 0
  /** what each vertex's walls are faced with: 0 soil (tierra), 1 stone (cantera) */
  wall = new Float32Array(V * V)

  constructor() {
    // inside the plot it starts flat, easing into the park's hills over a couple of metres beyond its edge
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) {
        const x = i * RES - HALF
        const z = j * RES - HALF
        this.h[j * V + i] = hills(x, z)
      }
    const pos = new Float32Array(V * V * 3)
    const idx: number[] = []
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) {
        const v = j * V + i
        pos[v * 3] = i * RES - HALF
        pos[v * 3 + 2] = j * RES - HALF
        if (i < N && j < N) idx.push(v, v + V, v + 1, v + 1, v + V, v + V + 1)
      }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    this.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * V * 3).fill(1), 3))
    this.geometry.setAttribute('dug', new THREE.BufferAttribute(new Float32Array(V * V), 1))
    this.geometry.setAttribute('wall', new THREE.BufferAttribute(this.wall, 1))
    this.geometry.setIndex(idx)
    this.h0.set(this.h)
    this.sync()
  }

  /** the ground's height at a world point (bilinear) */
  at(x: number, z: number) {
    const fi = THREE.MathUtils.clamp((x + HALF) / RES, 0, N - 1e-4)
    const fj = THREE.MathUtils.clamp((z + HALF) / RES, 0, N - 1e-4)
    const i = Math.floor(fi)
    const j = Math.floor(fj)
    const u = fi - i
    const w = fj - j
    const a = this.h[j * V + i]!
    const b = this.h[j * V + i + 1]!
    const c = this.h[(j + 1) * V + i]!
    const d = this.h[(j + 1) * V + i + 1]!
    return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w
  }

  /** one frame of the brush at (x, z): radius r, `dt` seconds of it */
  sculpt(kind: Brush, x: number, z: number, r: number, dt: number) {
    if (kind === 'cantera' || kind === 'tierra') (this.geometry.attributes.wall as THREE.BufferAttribute).needsUpdate = true
    const i0 = Math.max(0, Math.floor((x - r + HALF) / RES))
    const i1 = Math.min(N, Math.ceil((x + r + HALF) / RES))
    const j0 = Math.max(0, Math.floor((z - r + HALF) / RES))
    const j1 = Math.min(N, Math.ceil((z + r + HALF) / RES))
    const old = kind === 'smooth' ? this.h.slice() : this.h
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const wx = i * RES - HALF
        const wz = j * RES - HALF
        if (!inPlot(wx, wz)) continue
        const d = Math.hypot(wx - x, wz - z)
        if (d >= r) continue
        // a soft dome: full strength in the middle, nothing at the rim
        const f = 1 - THREE.MathUtils.smoothstep(d, 0, r)
        const v = j * V + i
        // the surface brushes paint what the walls are faced with, and leave the shape alone
        if (kind === 'cantera' || kind === 'tierra') {
          const to = kind === 'cantera' ? 1 : 0
          this.wall[v] = this.wall[v]! + (to - this.wall[v]!) * Math.min(1, 6 * f * dt)
          continue
        }
        const cur = this.h[v]!
        let next = cur
        if (kind === 'raise') next = cur + 1.1 * f * dt
        else if (kind === 'dig') next = cur - 1.1 * f * dt
        else if (kind === 'flatten') next = cur + (0 - cur) * Math.min(1, 4 * f * dt)
        else {
          const avg = (old[v - 1]! + old[v + 1]! + old[v - V]! + old[v + V]!) / 4
          next = cur + (avg - cur) * Math.min(1, 8 * f * dt)
        }
        this.h[v] = THREE.MathUtils.clamp(next, -1.2, 2.2)
      }
    this.sync()
  }

  /** push the heights into the mesh */
  sync() {
    const pos = this.geometry.attributes.position as THREE.BufferAttribute
    for (let v = 0; v < V * V; v++) pos.setY(v, this.h[v]!)
    pos.needsUpdate = true
    const dug = this.geometry.attributes.dug as THREE.BufferAttribute
    for (let v = 0; v < V * V; v++) dug.setX(v, Math.max(0, this.h0[v]! - this.h[v]!))
    dug.needsUpdate = true
    this.geometry.computeVertexNormals()
    // the outer ring's normals from the hills themselves, as the land beyond works out its own, so the seam doesn't show
    const nor = this.geometry.attributes.normal as THREE.BufferAttribute
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) {
        if (i !== 0 && j !== 0 && i !== N && j !== N) continue
        const n = hillNormal(i * RES - HALF, j * RES - HALF)
        nor.setXYZ(j * V + i, n.x, n.y, n.z)
      }
    nor.needsUpdate = true
    this.geometry.computeBoundingSphere()
    this.geometry.computeBoundingBox()
    this.version++
  }

  /** how far below its starting height the ground at a world point has been dug */
  dugAt(x: number, z: number) {
    const i = Math.round(THREE.MathUtils.clamp((x + HALF) / RES, 0, N))
    const j = Math.round(THREE.MathUtils.clamp((z + HALF) / RES, 0, N))
    return Math.max(0, this.h0[j * V + i]! - this.h[j * V + i]!)
  }

  /** colour every vertex from its position and normal (for grounds that paint the mesh) */
  paint(color: (x: number, y: number, z: number, up: number, out: THREE.Color) => void) {
    const pos = this.geometry.attributes.position as THREE.BufferAttribute
    const nor = this.geometry.attributes.normal as THREE.BufferAttribute
    const col = this.geometry.attributes.color as THREE.BufferAttribute
    const c = new THREE.Color()
    for (let v = 0; v < V * V; v++) {
      color(pos.getX(v), pos.getY(v), pos.getZ(v), nor.getY(v), c)
      col.setXYZ(v, c.r, c.g, c.b)
    }
    col.needsUpdate = true
  }

  /** square metres of the plot under water */
  pondArea() {
    let n = 0
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) if (inPlot(i * RES - HALF, j * RES - HALF) && this.h[j * V + i]! < WATER - 0.02) n++
    return n * RES * RES
  }
}
