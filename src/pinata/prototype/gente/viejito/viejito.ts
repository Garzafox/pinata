// PROTOTYPE — throwaway look test (see ../gente.ts): the Viejito, the garden's elder and quest-giver, from the Danza de
// los Viejitos (Michoacán). The mask is the character: a rosy carved-wood old man with a broad toothy grin, plump
// cheeks, a big round nose, deep smile folds and bushy white brows, white ixtle hair hanging from under a flat straw
// hat that trails a curtain of coloured ribbons. White manta shirt and trousers (flowers embroidered round the hems),
// a striped sarape over the left shoulder knotted at the right hip, huaraches on wooden soles, and a cane with a
// carved deer-head handle in the right hand. Built on the humans' body kit (../../humano/body.ts,
// docs/pinata-humans.md). Node-safe: baked on the dev server (see ../../paper/bake.ts).
import * as THREE from 'three'
import { seeded } from '../../paper/flaps'
import { simplifyMesh } from '../../paper/simplify'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  BELLY,
  type BoneDef,
  CHEST,
  type Figure,
  HIPS,
  Kit,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  both,
  cross,
  cut,
  fieldWith,
  grown,
  handFrame,
  hangingFringe,
  hex,
  joints,
  legSkin,
  meshOf,
  neckHole,
  norm,
  rbox,
  rcyl,
  ringY,
  shoulders,
  side,
  sub,
  unionOf,
  within,
} from '../../humano/body'

// ── numbers the paint reads (./paint.ts) ─────────────────────────────────────────────────────────────────────────
/** the grin: its upper edge y = U0 + U2·z², its lower edge y = L0 + L2·z² (they meet at the corners) */
export const GRIN = { U0: 1.438, U2: 1.6, L0: 1.392, L2: 4.6 }
/** the cavity's floor: x = F0 − F2·z² */
export const GRIN_FLOOR = { F0: 0.162, F2: 1.1 }
/** the eyes: height and half-spacing */
export const EYE_Y = 1.577
export const EYE_Z = 0.064
export const EYE_R = 0.025
/** the hat: the brim's underside at HAT (the crown's axis) */
export const HAT: V3 = [0.04, 1.66, 0]
export const BRIM_R = 0.34
/** the sarape: a folded band from the left shoulder to the right hip, |dot(p − c, n)| < w */
export const SARAPE = { c: [0, 1.0, -0.005] as V3, n: norm([0, 0.52, 0.854]), w: 0.066 }
/** the trousers' hem and the embroidered band above it */
export const HEM_Y = 0.13
/** the shirt's hem */
export const SHIRT_HEM = 0.675

export const HEAD_C: V3 = [0.04, 1.545, 0]

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** a three.js primitive laid in place: axis y of the primitive → dir, centred at c */
export function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}

/**
 * Thins the meshed pieces `build` adds harder than Kit's own pass (SIMPLIFY, error 0.003), after they're weighted on
 * the fine mesh: every pattern is painted per pixel, so the big smooth pieces don't need the triangles. Fringes are
 * sampled inside `build`, on the fine surface. `keep` pins the vertices where the detail is the character (the face).
 */
export function lean(K: Kit, error: number, build: () => void, keep?: (x: number, y: number, z: number) => boolean) {
  const from = K.pieces.length
  build()
  for (const p of K.pieces.slice(from)) {
    if (!p.geo.index || p.geo.attributes.uv) continue
    let lock: Uint8Array | null = null
    if (keep) {
      const a = p.geo.attributes.position!
      lock = new Uint8Array(a.count)
      for (let v = 0; v < a.count; v++) lock[v] = keep(a.getX(v), a.getY(v), a.getZ(v)) ? 1 : 0
    }
    const out = simplifyMesh(p.geo, { error, weights: { normal: 2 } }, lock)
    p.geo.dispose()
    p.geo = out
  }
}

/** a custom part from a distance function (a hole, a region) */
export function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number): Part {
  return { name, k: 0, bc, br, dist, info: NO_INFO }
}

