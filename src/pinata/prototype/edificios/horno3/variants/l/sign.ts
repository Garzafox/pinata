// PROTOTYPE — Horno 3, variant L: the "horno³" board. The mosaic can't letter a word legibly (round 1's A proved it),
// so the face is a crisp canvas print: an orange board, big dark lowercase letters, the raised ³, the museum's little
// stack-of-bars logo and a thin cream keyline, mipmapped so it stays sharp and clean from across the plaza. Any
// landmark's name board can reuse it.
import * as THREE from 'three'

export interface SignPrint {
  text: string
  /** the board's size, metres */
  size: [number, number]
  board?: string
  ink?: string
  line?: string
}

/** the printed face as a texture, `px` pixels per metre */
export function signTexture({ text, size, board = '#f08a24', ink = '#231c19', line = '#f7e9d2' }: SignPrint, px = 128) {
  const W = Math.round(size[0] * px)
  const H = Math.round(size[1] * px)
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  g.fillStyle = board
  g.fillRect(0, 0, W, H)
  // a cream keyline inset from the edge
  g.strokeStyle = line
  g.lineWidth = H * 0.035
  g.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14)
  // the logo: five bars rising left to right, like the furnace's stacks
  const lx = H * 0.22
  const bw = H * 0.075
  g.fillStyle = ink
  for (let i = 0; i < 5; i++) {
    const h = H * (0.22 + i * 0.09)
    g.fillRect(lx + i * bw * 1.45, H * 0.76 - h, bw, h)
  }
  // the word, as big as the board allows; a trailing ³ raised and smaller
  const sup = text.endsWith('³')
  const word = sup ? text.slice(0, -1) : text
  const x0 = lx + bw * 7.8
  const room = W - x0 - H * 0.2
  let fs = H * 0.78
  const font = (s: number) => `800 ${s}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  g.font = font(fs)
  const supW = () => (sup ? g.measureText('3').width * 0.62 : 0)
  while (g.measureText(word).width + supW() > room && fs > 10) g.font = font((fs *= 0.95))
  g.textBaseline = 'alphabetic'
  const base = H * 0.76
  g.fillText(word, x0, base)
  if (sup) {
    const w = g.measureText(word).width
    g.font = font(fs * 0.55)
    g.fillText('3', x0 + w + fs * 0.04, base - fs * 0.36)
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
  // pulled toward the camera in depth too, so it never z-fights the board at distance
  const material = new THREE.MeshStandardMaterial({ map: signTexture(s), roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  return { geometry, material }
}
