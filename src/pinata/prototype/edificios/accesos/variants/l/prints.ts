// PROTOTYPE — Accesos del parque, variant L: the gates' crisp prints (after the kit's ../../../kit/sign, which prints one
// line): the totem's face (w01, Acceso 5 in 2025: a black board, "ACCESO" in white, the gate's number big in pink,
// "BIENVENIDOS" under it, a pale panel below with the park's name) and the band's "PARQUE FUNDIDORA", dark letters alone
// on the white fascia (a clear face, its letters cut out). Canvas textures at 256 px a metre (the ten totems on one atlas, each band text on one texture, ../l.ts merging their
// planes into a mesh each), mipmapped, so they stay
// sharp up close and clean from across the street; each plane 6 cm proud of its face and pulled toward the camera in
// depth, so it never z-fights at distance.
import * as THREE from 'three'
import { INK } from './paint'

const PX = 256
const FONT = (s: number, w = 800) => `${w} ${s}px "Helvetica Neue", Helvetica, Arial, sans-serif`

function canvas(size: [number, number]) {
  const cv = document.createElement('canvas')
  cv.width = Math.round(size[0] * PX)
  cv.height = Math.round(size[1] * PX)
  return { cv, g: cv.getContext('2d')!, W: cv.width, H: cv.height }
}

/** a word centred at (x, y baseline), shrunk to fit `room` px */
function word(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, room: number, weight = 800) {
  let fs = size
  g.font = FONT(fs, weight)
  while (g.measureText(text).width > room && fs > 8) g.font = FONT((fs *= 0.95), weight)
  g.fillText(text, x - g.measureText(text).width / 2, y)
}

function texture(cv: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

/** the totems' faces side by side on one atlas (one texture, one draw call for all ten): face k at u (k + u) / count
 *  of the width, each a cell of the face's width plus PAD px of board either side, so the mips don't bleed a neighbour
 *  into its edge */
const PAD = 8
export function totemAtlas(ns: readonly number[], size: [number, number]) {
  const face = canvas(size)
  const cw = face.W + 2 * PAD
  const cv = document.createElement('canvas')
  cv.width = cw * ns.length
  cv.height = face.H
  const g = cv.getContext('2d')!
  ns.forEach((n, k) => {
    g.fillStyle = INK.board
    g.fillRect(k * cw, 0, cw, face.H)
    g.save()
    g.translate(k * cw + PAD, 0)
    totemFace(g, n, face.W, face.H)
    g.restore()
  })
  /** the u of a face's u0 (0…1 across face k) on the atlas */
  const u = (k: number, u0: number) => (k * cw + PAD + u0 * face.W) / cv.width
  return { texture: texture(cv), u }
}

/** the totem's face: the black upper part with ACCESO / n / BIENVENIDOS, the pale panel below with the park's name */
function totemFace(g: CanvasRenderingContext2D, n: number, W: number, H: number) {
  const m = W * 0.08
  g.fillStyle = INK.board
  g.fillRect(0, 0, W, H)
  // the pale panel: the lower 42%, inset from the edges
  const py = H * 0.58
  g.fillStyle = INK.panel
  g.fillRect(m, py, W - 2 * m, H - py - m)
  g.fillStyle = INK.totem
  word(g, 'ACCESO', W / 2, H * 0.105, W * 0.22, W - 2 * m)
  g.fillStyle = INK.number
  word(g, String(n), W / 2, H * 0.37, H * 0.27, W - 2 * m, 900)
  g.fillStyle = INK.totem
  word(g, 'BIENVENIDOS', W / 2, H * 0.48, W * 0.14, W - 2 * m)
  // the park's name on the panel, two lines, a thin rule between
  g.fillStyle = INK.band
  word(g, 'PARQUE', W / 2, py + H * 0.12, W * 0.17, W - 3 * m)
  word(g, 'FUNDIDORA', W / 2, py + H * 0.19, W * 0.17, W - 3 * m)
  g.fillRect(W * 0.3, py + H * 0.225, W * 0.4, H * 0.006)
}

/** "PARQUE FUNDIDORA", dark letters alone (a clear face) */
export function bandTexture(text: string, size: [number, number]) {
  const { cv, g, W, H } = canvas(size)
  g.fillStyle = INK.band
  g.textBaseline = 'alphabetic'
  word(g, text, W / 2, H * 0.8, H * 0.82, W * 0.96)
  return texture(cv)
}

/** a print's plane of `size` centred on `at`, facing yaw (0 faces +z), `out` metres proud */
export function printPlane(size: [number, number], at: [number, number, number], yaw: number, out: number) {
  return new THREE.PlaneGeometry(size[0], size[1]).translate(0, 0, out).rotateY(yaw).translate(...at)
}

/** a print's material; `clear` cuts its letters out */
export function printMaterial(map: THREE.Texture, clear: boolean) {
  return new THREE.MeshStandardMaterial({
    map, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    ...(clear ? { transparent: true, alphaTest: 0.35 } : {}),
  })
}
