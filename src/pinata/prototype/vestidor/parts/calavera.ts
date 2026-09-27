// PROTOTYPE — the Calavera's wardrobe parts, ported from ../../gente/calavera/calavera.ts and fitted to ../contract.ts:
// the sugar skull with its piped icing, the crown of cempasúchil and her two braids; the papel picado dress, the
// wardrobe's first, filling the top and bottom slots (a fitted bodice with a ruffled collar and long sleeves, the bell
// skirt and the marigold sash riding a skirt bone of their own); the black Mary Janes. Her tights are left out (the
// dress's hem is at the ankle, the skin shows below it), and so is the veladora (no props in v1). Node-safe.
import * as THREE from 'three'
import { type Flap } from '../../paper/flaps'
import { type Part, type V3, ellipsoid, hitSurface, squashed, tube } from '../../paper/sdf'
import { type Kit, BELLY, CHEST, SIDES, TORSO, add, cross, cut, fieldWith, grown, lerp3, meshOf, neckHole, norm, rbox, shoulders, side, sub, unionOf } from '../../humano/body'
import type { Euler3, HumanoClip } from '../../humano/pose'
import {
  EYE_R,
  FACE,
  NOSE,
  PLAIN,
  SKIRT,
  SKIRT_BONE,
  SKULL_C,
  basis,
  braids,
  collarPart,
  crownPolar,
  dot,
  heart,
  lean,
  marigold,
  onSkull,
  placed,
  ringLoop,
  sashBand,
  scale,
  shoePart,
  sideFlower,
  skirtPart,
  skullParts,
  smileY,
  thinner,
} from '../../gente/calavera/calavera'
import type { PartDef } from '../contract'
import { walkPhase } from '../motion'

// ── the sugar skull ──────────────────────────────────────────────────────────────────────────────────────────────
/** the skull with its sockets and spade nose carved, the eyeballs, the piped icing, the crown, the braids */
function calavera(K: Kit) {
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

  // the crown of cempasúchil, and one tall marigold on a stalk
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

  // black hair combed flat at the nape under the skull, and two braids over the shoulders tied with pink bows (cloth
  // on the head, neck and chest, as the Sol's braids are)
  braids(K)
}

// ── the dress ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the skirt: its bell lags the hips' swing as she walks, and sways a little at rest */
export function skirtMove(t: number, clip: HumanoClip): Euler3 {
  if (clip === 'walk') {
    const ph = walkPhase(t)
    return [0.04 * Math.sin(ph - 0.9), -0.06 * Math.sin(ph - 0.5), 0.015 * Math.sin(2 * ph - 1)]
  }
  const ph = t * Math.PI * 2 * 0.11
  return [0.02 * Math.sin(ph - 0.9), -0.02 * Math.sin(ph - 0.5), 0]
}

/**
 * the sash's bow at the back (a knot, two loops lying back against the skirt) and its two tails following the skirt
 * down and out, lifted off it: they stand out of the shared outline, so the dress declares them (its `clear`) for any
 * extra worn over it to go over too; the builder and the declaration share them, so they can't drift
 */
function sashBow(): Part[] {
  const skirtF = fieldWith([skirtPart()])
  const bx = SKIRT.cx - SKIRT.sq * 0.21
  const bow: Part[] = [ellipsoid('knot', [bx - 0.004, 0.878, 0], [0.018, 0.028, 0.026], 0.012)]
  for (const s of SIDES) {
    // two loops lying back against the skirt, a little up and out
    bow.push(squashed(ringLoop([bx - 0.012, 0.886, s * 0.05], s), [bx - 0.012, 0.886, s * 0.05], [1, 0, 0], 0.45))
    // tails, following the skirt down and out, lifted off it
    const pts = [0.85, 0.76, 0.66, 0.57].map((y, i) => {
      const zz = s * (0.018 + i * 0.016)
      const h = hitSurface(skirtF, [-0.6, y, zz], [1, 0, 0])
      return add(h.p, h.n, 0.015)
    })
    bow.push(squashed(tube('tail', pts, [0.02, 0.024, 0.026, 0.024], 0.012), lerp3(pts[0]!, pts[3]!, 0.5), [-1, 0, 0], 0.32))
  }
  return bow
}
/**
 * how much further than where they hang at rest an extra must clear the bow and the tails: they ride the skirt bone,
 * which turns up to 0.04–0.06 rad about each axis as she walks (skirtMove), carrying the bow (0.19 behind the bone's
 * pivot) about 11 mm sideways and the tails' ends (0.31 below it) about 12 mm, while the extras ride the body
 */
