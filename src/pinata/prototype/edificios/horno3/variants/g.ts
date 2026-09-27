// PROTOTYPE — Horno 3, variant G: the Gigante Durmiente as a crepe-wrapped piñata. A papier-mâché body under rows of
// fringed papel de china, glued on in bands from the bottom up, each row's cut fringe falling over the glued edge of the
// one below: rust browns and blacks alternating on the furnace, blacks and greys on the pipes (the "horns"), dark greys
// on the pavilion (its louvres are the rows), rust-orange on the platforms' fascias. The thin parts (the skip bridge's
// truss, the headframe, the railings, the stairs) are sticks wound in spiralled tissue strips, and tassels hang from
// the bleeder stacks, as from a piñata's cones. Built at real scale, centred at the origin, north −z, east +x.
import * as THREE from 'three'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { Loft, type V3, lathe, ring, smooth, tassel, tube, wrapLoft } from './g/loft'
import { type Kit, banner, house, newKit, platform, stair, truss } from './g/parts'
import { spiralMaterial } from './g/spiral'
import { tissueMaterial } from './g/tissue'

// ── the paper ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** the furnace: rust browns and blacks, row by row */
const FURNACE = ['#6e3b22', '#2a2421', '#80482a', '#221e1c']
const FURNACE_BODY = '#2a1a12'
/** the pipes: blacks and dark greys */
const PIPE = ['#222226', '#3f4045', '#2a2a2e', '#4a4b50']
const PIPE_BODY = '#151517'
/** the A-frame's legs: black and rust */
const LEG = ['#2a2522', '#6a3a22', '#1f1c1a']
/** the platforms' fascias, the skip bridge, the railings: rust-orange */
const FASCIA = ['#b9582a', '#9b4623', '#c4642e']
const DECK = '#7a4428'
const RAIL = '#d46a2e'
const BRIDGE = '#c25c2a'
const FRAME = '#5a3a2a'
/** the pavilion: dark-grey louvres; its roof a brownish grey */
const WALL = ['#4a4e55', '#60656d', '#42464c']
const ROOF = ['#6e6760', '#827a70', '#5e5852']
const CLERESTORY = ['#565a61', '#6c7078']
/** the piñata's flourishes */
const TASSEL = ['#e8742a', '#e0409a', '#f2c230']
const BANNERS = ['#e0409a', '#f2c230', '#6fbf4a', '#f06a4a', '#3a7bd5']

const TUBE = { cut: 0.62, flare: 0.3, hang: 0.45, lift: 0.05, vr: 4 as const }

// ── the furnace: hearth and bosh, the shaft, the throat; the bustle pipe round its waist ─────────────────────────

/** the furnace's radius at height y (for the platforms' holes) */
const PROFILE: [number, number][] = [
  [7.4, 20],
  [7.4, 21.5],
  [8.3, 27.5],
  [8.3, 31],
  [5.5, 45],
  [5.3, 48],
  [3.4, 51.5],
]
function furnaceR(y: number) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, y0] = PROFILE[i - 1]!
    const [r1, y1] = PROFILE[i]!
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return PROFILE[PROFILE.length - 1]![0]
}

function furnace(kit: Kit) {
  wrapLoft(kit.strips, kit.body, new Loft(lathe(0, 0, PROFILE, 36), true), {
    ...TUBE,
    pitch: 1.05,
    drop: 1.65,
    seg: 1.1,
    palette: FURNACE,
    body: FURNACE_BODY,
    seed: 1,
  })
  // the bustle pipe, a fat ring round the bosh: rows run round it, from underneath up over the top
  const bustle: [number, number][] = []
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 - 0.2 + (i / 8) * (Math.PI + 0.9)
    bustle.push([9.6 + 1.05 * Math.cos(a), 26.2 + 1.05 * Math.sin(a)])
  }
  wrapLoft(kit.strips, kit.body, new Loft(lathe(0, 0, bustle, 40), true), { ...TUBE, pitch: 0.55, drop: 0.9, seg: 1.1, hang: 0.55, palette: PIPE, body: PIPE_BODY, seed: 2 })
  // the charging top: a drum, the bell housing, a little cone
  const top: [number, number][] = [
    [3.4, 51.3],
    [3.3, 57.5],
    [2.5, 59.5],
    [2.5, 62.5],
    [1.4, 64],
    [0.3, 64.8],
  ]
  wrapLoft(kit.strips, kit.body, new Loft(lathe(0, 0, top, 20), true), { ...TUBE, pitch: 0.8, drop: 1.25, seg: 0.9, palette: FURNACE, body: FURNACE_BODY, seed: 3 })
}

