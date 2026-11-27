// PROTOTYPE — Nave Lewis inside: what's printed (./prints.ts packs them into one atlas): the centre's signs and banners,
// the Lotería cards, papel picado; Egypt's hieroglyph walls, painted tomb walls, the sarcophagi's lids; Mesoamerica's
// Sun Stone, Maya stela, codex pages and stepped-fret frieze. All drawn on canvas in flat, bright paper colours, so
// they read as the piñata world's prints of the real pieces, not photos.
import { FONT, type Prints, fit } from './prints'
import { rng } from './geo'

const TAU = Math.PI * 2
type G = CanvasRenderingContext2D

/** a fascia: the stand's name on its board, a keyline */
export function fasciaPrint(pr: Prints, name: string, bg: string, ink: string, w: number) {
  return pr.def(`fascia:${name}`, [w, 0.8], (g, W, H) => {
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    g.strokeStyle = ink
    g.lineWidth = H * 0.05
    g.strokeRect(H * 0.1, H * 0.1, W - H * 0.2, H - H * 0.2)
    fit(g, name, W / 2, H / 2, W - H * 0.6, H * 0.56, ink)
  }, bg)
}

/** a hanging banner: stacked letters on a bright cloth, a band top and bottom */
export function bannerPrint(pr: Prints, word: string, bg: string, ink: string, size: [number, number]) {
  return pr.def(`banner:${word}:${bg}`, size, (g, W, H) => {
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    g.fillStyle = ink
    g.fillRect(0, H * 0.04, W, H * 0.025)
    g.fillRect(0, H * 0.93, W, H * 0.025)
    const letters = [...word]
    const room = (H * 0.82) / letters.length
    letters.forEach((ch, k) => fit(g, ch, W / 2, H * 0.09 + room * (k + 0.5), W * 0.8, room * 0.92, ink, 900))
  }, bg)
}

/** a sign: words on a board, optionally a smaller line under them */
export function signPrint(pr: Prints, key: string, size: [number, number], bg: string, ink: string, big: string, small?: string, accent?: string) {
  return pr.def(key, size, (g, W, H) => {
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    if (accent) {
      g.fillStyle = accent
      g.fillRect(0, H * 0.86, W, H * 0.14)
    }
    if (small) {
      fit(g, big, W / 2, H * 0.36, W * 0.9, H * 0.48, ink)
      fit(g, small, W / 2, H * 0.7, W * 0.86, H * 0.18, ink, 600)
    } else fit(g, big, W / 2, H * 0.47, W * 0.9, H * 0.66, ink)
  }, bg)
}

