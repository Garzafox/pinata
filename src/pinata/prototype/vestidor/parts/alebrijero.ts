// PROTOTYPE — the Alebrijero's wardrobe parts, ported from ../../gente/alebrijero/alebrijero.ts (his builder, split by
// garment and fitted to ../contract.ts): the carved alebrije mask with its painted eyes, curled horns, crest of fins and
// fiddlehead topper; the plaid work shirt, tucked in, with a neck hole and collar of its own (his paliacate hid the
// neck, and stays out), the sleeves rolled past the elbow; the work trousers turned up at the ankle, with the
// contract's waistband. His apron, paliacate and boots are left out, and so are the gouge and the carving (no props in
// v1). Node-safe.
import * as THREE from 'three'
import { type Part, ellipsoid, tube } from '../../paper/sdf'
import { type Kit, BELLY, CHEST, HIPS, SIDES, TORSO, add, both, cut, joints, meshOf, neckHole, ringY, shoulders, side, sleeve, sleeveEnd } from '../../humano/body'
import { EYES, MASK, big, fins, grinPath, hornPath, lean, maskCore, ringAt, topperPath } from '../../gente/alebrijero/alebrijero'
import { type PartDef, TOP_HEM_Y, waistband } from '../contract'

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** the carved alebrije: its snout and brows, the grin and nostrils carved through, domed eyes in carved rims, fangs,
 * ram horns, the crest of fins and the topper, all enlarged about the crown as his (`big`) */
function alebrije(K: Kit) {
  const core = maskCore()
  // heavy brows over the eyes
  for (const s of SIDES) core.push(tube('brow', [[0.166, 1.652, s * 0.03], [0.156, 1.664, s * 0.088], [0.118, 1.642, s * 0.148]], [0.014, 0.019, 0.013], 0.03))
  const grin = grinPath()
  const holes: Part[] = [
    tube('grin', grin, grin.map((_, i) => 0.0125 - 0.004 * Math.abs(i / 7 - 1)), 0),
    ...SIDES.map((s) => ellipsoid('nostrilHole', [MASK.nostril.c[0], MASK.nostril.c[1], s * MASK.nostril.c[2]], [0.018, 0.012, 0.011], 0)),
  ]
  K.rigid('mask', big(lean(meshOf(core, { h: 0.0055, holes, holeK: 0.006 }), 0.0035, 1.8)))

  // the eyes: domed balls in yellow carved rims (painted pupils that glance and blink, see ../paint/alebrijero.ts)
  for (const e of EYES) {
    K.rigid('eye', big(new THREE.SphereGeometry(MASK.eyeR, 20, 12).translate(...e.c)))
    const ring = new THREE.TorusGeometry(0.05, 0.0085, 6, 28)
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...e.n)))
    ring.translate(...add(e.p, e.n, 0.004))
    K.rigid('rim', big(ring))
  }

  // fangs, spread: the upper pair at the grin's corners, the lower pair further in
  const teeth: Part[] = []
  for (const i of [2, 12]) {
    const p = grin[i]!
    teeth.push(tube('fang', [add(p, [0.004, 0.012, 0]), add(p, [0.012, -0.03, 0])], [0.0115, 0.0018], 0))
  }
  for (const i of [5, 9]) {
    const p = grin[i]!
    teeth.push(tube('lowfang', [add(p, [0.0, -0.014, 0]), add(p, [0.01, 0.012, 0])], [0.009, 0.0018], 0))
  }
  K.rigid('fang', big(meshOf(teeth, { h: 0.0025 })))

  // curled ram horns and a crest of flame fins
  K.rigid('horn', big(lean(meshOf(SIDES.map((s) => { const h = hornPath(s); return tube('horn', h.pts, h.r, 0.01) }), { h: 0.0045 }), 0.0045, 1.8)))
  K.rigid('fin', big(lean(meshOf(fins(), { h: 0.0035 }), 0.0045, 1.8)))

  // the topper: a carved fiddlehead curl on a stalk, and a bead at the curl's heart
  const tp = topperPath()
  const heart = tp.pts[tp.pts.length - 1]!
  K.rigid('topper', big(lean(meshOf([tube('curl', tp.pts, tp.r, 0.01), ellipsoid('bead', heart, [0.013, 0.013, 0.013], 0.006)], { h: 0.004 }), 0.0045, 1.8)))
}

