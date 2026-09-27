// PROTOTYPE — the Luchador's wardrobe parts, ported from ../../gente/luchador/luchador.ts (his builder, split by
// garment and fitted to ../contract.ts). He's a kid, and the Vestidor's body is the grown-up kit (a child is the Niño
// shape, scaled on the stage): so his helmet-mask, built on his bigger cranium, is scaled by 0.82 (MASK_SCALE) to a
// grown-up's; his tee, shorts and cape, grown from his rounder belly, are rebuilt on the grown-up torso with his look.
// The tee is tucked in, the shorts carry the contract's waistband, the cape stands off what every extra grows from and
// flies on a bone of its own. His wristbands are left out (not a garment of any slot). Node-safe.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, squashed, tube } from '../../paper/sdf'
import {
  type Kit,
  BELLY,
  BONES,
  BONE_INDEX,
  CHEST,
  HIPS,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  both,
  cut,
  grown,
  joints,
  lerp3,
  meshOf,
  neckHole,
  rbox,
  ringY,
  shoulders,
  side,
  sleeve,
  sleeveEnd,
  unionOf,
} from '../../humano/body'
import type { Euler3, HumanoClip } from '../../humano/pose'
import {
  BOOT_TOP,
  CAPE_PIVOT,
  EYES,
  MOUTH,
  NOSE,
  RECESS,
  SHORTS_HEM,
  SLEEVE_UNTIL,
  capeHalfWidth,
  capeHem,
  capeOff,
  crestParts,
  lean,
  maskParts,
  openingPart,
} from '../../gente/luchador/luchador'
import { DEFAULT_FIT, type Fit, type PartBone, type PartDef, TOP_HEM_Y, waistband } from '../contract'
import { walkPhase } from '../motion'

// ── the helmet ───────────────────────────────────────────────────────────────────────────────────────────────────
/** his helmet, scaled down to a grown-up's head: his cranium (r 0.205) to the star mask's olla (r 0.168) */
export const MASK_SCALE = 0.82
/** it's scaled about the head bone's pivot, so it stays seated on the neck */
export const HEAD_PIVOT: V3 = BONES[BONE_INDEX.get('head')!]!.pivot as V3
const helmet = (geo: THREE.BufferGeometry) =>
  geo
    .translate(-HEAD_PIVOT[0], -HEAD_PIVOT[1], -HEAD_PIVOT[2])
    .scale(MASK_SCALE, MASK_SCALE, MASK_SCALE)
    .translate(HEAD_PIVOT[0], HEAD_PIVOT[1], HEAD_PIVOT[2])

/** the helmet-mask with the eyes and mouth carved through, a button nose, his face set behind, the flame crest */
function mascara(K: Kit) {
  const holes = [...EYES.map((o) => openingPart('eye', o)), openingPart('mouth', MOUTH)]
  const mask = [...maskParts(), ellipsoid('nose', NOSE, [0.024, 0.022, 0.028], 0.03)]
  K.rigid('mask', helmet(meshOf(mask, { h: 0.0048, holes, holeK: 0.006 })))
  // the face: the mask's own surface, recessed, only behind each opening
  const inner = grown(unionOf('inner', maskParts()), -RECESS)
  const face = [...EYES, MOUTH].map((o) => {
    const reach = openingPart('reach', o, 0.018)
    return { ...inner, name: 'face', bc: o.c, br: Math.max(...o.r) + 0.04, dist: (x: number, y: number, z: number) => Math.max(inner.dist(x, y, z), reach.dist(x, y, z)) } as Part
  })
  K.rigid('face', helmet(lean(meshOf(face, { h: 0.0036 }), 0.004)))
  K.rigid('crest', helmet(lean(meshOf(crestParts(), { h: 0.004 }), 0.004)))
}

// ── the tee ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** his white tee, tucked in: a crew collar, sleeves part-way down the upper arm with a ribbed band at the hem */
function camiseta(K: Kit) {
  const G = 0.016
  const tee: Part[] = [...[CHEST(G), BELLY(G), ...shoulders(G)].map((p) => cut(p, [0, TOP_HEM_Y, 0], [0, -1, 0])), ringY('collar', [0.014, 1.238, 0], 0.058, 0.014, 0.012, 0.95)]
  K.cloth('tee', lean(meshOf(tee, { h: 0.0075, holes: [neckHole(1.27, 0.062)], holeK: 0.004 }), 0.005), TORSO)
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, SLEEVE_UNTIL)
    // a ribbed band at the hem, a little proud
    const rib = tube('rib', [add(at, dir, -0.022), add(at, dir, 0.0)], [0.068, 0.067], 0.006)
    K.cloth('sleeve', meshOf([sleeve(s, SLEEVE_UNTIL, [0.067, 0.064, 0.064]), rib], { h: 0.006 }), side(s, 'upperarm', 'forearm'))
  }
}