/** a Lotería card: the cream border, its number, a picture, its name */
export function loteriaPrint(pr: Prints, name: string, no: string, picture: (g: CanvasRenderingContext2D, W: number, H: number) => void) {
  return pr.def(`loteria:${name}`, [0.6, 0.9], (g, W, H) => {
    g.fillStyle = '#f7efd9'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = '#2a221d'
    g.lineWidth = W * 0.02
    g.strokeRect(W * 0.06, H * 0.05, W * 0.88, H * 0.9)
    g.save()
    g.beginPath()
    g.rect(W * 0.09, H * 0.08, W * 0.82, H * 0.7)
    g.clip()
    picture(g, W, H)
    g.restore()
    fit(g, no, W * 0.2, H * 0.14, W * 0.2, H * 0.08, '#2a221d', 800)
    fit(g, name, W / 2, H * 0.86, W * 0.8, H * 0.09, '#2a221d', 800)
  }, '#f7efd9')
}
export const SUN = (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.fillStyle = '#4fa3d9'
  g.fillRect(0, 0, W, H)
  const [cx, cy, r] = [W / 2, H * 0.43, W * 0.2]
  g.fillStyle = '#f2b51c'
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU
    g.beginPath()
    g.moveTo(cx + Math.cos(a - 0.12) * r, cy + Math.sin(a - 0.12) * r)
    g.lineTo(cx + Math.cos(a) * r * 1.75, cy + Math.sin(a) * r * 1.75)
    g.lineTo(cx + Math.cos(a + 0.12) * r, cy + Math.sin(a + 0.12) * r)
    g.fill()
  }
  g.beginPath()
  g.arc(cx, cy, r * 1.05, 0, TAU)
  g.fillStyle = '#f7d23a'
  g.fill()
  g.fillStyle = '#2a221d'
  for (const dx of [-0.35, 0.35]) {
    g.beginPath()
    g.arc(cx + r * dx, cy - r * 0.15, r * 0.1, 0, TAU)
    g.fill()
  }
  g.lineWidth = r * 0.08
  g.strokeStyle = '#2a221d'
  g.beginPath()
  g.arc(cx, cy + r * 0.1, r * 0.4, 0.2 * Math.PI, 0.8 * Math.PI)
  g.stroke()
}
export const GALLO = (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.fillStyle = '#f0c24a'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#b5172f'
  g.beginPath()
  g.ellipse(W * 0.48, H * 0.48, W * 0.24, H * 0.14, 0, 0, TAU)
  g.fill()
  g.beginPath()
  g.arc(W * 0.66, H * 0.3, W * 0.1, 0, TAU)
  g.fill()
  g.fillStyle = '#2a7a3f'
  g.beginPath()
  g.moveTo(W * 0.28, H * 0.45)
  g.lineTo(W * 0.12, H * 0.25)
  g.lineTo(W * 0.2, H * 0.52)
  g.fill()
  g.fillStyle = '#e2423b'
  g.fillRect(W * 0.62, H * 0.17, W * 0.08, H * 0.05)
}
export const CORAZON = (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.fillStyle = '#f4efe2'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#c2302f'
  const [cx, cy, r] = [W / 2, H * 0.4, W * 0.17]
  g.beginPath()
  g.arc(cx - r * 0.95, cy, r, Math.PI, 0)
  g.arc(cx + r * 0.95, cy, r, Math.PI, 0)
  g.lineTo(cx, cy + r * 2.4)
  g.closePath()
  g.fill()
}

/** papel picado: a coloured tissue flag with cut holes (its transparent pixels) and a scalloped foot */
export function picadoPrint(pr: Prints, color: string) {
  return pr.def(`picado:${color}`, [0.42, 0.56], (g, W, H) => {
    g.fillStyle = color
    g.fillRect(0, 0, W, H * 0.9)
    // the scallops
    for (let k = 0; k < 5; k++) {
      g.beginPath()
      g.arc(W * (0.1 + k * 0.2), H * 0.9, W * 0.1, 0, Math.PI)
      g.fill()
    }
    g.globalCompositeOperation = 'destination-out'
    // a flower in the middle, diamonds round it
    const [cx, cy] = [W / 2, H * 0.46]
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU
      g.beginPath()
      g.ellipse(cx + Math.cos(a) * W * 0.13, cy + Math.sin(a) * W * 0.13, W * 0.07, W * 0.035, a, 0, TAU)
      g.fill()
    }
    g.beginPath()
    g.arc(cx, cy, W * 0.05, 0, TAU)
    g.fill()
    for (const [x, y] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.78], [0.85, 0.78], [0.5, 0.12]] as [number, number][]) {
      g.beginPath()
      g.moveTo(W * x, H * y - W * 0.06)
      g.lineTo(W * x + W * 0.05, H * y)
      g.lineTo(W * x, H * y + W * 0.06)
      g.lineTo(W * x - W * 0.05, H * y)
      g.fill()
    }
    g.globalCompositeOperation = 'source-over'
  })
}
export const MUERTE = (g: G, W: number, H: number) => {
  g.fillStyle = '#5b3b78'
  g.fillRect(0, 0, W, H)
  const [cx, cy] = [W * 0.46, H * 0.28]
  g.fillStyle = '#f4efe2'
  // the skull, the ribs, the arms
  g.beginPath()
  g.arc(cx, cy, W * 0.13, 0, TAU)
  g.fill()
  g.fillRect(cx - W * 0.07, cy + W * 0.08, W * 0.14, W * 0.07)
  for (let k = 0; k < 4; k++) g.fillRect(cx - W * 0.12, cy + W * 0.22 + k * H * 0.05, W * 0.24, H * 0.018)
  g.fillRect(cx - W * 0.015, cy + W * 0.18, W * 0.03, H * 0.38)
  g.fillRect(cx - W * 0.1, cy + H * 0.42, W * 0.04, H * 0.2)
  g.fillRect(cx + W * 0.06, cy + H * 0.42, W * 0.04, H * 0.2)
  g.fillStyle = '#2a221d'
  for (const dx of [-0.05, 0.05]) {
    g.beginPath()
    g.arc(cx + W * dx, cy - W * 0.01, W * 0.035, 0, TAU)
    g.fill()
  }
  // the scythe
  g.strokeStyle = '#8a6a3a'
  g.lineWidth = W * 0.03
  g.beginPath()
  g.moveTo(W * 0.78, H * 0.12)
  g.lineTo(W * 0.72, H * 0.75)
  g.stroke()
  g.fillStyle = '#c9d4dc'
  g.beginPath()
  g.moveTo(W * 0.78, H * 0.12)
  g.quadraticCurveTo(W * 0.45, H * 0.02, W * 0.3, H * 0.16)
  g.quadraticCurveTo(W * 0.5, H * 0.1, W * 0.77, H * 0.18)
  g.fill()
}

