// PROTOTYPE — the park's gates, Accesos A1–A10: plain, typed data (no three.js), every part of
// docs/reference/places/fundidora/accesos-anatomy.md at real scale for its styles to build on. A prop-sized landmark
// (tier N/P: ~1k triangles a gate in card), walked through only: no climbing, no interiors; the passages under the
// canopies are open (the gates stand swung open into the park, as by day). Metres; the origin is ./info.ts ORIGIN (gate
// A3's OSM centroid, park (−166.05, −78.05)), ground at y = 0, north −z, east +x; each gate is its own group, laid out in
// its own frame (info GATES: u along its long side, the gate line; v across it, the way through; the park toward
// `inward`), so each can sit on a pad of its own height (see info.ts PLACEMENT).
//
// THE DESIGN, and the evidence for it (the anatomy has the photos)
// - ONE DESIGN at nine gates (A1–A8, A10): the satellite shows the same roof at all of them, an OSM ring of ~20 × 6–10 m
//   holding a translucent ribbed roof strip with the paving showing through it, a narrow opaque pale band along its
//   street side, and a dark square block at one end sticking 3–4 m out past the ring (A3, A4, A6, A7, A8: the east end).
//   OSM tags A3–A9 building=roof ("the entrance canopies"), A1 and A10 building=yes, all 4 m.
// - THE CANOPY (w03, w04, ground photos 2014 and 2021 from under it): a roof of translucent green panels between black
//   ribs, its edge beam ARCHED along the gate line (it springs low at the ends and rises to the middle), on a row of
//   steel columns standing on the gate line between the gate leaves; the gate leaves are steel bar gates, ~2.3 m (red in
//   2014, black since). The roof's spring ~3.9 m, its crown ~5 m [PHOTO, ±0.5].
// - THE BOOTH (w01, w02, w05): a block clad in corten (rust) panels, taller than the canopy's spring, its window onto
//   the passage over a corten sill (the 2021 reopening's rules poster stood in it); the canopy runs into its face.
// - THE TOTEM (w01, 2025): a tall black board on the street side, "ACCESO 5 / BIENVENIDOS".
// - A9 IS A COVERED FOOTBRIDGE over the Canal Santa Lucía (the satellite: a 42.6 × 9 m ring across the canal, pale flat
//   roofs over each bank, a slatted roof over the 12 m of water between): its gatehouse and gate at the south (street)
//   end, its deck level with the banks.
// - Not here: the park's fence (the park draws it, along park.json `fence`; it meets each gate's free end and its booth),
//   the forecourts' paving (the park's plaza areas at A1, A3, A7, A8; the Explanada Carlos Prieto's, the prieto landmark's,
//   under A4; the Arena's south lot laps 1.5 m under A2's south end), the Puente Verde over Av. Constitución by A7, and
//   the benches by the gates (props, later).
//
// CONNECTION: every part reaches the ground through parts it touches; the kit's checkBlueprint (../kit/check.ts, with
// SPEC at the end) proves it, with this landmark's own rules: each gate's parts stay by its own OSM ring (the frames hold),
// and every gate's way through is clear from the street to the park at walking height.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { distanceTo, polyDist } from '../kit/geometry'
import type { Beam, Box, Canopy, Deck, Hall, Part, Sign, V2, Wall } from '../kit/parts'
import { GATE_KEYS, GATES, type GateFrame, type GateKey, yawZ } from './info'

/** the landmark's groups: one per gate */
export const GROUPS: Record<GateKey, string> = {
  A1: 'gate A1 (Cintermex, Av. Fundidora): canopy, columns, gates, booth, totem',
  A2: 'gate A2 (Nave Lewis, Av. Fundidora): canopy, columns, gates, booth, totem',
  A3: 'gate A3 (Parque Fundidora, Av. Madero): canopy, columns, gates, booth, totem',
  A4: 'gate A4 (Escuela Adolfo Prieto, Av. Madero): canopy, columns, gates, booth, totem',
  A5: 'gate A5 (Parque Acero, Av. Madero): canopy, columns, gates, booth, totem',
  A6: 'gate A6 (Auditorio Citibanamex): canopy, columns, gates, booth, totem',
  A7: 'gate A7 (Horno 3, Av. Constitución): canopy, columns, gates, booth, totem',
  A8: 'gate A8 (Salón de la Fama): canopy, columns, gates, booth, totem',
  A9: 'gate A9 (Santa Lucía): the covered footbridge over the canal, its gatehouse, gates and totem',
  A10: 'gate A10 (Torre Administrativa, Av. Fundidora): canopy, columns, gates, booth, totem',
}

