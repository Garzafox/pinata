// PROTOTYPE — throwaway look test (see ../gente.ts): Frida Kahlo, an anime-faced piñata-garden human on the settled
// recipe (../leafos, Leafos F3: the heart-shaped face, painted eyes and mouth, built legs over the game's real feet),
// in her own things: warm skin, red lips, dark eyes, brows joined over the nose; her hair parted in the middle and
// drawn back, two braids wound up over the head as a crown with crepe-paper flowers in it (./hair.ts); a Tehuana dress
// — a boxy huipil with short sleeves, a long skirt to the ankles over a white holán (the pleated ruffle at the hem) —
// a jade necklace and drop earrings. The clothes are built round the body's field (not a game's outfit) and painted in
// their material by their T-pose position, carried in the vertex colour (./paint.ts), so the embroidery stays crisp.
//   fridaA · Tehuana roja: a crimson velvet huipil worked in gold, a forest-green skirt, red roses
//   fridaB · Casa Azul: a cobalt huipil worked in red and yellow, a magenta skirt, bougainvillea and marigolds
//   fridaC · Istmo: black velvet worked all over in big coloured flowers, huipil and skirt, a crown of mixed flowers
// All three with her own face: a stronger, squarer jaw than F3's heart and a longer nose (FACE).
// Node-safe: baked on the dev server (see ../../paper/bake.ts).
import * as THREE from 'three'
import { type Figure, SIMPLIFY } from '../../humano/body'
import { type Part, type V3, ellipsoid, smin, surfaceNets, tube } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import type { Char, FaceShape } from '../leafos/bare'
import { E, K, S } from '../leafos/frame'
import { type BoneRules, buildOnF3 } from '../leafos/leafos'
import { DRESS, type Field, type FridaVariant, SKIRT, holanField, huipilField, ringDist, skirtField, skirtR } from './garments'
import { FLOWER_LOOK, boxK, fridaHair } from './hair'

export { DRESS, type FridaDress, type FridaVariant } from './garments'

/**
 * Her face: a stronger, squarer jaw and a broader chin than F3's heart, and a longer, straighter nose (OBJ units; see
 * FaceShape). Picked by the user from four shapes tried on the Istmo dress (the heart, an oval, this, a round one).
 */
const FACE: FaceShape = {
  lowerface: { c: [0, 37.3, 1.65], r: [3.95, 3.0, 2.7] },
  chin: { c: [0, 35.1, 3.0], r: [1.25, 0.72, 0.6] },
  chinY: 34.55,
  chinW: 1.3,
  cheekY: 38.4,
  cheekW: 4.05,
  jaw: 0.38,
  nose: { drop: 1.3, tip: 0.3 },
}

/** each vertex's T-pose position in OBJ units: what the garments' paint reads (./paint.ts) */
function tpose(geo: THREE.BufferGeometry): V3[] {
  const p = geo.attributes.position as THREE.BufferAttribute
  return Array.from({ length: p.count }, (_, i): V3 => [-p.getZ(i) / S, p.getY(i) / S, p.getX(i) / S])
}
/** meshed at `h` (kit units) over a box given in OBJ units, and thinned */
function meshed(f: Field, lo: V3, hi: V3, h: number, error = SIMPLIFY.error) {
  return simplifyMesh(surfaceNets(f, ...boxK(lo, hi), h), { ...SIMPLIFY, error })
}
const unionK = (parts: Part[]): Field => (x, y, z) => {
  let d = Infinity
  for (const p of parts) d = smin(d, p.dist(x, y, z), p.k)
  return d
}

// ── the jewellery ────────────────────────────────────────────────────────────────────────────────────────────────
const JADE: V3 = [0.13, 0.42, 0.28]
const JADE_DARK: V3 = [0.07, 0.27, 0.17]
const GOLD: V3 = [0.86, 0.62, 0.22]
const lin = (c: V3): V3 => c.map((x) => x ** 2.2) as V3
const coloured = (geo: THREE.BufferGeometry, c: V3) => Array.from({ length: (geo.attributes.position as THREE.BufferAttribute).count }, () => lin(c))