// ── Egypt ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const INKS = ['#1f3f8a', '#a8322a', '#2f6e44', '#2a221d', '#c98a1e']

/** one hieroglyph in a cell (x, y, s square), picked by k */
function glyph(g: G, k: number, x: number, y: number, s: number, ink: string) {
  g.fillStyle = ink
  g.strokeStyle = ink
  g.lineWidth = Math.max(1.5, s * 0.07)
  const c = (fx: number, fy: number): [number, number] => [x + s * fx, y + s * fy]
  const disc = (fx: number, fy: number, r: number) => {
    g.beginPath()
    g.arc(...c(fx, fy), s * r, 0, TAU)
    g.fill()
  }
  const poly = (pts: [number, number][], fill = true) => {
    g.beginPath()
    pts.forEach(([a, b], i) => (i ? g.lineTo(...c(a, b)) : g.moveTo(...c(a, b))))
    if (fill) g.fill()
    else g.stroke()
  }
  switch (k % 12) {
    case 0: // a bird (the vulture, the owl)
      g.beginPath()
      g.ellipse(...c(0.5, 0.55), s * 0.26, s * 0.17, -0.3, 0, TAU)
      g.fill()
      disc(0.72, 0.3, 0.1)
      poly([[0.8, 0.28], [0.95, 0.33], [0.8, 0.36]])
      poly([[0.4, 0.68], [0.36, 0.92]], false)
      poly([[0.55, 0.68], [0.56, 0.92]], false)
      poly([[0.25, 0.6], [0.06, 0.72], [0.28, 0.7]])
      break
    case 1: // the eye
      g.beginPath()
      g.ellipse(...c(0.5, 0.42), s * 0.36, s * 0.15, 0, 0, TAU)
      g.stroke()
      disc(0.5, 0.42, 0.09)
      poly([[0.42, 0.56], [0.36, 0.86], [0.5, 0.8]], false)
      break
    case 2: // the ankh
      g.beginPath()
      g.ellipse(...c(0.5, 0.26), s * 0.13, s * 0.17, 0, 0, TAU)
      g.stroke()
      g.fillRect(...c(0.45, 0.42), s * 0.1, s * 0.5)
      g.fillRect(...c(0.24, 0.46), s * 0.52, s * 0.09)
      break
    case 3: // water
      poly([[0.08, 0.5], [0.2, 0.38], [0.32, 0.5], [0.44, 0.38], [0.56, 0.5], [0.68, 0.38], [0.8, 0.5], [0.92, 0.38]], false)
      break
    case 4: // the reed leaf
      g.beginPath()
      g.ellipse(...c(0.5, 0.5), s * 0.1, s * 0.38, 0.2, 0, TAU)
      g.fill()
      break
    case 5: // the sun
      g.beginPath()
      g.arc(...c(0.5, 0.5), s * 0.28, 0, TAU)
      g.stroke()
      disc(0.5, 0.5, 0.07)
      break
    case 6: // the horned viper
      poly([[0.08, 0.7], [0.25, 0.55], [0.42, 0.7], [0.6, 0.55], [0.78, 0.62]], false)
      disc(0.84, 0.6, 0.08)
      break
    case 7: // the hand
      g.fillRect(...c(0.15, 0.48), s * 0.62, s * 0.14)
      g.fillRect(...c(0.7, 0.38), s * 0.1, s * 0.12)
      break
    case 8: // the loaf
      g.beginPath()
      g.arc(...c(0.5, 0.62), s * 0.26, Math.PI, 0)
      g.fill()
      break
    case 9: // a seated figure
      disc(0.42, 0.22, 0.1)
      poly([[0.32, 0.34], [0.58, 0.34], [0.62, 0.66], [0.82, 0.68], [0.82, 0.86], [0.3, 0.86]])
      break
    case 10: // the feather
      g.beginPath()
      g.ellipse(...c(0.5, 0.48), s * 0.08, s * 0.36, 0.15, 0, TAU)
      g.fill()
      break
    default: // the djed pillar
      g.fillRect(...c(0.42, 0.14), s * 0.16, s * 0.74)
      for (const fy of [0.18, 0.28, 0.38]) g.fillRect(...c(0.26, fy), s * 0.48, s * 0.05)
  }
}