// ── dimensions (metres) ───────────────────────────────────────────────────────────────────────────────────────────

/** the canopy's arch: its underside springs at SPRING at both ends and rises RISE to the middle; the roof sheet ROOF_T
 *  thick; the white fascia band along the street side BAND wide, BAND_D deep, its top BAND_UP over the roof's */
const SPRING = 3.9
const RISE = 1.1
const ROOF_T = 0.18
const BAND = 1.2
const BAND_D = 0.6
const BAND_UP = 0.08
/** the band laps over the roof's street edge (sheets that meet edge to edge flicker as dashes) */
const LAP = 0.1
/** the arched spine beam on the gate line under the roof: SPINE_D deep, lapping SPINE_IN up into the roof */
const SPINE_D = 0.45
const SPINE_IN = 0.05
const SPINE_W = 0.3
/** the band and the booth stand this far past the roof, and the spine stops this far short of it, so no two of their
 *  ends share a plane */
const END_STEP = 0.03
/** the columns (0.3 m square steel), a bay ~BAY wide */
const COL = 0.3
const BAY = 4
/** the gate leaves: bar gates (the style cuts the bars at RAIL), swung open 90° into the park */
const LEAF_H = 2.3
const LEAF_T = 0.06
const RAIL = 0.12
/** the booth: corten, BOOTH_U along the gate line (its face BOOTH_IN inside the ring's end, the rest past it), across
 *  from the street edge (it carries the band's end) to BOOTH_V / 2 past the gate line (or the ring's inner edge), BOOTH_H
 *  tall; its window onto the passage */
const BOOTH_U = 4.4
const BOOTH_IN = 0.6
const BOOTH_V = 6.0
const BOOTH_H = 5.4
const WINDOW = { w: 3.2, y0: 1.0, h: 1.4, out: 0.06 }
/** the totem on the street side: a black board on the ground, its "ACCESO n" board near its top */
const TOTEM = { w: 1.2, h: 4.2, t: 0.3, off: 1.8 }
/** its printed face (w01): the whole street face but a 4 cm margin, 0.3–4.1 m up: "ACCESO n / BIENVENIDOS" on the black
 *  upper half, the pale panel under it (round 1 had a 1.0 × 0.9 board at 3.35 m: the photo's lettering fills the top
 *  half of the board, its pale panel the lower) */
const TOTEM_FACE = { y: 2.2, size: [1.12, 3.8] as [number, number] }