// ── platforms, the stairs between them, the headframe ─────────────────────────────────────────────────────────────

const PLATFORMS: { y: number; sides: number; apothem: number; hole: number }[] = [
  { y: 29, sides: 8, apothem: 10.6, hole: furnaceR(29) + 0.2 },
  { y: 37, sides: 8, apothem: 10.2, hole: furnaceR(37) + 0.2 },
  { y: 45, sides: 4, apothem: 12, hole: furnaceR(45) + 0.2 },
  { y: 52, sides: 4, apothem: 10.5, hole: 3.6 },
  { y: 59, sides: 4, apothem: 8.5, hole: 2.7 },
  { y: 65, sides: 4, apothem: 7.5, hole: 0 },
  { y: 71, sides: 4, apothem: 5.6, hole: 0 },
]

function platforms(kit: Kit) {
  PLATFORMS.forEach((p, i) => platform(kit, { c: [0, 0], ...p, fascia: FASCIA, deck: DECK, rail: RAIL, seed: 20 + i }))
  // zig-zag flights up the south face, outside the platforms, a landing at each end
  for (let i = 0; i < 4; i++) {
    const lo = PLATFORMS[i]!
    const hi = PLATFORMS[i + 1]!
    const z = Math.max(lo.apothem, hi.apothem) + 1.1
    const s = i % 2 === 0 ? 1 : -1
    stair(kit, [-4.2 * s, lo.y, z], [4.2 * s, hi.y, z])
    for (const [x, y, ap] of [
      [-4.2 * s, lo.y, lo.apothem],
      [4.2 * s, hi.y, hi.apothem],
    ] as const) {
      const x2 = x + (x > 0 ? 0.9 : -0.9)
      kit.body.box([x2, y - 0.12, (ap + z + 0.8) / 2], [1.1, 0, 0], [0, 0.12, 0], [0, 0, (z + 0.8 - ap) / 2 + 0.05], DECK)
    }
  }
  // the headframe: four columns from the throat to the top, braced on every face between the decks
  const m = kit.members
  const cs: [number, number][] = [
    [5, 5],
    [-5, 5],
    [-5, -5],
    [5, -5],
  ]
  for (const [x, z] of cs) m.add([x, 45, z], [x, 74, z], 0.38, FRAME, { width: 0.4 })
  const levels = [45, 52, 59, 65, 71, 74]
  for (let l = 0; l < levels.length - 1; l++) {
    const y0 = levels[l]!
    const y1 = levels[l + 1]!
    for (let k = 0; k < 4; k++) {
      const [x0, z0] = cs[k]!
      const [x1, z1] = cs[(k + 1) % 4]!
      if (l % 2 === 0) m.add([x0, y0, z0], [x1, y1, z1], 0.2, FRAME)
      else m.add([x1, y0, z1], [x0, y1, z0], 0.2, FRAME)
      m.add([x0, y1, z0], [x1, y1, z1], 0.26, FRAME)
    }
  }
  // the top's cross beams: two big cantilevers out west over the downcomer, braced back to the frame
  for (const z of [-2.6, 2.6]) {
    m.add([4.5, 67.5, z], [-15, 67.5, z], 0.5, FRAME, { width: 0.45 })
    m.add([-4, 61, z], [-12, 67.5, z], 0.3, FRAME)
  }
}

// ── the pipes: two uptakes rising, bending over into the horns, and the downcomer running west to the dust catcher ─

