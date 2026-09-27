// PROTOTYPE — Horno 3, variant E (papel picado): the paper. One atlas of punched tissue sheets (papel picado), drawn
// once on a canvas: each band is one repeat of a sheet (a steel-truss panel, an X-braced panel, a railing, a flower
// banner with a scalloped edge, the "horno³" sign), its cuts in the alpha (the material's alphaTest punches them out of
// the geometry and out of the shadows too), its colour a white paper grain with a darker cut edge and a highlit lip,
// tinted by the vertex colours. Plus a plain grain for the card and tissue solids, and the paper material: a little
// glow of its own and light coming through from behind, like tissue held up to the sun.
import * as THREE from 'three'
import { seeded } from '../../../../paper/flaps'

/** one band of the atlas: its v range and one repeat's width over its height (the sheet's tile, in world units) */
export interface Band {
  v0: number
  v1: number
  aspect: number
}

export interface Atlas {
  texture: THREE.DataTexture
  /** a Warren truss panel: chords, end posts, two diagonals, punched rivets; square */
  truss: Band
  /** an X-braced panel with a flower medallion at the crossing; square */
  xbrace: Band
  /** a railing: handrail, toe board, posts, a diamond lattice; 4:3 */
  rail: Band
  /** a papel picado flag: scalloped lower edge, a folded top, a big cut flower; 4:3 */
  flower: Band
  /** the orange "horno³" sign, its letters cut out; 4:1 */
  sign: Band
}

const W = 512
const H = 2048

interface Cut {
  path: Path2D
  /** rounded outward by this much (px) — a cut with soft corners */
  grow?: number
  /** paper put back (a medallion inside a cut) */
  keep?: boolean
}

type Pt = [number, number]

/** a convex polygon moved in by d[i] along each edge i (edge i runs from p[i] to p[i+1]) */
function inset(p: Pt[], d: number[]): Pt[] {
  let area = 0
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!
    const b = p[(i + 1) % p.length]!
    area += a[0] * b[1] - b[0] * a[1]
  }
  const sgn = area > 0 ? 1 : -1
  const lines = p.map((a, i) => {
    const b = p[(i + 1) % p.length]!
    const ex = b[0] - a[0]
    const ey = b[1] - a[1]
    const l = Math.hypot(ex, ey)
    const nx = (-ey / l) * sgn
    const ny = (ex / l) * sgn
    return { px: a[0] + nx * d[i]!, py: a[1] + ny * d[i]!, ex, ey }
  })
  return lines.map((l1, i) => {
    const l0 = lines[(i - 1 + lines.length) % lines.length]!
    const den = l0.ex * l1.ey - l0.ey * l1.ex
    const t = ((l1.px - l0.px) * l1.ey - (l1.py - l0.py) * l1.ex) / den
    return [l0.px + l0.ex * t, l0.py + l0.ey * t] as Pt
  })
}

const poly = (p: Pt[]) => {
  const path = new Path2D()
  p.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
  path.closePath()
  return path
}
const disc = (x: number, y: number, r: number) => {
  const p = new Path2D()
  p.arc(x, y, r, 0, Math.PI * 2)
  return p
}
const ellipse = (x: number, y: number, rx: number, ry: number, rot: number) => {
  const p = new Path2D()
  p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
  return p
}
const diamond = (x: number, y: number, hx: number, hy: number) => poly([[x - hx, y], [x, y - hy], [x + hx, y], [x, y + hy]])
/** a rounded triangular (or any convex) cut: the polygon inset per edge, then grown back by r with round joins */
const cutPoly = (p: Pt[], d: number[], r: number): Cut => ({ path: poly(inset(p, d.map((x) => x + r))), grow: r })
/** petals round (x, y): n ellipses at distance `at`, rx along the ray, ry across */
const petals = (x: number, y: number, n: number, at: number, rx: number, ry: number, turn = 0): Cut[] =>
  Array.from({ length: n }, (_, k) => {
    const a = turn + (k / n) * Math.PI * 2
    return { path: ellipse(x + Math.cos(a) * at, y + Math.sin(a) * at, rx, ry, a) }
  })

