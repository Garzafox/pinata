// PROTOTYPE — piñata paper as textures. Each paper is a grayscale color map (multiplied by the part's color)
// plus a height map for relief. One texture tile covers TILE world units; UVs are scaled to world size, so
// rows of paper are the same physical size on every part.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const TILE = 0.12
export type PaperKind = 'flecos' | 'escamas' | 'crepe'

const S = 512
let seed = 1
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const gray = (v: number, a = 1) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${a})`

type Draw = (g: CanvasRenderingContext2D, height: boolean) => void

function make(draw: Draw) {
  const out = (height: boolean) => {
    seed = 42
    const c = document.createElement('canvas')
    c.width = c.height = S
    const g = c.getContext('2d')!
    draw(g, height)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    if (!height) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  return { map: out(false), bump: out(true) }
}

/** Fine fringe: rows of thin cut strands; each row's toothed edge hangs over a shadow on the row below. */
const flecos: Draw = (g, height) => {
  const rows = 2
  const R = S / rows
  for (let i = -1; i <= rows; i++) {
    const y0 = i * R
    // row body: shadowed where the row above overlaps, lighter toward its own edge
    const grad = g.createLinearGradient(0, y0, 0, y0 + R)
    grad.addColorStop(0, gray(height ? 0.05 : 0.8))
    grad.addColorStop(0.3, gray(height ? 0.45 : 0.93))
    grad.addColorStop(1, gray(height ? 0.9 : 1))
    g.fillStyle = grad
    g.fillRect(0, y0, S, R)
    // strands
    let x = 0
    while (x < S) {
      const w = 3 + rand() * 5
      const v = height ? 0.1 + rand() * 0.25 : 0.8 + rand() * 0.15
      g.fillStyle = gray(v, height ? 0.25 : 0.18)
      g.fillRect(x, y0 + R * 0.2, 1.2, R * 0.8)
      x += w
    }
    // toothed edge hanging over the next row, with its shadow
    const teeth = 28
    const tw = S / teeth
    for (let t = 0; t < teeth; t++) {
      const tx = t * tw
      const d = R * (0.2 + rand() * 0.12)
      g.fillStyle = gray(height ? 0 : 0.6, height ? 0.8 : 0.28)
      g.beginPath()
      g.moveTo(tx, y0 + R * 0.96)
      g.lineTo(tx + tw / 2, y0 + R + d + 4)
      g.lineTo(tx + tw, y0 + R * 0.96)
      g.fill()
      g.fillStyle = gray(height ? 0.95 : 0.96)
      g.beginPath()
      g.moveTo(tx, y0 + R * 0.94)
      g.lineTo(tx + tw / 2, y0 + R + d)
      g.lineTo(tx + tw, y0 + R * 0.94)
      g.fill()
    }
  }
}

/** Scalloped paper: overlapping rounded petals, each row offset half a petal, upper rows on top. */
const escamas: Draw = (g, height) => {
  const rows = 3
  const R = S / rows
  const per = 5
  const w = S / per
  g.fillStyle = gray(height ? 0 : 0.78)
  g.fillRect(0, 0, S, S)
  // draw from the bottom row up, so each row covers the top of the one below
  for (let i = rows; i >= -1; i--) {
    const y0 = i * R
    const off = i % 2 ? w / 2 : 0
    for (let k = -1; k <= per; k++) {
      const x0 = k * w + off
      const grad = g.createLinearGradient(0, y0, 0, y0 + R * 1.35)
      grad.addColorStop(0, gray(height ? 0.15 : 0.84))
      grad.addColorStop(0.7, gray(height ? 0.8 : 0.97))
      grad.addColorStop(1, gray(height ? 1 : 0.99))
      g.fillStyle = grad
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x0, y0 + R * 0.75)
      g.arc(x0 + w / 2, y0 + R * 0.75, w / 2, Math.PI, 0, true)
      g.lineTo(x0 + w, y0)
      g.closePath()
      g.fill()
      // the petal's cut edge
      g.strokeStyle = gray(height ? 0.3 : 0.76, 0.8)
      g.lineWidth = 2.5
      g.beginPath()
      g.arc(x0 + w / 2, y0 + R * 0.75, w / 2 - 1, Math.PI, 0, true)
      g.stroke()
      // crinkle lines inside the petal
      g.strokeStyle = gray(height ? 0.6 : 0.82, 0.35)
      g.lineWidth = 1
      for (let l = 1; l < 5; l++) {
        g.beginPath()
        g.moveTo(x0 + (w / 5) * l, y0 + R * 0.1)
        g.lineTo(x0 + (w / 5) * l + (rand() - 0.5) * 4, y0 + R * 0.95)
        g.stroke()
      }
    }
  }
}

/** Crepe paper: fine horizontal crinkles and ruffled seams where strips overlap. */
const crepe: Draw = (g, height) => {
  const rows = 3
  const R = S / rows
  const phases = Array.from({ length: 6 }, () => rand() * Math.PI * 2)
  for (let y = 0; y < S; y++) {
    const inRow = (y % R) / R
    // crinkles: several sines, integer periods across the tile so it wraps
    let n = 0
    for (let k = 0; k < 3; k++) n += Math.sin((y * (0.9 + k * 0.7)) + phases[k]!) / (k + 1)
    const base = height ? 0.35 + inRow * 0.45 : 0.8 + inRow * 0.14
    g.fillStyle = gray(Math.min(1, base + n * (height ? 0.1 : 0.035)))
    g.fillRect(0, y, S, 1)
  }
  // vertical crinkle streaks
  for (let i = 0; i < 260; i++) {
    const x = rand() * S
    const y = rand() * S
    g.fillStyle = gray(height ? 0.2 : 0.7, 0.12)
    g.fillRect(x, y, 1, 8 + rand() * 30)
  }
  // ruffled seams
  for (let i = -1; i <= rows; i++) {
    const y0 = (i + 1) * R
    const wave = (x: number) => y0 + Math.sin((x / S) * Math.PI * 2 * 12 + phases[4]!) * 5 + Math.sin((x / S) * Math.PI * 2 * 5 + phases[5]!) * 3
    g.fillStyle = gray(height ? 0 : 0.62, height ? 0.9 : 0.35)
    g.beginPath()
    g.moveTo(0, wave(0))
    for (let x = 0; x <= S; x += 4) g.lineTo(x, wave(x) + 7)
    for (let x = S; x >= 0; x -= 4) g.lineTo(x, wave(x))
    g.fill()
    g.fillStyle = gray(height ? 1 : 0.99)
    g.beginPath()
    g.moveTo(0, wave(0) - 6)
    for (let x = 0; x <= S; x += 4) g.lineTo(x, wave(x))
    for (let x = S; x >= 0; x -= 4) g.lineTo(x, wave(x) - 6)
    g.fill()
  }
}

const cache = new Map<PaperKind, { map: THREE.Texture; bump: THREE.Texture }>()
export function paper(kind: PaperKind) {
  if (!cache.has(kind)) cache.set(kind, make({ flecos, escamas, crepe }[kind]))
  return cache.get(kind)!
}

const mats = new Map<string, THREE.MeshStandardMaterial>()
export function paperMaterial(kind: PaperKind, color: string) {
  const key = `${kind}${color}`
  if (!mats.has(key)) {
    const { map, bump } = paper(kind)
    mats.set(key, new THREE.MeshStandardMaterial({ color, map, bumpMap: bump, bumpScale: kind === 'crepe' ? 1.5 : 2.5, roughness: 0.9 }))
  }
  return mats.get(key)!
}

// ── soft paper-covered shapes ────────────────────────────────────────────────

const geos = new Map<string, THREE.BufferGeometry>()

/**
 * A soft cube (corner radius ~45% of its smallest side) with UVs in world units, so paper rows keep their
 * size. BoxGeometry groups are +x, -x, +y, -y, +z, -z.
 */
export function softBox(w: number, h: number, l: number) {
  const key = `${w},${h},${l}`
  if (geos.has(key)) return geos.get(key)!
  const g = new RoundedBoxGeometry(w, h, l, 4, Math.min(w, h, l) * 0.45)
  // planar UVs from position, per box face, in world units: side faces run v up along y (rows hang down),
  // top/bottom run v along z. (RoundedBoxGeometry is non-indexed, so group ranges are vertex ranges.)
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  const axes: ['x' | 'y' | 'z', 'x' | 'y' | 'z', number][] = [
    ['z', 'y', -1], // +x
    ['z', 'y', 1], // -x
    ['x', 'z', 1], // +y
    ['x', 'z', -1], // -y
    ['x', 'y', 1], // +z
    ['x', 'y', -1], // -z
  ]
  const v = new THREE.Vector3()
  g.groups.forEach((grp, f) => {
    const [au, av, flip] = axes[f]!
    for (let i = grp.start; i < grp.start + grp.count; i++) {
      v.fromBufferAttribute(pos, i)
      uv.setXY(i, (v[au] * flip) / TILE, v[av] / TILE)
    }
  })
  g.clearGroups()
  geos.set(key, g)
  return g
}

/** A soft four-sided cone (ears, beaks, gills) with world-unit UVs. */
export function softCone(w: number, h: number, l: number) {
  const key = `cone${w},${h},${l}`
  if (geos.has(key)) return geos.get(key)!
  const g = new THREE.CylinderGeometry(0.1, 0.62, 1, 8, 4)
  g.scale(w, h, l)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const around = (Math.PI * (w + l)) / 2
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * around) / TILE, (uv.getY(i) * h) / TILE)
  geos.set(key, g)
  return g
}
