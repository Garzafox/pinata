// PROTOTYPE — throwaway look test (see ../gente.ts): the Calavera, the night visitor who comes for Día de Muertos.
// A sugar-skull mask (calavera de alfeñique: white sugar, piped icing petals round big round eyes that glance, a
// spade nose, a row of icing teeth in a smile, a turquoise forehead flower with a gold-foil heart) under a crown of
// cempasúchil with one tall marigold on a stalk; a deep purple dress to the ankles, printed with papel picado, a
// ruffled hem and a marigold sash tied in a bow at the back; long sleeves, two braids with bows, black shoes; and a
// lit veladora hanging from a wire bail in her right hand. Built on the humans' kit (../../humano/body.ts). Node-safe.
import * as THREE from 'three'
import { type Flap, seeded } from '../../paper/flaps'
import { simplifyMesh } from '../../paper/simplify'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  type BoneDef,
  type Figure,
  BELLY,
  CHEST,
  Kit,
  NO_INFO,
  SIDES,
  SIMPLIFY,
  TORSO,
  add,
  cross,
  cut,
  fieldWith,
  footParts,
  grown,
  handFrame,
  hex,
  lerp3,
  meshOf,
  neckHole,
  norm,
  rbox,
  shinParts,
  shoulders,
  side,
  strands,
  sub,
  unionOf,
  within,
} from '../../humano/body'
import { FROZEN } from '../../humano/pose'

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** a three.js primitive (built along y) turned to `dir` and moved to `c` */
export function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}

/** thin tubes kept as they are (Kit thins only meshes without uvs) */
function fine(paths: V3[][], r: number) {
  const g = strands(paths, r)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}

/**
 * A piece thinned harder than Kit's own pass (SIMPLIFY, error 0.003), where a smooth, big surface (the skirt's bell,
 * the sash) or many small lumps (icing, braids) keep far more triangles than they need. Used on rigid pieces (one bone,
 * so thinning first is safe) and on cloth that barely bends (braids, shoes, the collar).
 */
export function lean(geo: THREE.BufferGeometry, error: number, normal = 0.8) {
  const out = simplifyMesh(geo, { error, weights: { normal } })
  if (out !== geo) geo.dispose()
  return out
}

/** thin some skinned pieces further than Kit does (their weights ride along on the kept vertices) */
export function thinner(K: Kit, error: Record<string, number>) {
  for (const p of K.pieces) {
    const e = error[p.key]
    if (e === undefined || !p.geo.index || p.geo.attributes.uv) continue
    const out = simplifyMesh(p.geo, { ...SIMPLIFY, error: e })
    if (out !== p.geo) p.geo.dispose()
    p.geo = out
  }
}

/** two unit vectors across `n` */
export function basis(n: V3): [V3, V3] {
  const a = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
  return [a, norm(cross(n, a))]
}

// ── the skull ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the sugar skull's centre (for the crown) and its plain shape (before the sockets, nose and teeth are cut) */
export const SKULL_C: V3 = [0.03, 1.565, 0]
export function skullParts(): Part[] {
  return [
    // a round cranium, a softer, narrower face below it, a rounded jaw
    ellipsoid('cranium', SKULL_C, [0.158, 0.172, 0.17], 0),
    ellipsoid('cheeks', [0.07, 1.435, 0], [0.13, 0.108, 0.132], 0.07),
    ellipsoid('jaw', [0.088, 1.37, 0], [0.104, 0.058, 0.098], 0.05),
  ]
}
export const PLAIN = fieldOf(skullParts())
export const onSkull = (y: number, z: number) => hitSurface(PLAIN, [0.6, y, z], [-1, 0, 0])

/** where the face's features sit on the plain skull (the paint uses them too) */
export const EYE_R = 0.043
export const FACE = {
  eyes: SIDES.map((s) => onSkull(1.515, s * 0.077)),
  nose: onSkull(1.432, 0),
  brow: onSkull(1.628, 0),
  cheeks: SIDES.map((s) => onSkull(1.43, s * 0.118)),
}
/** the nose: two lobes leaning in at the top (an upside-down heart), carved 0.004 in front of the surface */
export const NOSE = { dy: -0.002, dz: 0.0105, tilt: 0.5, along: 0.021, across: 0.0125 }
/** the smile: y at each z across the mouth */
export const smileY = (z: number) => 1.366 + 1.7 * z * z