/** a cartouche: a rounded frame round a few glyphs */
function cartouche(g: G, x: number, y: number, w: number, h: number, seed: number, ink: string) {
  g.strokeStyle = ink
  g.lineWidth = Math.max(2, w * 0.06)
  g.beginPath()
  g.roundRect(x, y, w, h, w * 0.45)
  g.stroke()
  g.fillRect(x - w * 0.05, y + h - w * 0.08, w * 1.1, w * 0.08)
  const n = Math.max(2, Math.floor(h / w) + 1)
  for (let k = 0; k < n; k++) glyph(g, seed + k * 5, x + w * 0.12, y + w * 0.15 + ((h - w * 0.4) * k) / n, w * 0.76, ink)
}

/** a striding figure in profile, the paintings' way (head and legs side on, shoulders square) */
function figure(g: G, x: number, y: number, h: number, skin: string, cloth: string, crown: string, flip = false) {
  g.save()
  g.translate(x, y)
  if (flip) g.scale(-1, 1)
  const u = h / 10
  g.fillStyle = skin
  g.beginPath()
  g.arc(0, u * 1.2, u * 0.85, 0, TAU)
  g.fill()
  g.fillRect(-u * 1.5, u * 2.2, u * 3, u * 0.7)
  g.fillRect(-u * 0.9, u * 2.6, u * 1.8, u * 2.6)
  g.fillRect(u * 1.3, u * 2.4, u * 2.2, u * 0.5)
  g.fillRect(-u * 0.7, u * 6.6, u * 0.55, u * 3.2)
  g.fillRect(u * 0.4, u * 6.6, u * 0.55, u * 3.2)
  g.fillStyle = cloth
  g.beginPath()
  g.moveTo(-u * 1.0, u * 5.0)
  g.lineTo(u * 1.1, u * 5.0)
  g.lineTo(u * 1.5, u * 6.9)
  g.lineTo(-u * 1.3, u * 6.9)
  g.fill()
  g.fillStyle = crown
  g.beginPath()
  g.moveTo(-u * 0.9, u * 0.5)
  g.lineTo(u * 0.7, u * 0.2)
  g.lineTo(u * 0.4, -u * 0.9)
  g.lineTo(-u * 0.6, -u * 0.6)
  g.fill()
  g.fillRect(-u * 1.1, u * 0.6, u * 0.7, u * 1.8)
  g.fillStyle = '#2a221d'
  g.fillRect(u * 0.35, u * 0.95, u * 0.3, u * 0.18)
  g.restore()
}

/** a hieroglyph wall: columns of glyphs between ruled lines, cartouches among them, and with `figures` a band of
 *  striding figures under a frieze */