/**
 * A necklace of big jade beads with small gold ones between: a loop close round the neck at the sides and behind,
 * hanging low in front. Laid in the rest pose, on the finished huipil and skin (placed in the T-pose, the arms' coming
 * down moved the cloth over the shoulders out from under it, and it floated or went under), each bead set where a ray
 * from above and outside first meets them; it rides the chest.
 */
function necklace(cast: (o: V3, d: V3, maxT: number) => { t: number; n: V3 } | null) {
  // (steeply from above at the sides, so it lies close round the neck, not out on the shoulders' ridge — the user:
  // "floating in the shoulders, spread too wide"; from in front where it hangs, a little from behind at the back)
  const land = (q: V3, a: number, front: number, back: number): { p: V3; n: V3 } | null => {
    const h = 0.2 + 3.6 * front + 1.2 * back
    // (starting below the jaw, so it can't land on the head)
    const out: V3 = [Math.sin(a) * h, Math.min(3.2 - 1.4 * front, 35.2 - q[1]), Math.cos(a) * h]
    const from = K(q[0] + out[0], q[1] + out[1], q[2] + out[2])
    const l = Math.hypot(...out)
    const d = K(-out[0] / l / S, -out[1] / l / S, -out[2] / l / S)
    const hit = cast(from, d, (l + 3) * S)
    return hit ? { p: [from[0] + d[0] * hit.t, from[1] + d[1] * hit.t, from[2] + d[2] * hit.t], n: hit.n } : null
  }
  // the loop (OBJ), measured out along its length
  const N = 240
  const pts: { p: V3; n: V3 }[] = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    // (how far into the front's hang: none from the sides round the back, where it lies on the neck's base)
    const front = Math.max(0, Math.cos(a)) ** 1.5
    const back = (0.5 - 0.5 * Math.cos(a)) ** 2
    const hit = land([Math.sin(a) * (1.72 + 0.55 * front), 33.0 - 3.8 * front, -0.3 + Math.cos(a) * (1.65 + 2.4 * front)], a, front, back)
    if (hit) pts.push(hit)
  }
  const jade: Part[] = []
  const gold: Part[] = []
  let run = 0
  let k = 0
  for (let i = 0; i < N; i++) {
    const a = pts[i]!.p
    const b = pts[(i + 1) % N]!.p
    run += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / S
    if (run < (k % 2 ? 0.5 : 0.6)) continue
    run = 0
    const big = k % 2 === 0
    const r = big ? 0.36 : 0.19
    const n = pts[i]!.n
    const c: V3 = [a[0] + n[0] * r * 0.85 * S, a[1] + n[1] * r * 0.85 * S, a[2] + n[2] * r * 0.85 * S]
    ;(big ? jade : gold).push(ellipsoid('bead', c, [r * S, r * S, r * S], 0))
    k++
  }
  const bounds = (parts: Part[]) => {
    const lo: V3 = [Infinity, Infinity, Infinity]
    const hi: V3 = [-Infinity, -Infinity, -Infinity]
    for (const p of parts)
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i]!, p.bc[i]! - p.br - 0.01)
        hi[i] = Math.max(hi[i]!, p.bc[i]! + p.br + 0.01)
      }
    return [lo, hi] as const
  }
  const out: { geo: THREE.BufferGeometry; color: V3[] }[] = []
  for (const [parts, c] of [
    [jade, JADE],
    [gold, GOLD],
  ] as const) {
    const [lo, hi] = bounds(parts)
    const geo = simplifyMesh(surfaceNets(unionK(parts), lo, hi, 0.0022), { ...SIMPLIFY, error: 0.0025 })
    out.push({ geo, color: coloured(geo, c) })
  }
  return out
}

