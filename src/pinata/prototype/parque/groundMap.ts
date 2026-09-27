// PROTOTYPE — the park's ground map: one RGBA texel a metre over the park and a margin (ParkData.map), saying how much of
// each place is paving (R), dry grass (G), tree canopy (B) and water (A), and a walkable grid beside it (the main body,
// less buildings, water and avenues). The ground's shader reads the texture (groundMaterial.ts); the ground's height
// (height.ts), the grass and the gardener read `sample` and `walkable`. Built in the browser by `buildGroundMap` (below).
import * as THREE from 'three'
import type { Rect } from './geo'

export class GroundMap {
  private tex: THREE.DataTexture | null = null
  constructor(
    readonly rect: Rect,
    readonly cell: number,
    readonly w: number,
    readonly h: number,
    readonly rgba: Uint8Array,
    readonly walk: Uint8Array,
  ) {}

  contains(x: number, z: number) {
    return x >= this.rect.x0 && z >= this.rect.z0 && x < this.rect.x0 + this.w * this.cell && z < this.rect.z0 + this.h * this.cell
  }

  /** a channel at a world point, 0–1, bilinear between cell centres; 0 outside the map */
  sample(ch: 0 | 1 | 2 | 3, x: number, z: number) {
    if (!this.contains(x, z)) return 0
    const fx = Math.min(this.w - 1, Math.max(0, (x - this.rect.x0) / this.cell - 0.5))
    const fz = Math.min(this.h - 1, Math.max(0, (z - this.rect.z0) / this.cell - 0.5))
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const i1 = Math.min(i + 1, this.w - 1)
    const j1 = Math.min(j + 1, this.h - 1)
    const at = (a: number, b: number) => this.rgba[(b * this.w + a) * 4 + ch]! / 255
    return (at(i, j) * (1 - u) + at(i1, j) * u) * (1 - v) + (at(i, j1) * (1 - u) + at(i1, j1) * u) * v
  }

  walkable(x: number, z: number) {
    if (!this.contains(x, z)) return false
    const i = Math.floor((x - this.rect.x0) / this.cell)
    const j = Math.floor((z - this.rect.z0) / this.cell)
    return this.walk[j * this.w + i]! > 127
  }

  /** the map as a texture for the ground's shader (linear, mipmapped: far ground stays calm) */
  get texture() {
    if (!this.tex) {
      const t = new THREE.DataTexture(this.rgba, this.w, this.h, THREE.RGBAFormat)
      t.magFilter = THREE.LinearFilter
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.generateMipmaps = true
      t.needsUpdate = true
      this.tex = t
    }
    return this.tex
  }
}