// ── the dress ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the skirt: a bell measured as ρ = hypot((x − cx)/sq, z), its radius R(y, θ) (the paint uses the same numbers) */
export const SKIRT = { cx: -0.004, sq: 0.86, top: 0.905, hem: 0.108, r0: 0.176, r1: 0.105, ruffle: 0.028, folds: 20, half: 0.0085 }
export function skirtR(y: number, th: number) {
  const t = clamp01((SKIRT.top - y) / (SKIRT.top - SKIRT.hem))
  const f = sstep(0.265, 0.18, y)
  return SKIRT.r0 + SKIRT.r1 * t ** 1.3 + f * (SKIRT.ruffle + 0.011 * Math.sin(th * SKIRT.folds))
}
const hemY = (th: number) => SKIRT.hem + 0.007 * Math.sin(th * SKIRT.folds + 1.2)
export function skirtPart(): Part {
  return {
    name: 'skirt',
    k: 0,
    bc: [SKIRT.cx, 0.5, 0],
    br: 0.55,
    dist(x, y, z) {
      const dx = (x - SKIRT.cx) / SKIRT.sq
      const rho = Math.hypot(dx, z)
      const th = Math.atan2(z, dx)
      const shell = (Math.abs(rho - skirtR(y, th)) - SKIRT.half) * 0.78
      return Math.max(shell, y - SKIRT.top, hemY(th) - y)
    },
    info: NO_INFO,
  }
}
/** the skirt's own bone, off the pelvis at the waist, so it can swing a little behind the hips as she dances */
export const SKIRT_BONE: BoneDef = { name: 'skirt', parent: 'pelvis', pivot: [SKIRT.cx, 0.88, 0] }

/** a band round the skirt's waist, standing clear of it (the sash) */
export function sashBand(): Part {
  return {
    name: 'sash',
    k: 0,
    bc: [SKIRT.cx, 0.88, 0],
    br: 0.26,
    dist(x, y, z) {
      const dx = (x - SKIRT.cx) / SKIRT.sq
      const rho = Math.hypot(dx, z)
      // a soft rounded band, fullest in the middle
      const yc = 0.878
      const hy = 0.036
      const bulge = 0.2 + 0.008 * (1 - ((y - yc) / hy) ** 2)
      return Math.max((Math.abs(rho - bulge) - 0.009) * 0.8, Math.abs(y - yc) - hy)
    },
    info: NO_INFO,
  }
}

// ── the veladora: a tall glass candle hanging from a wire bail in the right hand ─────────────────────────────────
/**
 * Built so that in the relaxed standing pose (FROZEN) it hangs straight down: its axis in rest space is the world's
 * down seen from the hand in that pose. `down` is that axis, `grip` the wire's top inside the fist, `top` the glass's
 * rim centre, `across` the bail's plane.
 */
export const CANDLE = (() => {
  const q = new THREE.Quaternion()
  const eu = (r?: [number, number, number]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r ?? [0, 0, 0])))
  q.multiply(eu(FROZEN.rot.upperarmR)).multiply(eu(FROZEN.rot.forearmR))
  const d = new THREE.Vector3(0, -1, 0).applyQuaternion(q.clone().invert())
  const down: V3 = norm([d.x, d.y, d.z])
  const { e1, e2, e3, c } = handFrame(1)
  const grip = add(add(c, e1, 0.046), e3, 0.024)
  const across = norm(sub(e2, scale(down, dot(e2, down))))
  const top = add(grip, down, 0.07)
  const H = 0.155
  return { down, up: scale(down, -1) as V3, grip, across, top, H, r: 0.035, center: add(top, down, H / 2), bottom: add(top, down, H) }
})()

