// PROTOTYPE — the interiors' crisp prints, all on one canvas atlas (one texture, one mesh, one draw call): the boards
// (TAQUILLA, AUDITORIO CARLOS PRIETO, the rooms' names over their doors), the posters (México Ópera Studio's recital,
// the courses), the students' paintings on the easels and in the exhibition, the gráfica's prints on the drying line,
// the music room's staves, and a Lotería card to find. Text boards come from the kit's sign print (../../kit/sign
// signTexture); the pictures are drawn here. Each print is a quad 5 cm proud of what it hangs on, pulled toward the
// camera in depth (polygon offset): never flush with its wall.
import * as THREE from 'three'
import { trackCanvas } from '../../../jardin/canvases'
import { signTexture } from '../../kit/sign'
import type { V3 } from '../../kit/parts'
import type { Frame } from '../info'
import { D, W } from './draw'

const SIZE = 2048
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void

interface Slot { x: number; y: number; w: number; h: number }

const font = (s: number, weight = 800) => `${weight} ${s}px "Helvetica Neue", Helvetica, Arial, sans-serif`

/** a text board from the kit's print, drawn into the atlas */
const board = (text: string, board: string, ink: string, scale = 0.62, line: string | null = null): Draw => (g, w, h) => {
  const t = signTexture({ text, size: [w / 128, h / 128], board, ink, line, logo: false, scale }, 128)
  g.drawImage(t.image as HTMLCanvasElement, 0, 0, w, h)
  t.dispose()
}

/** lines of text centred on a coloured ground */
const lines = (ground: string, ink: string, rows: [string, number, number?][]): Draw => (g, w, h) => {
  g.fillStyle = ground
  g.fillRect(0, 0, w, h)
  g.fillStyle = ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const [text, y, s = 0.08] of rows) {
    let size = h * s
    g.font = font(size)
    while (g.measureText(text).width > w * 0.9 && size > 8) g.font = font((size *= 0.94))
    g.fillText(text, w / 2, h * y)
  }
}

/** the recital poster: México Ópera Studio's (the company that played here until February 2026) */
const posterRecital: Draw = (g, w, h) => {
  g.fillStyle = '#1d1a2e'
  g.fillRect(0, 0, w, h)
  // a big sun of concentric rings, a piano's keys along the foot
  for (let k = 6; k > 0; k--) {
    g.fillStyle = ['#f0a630', '#e2423b', '#d9479b', '#7b4fc4', '#2f8fce', '#f2d23c'][k % 6]!
    g.beginPath()
    g.arc(w / 2, h * 0.42, (w * 0.42 * k) / 6, 0, Math.PI * 2)
    g.fill()
  }
  for (let k = 0; k < 14; k++) {
    g.fillStyle = '#f5f2ea'
    g.fillRect((k * w) / 14 + 1, h * 0.8, w / 14 - 2, h * 0.2)
    if (k % 7 !== 2 && k % 7 !== 6) {
      g.fillStyle = '#141417'
      g.fillRect(((k + 0.68) * w) / 14, h * 0.8, w / 24, h * 0.12)
    }
  }
  lines('rgba(0,0,0,0)', '#f8f2e2', [['MÉXICO ÓPERA STUDIO', 0.08, 0.06], ['RECITAL', 0.18, 0.1], ['HOY · 20:00', 0.7, 0.07]])(g, w, h)
}

const posterDanza: Draw = (g, w, h) => {
  g.fillStyle = '#f2d23c'
  g.fillRect(0, 0, w, h)
  // a dancer: a leaping figure in arcs
  g.strokeStyle = '#e2423b'
  g.lineWidth = w * 0.06
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(w * 0.2, h * 0.65)
  g.quadraticCurveTo(w * 0.5, h * 0.25, w * 0.82, h * 0.5)
  g.moveTo(w * 0.5, h * 0.42)
  g.lineTo(w * 0.35, h * 0.2)
  g.moveTo(w * 0.5, h * 0.42)
  g.lineTo(w * 0.72, h * 0.25)
  g.stroke()
  g.fillStyle = '#e2423b'
  g.beginPath()
  g.arc(w * 0.56, h * 0.3, w * 0.07, 0, Math.PI * 2)
  g.fill()
  lines('rgba(0,0,0,0)', '#1d1a2e', [['DANZA', 0.78, 0.11], ['CONTEMPORÁNEA', 0.88, 0.07]])(g, w, h)
}