const SASH_SWAY = 0.012

/** where bare arms start below her long sleeves */
const SLEEVE_UNTIL = 0.82

/**
 * the papel picado dress: a fitted bodice (grown no more than 0.014, inside a top's budget) running down inside the
 * skirt, a ruffled collar, long sleeves flaring at the cuff; the bell skirt to the ankles and the marigold sash with its
 * bow at the back, both on the skirt bone
 */
function vestido(K: Kit) {
  // the bodice: fitted, a round neck, shoulders over the sleeves' caps; it runs down inside the skirt
  const bodice: Part[] = [CHEST(0.014), BELLY(0.011), ...shoulders(0.014)]
  K.cloth('bodice', meshOf([cut(unionOf('bodice', bodice), [0, 0.8, 0], [0, -1, 0])], { h: 0.0075, holes: [neckHole(1.262, 0.064)], holeK: 0.02 }), TORSO)
  // a ruffled collar round the neckline, pink, standing up a little
  K.cloth('collar', lean(meshOf([collarPart()], { h: 0.0045 }), 0.006), ['chest', 'neck'])
  // long sleeves, flaring a little at the cuff
  K.sleeves('sleeve', SLEEVE_UNTIL, [0.06, 0.049, 0.064])

  // the skirt: a hollow bell to the ankles, open at the hem, with a ruffle; on its own bone off the pelvis
  const skirt = skirtPart()
  K.rigid('skirt', lean(meshOf([skirt], { h: 0.0075 }), 0.006, 0.4), SKIRT_BONE.name)

  // the marigold sash round the waist (standing clear of skirt and bodice), a bow at the back and two tails
  K.rigid('sash', lean(meshOf([sashBand(), ...sashBow()], { h: 0.007 }), 0.01), SKIRT_BONE.name)
  // the broad skinned pieces, thinned again past Kit's own pass, as hers are
  thinner(K, { bodice: 0.0065, sleeve: 0.0052 })
}

// ── the shoes ────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * how far up the foot the Mary Janes cover: a low shoe, the ankle bare above it, but her feet were built without toes
 * (in her tights) and the gardener's bare foot has them, whose tips came out through the toe box. The skin stops a
 * little inside this (Kit's COVERED), below the shoe's rim all round, so the toes go and the ankle stays.
 */
export const SHOE_COVERS = 0.065

/** black Mary Janes: a sole, a toe box and heel counter grown from the foot, a strap across the instep */
function zapatos(K: Kit) {
  for (const s of SIDES) K.cloth('shoe', lean(meshOf(shoePart(s), { h: 0.0045 }), 0.006), side(s, 'foot', 'toes'))
}

// the defaults, each the original's exact value (../../gente/calavera/paint.ts): the skull's sugar and plum and its two
// icings; the dress's PURPLE, PINK, ORANGE and TURQ; the shoes' black
export const CALAVERA: PartDef[] = [
  { key: 'calavera.calavera', slot: 'mask', name: 'Calavera de azúcar', from: 'Calavera', colors: ['#fbf6ee', '#6b244d', '#f25499', '#1fb3b8'], tints: 4, labels: ['azúcar', 'hueco', 'glaseado', 'glaseado 2'], build: calavera },
  {
    key: 'calavera.vestido',
    slot: 'dress',
    name: 'Vestido de papel picado',
    from: 'Calavera',
    colors: ['#401f61', '#f55ca3', '#fc8f1f', '#21bdbd'],
    sleeve: SLEEVE_UNTIL,
    legsFrom: SKIRT.hem,
    stride: 0.66,
    tints: 4,
    labels: ['vestido', 'papel', 'flores', 'orilla'],
    bones: [{ def: SKIRT_BONE, move: skirtMove }],
    clear: (g) => sashBow().map((p) => grown(p, g + SASH_SWAY)),
    build: vestido,
  },
  { key: 'calavera.zapatos', slot: 'shoes', name: 'Zapatos negros', from: 'Calavera', colors: ['#1a1216', '#1a1216', '#1a1216'], covers: SHOE_COVERS, tints: 1, labels: ['zapato'], build: zapatos },
]