function veladora(K: Kit) {
  const { up, grip, across, top, H, r, bottom } = CANDLE
  const at = (h: number) => add(bottom, up, h)
  // the glass: open at the top, a thick bottom
  K.rigid('glass', placed(new THREE.CylinderGeometry(r, r * 0.95, H, 24, 1, true), at(H / 2), up), 'handR')
  K.rigid('glass', placed(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.006, 24), at(0.003), up), 'handR')
  // the printed wrapper round its middle
  K.rigid('label', placed(new THREE.CylinderGeometry(r + 0.0012, r * 0.96 + 0.0012, 0.092, 32, 1, true), at(0.014 + 0.046), up), 'handR')
  // the wax, a wick and the flame
  const wax = 0.108
  K.rigid('wax', placed(new THREE.CylinderGeometry(r * 0.9, r * 0.88, wax, 24), at(0.006 + wax / 2), up), 'handR')
  K.rigid('wire', placed(new THREE.CylinderGeometry(0.0015, 0.0015, 0.01, 6), at(0.006 + wax + 0.004), up), 'handR')
  const flame = new THREE.LatheGeometry(
    [[0, 0], [0.0075, 0.004], [0.0105, 0.013], [0.0088, 0.025], [0.0045, 0.036], [0, 0.046]].map(([x, y]) => new THREE.Vector2(x, y)),
    18,
  )
  K.rigid('flame', placed(flame, at(0.006 + wax + 0.006), up), 'handR')
  const core = new THREE.LatheGeometry(
    [[0, 0], [0.0045, 0.003], [0.0055, 0.009], [0.0036, 0.017], [0, 0.023]].map(([x, y]) => new THREE.Vector2(x, y)),
    12,
  )
  K.rigid('flameCore', placed(core, at(0.006 + wax + 0.007), up), 'handR')
  K.rigid('glow', placed(new THREE.SphereGeometry(0.05, 12, 8), at(0.006 + wax + 0.024), up), 'handR')
  // the bail: from the rim on each side up through the fist
  const rim = (s: number) => add(top, across, s * (r + 0.002))
  const path: V3[] = [
    rim(1),
    add(add(top, across, 0.036), up, 0.02),
    add(add(grip, across, 0.026), up, -0.022),
    add(grip, across, 0.012),
    add(grip, across, -0.012),
    add(add(grip, across, -0.026), up, -0.022),
    add(add(top, across, -0.036), up, 0.02),
    rim(-1),
  ]
  K.rigid('wire', fine([path], 0.0018), 'handR')
  // a ring round the rim that the bail hooks into
  K.rigid('wire', placed(new THREE.TorusGeometry(r + 0.002, 0.0022, 6, 28).rotateX(Math.PI / 2), top, up), 'handR')
}

// ── the flowers: C's cempasúchil (a core with petal flaps on a Fibonacci sphere), with its own up ────────────────
export function marigold(K: Kit, petals: Flap[], c: V3, up: V3, rad: number, n: number, yellow: number, seed: number) {
  const [t1, t2] = basis(up)
  const axes: [V3, V3, V3] = [t1, up, t2]
  K.rigid('flower', lean(meshOf([ellipsoid('flower', c, [rad, rad * 0.88, rad], 0, axes)], { h: 0.006 }), 0.006))
  const pr = seeded(seed)
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 1.3
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    const a = i * 2.39996
    const l: V3 = [Math.cos(a) * rr, y, Math.sin(a) * rr]
    const nn = norm(add(add(scale(t1, l[0]), up, l[1]), t2, l[2]))
    const p = add(c, add(add(scale(t1, l[0] * rad), up, l[1] * rad * 0.88), t2, l[2] * rad))
    const col = pr() < yellow ? hex('#ffb300') : hex('#f57c00')
    const v = 0.88 + pr() * 0.2
    petals.push({ p, n: nn, dir: norm(add(scale(up, -1), nn, 0.2)), lift: 0.7 + pr() * 0.4, color: [col[0] * v, col[1] * v, col[2] * v], scale: (0.85 + pr() * 0.3) * (rad / 0.05) })
  }
}