export function glyphPrint(pr: Prints, key: string, size: [number, number], seed: number, { bg = '#dfc488', figures = false } = {}) {
  return pr.def(key, size, (g, W, H) => {
    const r = rng(seed)
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    // the frieze and the base band
    g.fillStyle = '#1f3f8a'
    g.fillRect(0, 0, W, H * 0.05)
    g.fillStyle = '#a8322a'
    g.fillRect(0, H * 0.05, W, H * 0.02)
    g.fillStyle = '#2a221d'
    g.fillRect(0, H * 0.95, W, H * 0.05)
    let y0 = H * 0.1
    if (figures) {
      const fh = H * 0.42
      const n = Math.max(2, Math.round(W / (fh * 0.6)))
      for (let k = 0; k < n; k++) {
        const x = ((k + 0.5) / n) * W
        const god = k % 3 === 1
        figure(g, x, H * 0.5, fh, god ? '#2f6e44' : '#b56a3c', '#f4efe2', god ? '#f0c54a' : '#1f3f8a', k % 2 === 1)
      }
      y0 = H * 0.08
      // the text over them
      const cs = H * 0.08
      for (let x = cs * 0.4; x < W - cs; x += cs * 1.1) glyph(g, Math.floor(r() * 12), x, y0, cs, INKS[Math.floor(r() * 4)]!)
      return
    }
    const cw = Math.max(16, Math.min(W / 6, H * 0.12))
    const cols = Math.floor(W / cw)
    for (let i = 0; i < cols; i++) {
      const x = i * cw + (W - cols * cw) / 2
      g.fillStyle = '#5a3f22'
      g.fillRect(x, y0, Math.max(1, cw * 0.03), H * 0.83)
      let y = y0 + cw * 0.1
      while (y < H * 0.92 - cw) {
        if (r() < 0.07 && y < H * 0.92 - cw * 3) {
          cartouche(g, x + cw * 0.15, y, cw * 0.7, cw * 2.6, Math.floor(r() * 50), '#a8322a')
          y += cw * 2.8
        } else {
          glyph(g, Math.floor(r() * 12), x + cw * 0.1, y, cw * 0.8, INKS[Math.floor(r() * INKS.length)]!)
          y += cw * 0.85
        }
      }
    }
  }, bg)
}

/** an anthropoid coffin's outline from its feet to its head: [along (m, from its middle), half its width (m)] */
export const COFFIN: [number, number][] = [
  [-1.05, 0.15], [-0.85, 0.15], [-0.3, 0.22], [0.15, 0.27], [0.55, 0.31], [0.7, 0.24], [0.78, 0.27], [0.95, 0.25], [1.05, 0.16],
]
export const COFFIN_W = 0.62
export const COFFIN_L = 2.1

/** a sarcophagus's lid, seen from above (its head toward +x): the gold face, the striped headcloth, the broad collar,
 *  the crossed arms, columns of text down the legs */
export function lidPrint(pr: Prints, k: number) {
  const pal = [['#e3b23c', '#2350a8'], ['#d79a3a', '#1f6f6a'], ['#e3b23c', '#a8322a']][k % 3]!
  return pr.def(`lid:${k}`, [2.1, 0.62], (g, W, H) => {
    const [gold, blue] = pal
    // (clipped to the coffin's outline: the rest of the card is clear)
    const px = (x: number) => ((x + COFFIN_L / 2) / COFFIN_L) * W
    const py = (y: number) => H / 2 - (y / (COFFIN_W / 2)) * (H / 2)
    g.beginPath()
    COFFIN.forEach(([x, hw], i) => (i ? g.lineTo(px(x), py(hw)) : g.moveTo(px(x), py(hw))))
    for (const [x, hw] of [...COFFIN].reverse()) g.lineTo(px(x), py(-hw))
    g.closePath()
    g.clip()
    g.fillStyle = gold!
    g.fillRect(0, 0, W, H)
    // the headcloth's stripes at the head end, the face
    for (let i = 0; i < 9; i++) {
      g.fillStyle = i % 2 ? gold! : blue!
      g.fillRect(W * 0.8, (H * i) / 9, W * 0.2, H / 9)
    }
    g.fillStyle = '#e8b880'
    g.beginPath()
    g.ellipse(W * 0.9, H * 0.5, W * 0.06, H * 0.22, 0, 0, TAU)
    g.fill()
    g.fillStyle = '#2a221d'
    g.fillRect(W * 0.91, H * 0.38, W * 0.02, H * 0.06)
    g.fillRect(W * 0.91, H * 0.56, W * 0.02, H * 0.06)
    // the broad collar's bands
    const bands = ['#2350a8', '#a8322a', '#2f6e44', '#e3b23c', '#2350a8']
    bands.forEach((c, i) => {
      g.fillStyle = c
      g.fillRect(W * (0.74 - i * 0.03), H * 0.05, W * 0.025, H * 0.9)
    })
    // the crossed arms and the crook and flail
    g.fillStyle = '#c98a1e'
    g.fillRect(W * 0.52, H * 0.15, W * 0.12, H * 0.14)
    g.fillRect(W * 0.52, H * 0.71, W * 0.12, H * 0.14)
    g.fillStyle = blue!
    g.fillRect(W * 0.46, H * 0.25, W * 0.2, H * 0.06)
    g.fillRect(W * 0.46, H * 0.69, W * 0.2, H * 0.06)
    // a winged goddess over the legs, then a column of text
    g.fillStyle = blue!
    g.beginPath()
    g.moveTo(W * 0.42, H * 0.5)
    g.lineTo(W * 0.34, H * 0.05)
    g.lineTo(W * 0.3, H * 0.5)
    g.lineTo(W * 0.34, H * 0.95)
    g.fill()
    g.fillStyle = '#f4efe2'
    g.fillRect(W * 0.04, H * 0.42, W * 0.24, H * 0.16)
    for (let i = 0; i < 6; i++) glyph(g, i * 7 + k, W * (0.05 + i * 0.038), H * 0.43, H * 0.14, '#1f3f8a')
  })
}