// ── the body and clothes ─────────────────────────────────────────────────────────────────────────────────────────
function clothes(K: Kit) {
  // skin only where it shows: below the cuffs and the trouser hems
  lean(K, 0.0035, () => {
    K.bareArms(0.84)
    K.bareLegs(HEM_Y)
  })
  lean(K, 0.006, () => K.neck())

  // the manta shirt: loose to the hips, hollow below the waist, with a small stand collar; long sleeves on their own
  const shirt: Part[] = [
    CHEST(0.018),
    BELLY(0.022),
    ...shoulders(0.018),
    cut(squashed(tube('tunic', [[0.005, 0.95, 0], [0.005, SHIRT_HEM - 0.01, 0]], [0.162, 0.18], 0.08), [0.005, 0.8, 0], [1, 0, 0], 0.8), [0, SHIRT_HEM, 0], [0, -1, 0]),
    ringY('collar', [0.014, 1.245, 0], 0.06, 0.014, 0.012, 0.95),
  ]
  lean(K, 0.007, () => {
    K.cloth('shirt', meshOf(shirt, { h: 0.0085, holes: [neckHole(1.27, 0.066), ellipsoid('inside', [0.005, SHIRT_HEM - 0.02, 0], [0.11, 0.2, 0.15], 0)], holeK: 0.02 }), TORSO)
    K.sleeves('sleeve', 0.84, [0.064, 0.058, 0.055])
  })

  // manta trousers in one piece to the ankle; legs blended small so they part below the crotch
  const trousers: Part[] = [HIPS(0.016)]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.002, HEM_Y - 0.02, s * 0.1]], [0.08, 0.066, 0.068], 0.02), [0, HEM_Y, 0], [0, -1, 0]))
  }
  lean(K, 0.007, () => K.cloth('pants', meshOf(trousers, { h: 0.0075 }), ['pelvis', ...both('thigh', 'shin')]))

  // the sarape terciado: a thick folded band over the left shoulder, across the chest and back to the right hip,
  // grown from the shirt's own union (shoulders included), so the shirt never comes through it
  const shirtU = unionOf('shirtU', shirt.slice(0, 4))
  const { c, n, w } = SARAPE
  const band = within(grown(shirtU, 0.022), region('band', c, 0.6, (x, y, z) => Math.abs((x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) - w))
  // knotted at the front of the right hip, with two tails hanging
  const bandField = fieldWith([band])
  // (at the hip's side, clear of the thigh when the knee comes up)
  const kd = norm([0.45, 0, 0.9])
  const k0 = hitSurface(bandField, [kd[0] * 0.6, 0.8, kd[2] * 0.6], [-kd[0], 0, -kd[2]])
  const knotC = add(k0.p, k0.n, 0.012)
  const sarape: Part[] = [band, ellipsoid('knot', knotC, [0.036, 0.036, 0.03], 0.015, [norm([kd[2], 0, -kd[0]]), [0, 1, 0], kd])]
  const across = norm([kd[2], 0, -kd[0]])
  const tails: [V3, V3, V3][] = [
    [add(knotC, across, 0.014), add(add(knotC, across, 0.026), kd, 0.02).map((v, i) => v + [0, -0.11, 0][i]!) as V3, add(add(knotC, across, 0.034), kd, 0.03).map((v, i) => v + [0, -0.22, 0][i]!) as V3],
    [add(knotC, across, -0.014), add(add(knotC, across, -0.026), kd, 0.018).map((v, i) => v + [0, -0.1, 0][i]!) as V3, add(add(knotC, across, -0.036), kd, 0.026).map((v, i) => v + [0, -0.18, 0][i]!) as V3],
  ]
  for (const [i, t] of tails.entries()) sarape.push(squashed(tube(`tail${i}`, t, [0.03, 0.034, 0.036], 0.014), t[1], kd, 0.32))
  lean(K, 0.0065, () => {
    const sarapeGeo = K.cloth('sarape', meshOf(sarape, { h: 0.0095 }), [...TORSO])
    // woollen fringe at the tails' ends, in the stripes' colours
    const FR = ['#d6245a', '#f2a81d', '#1f8a5b', '#2b5fb8', '#f3ede0'].map(hex)
    let fi = 0
    K.fringe(
      'sarapeEnds',
      'pelvis',
      { width: 0.008, length: 0.06, curl: 0.05, silhouette: null },
      hangingFringe(sarapeGeo, 8500, (p) => (tails.some((t) => Math.hypot(p[0] - t[2][0], p[2] - t[2][2]) < 0.06 && p[1] < t[2][1] + 0.03 && p[1] > t[2][1] - 0.02) ? FR[fi++ % FR.length]! : null), 0.05, 13),
    )
  })

  // huaraches: a wooden sole and woven leather straps lying on the foot
  for (const s of SIDES) {
    const z = s * 0.1
    const foot = unionOf('foot', legSkin(s))
    const strap = (name: string, c: V3, half: V3) => within(grown(foot, 0.004), rbox(name, c, half, 0.002, 0))
    // the sole follows the foot's own outline, a little proud of it all round
    const sole = within(grown(foot, 0.014), rbox('slab', [0.04, 0.003, z], [0.3, 0.011, 0.2], 0.004, 0))
    lean(K, 0.005, () => K.cloth('sole', meshOf([sole], { h: 0.005 }), side(s, 'foot', 'toes')))
    const straps: Part[] = [
      strap('toeStrap', [0.1, 0.05, z], [0.008, 0.045, 0.08]),
      strap('instep', [0.035, 0.055, z], [0.009, 0.05, 0.08]),
      strap('ankleStrap', [-0.01, 0.08, z], [0.08, 0.007, 0.08]),
    ]
    lean(K, 0.005, () => K.cloth('strap', meshOf(straps, { h: 0.0075 }), side(s, 'foot', 'toes')))
  }
}

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
export const grinU = (z: number) => GRIN.U0 + GRIN.U2 * z * z
export const grinL = (z: number) => GRIN.L0 + GRIN.L2 * z * z