// ── the figure ───────────────────────────────────────────────────────────────────────────────────────────────────
export function buildCalavera(): Figure<string> {
  const K = new Kit([SKIRT_BONE])
  // skin only below the cuffs (the sleeves' until, below)
  K.bareArms(0.82)
  K.neck()

  // legs in dark tights (no toes: they're in the shoes) and black Mary Janes: a sole, a toe box and heel counter
  // grown from the foot, and a strap across the instep
  for (const s of SIDES) {
    K.add('tights', meshOf([...shinParts(s), ...shoeFeet(s)], { h: 0.006 }), side(s, 'shin', 'foot', 'toes'))
    K.cloth('shoe', lean(meshOf(shoePart(s), { h: 0.0045 }), 0.006), side(s, 'foot', 'toes'))
  }

  // the bodice: fitted, a round neck, shoulders over the sleeves' caps; it runs down inside the skirt
  const bodice: Part[] = [CHEST(0.014), BELLY(0.011), ...shoulders(0.014)]
  K.cloth('bodice', meshOf([cut(unionOf('bodice', bodice), [0, 0.8, 0], [0, -1, 0])], { h: 0.0075, holes: [neckHole(1.262, 0.064)], holeK: 0.02 }), TORSO)
  // a ruffled collar round the neckline, pink, standing up a little
  K.cloth('collar', lean(meshOf([collarPart()], { h: 0.0045 }), 0.006), ['chest', 'neck'])
  // long sleeves, flaring a little at the cuff
  K.sleeves('sleeve', 0.82, [0.06, 0.049, 0.064])

  // the skirt: a hollow bell to the ankles, open at the hem, with a ruffle; on its own bone off the pelvis
  const skirt = skirtPart()
  K.rigid('skirt', lean(meshOf([skirt], { h: 0.0075 }), 0.006, 0.4), SKIRT_BONE.name)

  // the marigold sash round the waist (standing clear of skirt and bodice), a bow at the back and two tails
  const skirtF = fieldWith([skirt])
  const sash: Part[] = [sashBand()]
  const bx = SKIRT.cx - SKIRT.sq * 0.21
  sash.push(ellipsoid('knot', [bx - 0.004, 0.878, 0], [0.018, 0.028, 0.026], 0.012))
  for (const s of SIDES) {
    // two loops lying back against the skirt, a little up and out
    sash.push(squashed(ringLoop([bx - 0.012, 0.886, s * 0.05], s), [bx - 0.012, 0.886, s * 0.05], [1, 0, 0], 0.45))
    // tails, following the skirt down and out, lifted off it
    const pts = [0.85, 0.76, 0.66, 0.57].map((y, i) => {
      const zz = s * (0.018 + i * 0.016)
      const h = hitSurface(skirtF, [-0.6, y, zz], [1, 0, 0])
      return add(h.p, h.n, 0.015)
    })
    sash.push(squashed(tube('tail', pts, [0.02, 0.024, 0.026, 0.024], 0.012), lerp3(pts[0]!, pts[3]!, 0.5), [-1, 0, 0], 0.32))
  }
  K.rigid('sash', lean(meshOf(sash, { h: 0.007 }), 0.01), SKIRT_BONE.name)

  // black hair combed flat at the nape under the skull, and two braids over the shoulders tied with pink bows
  braids(K)

  // ── the mask: the sugar skull, rigid on the head ─────────────────────────────────────────────────────────────
  const skull = skullParts()
  const sockets = FACE.eyes.map((e) => ellipsoid('socket', add(e.p, e.n, 0.012), [0.05, 0.05, 0.05], 0))
  // an upside-down heart for the nose: two lobes leaning in at the top
  const N = FACE.nose
  const nose = SIDES.map((s) => {
    const c = add(N.p, [0.004, NOSE.dy, s * NOSE.dz])
    const ax = norm([0, 1, -s * NOSE.tilt])
    return ellipsoid('nose', c, [0.016, NOSE.along, NOSE.across], 0, [[1, 0, 0], ax, norm(cross([1, 0, 0], ax))])
  })
  K.rigid('mask', lean(meshOf(skull, { h: 0.0055, holes: [...sockets, ...nose], holeK: 0.007 }), 0.004))

  // eyeballs, bulging a little out of the sockets
  for (const e of FACE.eyes) K.rigid('eye', placed(new THREE.SphereGeometry(EYE_R, 20, 12), add(e.p, e.n, -0.012)))

  // piped icing: a ring of petals round each socket, a flower on the brow, curls on the cheeks, the smile line
  const pink: Part[] = []
  const turq: Part[] = []
  for (const e of FACE.eyes) {
    const [t1, t2] = basis(e.n)
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2
      const rad = norm(add(scale(t1, Math.cos(a)), t2, Math.sin(a)))
      const h = hitSurface(PLAIN, add(add(e.p, rad, 0.061), e.n, 0.08), scale(e.n, -1), 0.3)
      const across = norm(cross(h.n, rad))
      const rr = norm(cross(across, h.n))
      pink.push(ellipsoid('petal', add(h.p, h.n, 0.0005), [0.0125, 0.0058, 0.0074], 0.002, [rr, h.n, across]))
    }
  }
  // the smile: a row of sugar teeth, a pink line through them and ticks between
  const teeth: Part[] = []
  const TZ = [-0.066, -0.044, -0.022, 0, 0.022, 0.044, 0.066]
  for (const z of TZ) {
    const h = onSkull(smileY(z), z)
    teeth.push(rbox('tooth', add(h.p, h.n, -0.004), [0.01, 0.019, 0.0092], 0.0055, 0.002))
  }
  const smile: V3[] = []
  for (let i = 0; i <= 16; i++) {
    const z = -0.084 + (i / 16) * 0.168
    const h = onSkull(smileY(z) + (Math.abs(z) > 0.074 ? (Math.abs(z) - 0.074) * 1.6 : 0), z)
    smile.push(add(h.p, h.n, 0.0055))
  }
  pink.push(tube('smile', smile, smile.map(() => 0.0036), 0))
  for (let i = 0; i + 1 < TZ.length; i++) {
    const z = (TZ[i]! + TZ[i + 1]!) / 2
    const pts = [-0.019, 0, 0.019].map((dy) => {
      const h = onSkull(smileY(z) + dy, z)
      return add(h.p, h.n, 0.0048)
    })
    pink.push(tube('tick', pts, [0.0026, 0.003, 0.0026], 0))
  }
  // the brow flower: six turquoise petals round a gold-foil heart
  {
    const { p, n } = FACE.brow
    const [t1, t2] = basis(n)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 2
      const rad = norm(add(scale(t1, Math.cos(a)), t2, Math.sin(a)))
      const h = hitSurface(PLAIN, add(add(p, rad, 0.022), n, 0.08), scale(n, -1), 0.3)
      turq.push(ellipsoid('petal', add(h.p, h.n, 0.001), [0.0155, 0.0068, 0.0095], 0.002, [norm(cross(norm(cross(h.n, rad)), h.n)), h.n, norm(cross(h.n, rad))]))
    }
    // a little leafy scroll either side
    for (const s of SIDES) {
      const pts = [0.034, 0.048, 0.06, 0.066].map((d, i) => {
        const q = add(add(p, [0, 0, 1], s * d), [0, 1, 0], [0.004, -0.004, -0.014, -0.03][i]!)
        const h = hitSurface(PLAIN, add(q, [1, 0, 0], 0.1), [-1, 0, 0], 0.3)
        return add(h.p, h.n, 0.003)
      })
      turq.push(tube('scroll', pts, [0.0034, 0.0038, 0.0036, 0.0028], 0))
    }
    // the foil heart
    const h = hitSurface(PLAIN, add(p, n, 0.08), scale(n, -1), 0.3)
    K.rigid('foil', meshOf([heart(add(h.p, h.n, 0.002), h.n, 0.0105)], { h: 0.0018 }))
  }
  // the cheeks: a turquoise curl each, winding out from a dot
  for (const [i, s] of SIDES.entries()) {
    const { p, n } = FACE.cheeks[i]!
    const [, t2] = basis(n)
    const upv = norm(sub(t2, scale(n, dot(t2, n))))
    const out = norm(cross(upv, n))
    const pts: V3[] = []
    for (let k = 0; k <= 14; k++) {
      const a = (k / 14) * Math.PI * 2.3
      const rr = 0.004 + 0.0105 * (k / 14)
      const q = add(add(p, upv, Math.cos(a) * rr), out, s * Math.sin(a) * rr * (dot(out, [0, 0, 1]) > 0 ? 1 : -1))
      const h = hitSurface(PLAIN, add(q, n, 0.08), scale(n, -1), 0.3)
      pts.push(add(h.p, h.n, 0.003))
    }
    turq.push(tube('curl', pts, pts.map((_, k) => 0.0028 + 0.0012 * Math.sin((k / 14) * Math.PI)), 0))
  }
  // small piped flowers on the temples and a bigger one on the back, so the skull is dressed all round
  for (const s of SIDES) sideFlower(pink, turq, norm([-0.25, -0.12, s]), 6, 0.017, 0.011)
  sideFlower(pink, turq, norm([-1, -0.25, 0]), 8, 0.024, 0.015)
  K.rigid('mask', lean(meshOf(teeth, { h: 0.0022 }), 0.0035))
  K.rigid('icingPink', lean(meshOf(pink, { h: 0.0021 }), 0.0042))
  K.rigid('icingTurq', lean(meshOf(turq, { h: 0.0021 }), 0.0042))

  // ── the crown of cempasúchil, and one tall marigold on a stalk ──────────────────────────────────────────────
  const petals: Flap[] = []
  const leaves: Part[] = []
  const NF = 10
  const ring = (a: number, polar: number) => {
    const d: V3 = [Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a)]
    return hitSurface(PLAIN, add(SKULL_C, d, 0.5), scale(d, -1), 0.6)
  }
  for (let i = 0; i < NF; i++) {
    const a = (i / NF) * Math.PI * 2
    // lower at the back, higher over the brow, so the forehead flower stays clear
    const h = ring(a, crownPolar(a))
    const rad = i % 2 ? 0.04 : 0.045
    marigold(K, petals, add(h.p, h.n, rad * 0.5), norm(add(h.n, [0, 1, 0], 0.25)), rad, i % 2 ? 60 : 68, i % 3 === 1 ? 0.72 : 0.3, 40 + i)
    // a leaf between this flower and the next, lying along the ring
    const b = ((i + 0.5) / NF) * Math.PI * 2
    const hl = ring(b, crownPolar(b) + 0.07)
    const t = norm(sub(ring(b + 0.05, crownPolar(b + 0.05)).p, ring(b - 0.05, crownPolar(b - 0.05)).p))
    const acr = norm(cross(hl.n, t))
    leaves.push(ellipsoid('leaf', add(hl.p, hl.n, 0.004), [0.03, 0.0045, 0.014], 0.004, [t, hl.n, acr]))
  }
  // the tall one: a stalk from the crown, two leaves, a big flower
  const stalk: V3[] = [[0.018, 1.715, 0], [0.008, 1.8, 0], [0.012, 1.88, 0], [0.03, 1.95, 0]]
  leaves.push(tube('stalk', stalk, [0.012, 0.011, 0.0095, 0.009], 0))
  leaves.push(squashed(tube('leafA', [[0.01, 1.83, 0], [0.05, 1.86, 0.03], [0.09, 1.87, 0.05], [0.12, 1.86, 0.058]], [0.006, 0.024, 0.018, 0.004], 0.01), [0.07, 1.865, 0.04], [0.3, 1, -0.1], 0.3, { lateral: [0, 0, 1], amount: 5 }))
  leaves.push(squashed(tube('leafB', [[0.012, 1.8, 0], [-0.03, 1.83, -0.03], [-0.07, 1.85, -0.055], [-0.1, 1.85, -0.07]], [0.006, 0.022, 0.016, 0.004], 0.01), [-0.05, 1.84, -0.045], [-0.3, 1, 0.1], 0.3, { lateral: [1, 0, 0], amount: 5 }))
  K.rigid('leaf', lean(meshOf(leaves, { h: 0.004 }), 0.0065))
  marigold(K, petals, [0.034, 1.99, 0], norm([0.12, 1, 0]), 0.056, 112, 0.35, 5)
  K.fringe('petals', 'head', { width: 0.039, length: 0.039, curl: 0.3, silhouette: null }, petals)

  veladora(K)
  // the skinned pieces, thinned again past Kit's own pass where they're broad and smooth (or mostly hidden: the tights)
  thinner(K, { skin: 0.0045, tights: 0.008, bodice: 0.0065, sleeve: 0.0052 })
  return K.done('calavera')
}

