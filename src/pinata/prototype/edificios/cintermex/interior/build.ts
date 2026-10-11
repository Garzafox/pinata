// PROTOTYPE — Cintermex's interior, built in Horno 3 L's house style (the kit's tile-mosaic paper through Sheets, as the
// exterior's L does): the parts of ./blueprint laid kind by kind in their papers (./paint), and around them what's only
// to look at: the lobby's stone floor and dark diamonds, the facet's red mullions, the hanging paper cempasúchil, the
// palms; the gallery's posters and runner; the Arcada's painted mural vault on red lattice ribs, its clerestory, its
// diamond floor, papel picado strung across, the café and the card tables; the expo's blue carpet, each booth's carpet,
// back wall, fascia and wares, the hanging banners, the feature stand's turning star piñata, the raffle's spinning wheel,
// the turning sign over the stand, the stage's screen, its seats; the crowd of paper people (../../interior/people.ts),
// and the lettering, one atlas (./prints). Ceilings and the vault are their own meshes (`ceiling`: hidden from above).
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { V2, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { type Person, peopleGeometry, peopleMaterial } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import type { Spin } from '../../types'
import { FACING, N } from '../info'
import {
  ARC, AUXILIO, BAL, BALCONY, BOOTHS, BRIDGE, CAFE, CARTAS, CEIL_100, CEIL_2N, CEIL_AISLE, CEIL_BF, CEIL_GALLERY, CEIL_LOBBY, CEIL_MTY, CEIL_SALAS, COLUMNS, COL_N,
  COL_S, DOOR, ENTRADA_A1, ENTRADA_A2, ESTE, FEATURE, FI, FL, FLOOR, FLOOR_CONV, GAL, HALLS, INFO, ISLAND, ISLANDS, LOBBY, PARTS, REGISTRO, RESTAURANTE, RIFA,
  SALAS, SEATS, SPRING, STAGE, TIENDA, TRIVIA, VENDOR_BOOTHS, facetAt,
} from './blueprint'
import { DOWN, EU, EV, PROUD, UP, YAW, add, ball, block, dir, disc, flat, lathe, neg, part, picado, rightOf, rng, rod, upright } from './lay'
import { BOOTH_CARPETS, BOOTH_WALLS, PAINT, TISSUE } from './paint'
import { type Print, Prints } from './prints'
import { others } from './uses'

/** what each part is laid in: its sheet and paper (or a paper per piece's role) */
type Laid = [Sheet, Paint | ((role: string) => Paint)]

// ── the build ────────────────────────────────────────────────────────────────────────────────────────────────────

export function buildInterior(): InteriorBuilt {
  const paper = new Sheet()
  const panel = new Sheet()
  const glass = new Sheet()
  const trim = new Sheet()
  const ground = new Sheet()
  const inlay = new Sheet()
  const decal = new Sheet()
  /** the ceilings, each its own mesh hidden from above (the second level's floor is drawn: its rooms stay seen) */
  const ceil = { lobby: new Sheet(), gallery: new Sheet(), arcada: new Sheet(), salas: new Sheet(), bf: new Sheet(), gh: new Sheet(), rooms: new Sheet(), n2: new Sheet() }
  const star = new Sheet()
  const wheel = new Sheet()
  const prints = new Prints(3072)
  const people: Person[] = []
  const all = [paper, panel, glass, trim, ground, inlay, decal, ...Object.values(ceil), star, wheel]
  for (const s of all) s.tag(0, 'white')

  // ── the parts, kind by kind ──
  const ceilingOf = (id: string): Laid => {
    if (id === 'ceiling-lobby') return [ceil.lobby, PAINT.panel]
    if (id === 'ceiling-gallery') return [ceil.gallery, PAINT.panel]
    if (id === 'ceiling-sala-A') return [ceil.salas, PAINT.ceiling]
    if (id.startsWith('ceiling-sala-')) return [ceil.bf, PAINT.ceiling]
    if (id === 'ceiling-aisle' || id === 'ceiling-gh') return [ceil.gh, id === 'ceiling-gh' ? PAINT.ceiling : PAINT.panel]
    if (id === 'ceiling-2n') return [ceil.n2, PAINT.panel]
    if (id === 'ceiling-este') return [ceil.arcada, PAINT.panelGrey]
    return [ceil.rooms, PAINT.panel]
  }
  const boxOf = (id: string): Laid => {
    if (id.includes('lintel')) return [panel, id.startsWith('facet') ? PAINT.glass : id.startsWith('arc') ? PAINT.panelGrey : id.startsWith('gh') ? PAINT.hallWall : PAINT.panel]
    if (id === 'facet-door-transom') return [glass, PAINT.glass]
    if (id.startsWith('n2-') || id.startsWith('servicios') || id === 'andenes') return [panel, id.startsWith('n2-') ? PAINT.panel : PAINT.hallWall]
    if (id.startsWith('isla-fondo')) return [panel, PAINT.panel]
    if (id.startsWith('isla-lado')) return [paper, PAINT.steelGrey]
    if (id.startsWith('mostrador') || id.endsWith('mostrador') || id.startsWith('torneo-jueces') || id.startsWith('bazar') || id.startsWith('montaje-mostrador')) return [paper, PAINT.counter]
    if (id.startsWith('banca') || id.includes('sillas')) return [paper, /-0$|-(56|29)/.test(id) ? PAINT.seatBlue : PAINT.seatRed]
    if (id.startsWith('butacas') || id.startsWith('cancha-grada')) return [paper, id.endsWith('-0') || id.startsWith('cancha') ? PAINT.seatBlue : PAINT.seatRed]
    if (id.startsWith('cartas-mesa') || id.startsWith('torneo-mesa') || id.startsWith('eua-mesa')) return [paper, PAINT.felt]
    if (id.startsWith('cafe-mesa') || id === 'gigante-plinto' || id.startsWith('gigante') || id === 'auxilio' || id === 'tienda') return [paper, PAINT.counter]
    if (id.startsWith('cafe-barra') || id.endsWith('atril') || id.endsWith('barra') || id.endsWith('mesa') || id === 'foyer-cafe') return [paper, PAINT.wood]
    if (id.startsWith('montaje-caja')) return [paper, PAINT.crate]
    if (id.startsWith('montaje-montacargas') || id === 'cafe-techo') return [paper, PAINT.yellow]
    if (id === 'cajero' || id === 'concierto-mezcladora') return [paper, PAINT.black]
    if (id.startsWith('feature-vitrina')) return [glass, PAINT.caseGlass]
    if (id.startsWith('feature-pilon')) return [paper, BOOTH_WALLS[(id.length * 3) % BOOTH_WALLS.length]!]
    if (id === 'rifa-fondo') return [paper, BOOTH_WALLS[5]!]
    if (id === 'trivia-fondo') return [paper, BOOTH_WALLS[2]!]
    return [paper, PAINT.white]
  }
  const layOf = (p: (typeof PARTS)[number]): Laid => {
    const id = p.id
    if (id.startsWith('ceiling-')) return ceilingOf(id)
    if (id === 'floor-vestibulo') return [ground, PAINT.stone]
    if (id === 'floor-expo') return [ground, PAINT.screed]
    if (id === 'umbral-portal') return [ground, PAINT.stone]
    if (id.startsWith('floor-este')) return [ground, PAINT.stoneDark]
    if (id === 'piso-2n') return [ground, PAINT.carpet2n]
    switch (p.kind) {
      case 'wall':
        if (p.role === 'glass') return [glass, PAINT.glass]
        if (id === 'registro-muro') return [panel, PAINT.yellow]
        if (id.endsWith('fondo')) return [paper, PAINT.black]
        return [panel, id.startsWith('salas') || id.startsWith('gh') || id.startsWith('aisle') ? PAINT.hallWall : id.startsWith('arc') ? PAINT.panelGrey : PAINT.panel]
      case 'truss':
        return [paper, id.startsWith('concierto') ? PAINT.frame : PAINT.red]
      case 'stair':
        return [paper, (r) => (r === 'accent' ? PAINT.red : id === 'stair-arcada' ? PAINT.stone : id === 'stair-balcony' || id === 'stair-2n' ? PAINT.steelGrey : PAINT.black)]
      case 'deck':
        if (id.endsWith('escenario') || id === 'stage') return [paper, PAINT.black]
        return [paper, (r) => (r === 'accent' || id.startsWith('bridge') ? PAINT.red : PAINT.panelGrey)]
      case 'beam':
        return [paper, id.startsWith('cafe') ? PAINT.red : id.startsWith('cancha-red') ? PAINT.white : PAINT.steelGrey]
      case 'vessel':
        if (id.startsWith('maceta')) return [paper, PAINT.pot]
        if (id === 'feature-plinto') return [paper, PAINT.red]
        return [paper, id === 'feature-dais' ? PAINT.yellow : PAINT.counter]
      case 'box':
        return boxOf(id)
      default:
        return [paper, PAINT.white]
    }
  }
  PARTS.forEach((p, i) => {
    const [s, paint] = layOf(p)
    part(s, p, i, paint)
  })

  lobby(paper, glass, trim, inlay, ceil.lobby, prints, people)
  gallery(paper, inlay, ceil.gallery, prints, people)
  arcada(paper, trim, inlay, decal, ceil.arcada, prints, people)
  salas(paper, panel, trim, inlay, decal, ceil.salas, prints, people)
  const spinSign = new Prints(512)
  const turning = feature(paper, trim, star, ceil.salas, prints, spinSign, people)
  const wheelSpin = games(paper, trim, wheel, prints, people)
  stage(paper, inlay, trim, prints, people)
  crowd(people)
  others({ paper, trim, inlay, decal, bf: ceil.bf, gh: ceil.gh, rooms: ceil.rooms, n2: ceil.n2 }, prints, people)

  // ── the meshes ──
  const layer = (k: number, grid = false) => Object.assign(mosaicMaterial({ grid }), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: InteriorBuilt['meshes'] = []
  let triangles = 0
  const push = (geometry: THREE.BufferGeometry, material: THREE.Material, extra: { ceiling?: number; spin?: Spin } = {}) => {
    const n = geometry.attributes.position!.count / 3
    if (!n) return
    triangles += n
    meshes.push({ geometry, material, ...extra })
  }
  const matte = mosaicMaterial()
  push(paper.build(), matte)
  push(panel.build(), mosaicMaterial({ grid: true }))
  push(glass.build(), mosaicMaterial({ glass: true }))
  push(trim.build(), layer(2, true))
  push(ground.build(), layer(1))
  push(inlay.build(), layer(2))
  push(decal.build(), layer(3))
  push(ceil.lobby.build(), matte, { ceiling: CEIL_LOBBY })
  push(ceil.gallery.build(), matte, { ceiling: CEIL_GALLERY })
  push(ceil.arcada.build(), matte, { ceiling: SPRING })
  push(ceil.salas.build(), matte, { ceiling: CEIL_SALAS })
  push(ceil.bf.build(), matte, { ceiling: CEIL_BF })
  push(ceil.gh.build(), matte, { ceiling: CEIL_AISLE })
  push(ceil.rooms.build(), matte, { ceiling: Math.min(CEIL_MTY, CEIL_100) })
  push(ceil.n2.build(), matte, { ceiling: CEIL_2N })
  push(star.build(), matte, { spin: turning })
  push(wheel.build(), matte, { spin: wheelSpin })
  const atlas = prints.take()
  push(atlas, prints.material())
  const signs = spinSign.take()
  push(signs, spinSign.material(), { spin: { ...turning, rate: -turning.rate * 0.6 } })
  push(peopleGeometry(people), peopleMaterial())
  return { meshes, triangles }
}

// ── I1 · the lobby ───────────────────────────────────────────────────────────────────────────────────────────────

function lobby(paper: Sheet, glass: Sheet, trim: Sheet, inlay: Sheet, ceil: Sheet, prints: Prints, people: Person[]) {
  const L = LOBBY
  const H = CEIL_LOBBY
  const y = FLOOR_CONV
  // the floor's dark diamonds on a 5 m grid (inside the lobby, clear of the facet)
  for (let u = L.u0 + 4; u < L.u1 - 2; u += 5)
    for (let v = L.v0 + 4; v < L.v1 - 2; v += 5) {
      if (u + v < -196.81 + 5.2) continue
      const r = 1.1
      inlay.use(PAINT.stoneDark, YAW).face([N(u - r, y + 0.04, v), N(u, y + 0.04, v - r), N(u + r, y + 0.04, v), N(u, y + 0.04, v + r)], UP)
    }
  // a black mat inside the doors
  const m0 = facetAt(DOOR.d0, 0.3)
  const m1 = facetAt(DOOR.d1, 0.3)
  const m2 = facetAt(DOOR.d1, 2.2)
  const m3 = facetAt(DOOR.d0, 2.2)
  inlay.use(PAINT.black, YAW).face([N(m0[0], y + 0.04, m0[1]), N(m1[0], y + 0.04, m1[1]), N(m2[0], y + 0.04, m2[1]), N(m3[0], y + 0.04, m3[1])], UP)
  // the facet's red mullions, both faces, and the door frame
  const out = dir(-FI[0], -FI[1])
  for (const side of [-1, 1]) {
    const n = side < 0 ? out : neg(out)
    const off = side < 0 ? -0.15 - PROUD : 0.15 + PROUD
    for (let d = 0; d <= FL + 1e-6; d += FL / 8) {
      const [u, v] = facetAt(d, -off)
      const top = d > DOOR.d0 + 0.1 && d < DOOR.d1 - 0.1 ? DOOR.top : y
      rod(trim, PAINT.red, [u, top, v], [u, H + 0.3, v], 0.14)
    }
    for (const h of [DOOR.top, DOOR.top + 3.4, DOOR.top + 6.8, H - 0.3]) {
      const [a, b] = [facetAt(0, -off), facetAt(FL, -off)]
      rod(trim, PAINT.red, [a[0], h, a[1]], [b[0], h, b[1]], 0.14)
    }
    for (const d of [DOOR.d0, DOOR.d1]) {
      const [u, v] = facetAt(d, -off)
      rod(trim, PAINT.red, [u, y, v], [u, DOOR.top, v], 0.2)
    }
    void n
  }
  // the registration desk: its front band, screens on it, the queue's stanchions and belts, the staff
  const R = REGISTRO
  upright(trim, PAINT.red, [R.u0, R.v + 0.45 + PROUD], [R.u1, R.v + 0.45 + PROUD], y + 0.2, y + 0.8, EV)
  for (let u = R.u0 + 1.2; u < R.u1 - 0.5; u += 2.4) {
    block(paper, PAINT.black, u - 0.3, R.v - 0.1, u + 0.3, R.v + 0.05, y + 1.05, 0.4)
    people.push({ at: N(u, y, R.v - 1.0), yaw: FACING(0, 1), seed: 700 + u * 3 })
  }
  prints.quad({ text: 'REGISTRO', sub: 'gafetes · preregistro · expositores', size: [9, 1.8], board: '#c9302a', line: '#f6e7c8' }, N((R.u0 + R.u1) / 2, y + 3.0, R.v - 3.2 + 0.125 + PROUD), rightOf(EV))
  const lanes = [-58, -55, -52, -49]
  for (const u of lanes) {
    for (let v = R.v + 1.6; v < R.v + 9; v += 2.4) {
      rod(paper, PAINT.steelGrey, [u, y, v], [u, y + 1.0, v], 0.07)
      if (v + 2.4 < R.v + 9) rod(paper, PAINT.red, [u, y + 0.92, v], [u, y + 0.92, v + 2.4], 0.05, 0.08)
    }
  }
  // the queues: three lanes of people waiting, facing the desk
  for (let k = 0; k < 3; k++) for (let q = 0; q < 6; q++) people.push({ at: N(lanes[k]! + 1.5 + (q % 2) * 0.2, y, R.v + 1.7 + q * 1.05), yaw: FACING(0.05 * (q % 3 - 1), -1), seed: 400 + k * 10 + q, pose: q === 4 && k === 1 ? 'kid' : 'stand' })
  // the welcome banner on the east wall, and the way on over the gallery's mouth
  prints.quad({ text: 'EXPO JARDÍN PIÑATA 2026', sub: 'semillas · herramientas · piñatas · cartas · talleres', size: [22, 4.2], board: '#2f5fa8', line: '#f2c535', ppm: 46, picado: ['#e2423b', '#f2c535', '#3fae72', '#d9479b', '#f0a630'] }, N(L.u1 - 0.15 - PROUD, 8.4, (L.v0 + L.v1) / 2), rightOf(neg(EU)))
  prints.quad({ text: 'SALAS A1 · A2 · ARCADA', sub: 'Vestíbulo 1 →', size: [12, 2.2], board: '#f3f1ea', ink: '#c9302a', line: '#c9302a' }, N((GAL.w + GAL.e) / 2, 10, L.v1 - 0.15 - PROUD), rightOf(neg(EV)))
  prints.quad({ text: 'CENTRO INTERNACIONAL DE NEGOCIOS', sub: 'Monterrey · Vestíbulo 2', size: [16, 2], board: '#f3f1ea', ink: '#c9302a', line: null, ppm: 64 }, N(L.u0 + 0.15 + PROUD, 9.5, -112), rightOf(EU))
  // the palms in their pots
  for (const p of PARTS) {
    if (!p.id.startsWith('maceta') || p.kind !== 'vessel') continue
    palm(paper, p.at, 1.0)
  }
  // the hanging paper cempasúchil, on cords from the ceiling (hidden with it from above)
  const flowers: V3[] = [[-66, 10.2, -120], [-60, 9.2, -124], [-56, 10.8, -118], [-62, 11.2, -114], [-53, 9.6, -126], [-70, 9.8, -126], [-50, 10.4, -116]]
  flowers.forEach(([u, fy, v], k) => {
    rod(ceil, PAINT.steelGrey, [u, fy + 1.1, v], [u, H + 0.02, v], 0.03)
    ball(ceil, TISSUE[[1, 7, 4, 1, 6, 0, 7][k]!]!, [u, fy, v], 1.15, 1)
    ball(ceil, TISSUE[[6, 1, 7, 0, 1, 4, 3][k]!]!, [u, fy - 0.2, v], 0.55, 0)
  })
  // the ceiling's lights: rows of round panels just under it
  for (let u = L.u0 + 5; u < L.u1 - 3; u += 7) for (let v = L.v0 + 5; v < L.v1 - 3; v += 7) if (u + v > -196.81 + 4) disc(ceil, PAINT.lightPanel, u, H - 0.04, v, 0.8)
  // people crossing the lobby
  const r = rng(11)
  for (let k = 0; k < 12; k++) {
    const u = L.u0 + 4 + r() * (L.u1 - L.u0 - 8)
    const v = L.v0 + 3 + r() * (L.v1 - L.v0 - 9)
    if (u + v < -196.81 + 2.5 || (u > R.u0 - 1.5 && v < R.v + 10) || (u > -60 && v > -111.5)) continue
    people.push({ at: N(u, y, v), yaw: r() * Math.PI * 2, seed: 900 + k, pose: r() < 0.15 ? 'kid' : 'stand', wave: r() < 0.08 })
  }
}


/** a potted palm on a pot whose foot is `at` (world), its fronds fanned out from a short trunk */
function palm(s: Sheet, at: V3, top: number) {
  const base: V3 = [at[0], at[1] + top - 0.1, at[2]]
  s.use(PAINT.wood, YAW).bar(base, add(base, UP, 1.4), 0.18, 0.18)
  const crown = add(base, UP, 1.4)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.3
    const d: V3 = [Math.cos(a), 0, Math.sin(a)]
    const tip = add(add(crown, d, 1.5), UP, k % 2 ? -0.35 : 0.1)
    const side: V3 = [-d[2] * 0.32, 0, d[0] * 0.32]
    const mid = add(add(crown, d, 0.75), UP, 0.25)
    s.use(k % 2 ? PAINT.leaf : PAINT.leafLight, YAW)
    s.face([crown, add(mid, side), tip], UP)
    s.face([crown, tip, add(mid, side, -1)], UP)
  }
}

// ── I2 · the gallery ─────────────────────────────────────────────────────────────────────────────────────────────

function gallery(paper: Sheet, inlay: Sheet, ceil: Sheet, prints: Prints, people: Person[]) {
  const y = FLOOR_CONV
  const mid = (GAL.w + GAL.e) / 2
  // a runner of dark stone diamonds down the middle, a dark border along each wall
  for (let v = GAL.v0 + 3; v < GAL.head - 2; v += 4) inlay.use(PAINT.stoneDark, YAW).face([N(mid - 1.2, y + 0.04, v), N(mid, y + 0.04, v - 1.2), N(mid + 1.2, y + 0.04, v), N(mid, y + 0.04, v + 1.2)], UP)
  flat(inlay, PAINT.stoneDark, GAL.w + 1.2, GAL.v0 + 0.5, GAL.w + 1.6, GAL.head - 0.4, y + 0.04)
  flat(inlay, PAINT.stoneDark, GAL.e - 1.6, GAL.v0 + 0.5, GAL.e - 1.2, GAL.head - 0.4, y + 0.04)
  // its ceiling's light strip
  for (let v = GAL.v0 + 2; v < ARC.s - 2; v += 4) flat(ceil, PAINT.lightPanel, mid - 2.5, v, mid + 2.5, v + 2.2, CEIL_GALLERY - 0.04, true)
  // the information kiosk's pylon and its boards, its two guides
  rod(paper, PAINT.red, [INFO.u, y + 1.05, INFO.v], [INFO.u, y + 4.4, INFO.v], 0.35)
  block(paper, PAINT.red, INFO.u - 1.4, INFO.v - 0.12, INFO.u + 1.4, INFO.v + 0.12, y + 3.6, 1.0)
  for (const s of [-1, 1]) prints.quad({ text: 'INFORMACIÓN', sub: 'pregunta aquí', size: [2.6, 0.9], board: '#c9302a', line: '#f6e7c8' }, N(INFO.u, y + 4.1, INFO.v + s * (0.12 + PROUD)), rightOf(dir(0, s)))
  people.push({ at: N(INFO.u + 0.6, y, INFO.v + 2.1), yaw: FACING(0, -1), seed: 31 }, { at: N(INFO.u - 0.7, y, INFO.v + 2.0), yaw: FACING(0.3, -1), seed: 32, wave: true })
  // the posters on the panels (a poster each face)
  const posters: Print[] = [
    { text: 'TALLER DE PIÑATAS', sub: 'hoy 12:00 · foro Sala A2', size: [2.0, 2.3], board: '#d9479b', line: '#fff3c4' },
    { text: 'SEMILLAS NATIVAS', sub: 'intercambio · Sala A1', size: [2.0, 2.3], board: '#3fae72', line: '#fff3c4' },
    { text: 'BATALLA DE CARTAS', sub: 'torneo · la Arcada', size: [2.0, 2.3], board: '#7b4fc4', line: '#fff3c4' },
    { text: 'LOTERÍA', sub: '¡encuentra las cartas!', size: [2.0, 2.3], board: '#f0a630', ink: '#3a1f12', line: '#3a1f12' },
    { text: 'RIFA', sub: 'gana una piñata rara', size: [2.0, 2.3], board: '#2f8fce', line: '#fff3c4' },
    { text: 'TRIVIA', sub: 'plantas de Monterrey', size: [2.0, 2.3], board: '#e86f2d', line: '#fff3c4' },
    { text: 'CAFÉ DE OLLA', sub: 'La Arcada 1200', size: [2.0, 2.3], board: '#6b3a22', line: '#f2c535' },
    { text: 'DEMOSTRACIÓN', sub: 'cómo rellenar tu piñata', size: [2.0, 2.3], board: '#1f9e9a', line: '#fff3c4' },
  ]
  let k = 0
  for (const p of PARTS) {
    if (!p.id.startsWith('cartel') || p.kind !== 'box') continue
    for (const s of [-1, 1]) {
      const n = dir(s, 0)
      const c = add(p.at, n, 0.08 + PROUD)
      prints.quad(posters[k++ % posters.length]!, [c[0], y + 1.35, c[2]], rightOf(n))
    }
  }
  // the salones' numbers by their doors
  for (let i = 0; i < 8; i++) {
    const c = -100 + 8.6 * (i + 0.5)
    prints.quad({ text: `SALÓN ${101 + i}`, size: [1.3, 0.45], board: '#2f5fa8', line: null }, N(GAL.e - 0.15 - PROUD, y + 2.9, c + 1.7), rightOf(dir(-1, 0)))
  }
  // the lost Lotería card on a bench (the pickup), a few sitting on the benches
  const card = N(GAL.e - 0.55, y + 0.46, -40.2)
  prints.quad({ text: 'EL NOPAL', sub: 'Lotería · 23', size: [0.5, 0.75], board: '#fbf6e9', ink: '#2d6b2d', line: '#c9302a', ppm: 300 }, card, rightOf(dir(-1, 0)), dir(0, 1))
  for (const [u, v, s] of [[GAL.w + 0.55, -98.6, 1], [GAL.w + 0.55, -97, 1], [GAL.e - 0.55, -91.9, -1], [GAL.w + 0.55, -37.6, 1]] as [number, number, number][]) people.push({ at: N(u, y + 0.45, v), yaw: FACING(s, 0), seed: 50 + v, pose: 'sit' })
  // people walking up and down it
  const r = rng(23)
  for (let j = 0; j < 14; j++) {
    const u = GAL.w + 2.2 + r() * (GAL.e - GAL.w - 4.4)
    const v = GAL.v0 + 2 + r() * (GAL.head - GAL.v0 - 4)
    if (Math.hypot(u - INFO.u, v - INFO.v) < 3.2) continue
    people.push({ at: N(u, y, v), yaw: FACING(r() - 0.5, r() < 0.6 ? 1 : -1), seed: 1000 + j, pose: r() < 0.12 ? 'kid' : 'stand' })
  }
}

// ── I3 · the Arcada ──────────────────────────────────────────────────────────────────────────────────────────────

function arcada(paper: Sheet, trim: Sheet, inlay: Sheet, decal: Sheet, vault: Sheet, prints: Prints, people: Person[]) {
  const a = ARC
  const [s, n] = [a.s + 0.15, a.n - 0.15]
  const [w, e] = [a.w + 0.15, a.e - 0.15]
  const vc = (s + n) / 2
  const R = (n - s) / 2
  // the floor: grey stone, big teal-grey diamonds, cream borders
  flat(inlay, PAINT.arcadaGrey, w, s, e, n, FLOOR + 0.04)
  for (let u = w + 3; u < e - 1; u += 6)
    for (const [dv, du] of [[0, 0], [-6.1, 3], [6.1, 3]] as V2[]) {
      const cu = u + du
      if (cu > e - 2.8) continue
      const r = 2.7
      const cv = vc + dv
      decal.use(PAINT.arcadaTeal, YAW).face([N(cu - r, FLOOR + 0.08, cv), N(cu, FLOOR + 0.08, Math.max(s + 0.6, cv - r)), N(cu + r, FLOOR + 0.08, cv), N(cu, FLOOR + 0.08, Math.min(n - 0.6, cv + r))], UP)
    }
  flat(decal, PAINT.arcadaCream, w, s, e, s + 0.5, FLOOR + 0.08)
  flat(decal, PAINT.arcadaCream, w, n - 0.5, e, n, FLOOR + 0.08)
  // the clerestory band under the spring, both walls
  upright(trim, PAINT.clerestory, [w, s + PROUD], [e, s + PROUD], 13.2, 15.4, EV)
  upright(trim, PAINT.clerestory, [w, n - PROUD], [e, n - PROUD], 13.2, 15.4, neg(EV))
  // the red ring beams along both walls at the spring, carried by the columns
  for (const v of [COL_S, COL_N]) rod(paper, PAINT.red, [w, SPRING - 0.35, v], [e, SPRING - 0.35, v], 0.5, 0.6)
  // the brackets under the balconies (diagonals from each column), the bridge's lattice sides
  for (const u of COLUMNS)
    for (const [v, s2] of [[COL_S, 1], [COL_N, -1]] as V2[]) rod(paper, PAINT.red, [u, BALCONY - 2.4, v], [u, BALCONY - 0.5, v + s2 * 2.6], 0.16)
  for (const bu of BRIDGE) for (let v = BAL.s[1] + 1.2; v < BAL.n[0] - 0.5; v += 1.5) rod(paper, PAINT.red, [bu, BALCONY - 0.3, v], [bu, BALCONY - 0.3 - 0.6, v + 0.75], 0.08)
  // the vault: the mural in bands across it (a band every 7 m), the red ribs over the columns, the tympanums at both ends
  const bands = [PAINT.muralBlue, PAINT.muralOchre, PAINT.muralTeal, PAINT.muralRed, PAINT.muralSky, PAINT.muralOchre, PAINT.muralBlue, PAINT.muralTeal]
  const SEG = 12
  const arc = (k: number, rr = R): [number, number] => {
    const t = (k / SEG) * Math.PI
    return [vc - Math.cos(t) * rr, SPRING + Math.sin(t) * rr]
  }
  const nb = Math.round((e - w) / 7)
  const step = (e - w) / nb
  for (let b = 0; b < nb; b++) {
    const u0 = w + b * step
    const u1 = u0 + step
    for (let k = 0; k < SEG; k++) {
      const [v0, y0] = arc(k)
      const [v1, y1] = arc(k + 1)
      // (a lighter sky band along the crown)
      const p = k >= 4 && k < 8 ? (b % 2 ? PAINT.muralSky : PAINT.muralOchre) : bands[(b + (k < 4 ? 0 : 3)) % bands.length]!
      vault.use(p, YAW).face([N(u0, y0, v0), N(u1, y0, v0), N(u1, y1, v1), N(u0, y1, v1)], [0, -1, 0])
    }
  }
  for (const [u, p, out] of [[w, PAINT.clerestory, EU], [e, PAINT.panelGrey, neg(EU)]] as [number, Paint, V3][]) {
    vault.use(p, YAW)
    for (let k = 0; k < SEG; k++) {
      const [v0, y0] = arc(k)
      const [v1, y1] = arc(k + 1)
      vault.face([N(u, SPRING, vc), N(u, y0, v0), N(u, y1, v1)], out)
    }
  }
  for (const u of [...COLUMNS, w + 0.4, e - 0.4]) {
    for (let k = 0; k < SEG; k++) {
      const [v0, y0] = arc(k, R - 0.35)
      const [v1, y1] = arc(k + 1, R - 0.35)
      rod(vault, PAINT.red, [u, y0, v0], [u, y1, v1], 0.4, 0.45)
    }
  }
  // papel picado strung across the vault, thick by the convention centre's flight, then every 32 m
  for (const [g, u] of [-72, -66, -54, -46, -38, -10, 22, 54, 86, 118].entries()) picado(vault, [u, 10.4, s], [u, 10.4, n], 1.0, g)
  // the Arcada's banner on its east end, over the park entrance's doors; the halls' names over their entrances (over
  // the north balcony's rail where it runs in front), the aisle's halls over its openings, the cards' sign
  prints.quad({ text: 'CINTERMEX · LA ARCADA', sub: 'hoy: Expo Jardín Piñata · torneo de cartas · concierto · gala · graduación', size: [16, 6.4], board: '#c9302a', line: '#f2c535', ppm: 56, picado: ['#f2c535', '#3fae72', '#2f8fce', '#d9479b', '#f0a630', '#f3f1ea'] }, N(e - PROUD, 10.4, vc), rightOf(neg(EU)))
  prints.quad({ text: 'ACCESO PARQUE FUNDIDORA', size: [7, 0.8], board: '#2f8a52', line: null }, N(e - PROUD, 5.7, (ESTE.door[0] + ESTE.door[1]) / 2), rightOf(neg(EU)))
  // the park entrance's vestibule beyond: its name over the doors, palms either side of them, its lights, people
  // coming in
  prints.quad({ text: 'CINTERMEX', sub: 'Centro Internacional de Negocios Monterrey', size: [10, 2.2], board: '#2a2b30', ink: '#f3f1ea', line: null }, N(ESTE.u1 - 0.15 - PROUD, 8.5, (ESTE.s + ESTE.n) / 2), rightOf(neg(EU)))
  for (const v of [ESTE.s + 1.4, ESTE.n - 1.4]) {
    lathe(paper, PAINT.pot, [ESTE.u1 - 1.4, ESTE.floor, v], [[0, 0], [0.6, 0], [0.65, 0.9], [0, 0.9]], 10)
    palm(paper, N(ESTE.u1 - 1.4, ESTE.floor, v), 1.0)
  }
  for (let u = ESTE.head + 1.5; u < ESTE.u1 - 1; u += 3) flat(vault, PAINT.lightPanel, u - 0.7, -17, u + 0.7, -10.5, ESTE.ceil - 0.04, true)
  for (const [k, du, dv] of [[0, 157, -12], [1, 158.2, -15.4], [2, 160, -13.6], [3, 151.5, -9]] as [number, number, number][]) people.push({ at: N(du, k === 3 ? 1.3 : ESTE.floor + 0.04, dv), yaw: FACING(-1, 0.1 * k), seed: 1500 + k, pose: k === 2 ? 'kid' : 'stand' })
  for (const h of HALLS)
    h.doors.forEach(([d0, d1], i) => {
      const name = h.key === 'A' ? `SALA A${i + 1}` : h.name.toUpperCase()
      const under = (d0 + d1) / 2 > BAL.u0
      prints.quad({ text: name, sub: h.use, size: [5.4, 1.5], board: '#2f5fa8', line: '#f3f1ea' }, N((d0 + d1) / 2, under ? 8.6 : 6.8, n - PROUD), rightOf(neg(EV)))
    })
  for (const [t, sub, o0, o1] of [['SALA H', 'bazar navideño', 84, 94], ['SALA G', 'graduación', 123, 133]] as [string, string, number, number][]) {
    prints.quad({ text: t, sub, size: [5.4, 1.5], board: '#2f5fa8', line: '#f3f1ea' }, N((o0 + o1) / 2, 11.2, s + PROUD), rightOf(EV))
  }
  prints.quad({ text: 'BATALLA DE CARTAS', sub: 'mesas de práctica para la Arena', size: [4.2, 1.3], board: '#2f8a52', line: '#f2c535' }, N(-62.5, 3.4, n - PROUD), rightOf(neg(EV)))
  // the toilets by Sala B (their doors on the north wall), the restaurant's sign, first aid, the shop and the ATM
  for (const u of [-22.5, 1]) {
    upright(trim, PAINT.black, [u - 0.9, n - PROUD], [u + 0.9, n - PROUD], FLOOR + 0.04, 2.4, neg(EV))
    prints.quad({ text: 'SANITARIOS', size: [2.2, 0.5], board: '#3a3c42', line: null }, N(u, 3.0, n - PROUD), rightOf(neg(EV)))
  }
  prints.quad({ text: 'RESTAURANTE LA ARCADA 1200', sub: 'comida corrida · cabrito · aguas frescas', size: [12, 1.3], board: '#6b3a22', ink: '#f8e7c4', line: '#f2c535' }, N((RESTAURANTE.u0 + RESTAURANTE.u1) / 2, 4.3, s + PROUD), rightOf(EV))
  for (const [u, k] of [[48, 0], [52, 1], [56.5, 2]] as V2[]) lathe(paper, PAINT.steelGrey, [u, FLOOR + 1.05, s + 1.3], [[0, 0], [0.2, 0], [0.2, 0.45], [0, 0.45]], 8 + k * 0)
  prints.quad({ text: '✚ PRIMEROS AUXILIOS', size: [2.9, 0.7], board: '#f3f1ea', ink: '#c9302a', line: '#c9302a' }, N(AUXILIO.u, 2.1, AUXILIO.v - 1.1 - PROUD), rightOf(neg(EV)))
  prints.quad({ text: 'TIENDA', sub: 'agua · dulces · recuerdos', size: [5.6, 0.9], board: '#e86f2d', line: null }, N((TIENDA.u0 + TIENDA.u1) / 2, 2.1, s + 2.05 + PROUD), rightOf(EV))
  prints.quad({ text: 'CAJERO', size: [1.1, 0.4], board: '#2f5fa8', line: null }, N(9.1, 1.7, s + 0.8 + PROUD), rightOf(EV))
  // the café: its sign board on the roof, the coffee urns, its tables' stools
  const cu = (CAFE.u0 + CAFE.u1) / 2
  block(paper, PAINT.yellow, CAFE.u0 + 0.5, CAFE.v1 - 0.05, CAFE.u1 - 0.5, CAFE.v1 + 0.05, 3.55, 1.0)
  for (const sg of [-1, 1]) prints.quad({ text: 'CAFÉ LA ARCADA 1200', sub: 'café de olla · pan dulce · elotes', size: [6.6, 0.9], board: '#6b3a22', ink: '#f8e7c4', line: '#f2c535' }, N(cu, 4.05, CAFE.v1 + sg * (0.05 + PROUD)), rightOf(dir(0, sg)))
  for (const du of [-2, -1.2, 1.4]) lathe(paper, PAINT.steelGrey, [cu + du, FLOOR + 1.05, CAFE.v1 - 1.1], [[0, 0], [0.22, 0], [0.22, 0.5], [0.12, 0.6], [0, 0.6]], 8)
  people.push({ at: N(cu - 1.5, FLOOR, CAFE.v1 - 2.3), yaw: FACING(0, 1), seed: 77 }, { at: N(cu + 1.2, FLOOR, CAFE.v1 - 2.3), yaw: FACING(0, 1), seed: 78 })
  for (const [k, du] of [[0, -2.2], [1, -0.5], [2, 1.3]] as V2[]) people.push({ at: N(cu + du, FLOOR, CAFE.v1 + 0.2), yaw: FACING(0, -1), seed: 600 + k })
  for (const p of PARTS) {
    if (!p.id.startsWith('cafe-mesa') || p.kind !== 'box') continue
    for (const [dx, dz] of [[0.8, 0], [-0.8, 0]] as V2[]) people.push({ at: [p.at[0] + dx, FLOOR + 0.04, p.at[2] + dz], yaw: Math.atan2(-dx, -dz), seed: Math.round(p.at[0] * 7 + dx * 3) })
  }
  // the card tables: cards laid out, two players each, and onlookers
  CARTAS.u.forEach((u, iu) =>
    CARTAS.v.forEach((v, iv) => {
      for (let c = 0; c < 6; c++) {
        const du = -0.9 + (c % 3) * 0.9
        const dv = c < 3 ? -0.3 : 0.3
        flat(trim, TISSUE[(c + iu * 3 + iv) % TISSUE.length]!, u + du - 0.18, v + dv - 0.12, u + du + 0.18, v + dv + 0.12, FLOOR + 0.8 + 0.04)
      }
      people.push({ at: N(u, FLOOR, v - 1.2), yaw: FACING(0, 1), seed: 80 + iu * 4 + iv, pose: (iu + iv) % 2 ? 'kid' : 'stand' }, { at: N(u, FLOOR, v + 1.2), yaw: FACING(0, -1), seed: 90 + iu * 4 + iv, wave: iu === 1 && iv === 0 })
      people.push({ at: N(u + 1.8, FLOOR, v + 0.3), yaw: FACING(-1, 0), seed: 95 + iu * 4 + iv })
    }),
  )
  // people on the balconies and the bridge, looking over
  for (const [u, v, f] of [[-55, BAL.s[1] - 0.7, 1], [-52, BAL.s[1] - 0.6, 1], [-36, BAL.s[1] - 0.7, 1], [-53, BAL.n[0] + 0.7, -1], [-33, BAL.n[0] + 0.6, -1], [20, BAL.s[1] - 0.6, 1], [64, BAL.n[0] + 0.6, -1], [101, BAL.s[1] - 0.7, 1]] as V3[]) people.push({ at: N(u, BALCONY, v), yaw: FACING(0, f), seed: 120 + u, wave: u === -36 })
  for (const v of [-16, -13, -10]) people.push({ at: N((BRIDGE[0] + BRIDGE[1]) / 2 + (v === -13 ? 0.5 : -0.4), BALCONY, v), yaw: FACING(v === -13 ? -1 : 1, 0.2), seed: 140 + v })
  // the crowd: knots at the halls' entrances, the aisle's openings and the east doors, the restaurant, first aid, the
  // shop; a thin stream along the rest
  const r = rng(37)
  const knot = (cu: number, cv: number, k: number, spread: number, seed: number) => {
    for (let j = 0; j < k; j++) {
      const [u, v] = [cu + (r() - 0.5) * spread, Math.max(s + 1.2, Math.min(n - 1.2, cv + (r() - 0.5) * spread * 0.6))]
      people.push({ at: N(u, FLOOR + 0.04, v), yaw: FACING(r() - 0.5, cv > vc ? 1 : -1), seed: seed + j, pose: r() < 0.15 ? 'kid' : 'stand', wave: r() < 0.06 })
    }
  }
  HALLS.forEach((h, i) => h.doors.forEach(([d0, d1], j) => knot((d0 + d1) / 2, n - 2.6, 4, 5, 1300 + i * 20 + j * 10)))
  knot(89, s + 2.6, 5, 6, 1460)
  knot(128, s + 2.6, 5, 6, 1470)
  knot(e - 4, vc, 6, 5, 1480)
  for (const [u, v] of [[47, -18.6], [51.5, -18.6], [56, -15.2], [47, -15.2], [51.5, -15.2]] as V2[]) for (const du of [-0.9, 0.9]) people.push({ at: N(u + du, FLOOR + 0.04, v), yaw: FACING(-du, 0), seed: Math.round(u * 10 + du * 7 + v) })
  people.push({ at: N(52, FLOOR + 0.04, s + 0.7), yaw: FACING(0, 1), seed: 1490 }, { at: N(AUXILIO.u + 0.4, FLOOR + 0.04, AUXILIO.v - 1.6), yaw: FACING(0, 1), seed: 1491 }, { at: N(AUXILIO.u - 0.6, FLOOR + 0.04, AUXILIO.v - 1.7), yaw: FACING(0.3, 1), seed: 1492, pose: 'kid' })
  knot((TIENDA.u0 + TIENDA.u1) / 2, s + 3.2, 3, 4, 1495)
  for (let k = 0; k < 12; k++) {
    const u = w + 1.5 + r() * (e - w - 3)
    const v = s + 1.5 + r() * (n - s - 3)
    const busy = (u > CAFE.u0 - 4.5 && u < CAFE.u1 + 1 && v > CAFE.v0 - 2.5 && v < CAFE.v1 + 1.5) || (u > -63 && u < -54 && v > -17 && v < -9) || (u > -31 && u < -27 && v > -20.5 && v < -7.5) || (u < GAL.e + 1 && u > GAL.w - 1 && v < -19.8) || (u > RESTAURANTE.u0 && u < RESTAURANTE.u1 && v < -14) || Math.hypot(u - AUXILIO.u, v - AUXILIO.v) < 2.5
    if (busy) continue
    people.push({ at: N(u, FLOOR + 0.04, v), yaw: FACING(r() < 0.5 ? 1 : -1, (r() - 0.5) * 1.2), seed: 1200 + k, pose: r() < 0.14 ? 'kid' : 'stand', wave: r() < 0.05 })
  }
}


// ── I4 · Salas A1 + A2 ───────────────────────────────────────────────────────────────────────────────────────────

function salas(paper: Sheet, panel: Sheet, trim: Sheet, inlay: Sheet, decal: Sheet, ceil: Sheet, prints: Prints, people: Person[]) {
  const S = SALAS
  const [w, e, s, n] = [S.w + 0.15, S.e - 0.15, S.s + 0.15, S.n - 0.15]
  void panel
  // the expo's carpet: blue over the booths' field, red runners in from each entrance
  flat(inlay, PAINT.aisle, w + 1.2, 9.4, e - 1.2, n - 1.6, FLOOR + 0.04)
  for (const [u0, u1] of [ENTRADA_A1, ENTRADA_A2]) flat(inlay, PAINT.aisleRed, u0!, ARC.n + 0.15, u1!, 9.4, FLOOR + 0.04)
  // the dock doors on the north wall, their numbers; the halls' banner over them
  for (let k = 0; k < 6; k++) {
    const u = w + 6 + k * 15.5
    upright(trim, PAINT.dockDoor, [u, n - PROUD], [u + 5, n - PROUD], FLOOR + 0.04, 4.8, neg(EV))
    prints.quad({ text: `ANDÉN ${k + 1}`, size: [2.4, 0.6], board: '#f2c535', ink: '#2a2b30', line: null }, N(u + 2.5, 5.4, n - PROUD), rightOf(neg(EV)))
  }
  prints.quad({ text: 'EXPO JARDÍN PIÑATA 2026', sub: '¡bienvenidos a las Salas A1 y A2!', size: [24, 3.6], board: '#2f5fa8', line: '#f2c535', ppm: 42, picado: ['#e2423b', '#f2c535', '#3fae72', '#d9479b', '#f0a630'] }, N(-76, 8.6, n - PROUD), rightOf(neg(EV)))
  prints.quad({ text: 'SALA A1', size: [6, 1.5], board: '#f3f1ea', ink: '#2f5fa8', line: '#2f5fa8' }, N(w + PROUD, 8.5, 30), rightOf(EU))
  prints.quad({ text: 'SALA A2 · FORO', size: [7, 1.5], board: '#f3f1ea', ink: '#2f5fa8', line: '#2f5fa8' }, N(e - PROUD, 8.5, 60), rightOf(neg(EU)))
  for (const [u0, u1] of [ENTRADA_A1, ENTRADA_A2]) prints.quad({ text: 'ARCADA · SALIDA', size: [3.6, 0.7], board: '#3fae72', line: null }, N((u0! + u1!) / 2, 5.6, ARC.n + 0.15 + PROUD), rightOf(EV))
  // the ceiling: a dark space frame's bottom chords, light panels between them, hanging banners on cords
  const Y = CEIL_SALAS
  for (let u = w + 6; u < e; u += 6) rod(ceil, PAINT.frame, [u, Y - 0.6, s], [u, Y - 0.6, n], 0.16)
  for (let v = s + 6; v < n; v += 6) rod(ceil, PAINT.frame, [w, Y - 0.6, v], [e, Y - 0.6, v], 0.16)
  for (let u = w + 6; u < e - 3; u += 12) for (let v = s + 9; v < n - 3; v += 12) flat(ceil, PAINT.lightPanel, u + 0.6, v - 2.4, u + 5.4, v + 2.4, Y - 0.04, true)
  let c = 0
  for (const u of [-112, -94, -58, -40]) for (const v of [20, 50]) {
    const p = BOOTH_WALLS[c++ % BOOTH_WALLS.length]!
    const along = c % 2 ? EU : EV
    const half = 1.1
    const [a0, a1] = [add(N(u, 0, v), along, -half), add(N(u, 0, v), along, half)]
    for (const q of [a0, a1]) ceil.use(PAINT.steelGrey, YAW).bar([q[0], 9.6, q[2]], [q[0], Y - 0.6, q[2]], 0.03, 0.03)
    ceil.use(p, YAW).face([[a0[0], 5.4, a0[2]], [a1[0], 5.4, a1[2]], [a1[0], 9.6, a1[2]], [a0[0], 9.6, a0[2]]], rightOf(along))
    ceil.use(TISSUE[c % TISSUE.length]!, YAW).bar([a0[0], 9.6, a0[2]], [a1[0], 9.6, a1[2]], 0.12, 0.12)
  }
  // papel picado across the foyer, hung from the frame
  for (const v of [2, 6.5]) for (let u = w; u < e - 1; u += 12.1) picado(ceil, [u, 8.6, v], [Math.min(e, u + 12.1), 8.6, v], 0.8, Math.round(u))
  for (let u = w; u < e - 1; u += 12.1) for (const v of [2, 6.5]) rod(ceil, PAINT.steelGrey, [u, 8.6, v], [u, Y - 0.6, v], 0.025)

  booths(paper, trim, decal, prints, people)
}

/** the booths' wares by trade, and the names on their fascias */
const TRADES: { name: string; sub: string; ware: 'seeds' | 'tools' | 'pinatas' | 'cards' | 'plants' | 'food' }[] = [
  { name: 'SEMILLAS DEL NORTE', sub: 'semillas nativas', ware: 'seeds' },
  { name: 'VIVERO LA SILLA', sub: 'plantas y macetas', ware: 'plants' },
  { name: 'PIÑATERÍA LA ESTRELLA', sub: 'piñatas y papel china', ware: 'pinatas' },
  { name: 'CARTAS FUNDIDORA', sub: 'sobres · Lotería', ware: 'cards' },
  { name: 'HERRAMIENTAS EL JARDINERO', sub: 'palas · regaderas', ware: 'tools' },
  { name: 'NOPALERA REGIA', sub: 'cactus y suculentas', ware: 'plants' },
  { name: 'DULCES DE LINARES', sub: 'glorias · obleas', ware: 'food' },
  { name: 'PAPEL PICADO MTY', sub: 'tissue · cartón', ware: 'pinatas' },
  { name: 'ABONOS DEL VALLE', sub: 'tierra y composta', ware: 'seeds' },
  { name: 'MACETAS DE BARRO', sub: 'talavera · barro', ware: 'plants' },
  { name: 'COLECCIONISTAS', sub: 'cartas raras', ware: 'cards' },
  { name: 'RIEGO FÁCIL', sub: 'mangueras · aspersores', ware: 'tools' },
  { name: 'FLOR DE CEMPASÚCHIL', sub: 'flores de temporada', ware: 'plants' },
  { name: 'PIÑATAS DOÑA LUPE', sub: 'de estrella · de burro', ware: 'pinatas' },
  { name: 'HUERTO EN CASA', sub: 'kits de cultivo', ware: 'seeds' },
  { name: 'TALLER DE CARTÓN', sub: 'piñatas a la medida', ware: 'pinatas' },
]
const VENDOR_TRADE: Record<string, number> = { [VENDOR_BOOTHS.semillas]: 0, [VENDOR_BOOTHS.herramientas]: 4, [VENDOR_BOOTHS.pinateria]: 2, [VENDOR_BOOTHS.cartas]: 3 }
const FASCIA = ['#c9302a', '#2f5fa8', '#2d6b4a', '#7b4fc4', '#e86f2d', '#1f9e9a', '#3a3c42', '#d9479b']

function booths(paper: Sheet, trim: Sheet, decal: Sheet, prints: Prints, people: Person[]) {
  BOOTHS.forEach((b, k) => {
    const t = VENDOR_TRADE[b.id] ?? (k * 7 + b.k * 3) % TRADES.length
    const trade = TRADES[t]!
    const f = b.face
    const front = dir(0, -f)
    const [vf, vb] = [b.v, b.v + f * 2.9]
    const [v0, v1] = [Math.min(vf, vb), Math.max(vf, vb)]
    const wall = BOOTH_WALLS[(k * 3 + b.j) % BOOTH_WALLS.length]!
    // its carpet, its back wall's colour, its fascia board and print
    flat(decal, BOOTH_CARPETS[(k + b.k) % BOOTH_CARPETS.length]!, b.u - 1.42, v0 + 0.03, b.u + 1.42, v1 - 0.03, FLOOR + 0.08)
    const back = b.v + f * (ISLAND.depth / 2 - 0.1 - PROUD)
    upright(trim, wall, [b.u - 1.42, back], [b.u + 1.42, back], FLOOR + 0.1, 2.5, front)
    // (the fascia: a board across the booth's front from divider to divider, the print laid on it)
    upright(paper, PAINT.white, [b.u - 1.5, b.v + f * 0.02], [b.u + 1.5, b.v + f * 0.02], 2.4, 3.0, front)
    prints.quad({ text: trade.name, sub: trade.sub, size: [2.8, 0.52], board: FASCIA[t % FASCIA.length]!, line: null, ppm: 100 }, add(N(b.u, 2.7, b.v), front, 0.02 + PROUD), rightOf(front))
    // the counter's front panel in the booth's colour
    const cv = b.v + f * 0.75
    upright(trim, wall, [b.u - 0.95, cv - f * (0.3 + PROUD)], [b.u + 0.95, cv - f * (0.3 + PROUD)], FLOOR + 0.15, FLOOR + 0.9, front)
    if (f < 0 || VENDOR_TRADE[b.id] !== undefined) wares(paper, trim, trade.ware, b.u, cv, f, k)
    // a vendor behind the counter in most booths, sometimes a customer at it
    if (k % 5 === 0) people.push({ at: N(b.u + ((k % 5) - 2) * 0.2, FLOOR + 0.08, b.v + f * 1.6), yaw: FACING(0, -f), seed: 3000 + k })
    if (k % 12 === 1) people.push({ at: N(b.u + 0.4, FLOOR + 0.04, b.v - f * 0.7), yaw: FACING(0.2, f), seed: 4000 + k, pose: k % 12 === 0 ? 'kid' : 'stand' })
  })
}

/** the wares on a booth's counter (lean: a few pieces each) */
function wares(paper: Sheet, trim: Sheet, ware: (typeof TRADES)[number]['ware'], u: number, cv: number, f: number, k: number) {
  const top = FLOOR + 1.0
  const c = (i: number) => TISSUE[(k + i) % TISSUE.length]!
  void f
  switch (ware) {
    case 'seeds':
      for (let i = 0; i < 5; i++) flat(trim, c(i), u - 0.85 + i * 0.36, cv - 0.18, u - 0.6 + i * 0.36, cv + 0.18, top + 0.04)
      break
    case 'tools':
      block(paper, PAINT.red, u - 0.8, cv - 0.1, u - 0.1, cv + 0.1, top, 0.14)
      block(paper, PAINT.steelGrey, u + 0.1, cv - 0.15, u + 0.8, cv + 0.15, top, 0.3)
      break
    case 'pinatas':
      ball(paper, c(0), [u, top + 0.4, cv], 0.38, 0)
      break
    case 'cards':
      block(paper, c(1), u - 0.8, cv - 0.12, u - 0.2, cv + 0.12, top, 0.3)
      block(paper, c(4), u + 0.2, cv - 0.12, u + 0.8, cv + 0.12, top, 0.18)
      break
    case 'plants':
      block(paper, PAINT.pot, u - 0.25, cv - 0.2, u + 0.25, cv + 0.2, top, 0.3)
      ball(paper, k % 2 ? PAINT.leaf : PAINT.leafLight, [u, top + 0.6, cv], 0.36, 0)
      break
    case 'food':
      block(paper, c(0), u - 0.8, cv - 0.15, u - 0.1, cv + 0.15, top, 0.12)
      block(paper, c(3), u + 0.1, cv - 0.15, u + 0.8, cv + 0.15, top, 0.2)
      break
  }
}

// ── I6 · the feature stand ───────────────────────────────────────────────────────────────────────────────────────

function feature(paper: Sheet, trim: Sheet, star: Sheet, ceil: Sheet, prints: Prints, sign: Prints, people: Person[]): Spin {
  const F = FEATURE
  // the dais's red rim band, the cases' card packs, the pylons' prints
  lathe(paper, PAINT.red, [F.u, 0.44, F.v], [[F.r + 0.04, 0], [F.r + 0.04, 0.1], [F.r - 0.4, 0.1]], 32)
  for (const [du, dv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as V2[]) {
    const [u, v] = [F.u + du * 3.6, F.v + dv * 3.6]
    for (let i = 0; i < 3; i++) block(paper, TISSUE[(i + du + dv + 4) % TISSUE.length]!, u - 0.3 + i * 0.2, v - 0.12, u - 0.18 + i * 0.2, v + 0.12, 0.6, 0.3)
    const [pu, pv] = [F.u + du * 7.6, F.v + dv * 7.6]
    for (const [nu, nv] of [[du, 0], [0, dv]] as V2[]) {
      const nrm = dir(nu, nv)
      const c = add(N(pu, 3.6, pv), nrm, 0.4 + PROUD)
      prints.quad({ text: '★ PIÑATAS ★ SEMILLAS ★', size: [5.6, 0.7], board: '#f3f1ea', ink: '#c9302a', line: null }, c, UP, rightOf(nrm).map((x) => -x) as V3)
    }
  }
  // the turning stand: its table (6 cm over the plinth), the pole, the seven-pointed star piñata, its streamers
  const top = 0.96
  lathe(star, PAINT.yellow, [F.u, top, F.v], [[0, 0], [3.2, 0], [3.2, 0.22], [0, 0.22]], 28)
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    const [cu, cv] = [F.u + Math.cos(a) * 2.4, F.v + Math.sin(a) * 2.4]
    lathe(star, TISSUE[k % TISSUE.length]!, [cu, top + 0.22, cv], [[0, 0], [0.22, 0], [0.18, 0.4], [0, 0.4]], 6)
  }
  rod(star, PAINT.red, [F.u, top + 0.22, F.v], [F.u, 4.6, F.v], 0.16)
  const centre: V3 = [F.u, 5.6, F.v]
  ball(star, PAINT.muralOchre, centre, 1.15, 1)
  const c = N(...centre)
  const tips: V3[] = [[0, 1, 0], [0.95, 0.31, 0], [0.59, -0.81, 0], [-0.59, -0.81, 0], [-0.95, 0.31, 0], [0, 0.2, 0.98], [0, 0.2, -0.98]]
  tips.forEach((d, k) => {
    const g = new THREE.ConeGeometry(0.62, 2.3, 8, 1, true).translate(0, 1.15 + 0.95, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize()))
    star.use(TISSUE[[0, 1, 3, 4, 2, 5, 7][k]!]!, YAW).geometry(g.translate(...c), (q) => [q[0] - c[0], q[1] - c[1], q[2] - c[2]])
    // streamers from its tip
    const tip = add(c, d, 3.3)
    const side: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [-d[2], 0, d[0]]
    for (let j = -1; j <= 1; j++) {
      const a0 = add(tip, side, j * 0.12)
      star.use(TISSUE[(k + j + 4) % TISSUE.length]!, YAW).face([a0, add(a0, side, 0.1), add(add(a0, side, 0.1), UP, -1.1), add(a0, UP, -1.2)], rightOf(dir(1, 0)))
    }
  })
  // the turning sign over the stand: a square drum of four boards on a cord from the frame
  const sy = 9.2
  rod(ceil, PAINT.steelGrey, [F.u, sy + 0.9, F.v], [F.u, CEIL_SALAS - 0.6, F.v], 0.04)
  for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as V2[]) {
    const nrm = dir(du, dv)
    sign.quad({ text: 'EXPO JARDÍN PIÑATA', sub: 'hoy: la estrella gira', size: [4.4, 1.6], board: '#e2423b', line: '#f2c535' }, add(N(F.u, sy, F.v), nrm, 2.2), rightOf(nrm))
  }
  // its lid and its floor, boards across the drum's top and bottom
  for (const [y, s] of [[sy + 0.8, 1], [sy - 0.8, -1]] as V2[]) sign.quad({ text: '★', size: [4.4, 4.4], board: '#e2423b', ink: '#f2c535', line: '#f2c535', ppm: 40 }, N(F.u, y, F.v), EU, s > 0 ? EV : neg(EV))
  // the crowd round the stand
  const r = rng(5)
  for (let k = 0; k < 18; k++) {
    const a = r() * Math.PI * 2
    const d = k < 6 ? 4.6 + r() * 0.8 : 6.6 + r() * 1.4
    const y = d < 5.8 ? 0.5 : FLOOR + 0.04
    people.push({ at: N(F.u + Math.cos(a) * d, y, F.v + Math.sin(a) * d), yaw: FACING(-Math.cos(a), -Math.sin(a)), seed: 1500 + k, pose: r() < 0.3 ? 'kid' : 'stand', wave: r() < 0.25 })
  }
  void trim
  return { pivot: N(F.u, 0, F.v), axis: [0, 1, 0], rate: (Math.PI * 2) / 24 }
}