// ── the shorts ───────────────────────────────────────────────────────────────────────────────────────────────────
/** blue shorts in one piece, legs loose to above the knee, hollow at the hems; the contract's waistband over the tee */
function short(K: Kit) {
  const shorts: Part[] = [HIPS(0.02), ...waistband()]
  const shortsHoles: Part[] = []
  for (const s of SIDES) {
    const j = joints(s)
    const hem = lerp3(j.hip, j.knee, (j.hip[1] - SHORTS_HEM + 0.01) / (j.hip[1] - j.knee[1]))
    shorts.push(cut(tube('leg', [add(j.hip, [0, 0.03, 0]), hem], [0.09, 0.083], 0.02), [0, SHORTS_HEM, 0], [0, -1, 0]))
    shortsHoles.push(tube('inleg', [add(hem, [0, -0.06, 0]), add(hem, [0, 0.08, 0])], [0.07, 0.068], 0))
  }
  K.cloth('shorts', lean(meshOf(shorts, { h: 0.0075, holes: shortsHoles, holeK: 0.004 }), 0.005), ['pelvis', 'spine', ...both('thigh')])
}

// ── the boots ────────────────────────────────────────────────────────────────────────────────────────────────────
/** tall laced wrestling boots: a padded shaft to below the knee, a round toe, a thick sole */
function botas(K: Kit) {
  for (const s of SIDES) {
    const j = joints(s)
    const z = s * 0.1
    const boot: Part[] = [
      ellipsoid('heel', [-0.03, 0.04, z], [0.056, 0.046, 0.054], 0),
      ellipsoid('sole', [0.05, 0.034, z + s * 0.002], [0.108, 0.036, 0.062], 0.04),
      ellipsoid('toe', [0.112, 0.038, z + s * 0.004], [0.066, 0.04, 0.062], 0.05),
      tube('instep', [j.ankle, [0.07, 0.062, z]], [0.05, 0.042], 0.04),
      tube('shaft', [[0, 0.07, z], j.calf, [0.0, BOOT_TOP, z]], [0.056, 0.064, 0.062], 0.04),
      ringY('cuff', [0.0, BOOT_TOP - 0.008, z], 0.062, 0.013, 0.012),
      // the sole: a thick rubber slab under it all
      rbox('outsole', [0.04, 0.014, z + s * 0.002], [0.13, 0.014, 0.066], 0.012, 0.012),
    ]
    K.cloth('boot', lean(meshOf(boot, { h: 0.0055, holes: [rbox('ground', [0, -0.5, 0], [1, 0.5, 1], 0, 0), ellipsoid('top', [0, BOOT_TOP + 0.1, z], [0.05, 0.1, 0.05], 0)], holeK: 0.004 }), 0.004), side(s, 'shin', 'foot'))
  }
}

// ── the cape, on a bone of its own off the chest ─────────────────────────────────────────────────────────────────
/** the cape: blown back by the walk and fluttering with each step, breathing a little at rest (it never swings
 * forward into the back; −z lifts its hem backward, see ../../humano/pose.ts's axes) */
export function capeMove(t: number, clip: HumanoClip, stride: number): Euler3 {
  if (clip === 'walk') {
    const ph = walkPhase(t)
    return [0.03 * Math.sin(ph), 0, -(0.16 + 0.05 * Math.sin(2 * ph)) * Math.min(1, stride + 0.2)]
  }
  return [0, 0, -0.02 * (1 + Math.sin(t * Math.PI * 2 * 0.25))]
}

/** the cape's own bones (one, off the chest): the part declares them, and its skinning numbers them after BONES in this order */
const CAPE_BONES: PartBone[] = [{ def: { name: 'cape', parent: 'chest', pivot: CAPE_PIVOT }, move: capeMove }]

/**
 * the short satin cape: a shell standing off what every extra grows from (so it clears any top), fitted to the bottom
 * it's worn over (`fit`: over a dress's bow at the back), flaring toward its hem, its top riding the chest and its
 * lower part the cape bone; tied round the neck with a knot in front
 */