function pipes(kit: Kit) {
  const look = { ...TUBE, pitch: 0.85, drop: 1.35, seg: 0.8, palette: PIPE, body: PIPE_BODY }
  let seed = 40
  for (const s of [-1, 1]) {
    // up from the throat… (rows from the base)
    const up = smooth(
      [
        [0.6, 49, s * 4.3],
        [0.6, 58, s * 5.3],
        [0.3, 66, s * 5.7],
        [-1.2, 70.8, s * 5.8],
        [-3.6, 72.4, s * 5.8],
      ],
      40,
    )
    wrapLoft(kit.strips, kit.body, new Loft(tube(up, 1.25, 12), true), { ...look, seed: seed++ })
    // …and down the other side to the junction (rows from the junction up to the bend's crown)
    const down = smooth(
      [
        [-11.6, 57.5, s * 1.2],
        [-10.6, 62, s * 3.6],
        [-8.8, 67.5, s * 5.4],
        [-6.3, 71.2, s * 5.8],
        [-3.6, 72.4, s * 5.8],
      ],
      34,
    )
    wrapLoft(kit.strips, kit.body, new Loft(tube(down, 1.25, 12), true), { ...look, seed: seed++ })
    // the bleeder stack standing on the crown, its tassel at the tip: the horn
    const bl = smooth(
      [
        [-3.6, 72.2, s * 5.8],
        [-3.6, 76, s * 5.9],
        [-3.5, 79.5, s * 6.1],
      ],
      10,
    )
    wrapLoft(kit.strips, kit.body, new Loft(tube(bl, 0.6, 8), true), { ...look, pitch: 0.6, drop: 0.95, seg: 0.6, seed: seed++ })
    tassel(kit.strips, [-3.5, 79.6, s * 6.1], 1.1, 4.8, TASSEL, seed++)
  }
  // the junction's knot, a ball the three pipes meet in
  const ball: [number, number][] = []
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI
    ball.push([Math.max(0.05, 2.2 * Math.cos(a)), 57.3 + 2.2 * Math.sin(a)])
  }
  wrapLoft(kit.strips, kit.body, new Loft(lathe(-11.8, 0, ball, 16), true), { ...look, pitch: 0.7, drop: 1.1, seed: seed++ })
  // the downcomer, west and down to the dust catcher
  const dc = smooth(
    [
      [-40.6, 26.8, -2],
      [-39.6, 30.5, -1.8],
      [-35, 35, -1.4],
      [-15, 53.5, -0.2],
      [-12, 57.3, 0],
    ],
    60,
  )
  wrapLoft(kit.strips, kit.body, new Loft(tube(dc, 1.5, 12), true), { ...look, seed: seed++ })
  // the dust catcher: a tall drum on a cone, on four legs
  const dust: [number, number][] = [
    [0.7, 4.5],
    [4.0, 9],
    [4.0, 21.5],
    [2.6, 25],
    [1.5, 27.6],
  ]
  wrapLoft(kit.strips, kit.body, new Loft(lathe(-41, -2, dust, 24), true), { ...TUBE, pitch: 1.0, drop: 1.6, seg: 1.1, palette: FURNACE, body: FURNACE_BODY, seed: seed++ })
  for (const [dx, dz] of [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const)
    kit.members.add([-41 + dx * 3.8, 0, -2 + dz * 3.8], [-41 + dx * 3.1, 10, -2 + dz * 3.1], 0.35, FRAME)
}

// ── the A-frame: two massive inclined legs braced back from the top to the ground, west ───────────────────────────

function aFrame(kit: Kit) {
  const legs: [THREE.Vector3, THREE.Vector3][] = []
  for (const s of [-1, 1]) {
    const foot = new THREE.Vector3(-34, -0.2, s * 14)
    const head = new THREE.Vector3(-6.2, 63, s * 8.6)
    legs.push([foot, head])
    const path = Array.from({ length: 12 }, (_, i) => foot.clone().lerp(head, i / 11))
    wrapLoft(kit.strips, kit.body, new Loft(tube(path, 1.55, 4, Math.PI / 4), true), {
      ...TUBE,
      pitch: 1.2,
      drop: 1.8,
      seg: 1.2,
      hang: 0.6,
      vr: 3,
      sharp: true,
      palette: LEG,
      body: FURNACE_BODY,
      seed: 60 + s,
    })
    // its head tied back to the headframe
    kit.members.add(head, [-4, 63, s * 4], 0.45, FRAME)
    kit.members.add(head.clone().setY(58), [-4, 53, s * 4], 0.3, FRAME)
  }
  const m = kit.members
  m.add([-6.2, 63, -8.6], [-6.2, 63, 8.6], 0.55, FRAME, { width: 0.45 })
  // X-braces between the legs
  const at = (s: number, t: number) => (s < 0 ? legs[0]! : legs[1]!)[0].clone().lerp((s < 0 ? legs[0]! : legs[1]!)[1], t)
  for (const [t0, t1] of [
    [0.18, 0.42],
    [0.42, 0.66],
  ] as const) {
    m.add(at(-1, t0), at(1, t1), 0.32, FRAME)
    m.add(at(1, t0), at(-1, t1), 0.32, FRAME)
    m.add(at(-1, t1), at(1, t1), 0.36, FRAME)
  }
}

// ── the skip bridge: the long rust-orange truss from the ground up to the top, east ──────────────────────────────