// ── I6 · the raffle and the quiz ─────────────────────────────────────────────────────────────────────────────────

function games(paper: Sheet, trim: Sheet, wheel: Sheet, prints: Prints, people: Person[]): Spin {
  // the raffle's wheel of fortune on its post, facing the foyer: twelve wedges, a rim, a hub; the pointer over it
  const [u, v] = [RIFA.u, RIFA.v + 2.05 - 0.125 - 0.06]
  const cy = 1.85
  const R = 1.45
  const face = dir(0, -1)
  const right = rightOf(face)
  const c = N(u, cy, v)
  const at = (a: number, r: number, out = 0): V3 => add(add(add(c, right, Math.cos(a) * r), UP, Math.sin(a) * r), face, out)
  for (let k = 0; k < 12; k++) {
    const a0 = (k / 12) * Math.PI * 2
    const a1 = ((k + 1) / 12) * Math.PI * 2
    wheel.use(TISSUE[k % TISSUE.length]!, YAW).face([at(0, 0, 0.1), at(a0, R, 0.1), at((a0 + a1) / 2, R, 0.1), at(a1, R, 0.1)], face)
    wheel.use(PAINT.white, YAW).face([at(0, 0, 0), at(a1, R, 0), at(a0, R, 0)], neg(face))
    wheel.use(PAINT.yellow, YAW).bar(at(a0, R, 0.05), at(a1, R, 0.05), 0.12, 0.16)
  }
  wheel.use(PAINT.red, YAW).bar(at(0, 0, -0.12), at(0, 0, 0.22), 0.3, 0.3)
  const tip = N(u, cy + R - 0.15, v - 0.24)
  paper.use(PAINT.red, YAW).face([tip, add(add(tip, UP, 0.5), right, -0.18), add(add(tip, UP, 0.5), right, 0.18)], face)
  rod(paper, PAINT.red, [u, cy + R + 0.35, v - 0.24], [u, cy + R + 0.35, RIFA.v + 2.05 - 0.125], 0.08)
  prints.quad({ text: 'RIFA', sub: 'gira la rueda · gana una piñata', size: [5.4, 1.1], board: '#7b4fc4', line: '#f2c535' }, N(u, 4.3, RIFA.v + 2.2 - PROUD - 0.01), rightOf(face))
  // its ticket box, the queue
  block(paper, PAINT.red, u - 1.9, RIFA.v - 0.25, u - 1.3, RIFA.v + 0.25, FLOOR + 1.0, 0.45)
  people.push({ at: N(u + 1.2, FLOOR + 0.04, RIFA.v + 1.0), yaw: FACING(0, -1), seed: 51, wave: true })
  for (let q = 0; q < 6; q++) people.push({ at: N(u - 0.6 + (q % 2) * 0.3, FLOOR + 0.04, RIFA.v - 1.3 - q * 0.95), yaw: FACING(0, 1), seed: 52 + q, pose: q % 3 === 1 ? 'kid' : 'stand' })
  // the quiz: three buzzers, its score board, its host and players
  const T = TRIVIA
  for (const du of [-1.6, 0, 1.6]) lathe(paper, PAINT.red, [T.u + du, FLOOR + 1.0, T.v], [[0, 0], [0.2, 0], [0.16, 0.12], [0, 0.16]], 10)
  prints.quad({ text: 'TRIVIA DEL JARDÍN', sub: 'plantas · piñatas · Monterrey', size: [6.2, 1.5], board: '#2f8fce', line: '#f2c535' }, N(T.u, 4.2, T.v + 2.2 - PROUD - 0.01), rightOf(face))
  prints.quad({ text: 'ROJO 3 · AZUL 5 · VERDE 2', size: [4.6, 0.8], board: '#1d2833', ink: '#f2c535', line: null }, N(T.u, 2.6, T.v + 2.2 - PROUD - 0.01), rightOf(face))
  people.push({ at: N(T.u, FLOOR + 0.04, T.v + 1.2), yaw: FACING(0, -1), seed: 61, wave: true })
  for (const [k, du] of [[0, -1.6], [1, 0], [2, 1.6]] as V2[]) people.push({ at: N(T.u + du, FLOOR + 0.04, T.v - 1.0), yaw: FACING(0, 1), seed: 62 + k, pose: k === 1 ? 'kid' : 'stand', wave: k === 2 })
  for (let q = 0; q < 5; q++) people.push({ at: N(T.u - 2.4 + q * 1.2, FLOOR + 0.04, T.v - 2.6 - (q % 2) * 0.6), yaw: FACING(0, 1), seed: 70 + q })
  void trim
  // (the wheel turns about its axle, facing the foyer)
  return { pivot: c, axis: face, rate: (Math.PI * 2) / 5 }
}