// ── the sheets (local px: x across one repeat 0…512, y up the sheet from its bottom edge 0…band height) ───────────

function trussCuts(): Cut[] {
  const B = 58
  const T = 454
  const P = 20
  const cuts: Cut[] = [
    cutPoly([[P, B], [P, T], [256, T]], [0, 0, 20], 9),
    cutPoly([[P, B], [256, T], [W - P, B]], [20, 20, 0], 9),
    cutPoly([[256, T], [W - P, T], [W - P, B]], [0, 0, 20], 9),
  ]
  // rivets punched along both chords, a little flower over the apex node
  for (let x = 16; x < W; x += 32) {
    if (Math.abs(x - 256) > 30) cuts.push({ path: diamond(x, T + 29, 6, 8) })
    cuts.push({ path: diamond(x, B / 2, 6, 8) })
  }
  cuts.push(...petals(256, T + 29, 4, 11, 8, 4, Math.PI / 4))
  // small holes up the end posts
  for (let y = B + 30; y < T - 20; y += 44) cuts.push({ path: disc(P / 2, y, 4) }, { path: disc(W - P / 2, y, 4) })
  return cuts
}

function xbraceCuts(): Cut[] {
  const F = 34
  const E = 17
  const c: Pt = [256, 256]
  const cuts: Cut[] = [
    cutPoly([[E, F], [W - E, F], c], [0, 18, 18], 8),
    cutPoly([[E, W - F], c, [W - E, W - F]], [18, 18, 0], 8),
    cutPoly([[E, F], c, [E, W - F]], [18, 18, 0], 8),
    cutPoly([[W - E, F], [W - E, W - F], c], [0, 18, 18], 8),
    { path: disc(256, 256, 64), keep: true },
    ...petals(256, 256, 6, 32, 20, 9),
    { path: disc(256, 256, 7) },
  ]
  for (let x = 16; x < W; x += 32) cuts.push({ path: diamond(x, F / 2, 5, 7) }, { path: diamond(x, W - F / 2, 5, 7) })
  return cuts
}

function railCuts(): Cut[] {
  const B = 56
  const T = 330
  const P = 14
  const cols = 5
  const rows = 3
  const cw = (W - 2 * P) / cols
  const ch = (T - B) / rows
  const cuts: Cut[] = []
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const x = P + cw * (i + 0.5)
      const y = B + ch * (j + 0.5)
      cuts.push({ path: diamond(x, y, cw / 2 - 12, ch / 2 - 12), grow: 3 })
    }
  for (let x = 16; x < W; x += 32) cuts.push({ path: disc(x, B / 2, 6) })
  return cuts
}

function flowerCuts(): Cut[] {
  const cuts: Cut[] = []
  // the scalloped lower edge, and the pinholes under the folded top
  for (let x = 0; x <= W; x += 32) cuts.push({ path: disc(x, 0, 15) })
  for (let x = 8; x < W; x += 16) cuts.push({ path: disc(x, 336, 3.5) })
  // the big flower: eight petals, a pierced heart, dots between the petals
  cuts.push(...petals(256, 186, 8, 64, 42, 19), { path: disc(256, 186, 11) })
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2
    cuts.push({ path: disc(256 + Math.cos(a) * 108, 186 + Math.sin(a) * 108, 7) })
  }
  // side flowers and diamonds
  for (const x of [88, W - 88]) {
    cuts.push(...petals(x, 186, 4, 26, 21, 11, Math.PI / 4), { path: diamond(x, 90, 15, 24) }, { path: diamond(x, 282, 15, 24) })
  }
  // lace of little teeth along the top and bottom of the field
  for (let x = 32; x < W - 16; x += 32) {
    cuts.push({ path: poly([[x - 11, 300], [x + 11, 300], [x, 318]]) }, { path: poly([[x - 11, 56], [x, 38], [x + 11, 56]]) })
  }
  return cuts
}

// ── painting ───────────────────────────────────────────────────────────────────────────────────────────────────