function skipBridge(kit: Kit) {
  const A: V3 = [46, 0.4, 4]
  const B: V3 = [6.5, 64.6, 0.6]
  const t = truss(kit, { a: A, b: B, width: 5.4, depth: 4.2, panel: 4.4, chordR: 0.42, webR: 0.22, color: BRIDGE })
  const at = (u: number, sw: number, top: number) => t.at(u, sw, top)
  // its floor, a paper plank the skip runs on, and the track
  const mid = at(0.5, 0, 0).add(t.n.clone().multiplyScalar(0.25))
  kit.body.box(mid, t.e.clone().multiplyScalar(t.len / 2), t.n.clone().multiplyScalar(0.12), t.w.clone().multiplyScalar(2.5), DECK)
  for (const sw of [-0.28, 0.28]) kit.members.add(at(0, sw, 0.12).addScaledVector(t.n, 0.4), at(1, sw, 0.12).addScaledVector(t.n, 0.4), 0.14, '#3a3634', { sides: 4 })
  // the skip, a little papier-mâché bucket, a third of the way up
  const skip = at(0.36, 0, 0).addScaledVector(t.n, 1.5)
  kit.body.box(skip, t.e.clone().multiplyScalar(1.4), t.n.clone().multiplyScalar(1.0), t.w.clone().multiplyScalar(1.0), '#4a2c1c')
  // the stair up its south side: treads on a stringer outside the truss, a handrail
  const side = t.w.z > 0 ? 1 : -1
  const out = t.w.clone().multiplyScalar(side * 1.1)
  const s0 = at(0.02, side, 0).add(out)
  const s1 = at(0.97, side, 0).add(out)
  kit.members.add(s0, s1, 0.14, BRIDGE, { sides: 4 })
  kit.members.add(s0.clone().add(out), s1.clone().add(out), 0.14, BRIDGE, { sides: 4 })
  kit.members.add(s0.clone().add(out).setY(s0.y + 1.1), s1.clone().add(out).setY(s1.y + 1.1), 0.07, RAIL, { sides: 5 })
  const steps = Math.round(s0.distanceTo(s1) / 0.55)
  for (let i = 1; i < steps; i++) {
    const p = s0.clone().lerp(s1, i / steps).addScaledVector(out, 0.5)
    kit.body.box(p, [0.18, 0, 0], [0, 0.04, 0], out.clone().multiplyScalar(0.55), DECK)
  }
  // the trestle holding it up halfway: two legs and braces
  const u = 0.46
  for (const sw of [-1, 1]) {
    const top = at(u, sw, 0)
    kit.members.add([top.x + 2.5, 0, top.z + sw * 3], top, 0.4, BRIDGE, { width: 0.4 })
    kit.members.add([top.x - 2.5, 0, top.z + sw * 3], top, 0.4, BRIDGE, { width: 0.4 })
  }
  const l = at(u, -1, 0)
  const r = at(u, 1, 0)
  for (const f of [0.3, 0.62]) {
    const y = l.y * f
    kit.members.add([l.x, y, l.z - 3 * (1 - f)], [r.x, y, r.z + 3 * (1 - f)], 0.25, BRIDGE)
  }
  // the hoist house at its foot
  house(kit, [51.5, 0, 4], 5.5, 4.5, 6, 3, { walls: WALL, roof: FASCIA, seed: 80 })
}

// ── the museum pavilion: faceted walls of dark louvres, a hipped roof rising to the furnace ──────────────────────

const PAV = { c: [0, 0, 5] as V3, rx: 29, rz: 25, sides: 10 }