/** the crown's ring: its angle from the skull's top, by the angle round (0 = front) */
export const crownPolar = (a: number) => 0.9 - 0.24 * Math.max(0, Math.cos(a)) ** 2 - 0.06 * Math.max(0, -Math.cos(a))

/** the Mary Janes' foot: the foot's parts without the toes (they're in the shoe) */
const shoeFeet = (s: number) => footParts(s).filter((p) => p.name !== 'toe')

/** a black Mary Jane on side s: a sole, a toe box and heel counter grown from the foot, a strap across the instep */
export function shoePart(s: number): Part[] {
  const feet = shoeFeet(s)
  const z = s * 0.1
  const last = unionOf('last', [...feet.filter((p) => p.name !== 'ankleIn' && p.name !== 'ankleOut'), ellipsoid('toebox', [0.112, 0.027, z + s * 0.002], [0.058, 0.027, 0.052], 0.03)])
  const upperLine: Part = { name: 'line', k: 0, bc: [0.05, 0.05, z], br: 0.2, dist: (x, y) => y - Math.max(0.046, 0.04 + 0.45 * (x - 0.03)), info: NO_INFO }
  return [
    within(grown(last, 0.0065), upperLine),
    ellipsoid('welt', [0.048, 0.011, z + s * 0.002], [0.132, 0.012, 0.064], 0.01),
    ellipsoid('heelblock', [-0.03, 0.012, z], [0.036, 0.014, 0.036], 0.01),
    within(grown(unionOf('instep', feet), 0.0055), rbox('strap', [0.03, 0.07, z], [0.009, 0.06, 0.08], 0.003, 0)),
  ]
}