/** white paper with a soft mottle and fibres (tileable across x, and across y when `tileY`) */
function grain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, tileY: boolean) {
  const rand = seeded(seed)
  const cell = 16
  const gx = w / cell
  const gy = Math.ceil(h / cell) + 1
  const lattice = Array.from({ length: gx * gy }, () => rand())
  const at = (i: number, j: number) => lattice[(((j % gy) + gy) % gy) * gx + (((i % gx) + gx) % gx)]!
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const fy = y / cell
    const j = Math.floor(fy)
    const ty = fy - j
    const sy = ty * ty * (3 - 2 * ty)
    const j1 = tileY && (j + 1) * cell >= h ? 0 : j + 1
    for (let x = 0; x < w; x++) {
      const fx = x / cell
      const i = Math.floor(fx)
      const tx = fx - i
      const sx = tx * tx * (3 - 2 * tx)
      const n = (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j1) * (1 - sx) + at(i + 1, j1) * sx) * sy
      const v = 232 + (n - 0.5) * 16 + (rand() - 0.5) * 7
      const o = (y * w + x) * 4
      img.data[o] = v + 4
      img.data[o + 1] = v + 1
      img.data[o + 2] = v - 3
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  // fibres
  ctx.lineWidth = 1
  for (let k = 0; k < (w * h) / 180; k++) {
    const x = rand() * w
    const y = rand() * h
    const a = rand() * Math.PI
    const l = 4 + rand() * 12
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(255,255,250,0.35)' : 'rgba(120,100,80,0.12)'
    for (const dx of [-w, 0, w]) {
      ctx.beginPath()
      ctx.moveTo(x + dx, y)
      ctx.quadraticCurveTo(x + dx + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 3, y + Math.sin(a) * l * 0.5, x + dx + Math.cos(a) * l, y + Math.sin(a) * l)
      ctx.stroke()
    }
  }
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently: true })!
}

/** draws a band's cuts: into the mask (black holes, white paper) and, as the cut edges, into the colour */
function punch(mask: CanvasRenderingContext2D, color: CanvasRenderingContext2D, y0: number, cuts: Cut[]) {
  for (const ctx of [mask, color]) {
    ctx.save()
    ctx.translate(0, y0)
    ctx.lineJoin = 'round'
  }
  for (const c of cuts) {
    const g = c.grow ?? 0
    color.lineWidth = 2 * g + 9
    color.strokeStyle = 'rgba(70,45,30,0.30)'
    color.stroke(c.path)
    color.lineWidth = 2 * g + 3
    color.strokeStyle = 'rgba(255,255,255,0.55)'
    color.stroke(c.path)
    mask.fillStyle = mask.strokeStyle = c.keep ? '#fff' : '#000'
    mask.fill(c.path)
    if (g) {
      mask.lineWidth = 2 * g
      mask.stroke(c.path)
    }
  }
  mask.restore()
  color.restore()
}

/** the sign's letters, cut (drawn the right way up on the sheet: y runs up it) */
function letters(mask: CanvasRenderingContext2D, color: CanvasRenderingContext2D, y0: number, h: number) {
  for (const ctx of [mask, color]) {
    ctx.save()
    ctx.translate(0, y0 + h)
    ctx.scale(1, -1)
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
  }
  const draw = (text: string, x: number, y: number, size: number) => {
    for (const ctx of [mask, color]) ctx.font = `700 ${size}px "Trebuchet MS", "Avenir Next", Arial, sans-serif`
    color.lineWidth = 9
    color.strokeStyle = 'rgba(70,45,30,0.3)'
    color.strokeText(text, x, y)
    mask.fillStyle = '#000'
    mask.fillText(text, x, y)
  }
  draw('horno', 96, 98, 92)
  draw('3', 382, 62, 50)
  // the little furnace mark: a cut stepped tower to the left of the name
  const mark = new Path2D()
  mark.rect(30, 50, 12, 48)
  mark.rect(46, 34, 12, 64)
  mark.rect(62, 58, 12, 40)
  color.lineWidth = 7
  color.strokeStyle = 'rgba(70,45,30,0.3)'
  color.stroke(mark)
  mask.fill(mark)
  mask.restore()
  color.restore()
}

