// PROTOTYPE — Horno 3 · D (Cartón): the blast furnace as a skilled corrugated-cardboard model. Every cut edge shows its
// flutes (laminated boards show a band per board); the pavilion is stacked board rings (the louvres) under a contour
// roof of stepped boards; the furnace is kraft paper crumpled over a turned armature, banded with board rings; the pipes
// are spiral-wound tubes; the trusses are lattices cut from one board; brown packing tape along the seams and hips; a
// few painted accents: rust-orange railings and skip bridge, a black A-frame, charcoal downcomers. See ./d/card.ts (the
// kit and its material) and ./d/pieces.ts (lattice, railing, platform, stairs, louvres).
import * as THREE from 'three'
import type { BuildingVariant } from '../../types'
import { BOARD, Card, type P2, TAPE, UP, acetateMaterial, beam, box, cardMaterial, hslab, lathe, ngon, offsetPoly, panel, rng, smoothPath, square, tape, tapeBand, tapeRing, tone, tube } from './d/card'
import { lattice, louvres, platform, railing, zigzag } from './d/pieces'

const KRAFT = ['#b98a5a', '#c49766', '#a97c4f', '#cfa676', '#b48451']
const GREYBOARD = ['#6f6961', '#655f58', '#777067']
const WRAP = '#74492c'
/** the tower's boards: a darker, rust-brown recycled board */
const BROWN = ['#8a5c3a', '#7c5134', '#946443']
const RUST = '#c2602b'
const BLACK = '#2c2724'
const CHAR = '#45403b'
const DARK = '#3a322c'