/** the massing's tints */
const PAINT = {
  /** the translucent green roof panels (the ground photos), the white fascia band (the satellite's pale strip) */
  roof: '#a6d4bb',
  band: '#eeebe3',
  /** the black steel: columns, spine, gates, totem */
  steel: '#2c2e30',
  /** the booth's corten panels, its window */
  corten: '#8e4f2c',
  window: '#3b4044',
  letters: '#f2efe6',
  /** A9's pale flat roofs and the bridge deck */
  pale: '#e6e2d8',
  deck: '#cfc7b8',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** the arch's underside over a span s: the circle through (±s/2, 0) and (0, rise), its height at x from the middle */
function archY(s: number, rise: number, x: number) {
  const h = s / 2
  const R = (h * h + rise * rise) / (2 * rise)
  return Math.sqrt(Math.max(0, R * R - x * x)) - (R - rise)
}
/** an arched strip's section over a span s: its underside on the arch (0 at the ends), `depth` thick straight up */
function archStrip(s: number, rise: number, depth: number, n = 14): V2[] {
  const xs = Array.from({ length: n + 1 }, (_, k) => -s / 2 + (s * k) / n)
  return [...xs.map((x): V2 => [x, archY(s, rise, x)]), ...xs.reverse().map((x): V2 => [x, archY(s, rise, x) + depth])]
}
/** a box in a gate's frame over u0…u1, v0…v1 (in either order), from y0 up h */
function block(f: GateFrame, id: string, role: Box['role'], u0: number, u1: number, v0: number, v1: number, h: number, y0 = 0): Box {
  return { kind: 'box', id, group: f.key, role, at: f.at3((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: f.yaw }
}
/** an arched strip run across the gate (a raised hall of its own section, its length along v; the id says canopy: an
 *  overhang carried by what it laps onto, not a hut on a deck), over u0…u1 and v0…v1, its underside springing at y */
function arch(f: GateFrame, id: string, role: Hall['role'], u0: number, u1: number, v0: number, v1: number, y: number, depth: number): Hall {
  const s = u1 - u0
  return {
    kind: 'hall', id, group: f.key, role, at: f.at((u0 + u1) / 2, (v0 + v1) / 2), base: y, yaw: yawZ(f.v),
    length: Math.abs(v1 - v0), width: s, eaves: 0, ridge: RISE + depth, section: archStrip(s, RISE, depth),
  }
}

/** the standard gate: its canopy over the ring, the booth at its +u end, the columns and gate leaves on the gate line,
 *  the totem on the street side */
export interface GateLayout {
  /** the roof's span along u and its middle; the booth's face (the passage side); the gate line (v); the street edge */
  u0: number
  u1: number
  face: number
  line: number
  street: number
  /** the columns' u */
  cols: number[]
}
export function layoutOf(f: GateFrame): GateLayout {
  const L = f.length / 2
  const face = L - BOOTH_IN
  const k = f.inward
  // the gate line under the middle of the roof's translucent part
  const street = -k * (f.width / 2)
  const line = (street + k * BAND + k * (f.width / 2)) / 2
  const c0 = -L + 0.35
  const c1 = face - 0.5
  const n = Math.max(2, Math.round((c1 - c0) / BAY))
  return { u0: -L, u1: face + 0.15, face, line, street, cols: Array.from({ length: n + 1 }, (_, i) => c0 + ((c1 - c0) * i) / n) }
}

function canopyGate(f: GateFrame): Part[] {
  const g = f.key.toLowerCase()
  const k = f.inward
  const { u0, u1, face, line, street, cols } = layoutOf(f)
  const s = u1 - u0
  const mid = (u0 + u1) / 2
  const out: Part[] = []
  // the roof (translucent), the white band lapping over its street edge, the spine under it on the gate line
  out.push(paint(arch(f, `${g}-canopy-roof`, 'glass', u0, u1, street + k * (BAND - LAP), -street, SPRING, ROOF_T), PAINT.roof))
  out.push(paint(arch(f, `${g}-canopy-band`, 'white', u0 - END_STEP, u1, street, street + k * BAND, SPRING + ROOF_T + BAND_UP - BAND_D, BAND_D), PAINT.band))
  out.push(paint(arch(f, `${g}-canopy-spine`, 'steel', u0 + END_STEP, u1 - END_STEP, line - SPINE_W / 2, line + SPINE_W / 2, SPRING + SPINE_IN - SPINE_D - SPINE_IN, SPINE_D + SPINE_IN), PAINT.steel))
  // the columns, up into the spine's underside
  cols.forEach((u, i) => {
    const top = SPRING - SPINE_D + archY(s, RISE, u - mid) + 0.02
    const col: Beam = { kind: 'beam', id: `${g}-col-${i}`, group: f.key, role: 'steel', from: f.at3(u, 0, line), to: f.at3(u, top, line), width: COL, depth: COL, yaw: f.yaw }
    out.push(paint(col, PAINT.steel))
  })
  // the gate leaves: two to a bay, hinged at its columns, swung open 90° into the park
  for (let i = 0; i + 1 < cols.length; i++) {
    const len = (cols[i + 1]! - cols[i]! - COL) / 2 - 0.1
    for (const [side, u] of [['a', cols[i]! + COL / 2 + 0.05], ['b', cols[i + 1]! - COL / 2 - 0.05]] as const) {
      const leaf: Wall = { kind: 'wall', id: `${g}-gate-${i}${side}`, group: f.key, role: 'steel', from: f.at(u, line + k * (COL / 2 + 0.05)), to: f.at(u, line + k * (COL / 2 + 0.05 + len)), height: LEAF_H, thick: LEAF_T, rail: RAIL }
      out.push(paint(leaf, PAINT.steel))
    }
  }
  // the booth at the +u end, the canopy running into its face; its window onto the passage, 6 cm proud
  out.push(paint(block(f, `${g}-booth`, 'rust', face, face + BOOTH_U, street - k * END_STEP, k * (Math.min(k * line + BOOTH_V / 2, f.width / 2) + END_STEP), BOOTH_H), PAINT.corten))
  out.push(paint(block(f, `${g}-booth-window`, 'glass', face - WINDOW.out, face, line - WINDOW.w / 2, line + WINDOW.w / 2, WINDOW.h, WINDOW.y0), PAINT.window))
  // the totem on the street side by the free end, its board facing the street; the park's name on the band's front
  const tv = street - k * TOTEM.off
  const tu = u0 + 1.5
  out.push(paint(block(f, `${g}-totem`, 'steel', tu - TOTEM.w / 2, tu + TOTEM.w / 2, tv - TOTEM.t / 2, tv + TOTEM.t / 2, TOTEM.h), PAINT.steel))
  const toStreet = yawZ([-k * f.v[0], -k * f.v[1]])
  const signs: Sign[] = [
    { kind: 'sign', id: `${g}-sign-acceso`, group: f.key, role: 'white', text: `ACCESO ${f.n}`, at: f.at3(tu, TOTEM_FACE.y, tv - k * (TOTEM.t / 2)), yaw: toStreet, size: TOTEM_FACE.size },
    { kind: 'sign', id: `${g}-sign-parque`, group: f.key, role: 'white', text: 'PARQUE FUNDIDORA', at: f.at3(mid, SPRING + ROOF_T + BAND_UP + RISE - BAND_D / 2, street), yaw: toStreet, size: [5.0, 0.36] },
  ]
  for (const sg of signs) out.push(paint(sg, PAINT.letters))
  return out
}

// ── A9 · the covered footbridge over the Canal Santa Lucía ───────────────────────────────────────────────────────

/** A9 (u along the bridge, +u its south end on the street side; the canal's water runs u −7…+6 on the axis, park.json):
 *  the pale flat roofs over each bank, the slatted roof over the water between (its posts on the banks, 0.4 m inside the
 *  roofs' inner posts), the deck over the water and 3 m onto each bank, the gatehouse and the gate at the south end */
const A9 = { roof: 10, roofTop: 4.0, roofT: 0.25, slatsTop: 3.7, slatsT: 0.5, deck: [-10, 9] as V2, deckW: 2.4, deckY: 0.15, gate: 13.5, leaf: 2.0, booth: [15.2, 19.6] as V2 }

function bridgeGate(f: GateFrame): Part[] {
  const g = f.key.toLowerCase()
  const L = f.length / 2
  const W = f.width / 2
  const out: Part[] = []
  const sheet = (id: string, a: number, b: number, w: number, top: number, thick: number, posts: boolean, role: Canopy['role'], tint: string): Canopy =>
    paint({ kind: 'canopy', id, group: f.key, role, corners: [f.at3(a, top, -w), f.at3(a, top, w), f.at3(b, top, w), f.at3(b, top, -w)], thick, posts }, tint)
  out.push(sheet(`${g}-roof-n`, -L, -L + A9.roof, W, A9.roofTop, A9.roofT, true, 'white', PAINT.pale))
  out.push(sheet(`${g}-roof-s`, L - A9.roof, L, W, A9.roofTop, A9.roofT, true, 'white', PAINT.pale))
  const inner = L - A9.roof + 0.4
  out.push(sheet(`pergola-${g}`, -inner, inner, W - 0.3, A9.slatsTop, A9.slatsT, true, 'steel', PAINT.steel))
  // the deck over the water, railed along its sides (its ends step down 15 cm onto the banks)
  const [d0, d1] = A9.deck
  const deck: Deck = { kind: 'deck', id: `${g}-deck`, group: f.key, role: 'concrete', y: A9.deckY, thick: A9.deckY, rails: [true, false, true, false], outline: [f.at(d0, -A9.deckW), f.at(d1, -A9.deckW), f.at(d1, A9.deckW), f.at(d0, A9.deckW)] }
  out.push(paint(deck, PAINT.deck))
  // the gatehouse under the south roof, street side of the gate (east of the way through), its window onto the way
  const [b0, b1] = A9.booth
  out.push(paint(block(f, `${g}-booth`, 'rust', b0, b1, 1.2, W - 0.6, 3.0), PAINT.corten))
  out.push(paint(block(f, `${g}-booth-window`, 'glass', b0 + 0.6, b1 - 0.6, 1.2 - WINDOW.out, 1.2, WINDOW.h, WINDOW.y0), PAINT.window))
  // the gate across the way under the south roof's north edge: a column each side up into the roof, a leaf hinged at
  // each, swung open into the park (−u)
  for (const [side, v] of [['w', -1], ['e', 1]] as const) {
    const col: Beam = { kind: 'beam', id: `${g}-col-${side}`, group: f.key, role: 'steel', from: f.at3(A9.gate, 0, v * (A9.leaf + 0.35)), to: f.at3(A9.gate, A9.roofTop - A9.roofT + 0.02, v * (A9.leaf + 0.35)), width: COL, depth: COL, yaw: f.yaw }
    out.push(paint(col, PAINT.steel))
    const leaf: Wall = { kind: 'wall', id: `${g}-gate-${side}`, group: f.key, role: 'steel', from: f.at(A9.gate - COL / 2 - 0.05, v * (A9.leaf + 0.2)), to: f.at(A9.gate - COL / 2 - 0.05 - A9.leaf, v * (A9.leaf + 0.2)), height: LEAF_H, thick: LEAF_T, rail: RAIL }
    out.push(paint(leaf, PAINT.steel))
  }
  // the totem on the street side, past the south end, facing the street (+u)
  const tu = L + TOTEM.off
  const tv = W - 1
  out.push(paint(block(f, `${g}-totem`, 'steel', tu - TOTEM.t / 2, tu + TOTEM.t / 2, tv - TOTEM.w / 2, tv + TOTEM.w / 2, TOTEM.h), PAINT.steel))
  const sign: Sign = { kind: 'sign', id: `${g}-sign-acceso`, group: f.key, role: 'white', text: `ACCESO ${f.n}`, at: f.at3(tu + TOTEM.t / 2, TOTEM_FACE.y, tv), yaw: yawZ(f.u), size: TOTEM_FACE.size }
  out.push(paint(sign, PAINT.letters))
  return out
}

export const PARTS: Part[] = GATE_KEYS.flatMap((k) => (GATES[k].type === 'bridge' ? bridgeGate(GATES[k]) : canopyGate(GATES[k])))

// ── the landmark's own rules ──────────────────────────────────────────────────────────────────────────────────────

/** a part's plan points: its bounds' corners and middle at mid-height (enough to place it) */
function planOf(p: Part): V2[] {
  if (p.kind === 'deck') return p.outline
  if (p.kind === 'canopy') return p.corners.map((c): V2 => [c[0], c[2]])
  if (p.kind === 'wall') return [p.from, p.to]
  if (p.kind === 'beam') return [[p.from[0], p.from[2]], [p.to[0], p.to[2]]]
  if (p.kind === 'hall') {
    const ex: V2 = [Math.cos(p.yaw), -Math.sin(p.yaw)]
    const ez: V2 = [Math.sin(p.yaw), Math.cos(p.yaw)]
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): V2 => [p.at[0] + (ex[0] * i! * p.width) / 2 + (ez[0] * j! * p.length) / 2, p.at[1] + (ex[1] * i! * p.width) / 2 + (ez[1] * j! * p.length) / 2])
  }
  if (p.kind === 'box') {
    const y = p.yaw ?? 0
    const ex: V2 = [Math.cos(y), -Math.sin(y)]
    const ez: V2 = [Math.sin(y), Math.cos(y)]
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): V2 => [p.at[0] + (ex[0] * i! * p.size[0]) / 2 + (ez[0] * j! * p.size[2]) / 2, p.at[2] + (ex[1] * i! * p.size[0]) / 2 + (ez[1] * j! * p.size[2]) / 2])
  }
  if (p.kind === 'sign') return [[p.at[0], p.at[2]]]
  return []
}