let atlasCache: Atlas | null = null

export function papelAtlas(): Atlas {
  if (atlasCache) return atlasCache
  const color = canvas(W, H)
  const mask = canvas(W, H)
  grain(color, W, H, 7, false)
  mask.fillStyle = '#fff'
  mask.fillRect(0, 0, W, H)
  const layout: [keyof Omit<Atlas, 'texture'>, number, number, number][] = []
  let y = 0
  const place = (key: keyof Omit<Atlas, 'texture'>, h: number, aspect: number) => {
    layout.push([key, y, h, aspect])
    y += h + 16
    return y - h - 16
  }
  punch(mask, color, place('truss', 512, 1), trussCuts())
  punch(mask, color, place('xbrace', 512, 1), xbraceCuts())
  punch(mask, color, place('rail', 384, 4 / 3), railCuts())
  punch(mask, color, place('flower', 384, 4 / 3), flowerCuts())
  letters(mask, color, place('sign', 128, 4), 128)

  const c = color.getImageData(0, 0, W, H).data
  const m = mask.getImageData(0, 0, W, H).data
  const data = new Uint8Array(W * H * 4)
  for (let i = 0; i < W * H; i++) {
    data[i * 4] = c[i * 4]!
    data[i * 4 + 1] = c[i * 4 + 1]!
    data[i * 4 + 2] = c[i * 4 + 2]!
    data[i * 4 + 3] = m[i * 4]!
  }
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  const bands = Object.fromEntries(layout.map(([k, y0, h, aspect]) => [k, { v0: (y0 + 1.5) / H, v1: (y0 + h - 1.5) / H, aspect }])) as Omit<Atlas, 'texture'>
  atlasCache = { texture, ...bands }
  return atlasCache
}

let grainCache: THREE.DataTexture | null = null

/** the card's grain, tileable both ways (uvs in half-metres) */
export function cardGrain(): THREE.DataTexture {
  if (grainCache) return grainCache
  const n = 256
  const ctx = canvas(n, n)
  grain(ctx, n, n, 21, true)
  const d = ctx.getImageData(0, 0, n, n).data
  const texture = new THREE.DataTexture(new Uint8Array(d), n, n, THREE.RGBAFormat)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  grainCache = texture
  return texture
}

/**
 * The paper: vertex-coloured, double-sided, matte, with a little glow of its own (`glow`) and sunlight passing through
 * from behind (`through`), as tissue does. `cut` punches the map's alpha out (alphaTest), shadows included, and fills
 * the holes back in from mip level `fill` on, so a lattice far away reads as a solid shape.
 */
export function paperMaterial(map: THREE.Texture, { cut = false, glow = 0.08, through = 0.2, fill = 4.5 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.94, metalness: 0, side: THREE.DoubleSide, alphaTest: cut ? 0.5 : 0 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPaper = { value: new THREE.Vector2(glow, through) }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uPaper;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
  reflectedLight.directDiffuse += max(0.0, -dot(geometryNormal, directionalLights[i].direction)) * directionalLights[i].color * diffuseColor.rgb * uPaper.y;
}
#endif`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uPaper.x;')
    if (cut) {
      // far away (the texture minified), fill the punched holes in a little, so the lattice keeps its silhouette
      // instead of dissolving: the alpha gains with the mip level
      const img = map.image as { width: number; height: number }
      shader.uniforms.uTexSize = { value: new THREE.Vector2(img.width, img.height) }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uTexSize;')
        .replace(
          '#include <alphatest_fragment>',
          `vec2 texel = vMapUv * uTexSize;
float lod = 0.5 * log2(max(1e-6, length(dFdx(texel)) * length(dFdy(texel))));
diffuseColor.a = min(1.0, diffuseColor.a + clamp((lod - ${fill.toFixed(2)}) * 0.25, 0.0, 0.5));
#include <alphatest_fragment>`,
        )
    }
  }
  m.customProgramCacheKey = () => `horno3-e-paper-${cut}-${glow}-${through}-${fill}`
  return m
}