export function mask(K: Kit) {
  const core: Part[] = [
    ellipsoid('head', HEAD_C, [0.155, 0.205, 0.16], 0),
    // the top squared off where the hat sits, so the crown meets the head all round
    rcyl('crown', [0.04, 1.645, 0], 0.148, 0.035, 0.025, 0.04),
    ellipsoid('muzzle', [0.128, 1.435, 0], [0.084, 0.072, 0.12], 0.05),
    ...SIDES.map((s) => ellipsoid('cheek', [0.152, 1.475, s * 0.09], [0.06, 0.052, 0.058], 0.04)),
    ellipsoid('chin', [0.14, 1.362, 0], [0.06, 0.044, 0.08], 0.05),
  ]
  const plain = fieldOf(core)
  // the nose: a bridge and a big round bulb with its wings
  core.push(tube('bridge', [[0.19, 1.615, 0], [0.222, 1.54, 0]], [0.019, 0.03], 0.02))
  core.push(ellipsoid('bulb', [0.243, 1.507, 0], [0.042, 0.04, 0.044], 0.016))
  for (const s of SIDES) core.push(ellipsoid('wing', [0.222, 1.49, s * 0.037], [0.024, 0.022, 0.021], 0.012))

  // the grin: a crescent carved in, corners up, its floor set back
  const mouth = region('mouth', [0.2, 1.43, 0], 0.18, (x, y, z) => Math.max((grinL(z) - y) * 0.8, (y - grinU(z)) * 0.8, GRIN_FLOOR.F0 - GRIN_FLOOR.F2 * z * z - x))
  // sockets for the eyes
  const eyes = SIDES.map((s) => hitSurface(plain, [0.6, EYE_Y, s * EYE_Z], [-1, 0, 0]))
  const sockets = eyes.map((e) => {
    const a2 = norm(sub([0, 1, 0], [e.n[0] * e.n[1], e.n[1] * e.n[1], e.n[2] * e.n[1]]))
    return ellipsoid('socket', e.p, [0.03, 0.021, 0.033], 0, [e.n, a2, cross(e.n, a2)])
  })
  // the smile folds: grooves from the nose's wings round the cheeks to the grin's corners
  const folds = SIDES.map((s) => {
    const pts = ([[1.5, 0.062], [1.47, 0.1], [1.438, 0.124], [1.41, 0.13]] as [number, number][]).map(([y, z]) => hitSurface(plain, [0.6, y, s * z], [-1, 0, 0]).p)
    return tube('fold', pts, [0.005, 0.0065, 0.006, 0.004], 0)
  })
  // the back and top of the head, under the hat and the hair, thinned hard; the face as it was carved
  let maskGeo!: THREE.BufferGeometry
  lean(K, 0.006, () => (maskGeo = K.rigid('mask', meshOf(core, { h: 0.006, holes: [mouth, ...sockets, ...folds], holeK: 0.006 }))), (x) => x > 0.09)

  // eyeballs set in the sockets (the paint glances and blinks them)
  for (const e of eyes) K.rigid('eye', placed(new THREE.SphereGeometry(EYE_R, 14, 10), add(e.p, e.n, -0.019)))

  // a row of big white teeth under the upper lip, following the grin
  const teeth: Part[] = []
  for (let i = 0; i < 8; i++) {
    const z = (i - 3.5) * 0.0235
    const top = grinU(z) + 0.004
    const hgt = 0.028 - 0.012 * (Math.abs(i - 3.5) / 3.5) ** 2
    const x = GRIN_FLOOR.F0 + 0.024 - 1.4 * z * z
    teeth.push(rbox('tooth', [x, top - hgt / 2, z], [0.012, hgt / 2, 0.0105], 0.0055, 0))
  }
  K.rigid('tooth', meshOf(teeth, { h: 0.0042 }))

  // bushy white brows: an arch of tufts over each eye, drooping at the outer end
  const brows: Part[] = []
  for (const s of SIDES) {
    const N = 7
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1)
      const z = s * (0.028 + 0.1 * t)
      const y = EYE_Y + 0.036 + 0.014 * Math.sin(Math.PI * t * 0.8) - 0.018 * t * t
      const { p, n } = hitSurface(plain, [0.6, y, z], [-1, 0, 0])
      const r = 0.013 + 0.008 * Math.sin(Math.PI * (0.25 + 0.6 * t))
      const c = add(p, n, 0.004)
      // each tuft combed outward and a little up
      const dir = norm([0, 0.35 - 0.6 * t, s])
      brows.push(squashed(ellipsoid('tuft', c, [r * 0.9, r * 0.8, r * 1.5], 0.012), c, n, 0.6))
      if (i >= 3) brows.push(tube('wisp', [c, add(c, dir, 0.022 + 0.006 * i)], [r * 0.7, 0.003], 0.01))
    }
  }
  lean(K, 0.0042, () => K.rigid('brow', meshOf(brows, { h: 0.0034 })))

  // long white ixtle hair hanging from under the hat, round the sides and the back
  const white = hex('#f4f1ea')
  const hair = hangingFringe(
    maskGeo,
    2500,
    (p) => {
      const back = p[0] < 0.0
      const sideLock = p[0] < 0.06 && Math.abs(p[2]) > 0.13
      return (back || sideLock) && p[1] > 1.42 && p[1] < 1.66 ? white : null
    },
    0.14,
    31,
  )
  K.fringe('hair', 'head', { width: 0.013, length: 0.2, curl: 0.1, silhouette: null }, hair)
}

