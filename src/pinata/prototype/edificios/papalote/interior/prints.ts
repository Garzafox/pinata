// PROTOTYPE — Papalote's interior: its crisp prints. Every sign's face is the kit's canvas print (../../kit/sign.ts
// signTexture: big letters, mipmapped, legible across the room), all of them packed into one atlas so the signs are one
// mesh (one draw call), each face a quad 4 cm proud of its board with a polygon offset. And the Megapantalla's picture:
// an underwater scene (a pliosaur among fish under the light from the surface: the Monstruo de Aramberri's sea), its
// own canvas at the IMAX's 1.43 : 1.
import * as THREE from 'three'
import { trackCanvas } from '../../../jardin/canvases'
import type { V3 } from '../../kit/parts'
import { signTexture } from '../../kit/sign'

export interface Print {
  text: string
  /** the face's size (m) */
  size: [number, number]
  board: string
  ink: string
  /** the face's middle and the way it faces (0 faces +z) */
  at: V3
  yaw: number
  scale?: number
}

const PX = 96

/** all the prints in one atlas: one geometry (a quad each, UVs into the atlas) and its material */
export function printAtlas(prints: Print[]) {
  const canvases = prints.map((p) => {
    const t = signTexture({ text: p.text, size: p.size, board: p.board, ink: p.ink, line: null, logo: false, scale: p.scale ?? 0.62 }, PX)
    const cv = t.image as HTMLCanvasElement
    t.dispose()
    return cv
  })
  // shelf packing into a 2048-wide atlas
  const W = 2048
  const pad = 4
  let x = 0
  let y = 0
  let row = 0
  const at = canvases.map((cv) => {
    if (x + cv.width > W) {
      x = 0
      y += row + pad
      row = 0
    }
    const r = { x, y, w: cv.width, h: cv.height }
    x += cv.width + pad
    row = Math.max(row, cv.height)
    return r
  })
  const H = THREE.MathUtils.ceilPowerOfTwo(y + row)
  const atlas = trackCanvas(document.createElement('canvas'), 'interior prints')
  atlas.width = W
  atlas.height = H
  const g = atlas.getContext('2d')!
  canvases.forEach((cv, i) => g.drawImage(cv, at[i]!.x, at[i]!.y))
  const pos: number[] = []
  const uv: number[] = []
  const nrm: number[] = []
  prints.forEach((p, i) => {
    const r = at[i]!
    const [w, h] = [p.size[0] / 2, p.size[1] / 2]
    const c = Math.cos(p.yaw)
    const s = Math.sin(p.yaw)
    // the face's right (its local +x turned by yaw) and its normal (+z turned)
    const rx = c
    const rz = -s
    const P = (u: number, v: number): V3 => [p.at[0] + rx * u, p.at[1] + v, p.at[2] + rz * u]
    const u0 = (r.x + 0.5) / W
    const u1 = (r.x + r.w - 0.5) / W
    const v0 = 1 - (r.y + r.h - 0.5) / H
    const v1 = 1 - (r.y + 0.5) / H
    const quad: [V3, number, number][] = [[P(-w, -h), u0, v0], [P(w, -h), u1, v0], [P(w, h), u1, v1], [P(-w, -h), u0, v0], [P(w, h), u1, v1], [P(-w, h), u0, v1]]
    for (const [q, a, b] of quad) {
      pos.push(...q)
      uv.push(a, b)
      nrm.push(s, 0, c)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  const tex = new THREE.CanvasTexture(atlas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.minFilter = THREE.LinearMipmapLinearFilter
  const material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  return { geometry, material }
}

/** the Megapantalla's picture: the sea, light shafts from the surface, a pliosaur, a school of fish, bubbles */
export function screenTexture() {
  const W = 1024
  const H = 716
  const cv = trackCanvas(document.createElement('canvas'), 'interior prints')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  const sea = g.createLinearGradient(0, 0, 0, H)
  sea.addColorStop(0, '#2c9bd0')
  sea.addColorStop(0.45, '#13609c')
  sea.addColorStop(1, '#0a2547')
  g.fillStyle = sea
  g.fillRect(0, 0, W, H)
  // light shafts from the surface
  g.globalAlpha = 0.13
  g.fillStyle = '#ffffff'
  for (const [x, w, k] of [[120, 70, 0.6], [330, 110, 0.45], [560, 60, 0.7], [760, 130, 0.4], [930, 50, 0.55]] as const) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x + w, 0)
    g.lineTo(x + w * 2.4 + 140 * k, H)
    g.lineTo(x + 140 * k, H)
    g.fill()
  }
  g.globalAlpha = 1
  // the sea floor: dunes and kelp
  g.fillStyle = '#c8b27a'
  g.beginPath()
  g.moveTo(0, H)
  for (let x = 0; x <= W; x += 32) g.lineTo(x, H - 50 - 22 * Math.sin(x / 90) - 10 * Math.sin(x / 23))
  g.lineTo(W, H)
  g.fill()
  g.strokeStyle = '#2f8a4c'
  g.lineWidth = 9
  for (const x of [60, 95, 860, 905, 950]) {
    g.beginPath()
    g.moveTo(x, H - 50)
    for (let y = 0; y < 220; y += 20) g.lineTo(x + 14 * Math.sin(y / 30 + x), H - 60 - y)
    g.stroke()
  }
  // the pliosaur: a long body, a big head with its toothy jaw, four flippers, its tail
  g.save()
  g.translate(500, 330)
  g.rotate(-0.12)
  g.fillStyle = '#3d5f6e'
  const flip = (x: number, y: number, a: number, l: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(a)
    g.beginPath()
    g.ellipse(l / 2, 0, l / 2, l / 7, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  flip(-60, 30, 2.3, 150)
  flip(110, 35, 2.0, 170)
  g.beginPath()
  g.ellipse(0, 0, 250, 62, 0, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.moveTo(-230, -15)
  g.quadraticCurveTo(-330, -10, -390, 25)
  g.quadraticCurveTo(-320, 20, -220, 25)
  g.fill()
  g.beginPath()
  g.ellipse(270, -12, 110, 42, 0.05, 0, Math.PI * 2)
  g.fill()
  // its pale belly and jaw
  g.fillStyle = '#c9d4cf'
  g.beginPath()
  g.ellipse(10, 30, 210, 22, 0, 0, Math.PI)
  g.fill()
  g.beginPath()
  g.ellipse(290, 12, 92, 12, 0.05, 0, Math.PI)
  g.fill()
  g.fillStyle = '#ffffff'
  for (let i = 0; i < 11; i++) {
    const x = 210 + i * 15
    g.beginPath()
    g.moveTo(x, 2)
    g.lineTo(x + 5, 14)
    g.lineTo(x + 10, 2)
    g.fill()
  }
  g.fillStyle = '#3d5f6e'
  flip(-40, 20, 2.6, 130)
  flip(130, 25, 2.4, 150)
  // its eye
  g.fillStyle = '#f6e7a1'
  g.beginPath()
  g.arc(300, -24, 9, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#111'
  g.beginPath()
  g.arc(302, -24, 4.5, 0, Math.PI * 2)
  g.fill()
  g.restore()
  // a school of little fish
  g.fillStyle = '#f2a03a'
  for (let i = 0; i < 46; i++) {
    const x = 640 + 260 * ((i * 37) % 100) / 100 + 30 * Math.sin(i)
    const y = 120 + 170 * ((i * 61) % 100) / 100
    g.beginPath()
    g.ellipse(x, y, 13, 6, 0, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.moveTo(x + 10, y)
    g.lineTo(x + 20, y - 7)
    g.lineTo(x + 20, y + 7)
    g.fill()
  }
  // bubbles rising
  g.strokeStyle = 'rgba(255,255,255,0.7)'
  g.lineWidth = 3
  for (let i = 0; i < 26; i++) {
    const x = 90 + ((i * 173) % 860)
    const y = 60 + ((i * 97) % 520)
    g.beginPath()
    g.arc(x, y, 5 + (i % 4) * 3, 0, Math.PI * 2)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}