/** a student's painting: a few bold shapes on a ground (seeded) */
const painting = (seed: number): Draw => (g, w, h) => {
  const pal = ['#e2423b', '#f2d23c', '#2f8fce', '#7cc242', '#d9479b', '#f0a630', '#7b4fc4', '#1f9e9a', '#f6f3ec', '#1d1a2e']
  let s = seed * 9301 + 49297
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  g.fillStyle = pal[seed % pal.length]!
  g.fillRect(0, 0, w, h)
  const kind = seed % 4
  if (kind === 0) {
    // the Cerro de la Silla at sunset
    g.fillStyle = '#f0a630'
    g.fillRect(0, 0, w, h * 0.6)
    g.fillStyle = '#f2d23c'
    g.beginPath()
    g.arc(w * 0.7, h * 0.35, w * 0.12, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#5b3f7a'
    g.beginPath()
    g.moveTo(0, h)
    g.lineTo(0, h * 0.62)
    g.lineTo(w * 0.25, h * 0.4)
    g.lineTo(w * 0.42, h * 0.58)
    g.lineTo(w * 0.55, h * 0.36)
    g.lineTo(w * 0.62, h * 0.5)
    g.lineTo(w, h * 0.55)
    g.lineTo(w, h)
    g.fill()
  } else if (kind === 1) {
    // flowers
    for (let k = 0; k < 5; k++) {
      const x = w * (0.15 + r() * 0.7)
      const y = h * (0.2 + r() * 0.5)
      g.strokeStyle = '#3f8a3f'
      g.lineWidth = w * 0.025
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x, h)
      g.stroke()
      g.fillStyle = pal[(k * 3 + seed) % 8]!
      for (let p = 0; p < 6; p++) {
        g.beginPath()
        g.arc(x + Math.cos(p) * w * 0.06, y + Math.sin(p) * w * 0.06, w * 0.05, 0, Math.PI * 2)
        g.fill()
      }
    }
  } else if (kind === 2) {
    // a star piñata
    g.fillStyle = '#f2d23c'
    g.beginPath()
    g.arc(w / 2, h / 2, w * 0.17, 0, Math.PI * 2)
    g.fill()
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2
      g.fillStyle = pal[k % 8]!
      g.beginPath()
      g.moveTo(w / 2 + Math.cos(a - 0.3) * w * 0.15, h / 2 + Math.sin(a - 0.3) * w * 0.15)
      g.lineTo(w / 2 + Math.cos(a) * w * 0.42, h / 2 + Math.sin(a) * w * 0.42)
      g.lineTo(w / 2 + Math.cos(a + 0.3) * w * 0.15, h / 2 + Math.sin(a + 0.3) * w * 0.15)
      g.fill()
    }
  } else {
    // shapes after the Fundidora: Horno 3's stack and a sun
    for (let k = 0; k < 7; k++) {
      g.fillStyle = pal[(k + seed) % 9]!
      g.fillRect(w * r(), h * r(), w * (0.1 + r() * 0.3), h * (0.1 + r() * 0.3))
    }
    g.fillStyle = '#1d1a2e'
    g.fillRect(w * 0.6, h * 0.15, w * 0.12, h * 0.85)
    g.fillRect(w * 0.52, h * 0.45, w * 0.28, h * 0.55)
  }
  g.strokeStyle = '#f6f3ec'
  g.lineWidth = w * 0.03
  g.strokeRect(0, 0, w, h)
}