/** the ruffled collar round the neckline, standing up a little */
export function collarPart(): Part {
  return {
    name: 'collar',
    k: 0,
    bc: [0.02, 1.276, 0],
    br: 0.12,
    dist(x, y, z) {
      const dx = x - 0.022
      const th = Math.atan2(z, dx)
      const r = Math.hypot(dx / 0.96, z)
      // a high frill standing up round the neck from the neckline, gathered in waves, flaring a little at the top
      const v = clamp01((y - 1.255) / 0.05)
      const R = 0.061 + 0.009 * v * v + 0.005 * Math.sin(th * 14) * (0.4 + 0.6 * v)
      return Math.max((Math.abs(r - R) - 0.004) * 0.7, Math.abs(y - 1.276) - 0.03)
    },
    info: NO_INFO,
  }
}

/** a small piped flower on the skull, facing out along `dir`: pink petals round a turquoise dot, a ring of dots round it */
export function sideFlower(pink: Part[], turq: Part[], dir: V3, petalsN: number, r: number, len: number) {
  const h0 = hitSurface(PLAIN, add(SKULL_C, dir, 0.4), scale(dir, -1), 0.5)
  const [t1, t2] = basis(h0.n)
  for (let i = 0; i < petalsN; i++) {
    const a = (i / petalsN) * Math.PI * 2
    const rad = norm(add(scale(t1, Math.cos(a)), t2, Math.sin(a)))
    const h = hitSurface(PLAIN, add(add(h0.p, rad, r), h0.n, 0.08), scale(h0.n, -1), 0.3)
    const across = norm(cross(h.n, rad))
    pink.push(ellipsoid('petal', add(h.p, h.n, 0.0005), [len, 0.0058, len * 0.62], 0.002, [norm(cross(across, h.n)), h.n, across]))
  }
  turq.push(ellipsoid('dot', add(h0.p, h0.n, 0.001), [0.0075, 0.0075, 0.0075], 0))
  // a ring of turquoise dots round it
  for (let i = 0; i < petalsN + 2; i++) {
    const a = ((i + 0.5) / (petalsN + 2)) * Math.PI * 2
    const rad = norm(add(scale(t1, Math.cos(a)), t2, Math.sin(a)))
    const h = hitSurface(PLAIN, add(add(h0.p, rad, r * 2.25), h0.n, 0.08), scale(h0.n, -1), 0.3)
    turq.push(ellipsoid('dot', add(h.p, h.n, 0.0005), [0.0042, 0.0042, 0.0042], 0))
  }
}