/** frames: every part of a gate stays within 6 m of its own OSM ring (the booth stands 3.8 m past the ring's end, the
 *  totem 2.1 m off its street side): a part placed in the wrong gate's frame, or off its frame, shows here */
export function framesHold(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    const f = GATES[p.group as GateKey]
    if (!f) continue
    const worst = Math.max(...planOf(p).map(([x, z]) => polyDist(f.ring, x, z)))
    if (worst > 6) out.push(`frame: ${p.id} stands ${worst.toFixed(1)} m off gate ${f.key}'s ring (6 m at most)`)
  }
  return out
}

/** passage: each gate's way through is clear at walking height (0.3, 1.0 and 1.9 m over its floor), from 1 m out on the
 *  street side to 1 m in on the park side, down the middle of every bay between its columns (A9: along the bridge's
 *  middle line, end to end); only the floor it walks on (a deck no more than a step up) is let through */
export function passageClear(parts: Part[]): string[] {
  const out: string[] = []
  for (const key of GATE_KEYS) {
    const f = GATES[key]
    const mine = parts.filter((p) => p.group === key)
    const lines: { what: string; a: V2; b: V2; floor: number }[] = []
    if (f.type === 'bridge') lines.push({ what: 'the bridge', a: [-f.length / 2 - 1, 0], b: [f.length / 2 + 1, 0], floor: A9.deckY })
    else {
      const { cols } = layoutOf(f)
      const W = f.width / 2 + 1
      for (let i = 0; i + 1 < cols.length; i++) {
        const u = (cols[i]! + cols[i + 1]!) / 2
        lines.push({ what: `bay ${i}`, a: [u, -W], b: [u, W], floor: 0 })
      }
    }
    for (const { what, a, b, floor } of lines) {
      let hit: string | undefined
      // every 4 cm (a gate leaf is 6 cm thick)
      const dt = 0.04 / Math.hypot(b[0] - a[0], b[1] - a[1])
      for (let t = 0; t <= 1 && !hit; t += dt) {
        const [x, z] = f.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        for (const y of [0.3, 1.0, 1.9]) {
          const q: [number, number, number] = [x, floor + y, z]
          const o = mine.find((p) => !(p.kind === 'deck' && p.y <= floor + 0.45) && p.kind !== 'sign' && distanceTo(p, q) < 0.05)
          if (o) {
            hit = `${o.id} at (${q.map((c) => c.toFixed(1)).join(', ')})`
            break
          }
        }
      }
      if (hit) out.push(`passage: gate ${key}'s way through ${what} is blocked by ${hit}`)
    }
  }
  return out
}

/** the parts the silhouette can't do without: every gate's roof (or A9's roofs and deck), booth and totem */
const REQUIRED = GATE_KEYS.flatMap((k) => {
  const g = k.toLowerCase()
  return GATES[k].type === 'bridge' ? [`${g}-roof-n`, `${g}-roof-s`, `pergola-${g}`, `${g}-deck`, `${g}-booth`, `${g}-totem`] : [`${g}-canopy-roof`, `${g}-canopy-band`, `${g}-canopy-spine`, `${g}-booth`, `${g}-totem`]
})

/** the landmark's spec for the kit's checkBlueprint: all ten gates, its site (A9 in the west to A6 in the east, A4 in
 *  the north to A8 in the south), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-1200, 850], z: [-65, 1090] },
  crossings: [],
  rules: [framesHold, passageClear],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