// ── Mesoamerica ───────────────────────────────────────────────────────────────────────────────────────────────────

/** the Aztec Sun Stone: the face of the sun at the centre, the four movements round it, the day signs' ring, the sun's
 *  rays, the two fire serpents round the rim (a circle on a clear square: its corners are cut away) */
export function sunStonePrint(pr: Prints) {
  return pr.def('sun-stone', [3.6, 3.6], (g, W) => {
    const c = W / 2
    const R = W / 2 - 2
    const ring = (r: number, fill: string, line = '#3a3733') => {
      g.beginPath()
      g.arc(c, c, r, 0, TAU)
      g.fillStyle = fill
      g.fill()
      g.strokeStyle = line
      g.lineWidth = W * 0.006
      g.stroke()
    }
    ring(R, '#8f8a80')
    // the fire serpents' bodies: segment marks round the rim
    g.strokeStyle = '#4a4640'
    g.lineWidth = W * 0.008
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * TAU
      g.beginPath()
      g.moveTo(c + Math.cos(a) * R * 0.86, c + Math.sin(a) * R * 0.86)
      g.lineTo(c + Math.cos(a) * R * 0.98, c + Math.sin(a) * R * 0.98)
      g.stroke()
    }
    ring(R * 0.84, '#9a958a')
    // the rays: eight points
    g.fillStyle = '#b5a98f'
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU - Math.PI / 2
      g.beginPath()
      g.moveTo(c + Math.cos(a) * R * 0.84, c + Math.sin(a) * R * 0.84)
      g.lineTo(c + Math.cos(a + 0.12) * R * 0.62, c + Math.sin(a + 0.12) * R * 0.62)
      g.lineTo(c + Math.cos(a - 0.12) * R * 0.62, c + Math.sin(a - 0.12) * R * 0.62)
      g.fill()
    }
    ring(R * 0.6, '#8c877d')
    // the twenty day signs
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * TAU - Math.PI / 2
      const [x, y] = [c + Math.cos(a) * R * 0.53, c + Math.sin(a) * R * 0.53]
      g.save()
      g.translate(x, y)
      g.rotate(a + Math.PI / 2)
      g.fillStyle = k % 4 === 0 ? '#c98a4e' : k % 4 === 2 ? '#3f9a8f' : '#a8a296'
      g.fillRect(-R * 0.06, -R * 0.06, R * 0.12, R * 0.12)
      g.strokeStyle = '#3a3733'
      g.strokeRect(-R * 0.06, -R * 0.06, R * 0.12, R * 0.12)
      g.fillStyle = '#3a3733'
      g.beginPath()
      g.arc(0, 0, R * 0.025, 0, TAU)
      g.fill()
      g.restore()
    }
    ring(R * 0.45, '#9d978b')
    // Nahui Ollin: the four squares of the past suns round the face
    g.fillStyle = '#b84a3a'
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + Math.PI / 4
      g.fillRect(c + Math.cos(a) * R * 0.3 - R * 0.09, c + Math.sin(a) * R * 0.3 - R * 0.09, R * 0.18, R * 0.18)
    }
    // Tonatiuh's face
    ring(R * 0.2, '#d9b27a')
    g.fillStyle = '#2a221d'
    for (const dx of [-0.07, 0.07]) g.fillRect(c + R * dx - R * 0.03, c - R * 0.06, R * 0.06, R * 0.03)
    g.fillStyle = '#b5172f'
    g.beginPath()
    g.moveTo(c - R * 0.04, c + R * 0.06)
    g.lineTo(c + R * 0.04, c + R * 0.06)
    g.lineTo(c, c + R * 0.17)
    g.fill()
    // (cut the square's corners away)
    g.globalCompositeOperation = 'destination-in'
    g.beginPath()
    g.arc(c, c, R, 0, TAU)
    g.fill()
    g.globalCompositeOperation = 'source-over'
  })
}