// ── I6 · the stage and its seats ─────────────────────────────────────────────────────────────────────────────────

function stage(paper: Sheet, inlay: Sheet, trim: Sheet, prints: Prints, people: Person[]) {
  const S = STAGE
  flat(inlay, PAINT.stageBoards, S.u0 + 0.05, S.v0 + 0.05, S.u1 - 0.05, S.v1 - 0.05, S.y + 0.04)
  // the screen on the backdrop, its frame
  const fy = S.v1 + 0.3 - 0.15 - PROUD
  prints.quad({ text: 'DEMOSTRACIÓN EN VIVO', sub: 'cómo rellenar y colgar tu piñata · 13:00', size: [13, 4.6], board: '#1f9e9a', line: '#f2c535', ppm: 70, picado: ['#e2423b', '#f2c535', '#d9479b', '#f3f1ea'] }, N((S.u0 + S.u1) / 2, 4.3, fy), rightOf(neg(EV)))
  // speakers on stands either side, the demo table and its piñata, two presenters
  for (const u of [S.u0 + 0.8, S.u1 - 0.8]) block(paper, PAINT.black, u - 0.45, S.v0 + 0.6, u + 0.45, S.v0 + 1.3, S.y, 1.6)
  const tu = (S.u0 + S.u1) / 2 - 2
  block(paper, PAINT.wood, tu - 1.2, S.v0 + 2.0, tu + 1.2, S.v0 + 2.9, S.y, 0.85)
  ball(paper, TISSUE[4]!, [tu, S.y + 1.3, S.v0 + 2.45], 0.42, 0)
  for (const d of [[0.6, 0.1], [-0.6, 0.1], [0, 0.6]] as V2[]) ball(paper, TISSUE[(d[0] > 0 ? 6 : 1)]!, [tu + d[0], S.y + 1.3 + d[1], S.v0 + 2.45], 0.16, 0)
  people.push({ at: N(tu + 1.6, S.y + 0.04, S.v0 + 2.2), yaw: FACING(0, -1), seed: 201, wave: true }, { at: N(tu - 1.8, S.y + 0.04, S.v0 + 2.4), yaw: FACING(0.4, -1), seed: 202 })
  // the seats' backs and the audience
  const r = rng(91)
  for (let row = 0; row < SEATS.rows; row++) {
    const v = SEATS.v0 + row * SEATS.step
    SEATS.blocks.forEach(([u0, u1], b) => {
      block(paper, b ? PAINT.seatRed : PAINT.seatBlue, u0, v - 0.32, u1, v - 0.22, FLOOR + 0.45, 0.5)
      for (let u = u0 + 0.35; u < u1 - 0.2; u += 0.62) if (r() < 0.22) people.push({ at: N(u, FLOOR + 0.45, v + 0.02), yaw: FACING(0, 1), seed: 2000 + row * 40 + Math.round(u * 3), pose: 'sit', wave: r() < 0.06 })
    })
  }
  void trim
}