// ── the hat and its ribbons ──────────────────────────────────────────────────────────────────────────────────────
export function hat(): THREE.BufferGeometry {
  // one closed profile, bottom to top (faces outward): the hollow under the crown, the brim's underside out to the
  // rolled edge, back along the brim's top, up the low crown and over its top
  const pts: [number, number][] = [
    [0.0, 0.1],
    [0.08, 0.088],
    [0.13, 0.05],
    [0.152, 0.0],
    [0.24, -0.003],
    [BRIM_R - 0.012, -0.002],
    [BRIM_R - 0.002, 0.0],
    [BRIM_R + 0.002, 0.007],
    [BRIM_R - 0.002, 0.014],
    [BRIM_R - 0.012, 0.015],
    [0.23, 0.015],
    [0.168, 0.022],
    [0.162, 0.04],
    [0.156, 0.09],
    [0.15, 0.118],
    [0.14, 0.13],
    [0.1, 0.136],
    [0.0, 0.138],
  ]
  const geo = new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  )
  geo.translate(...HAT)
  return geo
}

export const RIBBON_COLS = ['#ef4f8f', '#e0282e', '#2e9e4f', '#f7c928', '#2a73d1']
/** the face is kept clear: no ribbons within ±60° of the front */
export const RIB_FRONT = (60 * Math.PI) / 180
export const RIB_SECTORS = 6
export const RIB_SPAN = (2 * Math.PI - 2 * RIB_FRONT) / RIB_SECTORS