// ── the shirt ────────────────────────────────────────────────────────────────────────────────────────────────────
/** where his rolled sleeves end (Kit.bareArms' `sleeve`): just past the elbow */
export const CAMISA_SLEEVE = 0.07
/**
 * the plaid work shirt, tucked in: his torso cut at the top hem, a neck hole and a collar (the Piñatero's camisa's; his
 * paliacate covered the neck), the sleeves on their own, rolled up to just past the elbow. Thinned as hard as his
 * builder thins them afterwards (its `thinner`: 0.0055 and 0.005, Kit's normal weight).
 */
function camisa(K: Kit) {
  const shirt: Part[] = [...[CHEST(0.012), BELLY(0.01), ...shoulders(0.012)].map((p) => cut(p, [0, TOP_HEM_Y, 0], [0, -1, 0])), ringY('collar', [0.012, 1.236, 0], 0.058, 0.016, 0.012, 0.95)]
  K.cloth('shirt', lean(meshOf(shirt, { h: 0.0085, holes: [neckHole(1.27, 0.062)] }), 0.0055, 2.5), TORSO)
  for (const s of SIDES) {
    const end = sleeveEnd(s, CAMISA_SLEEVE)
    const roll = ringAt('roll', add(end.at, end.dir, -0.012), end.dir, 0.052, 0.017, 0.012)
    K.cloth('sleeve', lean(meshOf([sleeve(s, CAMISA_SLEEVE, [0.064, 0.056, 0.052]), roll], { h: 0.006 }), 0.005, 2.5), side(s, 'upperarm', 'forearm'))
  }
}

// ── the trousers ─────────────────────────────────────────────────────────────────────────────────────────────────
/** where bare legs start: the turned-up hems */
export const PANTALON_LEGS_FROM = 0.14
/** work trousers in one piece, turned up at the ankle; the contract's waistband over the shirt */
function pantalon(K: Kit) {
  const trousers: Part[] = [HIPS(0.02), ...waistband()]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.0, 0.14, s * 0.1]], [0.08, 0.068, 0.074], 0.02), [0, 0.14, 0], [0, -1, 0]))
    trousers.push(ringY('cuff', [0.0, 0.152, s * 0.1], 0.071, 0.016, 0.01))
  }
  K.cloth('pants', lean(meshOf(trousers, { h: 0.0085 })), ['pelvis', 'spine', ...both('thigh', 'shin')])
}

export const ALEBRIJERO: PartDef[] = [
  { key: 'alebrijero.alebrije', slot: 'mask', name: 'Alebrije', from: 'Alebrijero', colors: ['#f2661a', '#12a3a1', '#fcc429', '#f7f0db'], tints: 4, labels: ['madera', 'turquesa', 'amarillo', 'blanco'], build: alebrije },
  { key: 'alebrijero.camisa', slot: 'top', name: 'Camisa de cuadros', from: 'Alebrijero', colors: ['#3b70b8', '#14214d', '#f7e080', '#e64033'], sleeve: CAMISA_SLEEVE, tints: 4, labels: ['cuadros', 'raya', 'hilo', 'hilo 2'], build: camisa },
  { key: 'alebrijero.pantalon', slot: 'bottom', name: 'Pantalón de trabajo', from: 'Alebrijero', colors: ['#5e422e', '#5e422e', '#5e422e'], legsFrom: PANTALON_LEGS_FROM, stride: 1, tints: 1, labels: ['pantalón'], build: pantalon },
]