// ── the crowd in the halls ───────────────────────────────────────────────────────────────────────────────────────

function crowd(people: Person[]) {
  const S = SALAS
  const r = rng(77)
  const blocked = (u: number, v: number) => {
    for (const isl of ISLANDS) if (u > isl.u0 - 1.1 && u < isl.u0 + ISLAND.width + 1.1 && v > isl.v0 - 0.5 && v < isl.v0 + ISLAND.depth + 0.5) return true
    if (Math.hypot(u - FEATURE.u, v - FEATURE.v) < 8.6) return true
    if (u > STAGE.u0 - 3.2 && u < STAGE.u1 + 3.2 && v > SEATS.v0 - 1 && v < S.n) return true
    if (Math.abs(u - RIFA.u) < 3.6 && v > RIFA.v - 7 && v < RIFA.v + 2.8) return true
    if (Math.abs(u - TRIVIA.u) < 4 && v > TRIVIA.v - 3.4 && v < TRIVIA.v + 2.8) return true
    return false
  }
  let n = 0
  for (let k = 0; k < 900 && n < 60; k++) {
    const u = S.w + 1.5 + r() * (S.e - S.w - 3)
    const v = S.s + 1.5 + r() * (S.n - S.s - 3)
    if (blocked(u, v)) continue
    n++
    // (most walk along the aisles, east or west; some north or south)
    const ew = r() < 0.6
    people.push({ at: N(u, FLOOR + 0.04, v), yaw: ew ? FACING(r() < 0.5 ? 1 : -1, (r() - 0.5) * 0.4) : FACING((r() - 0.5) * 0.4, r() < 0.5 ? 1 : -1), seed: 5000 + k, pose: r() < 0.16 ? 'kid' : 'stand', wave: r() < 0.04 })
  }
}