/** the furnace's axis (x, z) */
const F: P2 = [6, -6]
/** the museum pavilion's footprint (x, z): faceted, wrapping the furnace's base on the south and west */
const PAV: P2[] = [
  [-20, -18],
  [-8, -30],
  [14, -28],
  [28, -12],
  [30, 10],
  [18, 28],
  [-6, 32],
  [-18, 22],
  [-24, 2],
]
const WALL = 11
const lerp2 = (p: P2, q: P2, s: number): P2 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function build() {
  const r = rng(314159)
  const kraft = () => tone(KRAFT[Math.floor(r() * KRAFT.length)]!, r, 0.06)
  const c = new Card()
  const glass = new Card()
  const rail = { color: RUST, paint: true }

  // ── the pavilion ────────────────────────────────────────────────────────────────────────────────────────────────
  // the dark wall behind the louvres
  for (let i = 0; i < PAV.length; i++) {
    const a = PAV[i]!
    const b = PAV[(i + 1) % PAV.length]!
    panel(c, V(a[0], 0, a[1]), V(b[0], 0, b[1]), UP, WALL + 0.3, 0.5, { color: DARK, paint: true })
  }
  louvres(c, PAV, 0.5, WALL, { depth: 1.3, t: BOARD, gap: 0.32, color: GREYBOARD[0]!, tones: (i) => tone(GREYBOARD[i % GREYBOARD.length]!, r, 0.04) })
  // the contour roof: stepped boards shrinking toward the furnace, a clerestory band of louvres, more steps
  const eave = offsetPoly(PAV, 1.8)
  const layer = (s: number) => eave.map((p) => lerp2(p, F, s))
  const n1 = 12
  let y = WALL
  const hips: THREE.Vector3[][] = eave.map(() => [])
  for (let i = 0; i < n1; i++) {
    const p = layer((i / n1) * 0.3)
    hslab(c, p, y, BOARD, { color: tone(KRAFT[i % 2 ? 2 : 4]!, r, 0.03), bottom: i === 0 })
    p.forEach((q, k) => (i === 0 || i === n1 - 1) && hips[k]!.push(V(q[0], y + BOARD, q[1])))
    y += BOARD
  }
  const clear = layer(0.325)
  const yc0 = y
  const yc1 = y + 2.4
  for (let i = 0; i < clear.length; i++) {
    const a = clear[i]!
    const b = clear[(i + 1) % clear.length]!
    panel(c, V(a[0], yc0 - 0.2, a[1]), V(b[0], yc0 - 0.2, b[1]), UP, yc1 - yc0 + 0.4, 0.4, { color: DARK, paint: true })
  }
  louvres(c, clear, yc0 + 0.1, yc1, { depth: 0.7, t: BOARD * 0.7, gap: 0.3, color: GREYBOARD[1]!, tones: (i) => tone(GREYBOARD[(i + 1) % 3]!, r, 0.04) })
  y = yc1
  const n2 = 7
  const hips2: THREE.Vector3[][] = eave.map(() => [])
  for (let i = 0; i < n2; i++) {
    const p = layer(0.31 + (i / (n2 - 1)) * 0.26)
    hslab(c, p, y, BOARD, { color: tone(KRAFT[i % 2 ? 2 : 4]!, r, 0.03), bottom: i === 0 })
    p.forEach((q, k) => (i === 0 || i === n2 - 1) && hips2[k]!.push(V(q[0], y + BOARD, q[1])))
    y += BOARD
  }
  // packing tape down every hip, nosing to nosing
  for (const hs of [hips, hips2])
    for (const [a, b] of hs) {
      if (!a || !b) continue
      const d = b.clone().sub(a)
      const out = new THREE.Vector3(a.x - F[0], 0, a.z - F[1]).normalize()
      const n = out.clone().multiplyScalar(d.y).addScaledVector(UP, Math.hypot(d.x, d.z)).normalize()
      tape(c, [a.clone().addScaledVector(n, 0.12), b.clone().addScaledVector(n, 0.12)], [n, n], 1.1)
    }
  // vertical tape seams down the louvred walls, at every corner
  for (const q of offsetPoly(PAV, 1.3 + 0.02)) {
    const out = new THREE.Vector3(q[0] - F[0], 0, q[1] - F[1]).normalize()
    tape(c, [V(q[0], 0.3, q[1]), V(q[0], WALL, q[1])], [out, out], 0.9)
  }

  // the entrance: a taped cardboard box on the south facet, acetate windows, the horno³ sign and banners
  {
    const a = PAV[5]!
    const b = PAV[6]!
    const mid = V((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2)
    const out = V(b[0] - a[0], 0, b[1] - a[1]).cross(UP).normalize()
    if (out.dot(V(mid.x - F[0], 0, mid.z - F[1])) < 0) out.negate()
    // left to right as seen from the plaza
    const along = new THREE.Vector3().crossVectors(UP, out).normalize()
    const L = 20
    const D = 7
    const H = 6.5
    const O = mid.clone().addScaledVector(along, -L / 2).addScaledVector(out, 1.45)
    const at = (u: number, h: number, d: number) => O.clone().addScaledVector(along, u).addScaledVector(UP, h).addScaledVector(out, d)
    const P = (u: number, d: number): P2 => {
      const p = at(u, 0, d)
      return [p.x, p.z]
    }
    const k = kraft()
    // walls: front (with the window band cut out), ends, top lid
    const winY0 = 1.2
    const winY1 = 4.4
    const W0 = 8
    const W1 = 15.6
    const f = panel(c, at(0, 0, D), at(L, 0, D), UP, H, BOARD, {
      color: k,
      holes: [
        [
          [W0, winY0],
          [W1, winY0],
          [W1, winY1],
          [W0, winY1],
        ],
      ],
    })
    void f
    panel(c, at(0, 0, 0), at(0, 0, D), UP, H, BOARD, { color: k })
    panel(c, at(L, 0, D), at(L, 0, 0), UP, H, BOARD, { color: k })
    hslab(c, [P(-0.2, -0.2), P(L + 0.2, -0.2), P(L + 0.2, D + 0.3), P(-0.2, D + 0.3)], H, BOARD, { color: tone(KRAFT[3]!, r, 0.03) })
    // the lid's H of tape: along the middle, over the front and back edges
    tape(c, [at(-0.25, H + BOARD, D / 2), at(L + 0.25, H + BOARD, D / 2)], [UP, UP], 1.2)
    for (const u of [0.25, L - 0.25]) {
      const n = along.clone().multiplyScalar(u < 1 ? -1 : 1)
      tape(c, [at(u < 1 ? -0.25 : L + 0.25, H + BOARD, D / 2), at(u < 1 ? -0.25 : L + 0.25, H - 1.5, D / 2)], [n, n], 1.2)
    }
    // the window: acetate behind board mullions, and a dark interior behind it
    panel(c, at(0.6, 0, D - 2.5), at(L - 0.6, 0, D - 2.5), UP, H - 0.2, 0.2, { color: DARK, paint: true })
    const gw = at(0, 0, D - BOARD * 0.5)
    panel(glass, gw.clone().addScaledVector(along, W0), gw.clone().addScaledVector(along, W1), UP, winY1, 0.04, { color: '#ffffff' })
    for (let u = W0 + 1.9; u < W1 - 0.5; u += 1.9) beam(c, at(u, winY0, D + 0.05), at(u, winY1, D + 0.05), 0.3, 0.3, { color: tone(KRAFT[0]!, r, 0.05), up: along })
    // the door: a darker opening with a taped frame
    panel(c, at(16.4, 0, D + 0.02), at(19, 0, D + 0.02), UP, 3.4, 0.1, { color: '#241e1a', paint: true })
    // the sign: a black board, cut-card letters "horno³" in orange, standing on the lid's front edge
    const sx = 4.5
    const sy = H + BOARD + 0.2
    const SW = 10.5
    const SH = 2.6
    panel(c, at(sx, sy, D + 0.1), at(sx + SW, sy, D + 0.1), UP, SH, BOARD, { color: BLACK, paint: true })
    const ch = 1.5
    const strokes: [number, number, number, number, P2[][]?][] = [
      // h
      [0, 0, 0.26, 1.25],
      [0, 0.62, 0.8, 0.88],
      [0.56, 0, 0.8, 0.88],
      // o
      [1.05, 0, 1.85, 0.88, [[[1.3, 0.24], [1.6, 0.24], [1.6, 0.64], [1.3, 0.64]]]],
      // r
      [2.1, 0, 2.36, 0.88],
      [2.1, 0.62, 2.75, 0.88],
      // n
      [2.95, 0, 3.21, 0.88],
      [2.95, 0.62, 3.75, 0.88],
      [3.51, 0, 3.75, 0.88],
      // o
      [4.0, 0, 4.8, 0.88, [[[4.25, 0.24], [4.55, 0.24], [4.55, 0.64], [4.25, 0.64]]]],
      // ³
      [5.0, 1.3, 5.45, 1.42],
      [5.0, 1.07, 5.45, 1.19],
      [5.0, 0.84, 5.45, 0.96],
      [5.33, 0.84, 5.45, 1.42],
    ]
    const lx = sx + 0.9
    const ly = sy + 0.55
    const letters = { color: '#e8872c', paint: true }
    for (const [x0, y0, x1, y1, holes] of strokes) {
      const s = ch / 1.25
      const base = at(lx + x0 * s, ly, D + 0.1 + BOARD / 2 + 0.12)
      panel(c, base, at(lx + x1 * s, ly, D + 0.1 + BOARD / 2 + 0.12), UP, (y1 - y0) * s, 0.25, {
        ...letters,
        poly: [
          [0, y0 * s],
          [(x1 - x0) * s, y0 * s],
          [(x1 - x0) * s, y1 * s],
          [0, y1 * s],
        ],
        holes: holes?.map((h) => h.map(([hx, hy]) => [(hx - x0) * s, hy * s] as P2)),
      })
    }
    // printed on the box, as boxes are: "this way up" arrows in black ink, and a red FRÁGIL-style stamp band
    const ink = { color: '#1e1a17', paint: true }
    const arrows = (u0: number, h0: number, d: number, s: number) => {
      for (const du of [0, 0.75 * s]) {
        const ax = u0 + du
        panel(c, at(ax, h0, d), at(ax + 0.5 * s, h0, d), UP, 1.6 * s, 0.06, {
          ...ink,
          poly: [
            [0.17 * s, 0],
            [0.33 * s, 0],
            [0.33 * s, 1.0 * s],
            [0.5 * s, 1.0 * s],
            [0.25 * s, 1.5 * s],
            [0, 1.0 * s],
            [0.17 * s, 1.0 * s],
          ],
        })
      }
      panel(c, at(u0 - 0.05 * s, h0 - 0.28 * s, d), at(u0 + 1.3 * s, h0 - 0.28 * s, d), UP, 0.14 * s, 0.06, ink)
    }
    arrows(W1 + 0.2, 4.9, D + BOARD / 2 + 0.03, 0.75)
    // an orange underline strip, as the real sign has
    panel(c, at(sx + 0.5, sy + 0.2, D + 0.1 + BOARD / 2 + 0.12), at(sx + SW - 0.5, sy + 0.2, D + 0.1 + BOARD / 2 + 0.12), UP, 0.18, 0.2, letters)
    // the banners: painted card strips hung from the lid's edge
    const banners = ['#e0457b', '#f2c230', '#8cc63f', '#ee6a3c', '#2f86d6']
    banners.forEach((col, i) => {
      const u = 0.8 + i * 1.45
      panel(c, at(u, 1.0, D + 0.35), at(u + 1.05, 1.0, D + 0.35), UP, H - 1.4, 0.14, { color: col, paint: true })
    })
  }

  // ── the furnace ─────────────────────────────────────────────────────────────────────────────────────────────────
  const [fx, fz] = F
  const prof: P2[] = [
    [7.2, 0],
    [7.2, 15],
    [7.6, 18],
    [8.4, 23.5],
    [8.4, 26],
    [7.2, 27.5],
    [6.6, 29],
    [5.8, 38],
    [5.3, 44],
    [4.4, 45.5],
    [3.2, 48],
    [2.4, 48.6],
    [0, 48.7],
  ]
  lathe(c, fx, fz, prof, { color: WRAP, sides: 30, jitter: 0.38, ring: 2.2 })
  const rAt = (yy: number) => {
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i]!
      const [r1, y1] = prof[i + 1]!
      if (yy >= y0 && yy <= y1) return r0 + ((r1 - r0) * (yy - y0)) / (y1 - y0 || 1)
    }
    return 0
  }
  // board bands round the bosh and shaft (their flutes facing out)
  for (const yy of [19.5, 22, 24.4, 31, 35.5, 40]) {
    const rr = rAt(yy + 0.3)
    hslab(c, ngon(fx, fz, rr + 0.75, 26), yy, BOARD, { color: tone(KRAFT[3]!, r, 0.05) }, [ngon(fx, fz, Math.max(0.5, rr - 0.6), 26)])
  }
  // short strips of tape holding the wrapped paper down, stuck on at odd angles
  for (let k = 0; k < 16; k++) {
    const y0 = 27 + r() * 17
    const a0 = r() * Math.PI * 2
    const len = 2.5 + r() * 2
    const tilt = (r() - 0.5) * 1.6
    const pts: THREE.Vector3[] = []
    const ns: THREE.Vector3[] = []
    for (let i = 0; i <= 4; i++) {
      const yy = y0 + (tilt * i) / 4
      const rr = rAt(yy) + 0.2
      const a = a0 + ((len / rr) * i) / 4
      pts.push(V(fx + Math.cos(a) * rr, yy, fz + Math.sin(a) * rr))
      ns.push(V(Math.cos(a), 0, Math.sin(a)))
    }
    tape(c, pts, ns, 0.8)
  }
  tapeRing(c, fx, fz, 28.3, rAt(28.3) + 0.2, 1.0)
  tapeRing(c, fx, fz, 43, rAt(43) + 0.2, 1.0)
  // the bustle pipe and its tuyere drops
  const bustle: THREE.Vector3[] = []
  for (let j = 0; j <= 30; j++) {
    const a = (j / 30) * Math.PI * 2
    bustle.push(V(fx + Math.cos(a) * 10.6, 26.8, fz + Math.sin(a) * 10.6))
  }
  tube(c, bustle, 1.0, { color: CHAR, paint: true, sides: 10 })
  for (let j = 0; j < 12; j++) {
    const a = ((j + 0.5) / 12) * Math.PI * 2
    const P = (rr: number, yy: number) => V(fx + Math.cos(a) * rr, yy, fz + Math.sin(a) * rr)
    tube(c, smoothPath([P(10.6, 26.8), P(10.5, 25.4), P(9.7, 24.4), P(8.3, 24.2)], 0.6), 0.34, { color: tone(KRAFT[1]!, r, 0.05), sides: 6 })
  }

  // ── the steel frame: posts, platforms, bracing, stairs ──────────────────────────────────────────────────────────
  const post = { color: tone(BROWN[1]!, r, 0.04) }
  const PH = 8.5
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const f = beam(c, V(fx + sx * PH, 0, fz + sz * PH), V(fx + sx * PH, 62, fz + sz * PH), 1.1, 1.1, { ...post, up: V(1, 0, 0) })
    for (const s of [14, 33, 52]) tapeBand(c, f, s, 1.1, 1.1, 0.8)
  }
  const deck = () => ({ color: tone(BROWN[Math.floor(r() * 3)]!, r, 0.05) })
  const stairX = fx - 2
  const gapAt = (zEdge: number): [number, number, number] => [stairX - 1.5, zEdge, 1.4]
  const levels = [28, 36, 45, 54, 62]
  const P1 = square(fx, fz, 14)
  const P2o = ngon(fx, fz, 14, 8, Math.PI / 8)
  const P3 = square(fx, fz, 10.5)
  const P4 = ngon(fx, fz, 13.5, 8, Math.PI / 8)
  const P5 = square(fx, fz, 10.5)
  const apo = (rr: number) => rr * Math.cos(Math.PI / 8)
  platform(c, P1, levels[0]!, deck(), { ...rail, gaps: [gapAt(fz + 14)] })
  platform(c, P2o, levels[1]!, deck(), { ...rail, gaps: [gapAt(fz + apo(14))] })
  platform(c, P3, levels[2]!, deck(), { ...rail, gaps: [gapAt(fz + 10.5)] })
  platform(c, P4, levels[3]!, deck(), { ...rail, gaps: [gapAt(fz + apo(13.5))] })
  platform(c, P5, levels[4]!, deck(), { ...rail, gaps: [gapAt(fz + 10.5)] })
  // under the big first deck: board brackets from the posts
  for (const [sx, sz] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const) {
    const base = V(fx + sx * PH, 20, fz + sz * PH)
    const tip = V(fx + sx * 13.6, 27, fz + sz * 13.6)
    if (sx === 0) base.x = tip.x = fx
    beam(c, base, tip, 0.8, 0.55, { color: tone(BROWN[0]!, r, 0.04) })
  }
  // lattice bracing on the tower's west and north faces
  for (const [y0, y1] of [
    [28, 36],
    [36, 45],
    [45, 54],
    [54, 62],
  ] as const) {
    const h = y1 - y0 - 1.1
    lattice(c, V(fx - PH, y0, fz + PH), V(fx - PH, y0, fz - PH), UP, h, 2, 0.8, 0.4, { color: tone(BROWN[2]!, r, 0.05) })
    lattice(c, V(fx - PH, y0, fz - PH), V(fx + PH, y0, fz - PH), UP, h, 2, 0.8, 0.4, { color: tone(BROWN[2]!, r, 0.05) })
    if (y0 < 54) lattice(c, V(fx + PH, y0, fz - PH), V(fx + PH, y0, fz + PH), UP, h, 2, 0.8, 0.4, { color: tone(BROWN[2]!, r, 0.05) })
  }
  zigzag(
    c,
    { x: stairX, z: fz + 14.6, dir: V(1, 0, 0), lane: V(0, 0, 1), levels, run: 6, w: 2.1, land: 2.2, bridge: [0.8, 1.8, 4.3, 2.3, 4.3] },
    { color: tone(KRAFT[1]!, r, 0.04) },
    rail,
    { color: tone(KRAFT[4]!, r, 0.05) },
  )

  // the top works: a hopper, the headframe, the hoist house (a taped box), the top deck
  lathe(c, fx, fz, [
    [2.4, 47],
    [2.6, 52],
    [3.4, 55.5],
    [3.4, 58],
    [0, 58.1],
  ], { color: WRAP, sides: 14, jitter: 0.15 })
  const HF = 5
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const)
    beam(c, V(fx + sx * HF, 62, fz + sz * HF), V(fx + sx * HF, 77, fz + sz * HF), 0.9, 0.9, { ...post, up: V(1, 0, 0) })
  for (const [a, b] of [
    [
      [-1, -1],
      [1, -1],
    ],
    [
      [1, -1],
      [1, 1],
    ],
    [
      [1, 1],
      [-1, 1],
    ],
    [
      [-1, 1],
      [-1, -1],
    ],
  ] as const)
    beam(c, V(fx + a[0] * HF, 77, fz + a[1] * HF), V(fx + b[0] * HF, 77, fz + b[1] * HF), 0.9, 0.9, { ...post })
  platform(c, square(fx, fz, 7), 70, deck(), { ...rail })
  // the hoist house, where the skip bridge lands
  const hk = kraft()
  box(c, fx + 7.5, 62, fz, 6, 5.5, 6.4, { color: hk })
  tape(c, [V(fx + 4.4, 67.5 + 0.02, fz), V(fx + 10.6, 67.5 + 0.02, fz)], [UP, UP], 1)
  tape(c, [V(fx + 10.55, 67.5, fz), V(fx + 10.55, 64.5, fz)], [V(1, 0, 0), V(1, 0, 0)], 1)

  // ── the pipes: uptakes, the two downcomers (the horns), dust catchers, bleeders ─────────────────────────────────
  const pipe = { color: CHAR, paint: true }
  const up1 = (x: number, z: number, jx: number, jz: number) =>
    tube(c, smoothPath([[x, 46, z], [x, 66, z], [x + (jx - x) * 0.4, 71.5, z + (jz - z) * 0.4], [jx, 74, jz]], 1.2), 1.15, { ...pipe, sides: 12 })
  const J1: [number, number, number] = [fx - 3.8, 74, fz]
  const J2: [number, number, number] = [fx + 3.8, 74, fz]
  up1(fx - 2.6, fz - 2.6, J1[0], J1[2])
  up1(fx - 2.6, fz + 2.6, J1[0], J1[2])
  up1(fx + 2.6, fz - 2.6, J2[0], J2[2])
  up1(fx + 2.6, fz + 2.6, J2[0], J2[2])
  // the west downcomer runs down beside the A-frame to the big dust catcher (NW)
  const DC: P2 = [-26, -33]
  tube(c, smoothPath([[J1[0], 72.5, J1[2]], [J1[0] - 1.2, 76.8, J1[2] - 1], [J1[0] - 4, 77.6, J1[2] - 3], [J1[0] - 7.5, 74.5, J1[2] - 6], [DC[0] + 2.4, 42.5, DC[1] + 2.4], [DC[0] + 0.3, 38.2, DC[1] + 0.3], [DC[0], 36.4, DC[1]], [DC[0], 34, DC[1]]], 1.3, 0.5), 1.7, { ...pipe, sides: 14 })
  // the north one, down to the smaller catcher
  const SC: P2 = [24, -39]
  tube(c, smoothPath([[J2[0], 72.5, J2[2]], [J2[0] + 1, 76.8, J2[2] - 1.4], [J2[0] + 2.4, 77.2, J2[2] - 4.5], [J2[0] + 3.6, 73.5, J2[2] - 8], [SC[0] - 0.6, 38, SC[1] + 2.2], [SC[0] - 0.05, 34.2, SC[1] + 0.2], [SC[0], 32.4, SC[1]], [SC[0], 30, SC[1]]], 1.3, 0.5), 1.45, { ...pipe, sides: 12 })
  // bleeder stacks on the junctions: the thin horns at the very top
  for (const [x, z] of [
    [J1[0] - 0.4, J1[2] + 1.2],
    [J2[0] + 0.3, J2[2] + 1.3],
    [fx, fz - 1.8],
  ] as const)
    tube(c, [V(x, 70, z), V(x, 83, z)], 0.6, { color: tone(KRAFT[0]!, r, 0.05), sides: 8, caps: true })
  // the dust catchers: kraft over a turned armature on tube legs, taped bands
  const catcher = (cx: number, cz: number, s: number, top: number) => {
    const pr: P2[] = [
      [0.4, 5 * s],
      [1.1, 5 * s],
      [4.6 * s, 11 * s],
      [4.6 * s, top - 7],
      [3.6 * s, top - 4],
      [1.9 * s, top - 1.5],
      [1.9 * s, top],
      [0, top + 0.1],
    ]
    lathe(c, cx, cz, pr, { color: '#8a5d3a', sides: 20, jitter: 0.3, ring: 2.5 })
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4
      tube(c, [V(cx + Math.cos(a) * 3.4 * s, 0, cz + Math.sin(a) * 3.4 * s), V(cx + Math.cos(a) * 3.4 * s, 11.5 * s, cz + Math.sin(a) * 3.4 * s)], 0.42, { color: tone(KRAFT[4]!, r, 0.05), sides: 8 })
    }
    tapeRing(c, cx, cz, 14 * s, 4.6 * s + 0.2, 1, {}, 18)
    tapeRing(c, cx, cz, top - 9, 4.6 * s + 0.2, 1, {}, 18)
  }
  catcher(DC[0], DC[1], 1, 35)
  catcher(SC[0], SC[1], 0.8, 31)

  // ── the A-frame: two black-painted laminated legs braced back from the top to the ground, west ─────────────────
  const aTop = [V(fx - 6, 60, fz - 3), V(fx - 6, 60, fz + 3)]
  const aFoot = [V(fx - 43, 0, fz - 13), V(fx - 43, 0, fz + 11)]
  const legs = { color: BLACK, paint: true }
  for (let k = 0; k < 2; k++) {
    const f = beam(c, aFoot[k]!, aTop[k]!, 3.2, BOARD * 3, { ...legs, up: UP })
    const L = aFoot[k]!.distanceTo(aTop[k]!)
    for (let s = 8; s < L - 3; s += 11) tapeBand(c, f, s, 3.2, BOARD * 3, 0.9, { color: tone(TAPE, r, 0.05) })
    // its top tied back to the tower
    beam(c, aTop[k]!, V(fx - PH, 60, aTop[k]!.z), 1.6, BOARD * 2, { ...legs, up: UP })
    // a foot block
    const fp = aFoot[k]!
    box(c, fp.x, 0, fp.z, 4, 1.1, 4, { color: kraft() })
  }
  // cross braces between the legs
  for (const t of [0.3, 0.62]) {
    const a = aFoot[0]!.clone().lerp(aTop[0]!, t)
    const b = aFoot[1]!.clone().lerp(aTop[1]!, t)
    beam(c, a, b, 1.2, BOARD * 2, { ...legs, up: UP })
  }
  // the boom at the top, jutting west over the legs, with its tie
  beam(c, V(fx - HF, 70.5, fz), V(fx - 20, 70.5, fz), 1.3, BOARD * 2, { ...legs, up: UP })
  beam(c, V(fx - 20, 70.5, fz), V(fx - PH, 62.5, fz), 0.8, BOARD, { ...legs, up: UP })

  // ── the skip bridge: two rust-painted lattice trusses rising at ~58° to the hoist house, the skip rails on top,
  //    a stair along its south side, a lattice bent holding it up ─────────────────────────────────────────────────
  {
    const top = V(fx + 8, 63.2, fz)
    const foot = V(52, 0, -1)
    const ax = top.clone().sub(foot)
    const L = ax.length()
    const dir = ax.clone().normalize()
    const side = new THREE.Vector3().crossVectors(dir, UP).normalize()
    const nrm = new THREE.Vector3().crossVectors(side, dir).normalize() // "up" across the truss
    const W = 5
    const H = 4.4
    const skip = { color: RUST, paint: true }
    for (const k of [-1, 1]) lattice(c, foot.clone().addScaledVector(side, (k * W) / 2), top.clone().addScaledVector(side, (k * W) / 2), nrm, H, 18, 0.95, 0.45, skip)
    // its foot: a block of laminated board
    box(c, foot.x - 1, 0, foot.z, 7, 1.6, W + 2.4, { color: kraft() })
    // cross strips top and bottom at the nodes
    for (let i = 0; i <= 18; i++) {
      const p = foot.clone().addScaledVector(dir, 0.35 + (i / 18) * (L - 0.7))
      for (const h of [0.35, H - 0.35]) beam(c, p.clone().addScaledVector(nrm, h).addScaledVector(side, -W / 2), p.clone().addScaledVector(nrm, h).addScaledVector(side, W / 2), 0.55, 0.45, { ...skip, up: dir })
    }
    // the deck board along its underside and the track bed on top: solid bands that carry it from afar
    for (const [h, t] of [
      [0.1, BOARD],
      [H - 0.2, BOARD * 0.6],
    ] as const)
      beam(c, foot.clone().addScaledVector(nrm, h + t / 2), top.clone().addScaledVector(nrm, h + t / 2), W - 0.3, t, { color: h < 1 ? tone(KRAFT[2]!, r, 0.04) : RUST, paint: h > 1, up: side })
    // the skip rails: black strips on the top chord
    for (const k of [-1, 1]) beam(c, foot.clone().addScaledVector(nrm, H + 0.1).addScaledVector(side, k * 1.1), top.clone().addScaledVector(nrm, H + 0.1).addScaledVector(side, k * 1.1), 0.35, 0.35, { color: BLACK, paint: true, up: side })
    // the skip car, a little box of board part way up
    const car = foot.clone().addScaledVector(dir, L * 0.72).addScaledVector(nrm, H + 0.4)
    beam(c, car, car.clone().addScaledVector(dir, 3.2), 3, 1.8, { color: tone(KRAFT[1]!, r, 0.04), up: side })
    // the stair up its south side, from the ground to the first deck
    const sOff = side.clone().multiplyScalar(-(W / 2 + 1.5))
    const s0 = foot.clone().add(sOff)
    const s1 = foot.clone().addScaledVector(dir, (28 - 0.5) / dir.y).add(sOff)
    // stair flights are gentler than the bridge: switch back in three
    const segs = 3
    for (let i = 0; i < segs; i++) {
      const a = s0.clone().lerp(s1, i / segs)
      const b = s0.clone().lerp(s1, (i + 1) / segs)
      const zig = i % 2 ? 1.2 : -1.2
      const a2 = a.clone().addScaledVector(side, zig)
      const b2 = b.clone().addScaledVector(side, zig)
      const fl = { color: tone(KRAFT[2]!, r, 0.04) }
      // a flight laid along the bridge: stringers, treads
      beam(c, a2, b2, 0.7, 0.22, { ...fl, up: UP })
      const n = Math.round((b2.y - a2.y) / 0.62)
      for (let j = 0; j < n; j++) {
        const p = a2.clone().lerp(b2, (j + 0.5) / n)
        beam(c, p.clone().addScaledVector(side, -1), p.clone().addScaledVector(side, 1), 0.7, 0.18, { ...fl, up: dir.clone().setY(0).normalize() })
      }
      railing(c, a2.clone().addScaledVector(side, -1.05), b2.clone().addScaledVector(side, -1.05), { ...rail, post: 3.5 })
      hslab(c, square(b2.x, b2.z, 1.4), b2.y - 0.3, 0.3, fl)
    }
    // the bent: a lattice tower holding the bridge a third of the way up
    const bp = foot.clone().addScaledVector(dir, L * 0.3)
    const bh = bp.y - 0.2
    for (const k of [-1, 1]) {
      const q = bp.clone().addScaledVector(side, (k * (W + 1)) / 2)
      lattice(c, V(q.x, 0, q.z), V(q.x, bh, q.z), dir.clone().setY(0).normalize(), 3.2, 5, 0.6, 0.45, skip)
    }
    beam(c, bp.clone().addScaledVector(side, -(W + 2) / 2).setY(bh), bp.clone().addScaledVector(side, (W + 2) / 2).setY(bh), 1, BOARD * 2, { ...skip, up: UP })
  }

  const geometries = [c.geometry(), glass.geometry()]
  const mats = [cardMaterial(), acetateMaterial()]
  const meshes = geometries.map((geometry, i) => ({ geometry, material: mats[i]! as THREE.Material }))
  return { meshes, triangles: c.triangles + glass.triangles }
}

export default {
  name: 'Cartón corrugado',
  blurb: 'A cardboard model: corrugated board with its flutes on every cut edge, kraft over the furnace, rolled-tube pipes, cut-board trusses, packing tape, rust and black paint.',
  build,
} satisfies BuildingVariant