/** a sash loop: a flattened ring lying across the back, pointing out to side s */
export function ringLoop(c: V3, s: number): Part {
  return tube('loop', [add(c, [0.004, -0.012, -s * 0.035]), add(c, [0, -0.03, s * 0.01]), add(c, [-0.004, -0.006, s * 0.055]), add(c, [-0.004, 0.022, s * 0.05]), add(c, [0, 0.03, s * 0.005]), add(c, [0.004, 0.012, -s * 0.035])], [0.012, 0.015, 0.017, 0.017, 0.015, 0.012], 0.01)
}

/** a small raised heart lying on a surface at c facing n, point down */
export function heart(c: V3, n: V3, s: number): Part {
  let up = norm(sub([0, 1, 0], scale(n, n[1])))
  if (!isFinite(up[0])) up = [0, 1, 0]
  const acr = norm(cross(up, n))
  const lobe = (k: number) => ellipsoid('lobe', add(add(c, acr, k * s * 0.55), up, s * 0.35), [s * 0.62, s * 0.62, s * 0.4], 0, [acr, up, n])
  const tip = ellipsoid('tip', add(c, up, -s * 0.25), [s * 0.5, s * 0.9, s * 0.4], 0, [acr, up, n])
  return unionOf('heart', [lobe(1), lobe(-1), { ...tip, k: 0.006 }])
}