/** a linocut print from the gráfica: black ink on cream */
const linocut = (seed: number): Draw => (g, w, h) => {
  g.fillStyle = '#f1e9d6'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#1b1a1c'
  g.strokeStyle = '#1b1a1c'
  g.lineWidth = w * 0.04
  const cx = w / 2
  const cy = h / 2
  if (seed % 3 === 0) {
    // a sun
    g.beginPath()
    g.arc(cx, cy, w * 0.18, 0, Math.PI * 2)
    g.fill()
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      g.beginPath()
      g.moveTo(cx + Math.cos(a) * w * 0.25, cy + Math.sin(a) * w * 0.25)
      g.lineTo(cx + Math.cos(a) * w * 0.4, cy + Math.sin(a) * w * 0.4)
      g.stroke()
    }
  } else if (seed % 3 === 1) {
    // an agave
    for (let k = -3; k <= 3; k++) {
      g.beginPath()
      g.moveTo(cx, h * 0.85)
      g.quadraticCurveTo(cx + k * w * 0.05, h * 0.5, cx + k * w * 0.13, h * 0.15)
      g.lineTo(cx + k * w * 0.05 + w * 0.03, h * 0.85)
      g.fill()
    }
  } else {
    // a bird
    g.beginPath()
    g.ellipse(cx, cy, w * 0.25, h * 0.14, -0.2, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.moveTo(cx + w * 0.2, cy - h * 0.08)
    g.lineTo(cx + w * 0.42, cy - h * 0.14)
    g.lineTo(cx + w * 0.22, cy)
    g.fill()
  }
  g.lineWidth = w * 0.015
  g.strokeRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88)
}