/**
 * The ribbons hang in sectors round the brim, each on a bone of its own, a child of the head, pivoting at the brim
 * about the brim's tangent: the dance swings them out (see ./pose.ts); the other clips leave them hanging.
 */
export const RIBBON_BONES = Array.from({ length: RIB_SECTORS }, (_, k) => {
  const a = RIB_FRONT + (k + 0.5) * RIB_SPAN
  return {
    def: { name: `ribbon${k}`, parent: 'head', pivot: [HAT[0] + Math.cos(a) * (BRIM_R - 0.03), HAT[1] - 0.004, HAT[2] + Math.sin(a) * (BRIM_R - 0.03)] as V3 } satisfies BoneDef,
    /** the axis it swings out about (the brim's tangent), and which way is out */
    axis: [-Math.sin(a), 0, Math.cos(a)] as V3,
    angle: a,
  }
})

/** thin flat strips hanging from under the brim all round except the face; vertex colours, a V cut at the ends */
export function ribbons(): THREE.BufferGeometry[] {
  const rand = seeded(77)
  const sectors = RIBBON_BONES.map(() => ({ pos: [] as number[], col: [] as number[], uv: [] as number[], idx: [] as number[] }))
  const add1 = (layer: number, a: number, len: number, ci: number) => {
    const { pos, col, uv, idx } = sectors[Math.max(0, Math.min(RIB_SECTORS - 1, Math.floor((a - RIB_FRONT) / RIB_SPAN)))]!
    const R = BRIM_R - 0.03 - layer * 0.03
    const radial: V3 = [Math.cos(a), 0, Math.sin(a)]
    const tangent: V3 = [-Math.sin(a), 0, Math.cos(a)]
    const top: V3 = [HAT[0] + radial[0] * R, HAT[1] - 0.004, HAT[2] + radial[2] * R]
    const w = 0.024 + rand() * 0.006
    const phase = rand() * Math.PI * 2
    const twist = (rand() - 0.5) * 0.9
    const flare = 0.02 + rand() * 0.03
    const c = new THREE.Color(RIBBON_COLS[ci % RIBBON_COLS.length]!)
    const shade = 0.9 + rand() * 0.15
    const N = 7
    const base = pos.length / 3
    for (let i = 0; i <= N; i++) {
      const t = i / N
      // hangs straight down, flaring out a little and waving gently
      const out = flare * Math.sin(t * Math.PI * 0.5) + 0.006 * Math.sin(t * 7 + phase)
      const c0 = add(add(top, radial, out), [0, -1, 0], len * t)
      const tw = twist * t + 0.12 * Math.sin(t * 5 + phase)
      const wd = add(add([0, 0, 0], tangent, Math.cos(tw)), radial, Math.sin(tw))
      // the V notch at the end: the middle stops short
      const notch = i === N ? w * 0.9 : 0
      for (const k of [-1, 0, 1]) {
        const p = add(add(c0, wd, (k * w) / 2), [0, 1, 0], k === 0 ? notch : 0)
        pos.push(...p)
        // satin catches the light along its middle
        const v = shade * (k === 0 ? 1.05 : 0.95)
        col.push(c.r * v, c.g * v, c.b * v)
        uv.push((k + 1) / 2, t)
      }
    }
    for (let i = 0; i < N; i++)
      for (let k = 0; k < 2; k++) {
        const a0 = base + i * 3 + k
        const b0 = a0 + 3
        idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1)
      }
  }
  let ci = 0
  const FRONT = RIB_FRONT
  for (const layer of [0, 1]) {
    const step = layer === 0 ? (10 * Math.PI) / 180 : (17 * Math.PI) / 180
    for (let a = FRONT + (layer ? step / 2 : 0); a <= 2 * Math.PI - FRONT + 1e-6; a += step) {
      const fromFront = Math.min(a, 2 * Math.PI - a)
      const toward = (fromFront - FRONT) / (Math.PI - FRONT)
      const len = 0.24 + 0.24 * Math.min(1, toward * 1.6) + rand() * 0.07 - layer * 0.05
      add1(layer, a, len, ci)
      ci += 1 + Math.floor(rand() * 2)
    }
  }
  return sectors.map(({ pos, col, uv, idx }) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    return geo
  })
}