export function braids(K: Kit) {
  // the hair combed flat down the back of the neck, from under the skull to the collar; the braids part from its sides
  const nape: Part = {
    ...grown(tube('nape', [[0, 1.2, 0], [0.012, 1.45, 0]], [0.052, 0.047], 0), 0.012),
    k: 0,
  }
  const hair: Part[] = [{ ...nape, dist: (x, y, z) => Math.max(nape.dist(x, y, z), x - 0.004 - 0.25 * Math.abs(z), 1.288 - y, y - 1.44) }]
  const bows: Part[] = []
  for (const s of SIDES) {
    const path: V3[] = [[-0.035, 1.345, s * 0.068], [-0.01, 1.3, s * 0.15], [0.03, 1.26, s * 0.195], [0.12, 1.17, s * 0.2], [0.175, 1.04, s * 0.18], [0.185, 0.94, s * 0.165]]
    let prev = path[0]!
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!
      const b = path[i]!
      const steps = Math.ceil(Math.hypot(...sub(b, a)) / 0.031)
      for (let k = 1; k <= steps; k++) {
        const p = lerp3(a, b, k / steps)
        const lr = hair.length % 2 ? 1 : -1
        const sd2 = norm(cross(norm(sub(p, prev)), [1, 0, 0]))
        const r = 0.026 - 0.006 * ((i - 1 + k / steps) / (path.length - 1))
        hair.push(squashed(ellipsoid('lobe', add(p, sd2, lr * 0.008), [r, r, r], 0.006), add(p, sd2, lr * 0.008), norm(sub(p, prev)), 0.8))
        prev = p
      }
    }
    const end = path[path.length - 1]!
    const dir = norm(sub(end, path[path.length - 2]!))
    hair.push(tube('tuft', [end, add(end, dir, 0.045)], [0.019, 0.006], 0.012))
    const tie = add(end, dir, -0.03)
    hair.push(ellipsoid('tie', tie, [0.016, 0.016, 0.016], 0.006))
    // the bow on the braid's front
    let out = norm(cross(dir, [0, 0, 1]))
    if (out[0] < 0) out = [-out[0], -out[1], -out[2]]
    bows.push(ellipsoid('knotbow', add(tie, out, 0.022), [0.009, 0.009, 0.009], 0.004))
    bows.push(ellipsoid('bow1', add(add(tie, out, 0.024), [0, 0.006, s * 0.022]), [0.008, 0.013, 0.018], 0.006))
    bows.push(ellipsoid('bow2', add(add(tie, out, 0.024), [0, 0.006, -s * 0.022]), [0.008, 0.013, 0.018], 0.006))
  }
  // (braids barely bend, so their weights are fine on the thinned mesh)
  K.cloth('hair', lean(meshOf(hair, { h: 0.0055 }), 0.005), ['head', 'neck', 'chest'])
  K.cloth('ribbon', lean(meshOf(bows, { h: 0.004 }), 0.004), ['head', 'neck', 'chest'])
}