/** the Lotería card to find: EL MÚSICO, framed in the classic way */
const loteria: Draw = (g, w, h) => {
  g.fillStyle = '#fbf6e8'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#1b1a1c'
  g.lineWidth = w * 0.03
  g.strokeRect(w * 0.06, h * 0.05, w * 0.88, h * 0.9)
  // the musician: a figure with a guitar, in the card's flat colours
  g.fillStyle = '#e8b48c'
  g.beginPath()
  g.arc(w * 0.5, h * 0.24, w * 0.1, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#1b1a1c'
  g.fillRect(w * 0.34, h * 0.12, w * 0.32, h * 0.05)
  g.fillRect(w * 0.4, h * 0.07, w * 0.2, h * 0.06)
  g.fillStyle = '#e2423b'
  g.fillRect(w * 0.35, h * 0.34, w * 0.3, h * 0.28)
  g.fillStyle = '#2d3a5c'
  g.fillRect(w * 0.36, h * 0.62, w * 0.12, h * 0.16)
  g.fillRect(w * 0.52, h * 0.62, w * 0.12, h * 0.16)
  g.fillStyle = '#b07a45'
  g.beginPath()
  g.ellipse(w * 0.46, h * 0.52, w * 0.13, h * 0.08, 0.4, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#5f3a23'
  g.save()
  g.translate(w * 0.52, h * 0.47)
  g.rotate(-0.9)
  g.fillRect(0, -w * 0.02, w * 0.3, w * 0.04)
  g.restore()
  g.fillStyle = '#1b1a1c'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = font(h * 0.075)
  g.fillText('EL MÚSICO', w / 2, h * 0.87)
}

/** the music room's chalkboard: staves and a few notes */
const staves: Draw = (g, w, h) => {
  g.fillStyle = '#26473a'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#e9efe6'
  g.fillStyle = '#e9efe6'
  g.lineWidth = 2
  for (let s = 0; s < 3; s++) {
    const y0 = h * (0.18 + s * 0.28)
    for (let l = 0; l < 5; l++) {
      g.beginPath()
      g.moveTo(w * 0.05, y0 + l * h * 0.035)
      g.lineTo(w * 0.95, y0 + l * h * 0.035)
      g.stroke()
    }
    for (let k = 0; k < 9; k++) {
      const x = w * (0.14 + k * 0.09)
      const y = y0 + (((k * 7 + s * 3) % 9) * h * 0.035) / 2
      g.beginPath()
      g.ellipse(x, y, h * 0.022, h * 0.016, -0.4, 0, Math.PI * 2)
      g.fill()
      g.fillRect(x + h * 0.018, y - h * 0.11, 2, h * 0.11)
    }
  }
  g.font = font(h * 0.07, 600)
  g.textAlign = 'left'
  g.fillText('Do Re Mi Fa Sol', w * 0.06, h * 0.08)
}

export const PRINTS = {
  taquilla: { px: [512, 128], draw: board('TAQUILLA', '#1f1f23', '#d8b45a', 0.6) },
  auditorio: { px: [1024, 128], draw: board('AUDITORIO CARLOS PRIETO', '#efe4cc', '#2a2622', 0.55, '#c9a24a') },
  cafe: { px: [384, 128], draw: board('CAFÉ', '#1f1f23', '#f0e6d0', 0.6) },
  camerinos: { px: [512, 128], draw: board('CAMERINOS', '#27272c', '#f0e6d0', 0.55) },
  ensayo: { px: [512, 128], draw: board('SALA DE ENSAYO', '#27272c', '#f0e6d0', 0.5) },
  utileria: { px: [512, 128], draw: board('UTILERÍA', '#27272c', '#f0e6d0', 0.55) },
  escuela: { px: [1024, 192], draw: lines('#f4ecdc', '#3b3a36', [['ESCUELA ADOLFO PRIETO', 0.4, 0.34], ['CONARTE · NUEVO LEÓN', 0.78, 0.2]]) },
  danza: { px: [512, 128], draw: board('DANZA', '#c0614a', '#fbf3e6', 0.6) },
  musica: { px: [512, 128], draw: board('MÚSICA', '#c0614a', '#fbf3e6', 0.6) },
  circo: { px: [512, 128], draw: board('TEATRO Y CIRCO', '#c0614a', '#fbf3e6', 0.5) },
  artes: { px: [512, 128], draw: board('ARTES VISUALES', '#c0614a', '#fbf3e6', 0.5) },
  foto: { px: [512, 128], draw: board('FOTO Y CINE', '#c0614a', '#fbf3e6', 0.52) },
  biblioteca: { px: [512, 128], draw: board('BIBLIOTECA', '#c0614a', '#fbf3e6', 0.55) },
  grafica: { px: [512, 128], draw: board('TALLER DE GRÁFICA', '#c0614a', '#fbf3e6', 0.48) },
  oficinas: { px: [512, 128], draw: board('OFICINAS', '#c0614a', '#fbf3e6', 0.55) },
  teatro: { px: [512, 128], draw: board('SALÓN DE TEATRO', '#c0614a', '#fbf3e6', 0.5) },
  expo: { px: [512, 128], draw: board('EXPOSICIÓN', '#c0614a', '#fbf3e6', 0.55) },
  maestros: { px: [512, 128], draw: board('SALA DE MAESTROS', '#c0614a', '#fbf3e6', 0.48) },
  lectura: { px: [512, 128], draw: board('SALA DE LECTURA', '#c0614a', '#fbf3e6', 0.5) },
  talleres: {
    px: [384, 512],
    draw: lines('#2f8fce', '#fbf6e8', [['TALLERES', 0.1, 0.09], ['OTOÑO 2026', 0.19, 0.06], ['teatro', 0.33, 0.065], ['danza', 0.42, 0.065], ['música', 0.51, 0.065], ['cine · circo', 0.6, 0.065], ['fotografía', 0.69, 0.065], ['artes visuales', 0.78, 0.065], ['gráfica', 0.87, 0.065]]),
  },
  recital: { px: [384, 576], draw: posterRecital },
  cuarteto: { px: [384, 576], draw: lines('#e2423b', '#fbf6e8', [['CUARTETO', 0.2, 0.12], ['DE CUERDAS', 0.32, 0.1], ['♪ ♫ ♪', 0.52, 0.16], ['Haydn · Ponce', 0.72, 0.07], ['SÁBADO 19:00', 0.86, 0.07]]) },
  danzaPoster: { px: [384, 576], draw: posterDanza },
  septentrional: { px: [384, 576], draw: lines('#1b1a1c', '#f1e9d6', [['SEPTENTRIONAL', 0.2, 0.08], ['II Encuentro', 0.34, 0.07], ['Nacional', 0.43, 0.07], ['de Gráfica', 0.52, 0.07], ['8 · 9 · 10 OCT', 0.75, 0.08]]) },
  staves: { px: [768, 384], draw: staves },
  loteria: { px: [256, 384], draw: loteria },
  ...Object.fromEntries(Array.from({ length: 12 }, (_, k) => [`painting${k}`, { px: [256, 320], draw: painting(k + 1) }])),
  ...Object.fromEntries(Array.from({ length: 6 }, (_, k) => [`lino${k}`, { px: [192, 256], draw: linocut(k) }])),
} as Record<string, { px: [number, number]; draw: Draw }>

export type PrintKey = keyof typeof PRINTS

/** the atlas: every print packed in shelves on one canvas */
export class Prints {
  private slots = new Map<string, Slot>()
  private pos: number[] = []
  private uv: number[] = []
  private nrm: number[] = []
  readonly texture: THREE.CanvasTexture

  constructor() {
    const cv = trackCanvas(document.createElement('canvas'), 'interior prints')
    cv.width = SIZE
    cv.height = SIZE
    const g = cv.getContext('2d')!
    let x = 0
    let y = 0
    let row = 0
    const entries = Object.entries(PRINTS).sort((a, b) => b[1].px[1] - a[1].px[1])
    for (const [k, { px, draw }] of entries) {
      const [w, h] = px
      if (x + w > SIZE) {
        x = 0
        y += row + 4
        row = 0
      }
      g.save()
      g.translate(x, y)
      g.beginPath()
      g.rect(0, 0, w, h)
      g.clip()
      draw(g, w, h)
      g.restore()
      this.slots.set(k, { x, y, w, h })
      x += w + 4
      row = Math.max(row, h)
    }
    this.texture = new THREE.CanvasTexture(cv)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 8
    this.texture.generateMipmaps = true
    this.texture.minFilter = THREE.LinearMipmapLinearFilter
  }

  /** a print centred on a frame point (u, y, v), w × h m, facing a frame direction (level, or up for one lying flat),
   *  `out` m proud of the surface at that point; `tilt` leans it back (rad) */
  put(key: PrintKey, f: Frame, c: V3, w: number, h: number, face: V3, out = 0.05, tilt = 0) {
    const s = this.slots.get(key)
    if (!s) return
    const n = new THREE.Vector3(...D(f, ...face)).normalize()
    // across: level, to the right as you look at the print; up: the print's up
    let right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n)
    if (right.lengthSq() < 1e-6) right = new THREE.Vector3(...D(f, 1, 0, 0))
    right.normalize()
    let up = new THREE.Vector3().crossVectors(n, right).normalize()
    if (tilt) {
      up = up.applyAxisAngle(right, -tilt)
      n.applyAxisAngle(right, -tilt)
    }
    const C = new THREE.Vector3(...W(f, ...c)).addScaledVector(n, out)
    const corner = (i: number, j: number) => C.clone().addScaledVector(right, (i * w) / 2).addScaledVector(up, (j * h) / 2)
    const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
    const u0 = s.x / SIZE
    const u1 = (s.x + s.w) / SIZE
    const v0 = 1 - (s.y + s.h) / SIZE
    const v1 = 1 - s.y / SIZE
    const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
    for (const k of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(q[k]!.x, q[k]!.y, q[k]!.z)
      this.uv.push(...uvs[k]!)
      this.nrm.push(n.x, n.y, n.z)
    }
  }

  get triangles() {
    return this.pos.length / 9
  }

  mesh() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.computeBoundingSphere()
    const material = new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    return { geometry: g, material }
  }
}