/** drop earrings hanging from under the hair behind the jaw: a gold stud and ring, a jade drop, a gold bead below */
function earrings() {
  const gold: Part[] = []
  const jade: Part[] = []
  for (const s of [1, -1]) {
    const x = s * 3.45
    const z = -0.55
    gold.push(E('stud', [x, 37.25, z], [0.26, 0.26, 0.26], 0))
    gold.push(tube('link', [K(x, 37.1, z), K(x, 36.55, z)], [0.08 * S, 0.08 * S], 0))
    // the ring, a loop in the plane across her
    const ring: V3[] = []
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2
      ring.push(K(x + Math.sin(a) * 0.36, 36.2 + Math.cos(a) * 0.36, z))
    }
    gold.push(tube('ring', ring, ring.map(() => 0.085 * S), 0))
    jade.push(E('drop', [x, 35.25, z], [0.34, 0.55, 0.3], 0), E('dropTop', [x, 35.75, z], [0.2, 0.2, 0.18], 0.25))
    gold.push(E('bead', [x, 34.62, z], [0.16, 0.16, 0.16], 0))
    gold.push(tube('cap', [K(x, 35.85, z), K(x, 35.95, z)], [0.14 * S, 0.1 * S], 0))
  }
  const out: { geo: THREE.BufferGeometry; color: V3[] }[] = []
  for (const [parts, c] of [
    [gold, GOLD],
    [jade, JADE_DARK],
  ] as const) {
    const geo = meshed(unionK(parts), [-4.2, 34.1, -1.3], [4.2, 37.8, 0.2], 0.0014, 0.0016)
    out.push({ geo, color: coloured(geo, c) })
  }
  return out
}

// ── her ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** her skin: warm, a mid-light tan (L* 73, chroma ~26), a rosy blush */
const SKIN = '#dcaa84'

function garments() {
  return (_body: Field): ReturnType<Char['garments']> => {
    const hf = huipilField()
    const huipil = meshed(hf, [-9.3, 20.4, -3.4], [9.3, 34.4, 4.4], 0.004)
    const skirt = meshed(skirtField(), [-7.2, 6.5, -6.8], [7.2, 25.4, 7.4], 0.005)
    const holan = meshed(holanField(), [-8.2, 1.7, -7.8], [8.2, 8.8, 8.6], 0.004, 0.006)
    const cloth = (key: string, geo: THREE.BufferGeometry) => ({ key, geo, color: tpose(geo), covers: true })
    return [
      cloth('clothHuipil', huipil),
      cloth('clothSkirt', skirt),
      cloth('clothHolan', holan),
      ...earrings().map((g) => ({ key: 'fridaEarrings', ...g, covers: false })),
    ]
  }
}

/** her own pieces' bones: the huipil a blouse, the skirt and holán on the pelvis alone, the earrings and the flowers'
 * hearts rigid on the head (the necklace is laid on after the rig: see necklace) */
const RULES: BoneRules = {
  clothHuipil: 'top',
  clothSkirt: ['pelvis'],
  clothHolan: ['pelvis'],
  fridaEarrings: ['head'],
  fridaDeco: ['head'],
}

export function buildFrida(variant: FridaVariant): Figure<FridaVariant> {
  const hair = fridaHair(DRESS[variant])
  const char: Char = {
    skin: SKIN,
    blush: '#e3806a',
    // (joined full and dark in the middle: the user, on a thin bridge, "more pronounced in the middle")
    brow: { width: 0.2, arch: 0.36, join: 0.85 },
    face: FACE,
    hair: () => hair.hair,
    garments: (f) => [...garments()(f), { key: 'fridaDeco', geo: hair.deco.geo, color: hair.deco.color, covers: false }],
    // her legs inside the skirt, above where a stride shows them under the holán
    hides: (ox, oy, oz) => oy > 7.5 && oy < 24 && ringDist(ox, oz, ...skirtR(oy, Math.atan2(ox, oz - SKIRT.cz))) < -0.5,
  }
  const fig = buildOnF3(variant, char, RULES, {
    over: ['bare', 'clothHuipil'],
    build: (cast) => necklace(cast).map((g) => ({ key: 'clothNecklace', ...g, bone: 'chest' })),
  })
  // the crepe-paper petals of the flowers in her hair ride the head
  fig.fringes.push({ key: 'petals', bone: 'head', look: FLOWER_LOOK, flaps: hair.petals })
  return fig
}