function capa(K: Kit, fit: Fit = DEFAULT_FIT) {
  const U = fit.under(0)
  const cape: Part = {
    name: 'cape',
    k: 0,
    bc: [-0.08, 1.05, 0],
    br: 0.34,
    dist(x, y, z) {
      const shell = Math.abs(U.dist(x, y, z) - capeOff(y) - 0.008) - 0.0055
      // the back only: over the tops of the shoulders at the top, behind the arms below
      const front = x - (y > 1.16 ? 0.0 + (y - 1.16) * 0.5 : -0.03 + (y - 1.1) * 0.5)
      const region = Math.max(front, y - 1.275, capeHem(z) - y, Math.abs(z) - capeHalfWidth(y))
      return Math.max(shell, region)
    },
    info: NO_INFO,
  }
  const capeGeo = K.rigid('cape', lean(meshOf([cape], { h: 0.0045 }), 0.004), 'cape')
  // the cape's top rides the chest, its lower part the cape bone
  {
    const pos = capeGeo.attributes.position as THREE.BufferAttribute
    const idx = new Uint16Array(pos.count * 4)
    const w = new Float32Array(pos.count * 4)
    const chest = BONE_INDEX.get('chest')!
    const bone = BONES.length + CAPE_BONES.findIndex((b) => b.def.name === 'cape')
    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v)
      const t = Math.min(1, Math.max(0, (1.2 - y) / 0.14))
      const k = t * t * (3 - 2 * t)
      idx[v * 4] = bone
      idx[v * 4 + 1] = chest
      w[v * 4] = k
      w[v * 4 + 1] = 1 - k
    }
    capeGeo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4))
    capeGeo.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4))
  }
  // the tie: a cord round the base of the neck, low in front, and a knot with two short tails
  const tiePts: V3[] = []
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const c = Math.cos(a)
    tiePts.push([0.012 + 0.074 * c, 1.244 - 0.03 * Math.max(0, c) + 0.012 * Math.max(0, -c), 0.078 * Math.sin(a)])
  }
  const knotAt: V3 = [0.088, 1.212, 0]
  const tie: Part[] = [
    tube('tie', tiePts, tiePts.map(() => 0.0085), 0),
    ellipsoid('knot', knotAt, [0.016, 0.019, 0.022], 0.008),
    ...SIDES.map((s) => squashed(tube('tail', [add(knotAt, [0.004, -0.004, s * 0.008]), add(knotAt, [0.012, -0.04, s * 0.02]), add(knotAt, [0.014, -0.068, s * 0.03])], [0.011, 0.012, 0.012], 0.006), add(knotAt, [0.012, -0.04, s * 0.02]), [1, 0, 0], 0.45)),
  ]
  K.cloth('tie', lean(meshOf(tie, { h: 0.0045 }), 0.003), ['chest', 'neck'])
}

export const LUCHADOR: PartDef[] = [
  { key: 'luchador.mascara', slot: 'mask', name: 'Luchador', from: 'Luchador', colors: ['#1a5ce6', '#ffbd29', '#f7f5ed'], tints: 3, labels: ['máscara', 'flamas', 'ribetes'], build: mascara },
  { key: 'luchador.camiseta', slot: 'top', name: 'Camiseta luchadora', from: 'Luchador', colors: ['#f7f5ed', '#1a5ce6', '#ffbd29'], sleeve: SLEEVE_UNTIL, tints: 3, labels: ['camiseta', 'estampado', 'orilla'], build: camiseta },
  { key: 'luchador.short', slot: 'bottom', name: 'Short luchador', from: 'Luchador', colors: ['#1f4dcc', '#ffbd29', '#f7f5ed'], legsFrom: SHORTS_HEM, stride: 1, tints: 3, labels: ['short', 'franja', 'ribete'], build: short },
  { key: 'luchador.botas', slot: 'shoes', name: 'Botas luchadoras', from: 'Luchador', colors: ['#d61f21', '#f7f5ed', '#f7f5ed'], covers: BOOT_TOP, tints: 2, labels: ['bota', 'agujetas'], build: botas },
  {
    key: 'luchador.capa',
    slot: 'extra',
    name: 'Capa luchadora',
    from: 'Luchador',
    colors: ['#db1a1f', '#ffbd29', '#d0161c'],
    tints: 3,
    labels: ['capa', 'estrella', 'cordón'],
    bones: CAPE_BONES,
    build: capa,
  },
]