// ── the cane: a derby handle through the right fist, a carved deer's head at its front, the shaft to the ground ───
/** the cane in the rest pose: where the grip sits in the fist, and the shaft's foot on the ground */
export function caneFrame() {
  const { e1, e2, e3, c } = handFrame(1)
  // the grip runs through the curled fingers, along the hand's curl axis (forward, thumb side)
  const grip = add(add(c, e1, 0.058), e3, 0.03)
  const back = add(grip, e2, -0.078)
  const up = norm(sub([0, 1, 0], e2.map((v) => v * e2[1]) as V3))
  const sideV = norm(cross(e2, up))
  return { grip, back, e2, up, side: sideV, tip: [back[0], 0.0, back[2]] as V3 }
}

function cane(K: Kit) {
  const { grip, back, e2, up, side: sd, tip } = caneFrame()
  // the handle: a gently bowed grip, turning down into the shaft at the back
  const handle: Part[] = [
    tube('grip', [add(back, up, -0.012), add(back, e2, 0.02), grip, add(grip, e2, 0.05)], [0.016, 0.017, 0.0165, 0.017], 0.012),
    tube('collar', [add(back, up, -0.05), add(back, up, -0.012)], [0.017, 0.016], 0.012),
  ]
  // the deer: a head at the front of the grip, a snout, ears, small antlers
  const F = add(add(grip, e2, 0.088), up, 0.012)
  const snoutTip = add(add(F, e2, 0.048), up, -0.012)
  handle.push(ellipsoid('dhead', F, [0.034, 0.027, 0.024], 0.014, [e2, up, sd]))
  handle.push(tube('snout', [add(F, e2, 0.012), snoutTip], [0.02, 0.012], 0.014))
  handle.push(tube('neck', [add(grip, e2, 0.04), F], [0.017, 0.022], 0.014))
  for (const s of [1, -1]) {
    const earBase = add(add(add(F, e2, -0.012), up, 0.016), sd, s * 0.016)
    handle.push(squashed(tube('ear', [earBase, add(add(add(earBase, sd, s * 0.022), up, 0.01), e2, -0.01)], [0.009, 0.004], 0.006), add(earBase, sd, s * 0.01), e2, 0.5))
    const ab = add(add(add(F, e2, -0.004), up, 0.022), sd, s * 0.009)
    const a1 = add(add(add(ab, up, 0.03), e2, -0.012), sd, s * 0.012)
    const a2 = add(add(add(a1, up, 0.02), e2, -0.016), sd, s * 0.006)
    handle.push(tube('antler', [ab, a1, a2], [0.0055, 0.0042, 0.003], 0.004))
    handle.push(tube('prong', [a1, add(add(a1, e2, 0.014), up, 0.014)], [0.0038, 0.0025], 0.003))
  }
  lean(K, 0.0032, () => K.rigid('cane', meshOf(handle, { h: 0.0022 }), 'handR'))
  // black eyes, set into the head
  const eyes: Part[] = [1, -1].map((s) => ellipsoid('deye', add(add(add(F, e2, 0.014), up, 0.008), sd, s * 0.019), [0.0055, 0.0055, 0.0055], 0))
  eyes.push(ellipsoid('nose', snoutTip, [0.008, 0.007, 0.009], 0))
  K.rigid('caneEye', meshOf(eyes, { h: 0.0018 }), 'handR')
  // the shaft, straight down to a brass ferrule
  const top = add(back, up, -0.045)
  const len = top[1] - tip[1] - 0.03
  K.rigid('cane', placed(new THREE.CylinderGeometry(0.0145, 0.0125, len, 18, 1, true), [top[0], tip[1] + 0.03 + len / 2, top[2]]), 'handR')
  K.rigid('ferrule', placed(new THREE.CylinderGeometry(0.0128, 0.011, 0.03, 18), [top[0], tip[1] + 0.015, top[2]]), 'handR')
}

export function buildViejito(): Figure<string> {
  const K = new Kit(RIBBON_BONES.map((b) => b.def))
  clothes(K)
  mask(K)
  K.rigid('hat', hat())
  ribbons().forEach((geo, k) => K.rigid('ribbon', geo, RIBBON_BONES[k]!.def.name))
  cane(K)
  return K.done('viejito')
}