/** a Maya stela's face: a ruler in relief under a towering plumed headdress, glyph blocks down both edges */
export function stelaPrint(pr: Prints, side: number) {
  return pr.def(`stela:${side}`, [1.8, 4.2], (g, W, H) => {
    const r = rng(side + 3)
    g.fillStyle = '#a59d8f'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = '#5a554c'
    g.lineWidth = W * 0.012
    // the glyph blocks
    const bw = W * 0.22
    for (const x of [W * 0.03, W * 0.75]) {
      for (let y = H * 0.03; y < H * 0.95 - bw; y += bw * 1.05) {
        g.fillStyle = '#b7af9f'
        g.beginPath()
        g.roundRect(x, y, bw, bw, bw * 0.25)
        g.fill()
        g.stroke()
        g.fillStyle = '#6e685d'
        g.beginPath()
        g.arc(x + bw * (0.3 + r() * 0.4), y + bw * (0.3 + r() * 0.4), bw * 0.12, 0, TAU)
        g.fill()
        g.fillRect(x + bw * 0.2, y + bw * 0.7, bw * 0.6, bw * 0.08)
      }
    }
    // the ruler: headdress plumes, face, the ceremonial bar across the chest, the skirt, the feet
    const cx = W * 0.5
    g.fillStyle = '#c4bcad'
    for (let k = -3; k <= 3; k++) {
      g.beginPath()
      g.ellipse(cx + k * W * 0.055, H * 0.13, W * 0.04, H * 0.1, k * 0.25, 0, TAU)
      g.fill()
      g.stroke()
    }
    g.beginPath()
    g.arc(cx, H * 0.27, W * 0.1, 0, TAU)
    g.fill()
    g.stroke()
    g.fillRect(cx - W * 0.13, H * 0.33, W * 0.26, H * 0.3)
    g.strokeRect(cx - W * 0.13, H * 0.33, W * 0.26, H * 0.3)
    g.fillStyle = '#d0c8b9'
    g.fillRect(cx - W * 0.22, H * 0.42, W * 0.44, H * 0.04)
    g.strokeRect(cx - W * 0.22, H * 0.42, W * 0.44, H * 0.04)
    g.fillStyle = '#c4bcad'
    g.beginPath()
    g.moveTo(cx - W * 0.15, H * 0.63)
    g.lineTo(cx + W * 0.15, H * 0.63)
    g.lineTo(cx + W * 0.18, H * 0.78)
    g.lineTo(cx - W * 0.18, H * 0.78)
    g.fill()
    g.stroke()
    g.fillRect(cx - W * 0.1, H * 0.78, W * 0.07, H * 0.14)
    g.fillRect(cx + W * 0.03, H * 0.78, W * 0.07, H * 0.14)
    g.fillStyle = '#6e685d'
    g.fillRect(cx - W * 0.04, H * 0.26, W * 0.03, H * 0.008)
  }, '#a59d8f')
}

