// PROTOTYPE — the building kit's printed signs (moved out of Horno 3's variant L, which re-exports it, for the Arena).
// The mosaic can't letter a word legibly (Horno 3's round 1 proved it), so a sign's face is a crisp canvas print,
// mipmapped so it stays sharp and clean from across the plaza. By default it's Horno 3's "horno³" board: an orange
// board, big dark lowercase letters, the raised ³, the museum's little stack-of-bars logo and a thin cream keyline. The
// options print any landmark's: letters alone on a clear face (over glass), centred, underlined, on any board colour.
import * as THREE from 'three'
import { trackCanvas } from '../../jardin/canvases'

export interface SignPrint {
  text: string
  /** the board's size, metres */
  size: [number, number]
  /** the board's colour; null prints the letters alone on a clear face (over glass) */
  board?: string | null
  ink?: string
  /** the keyline inset from the edge; null for none */
  line?: string | null
  /** the stack-of-bars logo before the word (Horno 3's; default true). Without it the word is centred */
  logo?: boolean
  /** a bar under the word, as wide as it (the Arena's letters) */
  underline?: boolean
  /** the word's height, as a share of the board's (default 0.78) */
  scale?: number
}

/** the printed face as a texture, `px` pixels per metre */
export function signTexture({ text, size, board = '#f08a24', ink = '#231c19', line = '#f7e9d2', logo = true, underline = false, scale = 0.78 }: SignPrint, px = 128) {
  const W = Math.round(size[0] * px)
  const H = Math.round(size[1] * px)
  const cv = trackCanvas(document.createElement('canvas'), 'signs')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  if (board) {
    g.fillStyle = board
    g.fillRect(0, 0, W, H)
  }
  // a keyline inset from the edge
  if (line) {
    g.strokeStyle = line
    g.lineWidth = H * 0.035
    g.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14)
  }
  // the logo: five bars rising left to right, like the furnace's stacks
  const lx = H * 0.22
  const bw = H * 0.075
  g.fillStyle = ink
  if (logo) {
    for (let i = 0; i < 5; i++) {
      const h = H * (0.22 + i * 0.09)
      g.fillRect(lx + i * bw * 1.45, H * 0.76 - h, bw, h)
    }
  }
  // the word, as big as the board allows; a trailing ³ raised and smaller
  const sup = text.endsWith('³')
  const word = sup ? text.slice(0, -1) : text
  const x0 = logo ? lx + bw * 7.8 : H * 0.2
  const room = W - x0 - H * 0.2
  let fs = H * scale
  const font = (s: number) => `800 ${s}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  g.font = font(fs)
  const supW = () => (sup ? g.measureText('3').width * 0.62 : 0)
  while (g.measureText(word).width + supW() > room && fs > 10) g.font = font((fs *= 0.95))
  g.textBaseline = 'alphabetic'
  const base = underline ? H * 0.68 : H * 0.76
  const w = g.measureText(word).width
  // without the logo, centred
  const x = logo ? x0 : (W - w - supW()) / 2
  g.fillText(word, x, base)
  if (underline) g.fillRect(x, base + fs * 0.12, w, fs * 0.13)
  if (sup) {
    g.font = font(fs * 0.55)
    g.fillText('3', x + w + fs * 0.04, base - fs * 0.36)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

/** the printed face: a plane of `size` centred on `at`, facing yaw (0 faces +z), `out` metres proud of it */
export function signFace(s: SignPrint & { at: [number, number, number]; yaw: number; out: number }) {
  const geometry = new THREE.PlaneGeometry(s.size[0], s.size[1]).translate(0, 0, s.out).rotateY(s.yaw).translate(...s.at)
  // pulled toward the camera in depth too, so it never z-fights the board at distance; a clear face (no board) cuts
  // its letters out
  const clear = s.board === null
  const material = new THREE.MeshStandardMaterial({
    map: signTexture(s), roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    ...(clear ? { transparent: true, alphaTest: 0.35 } : {}),
  })
  // (a print on a wall casts no shadow of its own: the wall's covers it)
  return { geometry, material, shadow: false }
}