function pavilion(kit: Kit) {
  const poly = (y: number, scale = 1) => ring([PAV.c[0], y, PAV.c[2]], PAV.rx * scale, PAV.rz * scale, PAV.sides)
  const furn = (y: number) => ring([0, y, 0], 8.4, 8.4, PAV.sides)
  const toward = (t: number, y: number, scale = 1.04) => poly(y, scale).map((p, k) => p.lerp(furn(y)[k]!, t))
  const walls = { cut: 0.58, flare: 0.36, hang: 0.4, lift: 0.05, vr: 3 as const, sharp: true }
  // the walls: the louvres are the rows
  wrapLoft(kit.strips, kit.body, new Loft([poly(0), poly(13)], true), { ...walls, pitch: 1.05, drop: 1.65, seg: 3, palette: WALL, body: '#26282b', seed: 90 })
  // the lower roof, from a little overhanging eave up toward the furnace
  wrapLoft(kit.strips, kit.body, new Loft([toward(0, 13.1), toward(0.5, 19.5)], true), { ...walls, pitch: 1.15, drop: 1.8, seg: 3, hang: 0.2, palette: ROOF, body: '#343230', seed: 91 })
  // the clerestory band
  wrapLoft(kit.strips, kit.body, new Loft([toward(0.5, 19.3), toward(0.5, 22)], true), { ...walls, pitch: 0.9, drop: 1.4, seg: 3, palette: CLERESTORY, body: '#26282b', seed: 92 })
  // the upper roof, up to the furnace
  wrapLoft(kit.strips, kit.body, new Loft([toward(0.5, 22), toward(1, 24.6)], true), { ...walls, pitch: 1.1, drop: 1.7, seg: 3, hang: 0.2, palette: ROOF, body: '#343230', seed: 93 })

  const P = poly(0)
  // the panels' ribs: light paper-wound sticks at every corner and twice across each face, over the louvres
  for (let k = 0; k < P.length; k++) {
    const a = P[k]!
    const b = P[(k + 1) % P.length]!
    for (const t of [0, 1 / 3, 2 / 3]) {
      const p = a.clone().lerp(b, t)
      const out = p.clone().sub(new THREE.Vector3(PAV.c[0], 0, PAV.c[2])).setY(0).normalize().multiplyScalar(0.55)
      kit.members.add(p.clone().add(out), p.clone().add(out).setY(13.3), 0.17, '#9ea3a8', { sides: 5, width: 0.35 })
    }
  }
  // the entrance side (south face, and the south-east face beside it)
  const face = (k: number) => {
    const a = P[k]!
    const b = P[(k + 1) % P.length]!
    const along = b.clone().sub(a).normalize()
    const n = new THREE.Vector3(along.z, 0, -along.x)
    if (n.dot(a.clone().add(b).multiplyScalar(0.5).sub(new THREE.Vector3(PAV.c[0], 0, PAV.c[2]))) < 0) n.negate()
    return { a, b, along, n, at: (t: number, y: number, out: number) => a.clone().lerp(b, t).setY(y).addScaledVector(n, out) }
  }
  const south = face(2)
  // a glazed entrance: a glass box with a canopy, a paper frame
  const glass = '#2f4a5c'
  kit.body.box(south.at(0.5, 2.2, 1.2), south.along.clone().multiplyScalar(4.5), [0, 2.2, 0], south.n.clone().multiplyScalar(1.2), glass)
  kit.body.box(south.at(0.5, 4.7, 2.2), south.along.clone().multiplyScalar(5.6), [0, 0.3, 0], south.n.clone().multiplyScalar(2.2), '#1f2124')
  wrapLoft(
    kit.strips,
    kit.body,
    new Loft(
      [
        [south.at(0.19, 4.4, 4.45), south.at(0.81, 4.4, 4.45)],
        [south.at(0.19, 5.0, 4.45), south.at(0.81, 5.0, 4.45)],
      ],
      false,
    ),
    { cut: 0.6, flare: 0.3, hang: 0.5, lift: 0.04, vr: 3, pitch: 0.6, drop: 1.0, seg: 2, palette: FASCIA, body: null, from: 0.6, seed: 95 },
  )
  // the glass's mullions
  for (let i = 0; i <= 6; i++) kit.members.add(south.at(0.25 + i / 12, 0, 2.45), south.at(0.25 + i / 12, 4.4, 2.45), 0.07, '#202326', { sides: 4 })
  // the orange sign, left of the door
  kit.body.box(south.at(0.14, 5.8, 0.75), south.along.clone().multiplyScalar(3.6), [0, 1.2, 0], south.n.clone().multiplyScalar(0.25), '#e8862a')
  kit.body.box(south.at(0.14, 5.8, 1.02), south.along.clone().multiplyScalar(3.0), [0, 0.75, 0], south.n.clone().multiplyScalar(0.03), '#2a2420')
  // the banners on the south-east face
  const se = face(1)
  BANNERS.forEach((c, i) => {
    const t = 0.18 + i * 0.16
    banner(kit, se.at(t, 11.4, 0.95), se.along, se.n, 1.7, 6.8, c, 100 + i)
  })
}

// ── build ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3

function build(): BuildingBuilt {
  const kit = newKit()
  pavilion(kit)
  furnace(kit)
  platforms(kit)
  pipes(kit)
  aFrame(kit)
  skipBridge(kit)
  const meshes: BuildingBuilt['meshes'] = [
    { geometry: kit.body.geometry(), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }) },
    { geometry: kit.strips.geometry(), material: tissueMaterial({ slit: 0.3, flutter: 0.06 }) },
    { geometry: kit.members.geometry(), material: spiralMaterial() },
  ]
  return { meshes, triangles: meshes.reduce((n, m) => n + tris(m.geometry), 0) }
}

export default {
  name: 'Piñata de papel de china',
  blurb: 'the Gigante Durmiente wrapped like a piñata: rows of fringed tissue glued bottom-up, thin parts wound in spiralled strips, tassels on the horns',
  build,
} satisfies BuildingVariant