/** a codex page: ruled registers, gods and lords in profile in flat red, turquoise, ochre and black, day counts in dots */
export function codexPrint(pr: Prints, seed: number) {
  return pr.def(`codex:${seed}`, [3, 2.4], (g, W, H) => {
    const r = rng(seed + 11)
    g.fillStyle = '#efe4cc'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = '#b8322a'
    g.lineWidth = H * 0.012
    g.strokeRect(W * 0.02, H * 0.03, W * 0.96, H * 0.94)
    g.beginPath()
    g.moveTo(W * 0.02, H * 0.5)
    g.lineTo(W * 0.98, H * 0.5)
    g.stroke()
    const cols = ['#b8322a', '#2a9d8f', '#e0a53a', '#2a221d', '#3f6fb0']
    for (const reg of [0, 1]) {
      const y = H * (0.06 + reg * 0.47)
      const n = 2 + Math.floor(r() * 2)
      for (let k = 0; k < n; k++) {
        const x = W * (0.08 + (k * 0.86) / n)
        const fw = (W * 0.86) / n
        const pick = () => cols[Math.floor(r() * cols.length)]!
        // a seated lord: the plumed headdress, the head, the body, the speech scroll
        g.fillStyle = pick()
        g.fillRect(x + fw * 0.15, y + H * 0.02, fw * 0.3, H * 0.07)
        g.fillStyle = '#d9a070'
        g.fillRect(x + fw * 0.18, y + H * 0.09, fw * 0.22, H * 0.1)
        g.fillStyle = pick()
        g.fillRect(x + fw * 0.12, y + H * 0.19, fw * 0.34, H * 0.16)
        g.fillStyle = pick()
        g.fillRect(x + fw * 0.1, y + H * 0.35, fw * 0.42, H * 0.05)
        g.strokeStyle = '#2a221d'
        g.lineWidth = H * 0.008
        g.strokeRect(x + fw * 0.12, y + H * 0.09, fw * 0.34, H * 0.31)
        g.beginPath()
        g.arc(x + fw * 0.55, y + H * 0.12, H * 0.03, 0, Math.PI * 1.5)
        g.stroke()
        // a day sign and its count in dots
        g.fillStyle = pick()
        g.fillRect(x + fw * 0.62, y + H * 0.22, fw * 0.24, H * 0.1)
        g.strokeRect(x + fw * 0.62, y + H * 0.22, fw * 0.24, H * 0.1)
        const dots = 1 + Math.floor(r() * 5)
        g.fillStyle = '#2a221d'
        for (let d = 0; d < dots; d++) {
          g.beginPath()
          g.arc(x + fw * (0.64 + d * 0.05), y + H * 0.36, H * 0.012, 0, TAU)
          g.fill()
        }
      }
    }
  }, '#efe4cc')
}

/** the stepped fret (xicalcoliuhqui), cream on red ochre, a band of it */
export function grecaPrint(pr: Prints, size: [number, number]) {
  return pr.def(`greca:${size.join('x')}`, size, (g, W, H) => {
    g.fillStyle = '#a8322a'
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#efe4cc'
    g.fillRect(0, 0, W, H * 0.08)
    g.fillRect(0, H * 0.92, W, H * 0.08)
    const s = H * 0.84
    const n = Math.max(1, Math.round(W / s))
    const w = W / n
    const u = s / 6
    for (let k = 0; k < n; k++) {
      const x = k * w
      const y = H * 0.08
      // the step and the hook
      g.fillRect(x, y + u * 5, w, u)
      g.fillRect(x, y + u * 4, u * 2, u)
      g.fillRect(x + u, y + u * 3, u * 2, u)
      g.fillRect(x + u * 2, y + u * 2, u * 2, u)
      g.fillRect(x + u * 3, y, u, u * 3)
      g.fillRect(x + u * 3, y, w * 0.5, u)
      g.fillRect(x + w * 0.5 + u * 2, y + u, u, u * 3)
      g.fillRect(x + u * 5, y + u * 3, u * 2, u)
    }
  }, '#a8322a')
}

/** a title board: the exhibition's name, its subtitle, in the room's colours */
export function titlePrint(pr: Prints, key: string, size: [number, number], bg: string, ink: string, big: string, small: string) {
  return pr.def(key, size, (g, W, H) => {
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    g.strokeStyle = ink
    g.lineWidth = H * 0.03
    g.strokeRect(H * 0.08, H * 0.08, W - H * 0.16, H - H * 0.16)
    g.font = `800 ${H * 0.4}px ${FONT}`
    fit(g, big, W / 2, H * 0.42, W * 0.86, H * 0.42, ink, 900)
    fit(g, small, W / 2, H * 0.74, W * 0.8, H * 0.15, ink, 600)
  }, bg)
}
