// PROTOTYPE — the park's ground map: one RGBA texel a metre over the park and a margin (ParkData.map), saying how much of
// each place is paving (R), dry grass (G), tree canopy (B) and water (A), and a walkable grid beside it (the main body,
// less buildings, water and avenues). The ground's shader reads the texture (groundMaterial.ts); the ground's height
// (height.ts), the grass and the gardener read `sample` and `walkable`. Built in the browser by `buildGroundMap` (below).
import * as THREE from 'three'
import type { ParkData } from './data/types'
import type { Rect, Ring } from './geo'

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

/**
 * The ground map from the park's data, drawn with a 2D canvas a layer at a time (paths as strokes of their width,
 * plazas, parking and water as fills, the cover's classes scaled up smooth) and packed into one RGBA array, so edges are
 * soft and the shader can fray them. One canvas is reused, so memory peaks at one layer.
 */
export function buildGroundMap(park: ParkData, cover: HTMLImageElement): GroundMap {
  const cell = 1
  const r = park.map
  const w = Math.round((r.x1 - r.x0) / cell)
  const h = Math.round((r.z1 - r.z0) / cell)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  const ring = (pts: Ring) => {
    g.moveTo(pts[0]![0], pts[0]![1])
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1])
    g.closePath()
  }
  /** draw one layer white on black in world metres; its red channel */
  const layer = (draw: () => void) => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    g.setTransform(1 / cell, 0, 0, 1 / cell, -r.x0 / cell, -r.z0 / cell)
    g.fillStyle = g.strokeStyle = '#fff'
    g.lineCap = g.lineJoin = 'round'
    draw()
    const d = g.getImageData(0, 0, w, h).data
    const out = new Uint8Array(w * h)
    for (let k = 0; k < out.length; k++) out[k] = d[k * 4]!
    return out
  }
  const paving = layer(() => {
    for (const p of park.paths) {
      g.lineWidth = p.width
      g.beginPath()
      g.moveTo(p.line[0]![0], p.line[0]![1])
      for (const q of p.line.slice(1)) g.lineTo(q[0], q[1])
      g.stroke()
    }
    // avenues (park.roads) are strips of paving too, so the lawn pattern and grass tufts don't show under them
    for (const road of park.roads) {
      g.lineWidth = road.width
      g.beginPath()
      g.moveTo(road.line[0]![0], road.line[0]![1])
      for (const q of road.line.slice(1)) g.lineTo(q[0], q[1])
      g.stroke()
    }
    g.beginPath()
    for (const a of park.areas) ring(a.ring)
    g.fill()
  })
  const waterRings = () => {
    g.beginPath()
    for (const wt of park.water) {
      ring(wt.ring)
      for (const hole of wt.holes) ring(hole)
    }
    g.fill('evenodd')
  }
  const water = layer(waterRings)
  // the cover's classes, each as a mask scaled up from its 2 m cells with smoothing
  const small = document.createElement('canvas')
  small.width = cover.width
  small.height = cover.height
  const sg = small.getContext('2d', { willReadFrequently: true })!
  sg.drawImage(cover, 0, 0)
  const classes = sg.getImageData(0, 0, cover.width, cover.height).data
  const coverMask = (code: number) =>
    layer(() => {
      const img = sg.createImageData(cover.width, cover.height)
      for (let k = 0; k < img.data.length; k += 4) {
        const on = Math.round(classes[k]! / 60) === code ? 255 : 0
        img.data[k] = img.data[k + 1] = img.data[k + 2] = on
        img.data[k + 3] = 255
      }
      sg.putImageData(img, 0, 0)
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.imageSmoothingEnabled = true
      g.drawImage(small, 0, 0, w, h)
    })
  const dry = coverMask(1)
  const canopy = coverMask(2)
  const walk = layer(() => {
    g.beginPath()
    ring(park.walk)
    g.fill()
    g.fillStyle = g.strokeStyle = '#000'
    g.beginPath()
    for (const b of park.buildings) if (!b.city) ring(b.ring)
    g.fill()
    waterRings()
    for (const road of park.roads) {
      g.lineWidth = road.width
      g.beginPath()
      g.moveTo(road.line[0]![0], road.line[0]![1])
      for (const q of road.line.slice(1)) g.lineTo(q[0], q[1])
      g.stroke()
    }
  })
  const rgba = new Uint8Array(w * h * 4)
  for (let k = 0; k < w * h; k++) {
    rgba[k * 4] = paving[k]!
    rgba[k * 4 + 1] = dry[k]!
    rgba[k * 4 + 2] = canopy[k]!
    rgba[k * 4 + 3] = water[k]!
  }
  canvas.width = canvas.height = 0
  return new GroundMap(r, cell, w, h, rgba, walk)
}
