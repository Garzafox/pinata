// PROTOTYPE — la rata: the cascabel's enemy in the jump clip, a small sour paper rat (pass 5). Baked with the snake
// (buildCascabel's `rat`); the stage shows it in the jump clip only, and the jump's ratPose (./cascabel.ts) moves it.
//   body  — ONE implicit surface (../paper/sdf.ts): a pear of a body (the rump fuller than the chest), a round head
//           with a tapering snout and a pink nose, two round flat ears turned forward, stubby legs with flat pink feet
//           and a long pink tail curling off to its left. About the fox's head in size.
//   paper — the tile mosaic on a region grid: grey-violet fur, one sour-green band round the middle (a piñata's
//           stripe), a paler belly, dusty pink inside the ears; the nose, feet and tail bare (plain colour).
//   eyes  — small, pale sour green, heavy lids slanted into a frown (the stage's RAT_EYE): the sour look.
//           Rat space: +x forward (the snout), +y up (the feet on y = 0), +z its left.
import type { EyeSpec } from '../paper/Eye'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, surfaceNets, tube } from '../paper/sdf'
import { simplifyMesh } from '../paper/simplify'
import type { Paper, Tiles } from '../paper/tileMaterial'
import type * as THREE from 'three'

export const RAT_REGIONS = ['fur', 'band', 'belly', 'ear', 'pink'] as const
type RatRegion = (typeof RAT_REGIONS)[number]
const RRI = (r: RatRegion) => RAT_REGIONS.indexOf(r)
/** the bare regions (plain colour, no tiles): the nose, the feet, the tail */
export const RAT_BARE = [RRI('pink')]

/** the rat's size: the parts below are drawn at 1, the rat built this much bigger (its body about the fox's head) */
const S = 1.3
const sc = (p: V3): V3 => [p[0] * S, p[1] * S, p[2] * S]
/** where the rat turns and tumbles about (its middle), in rat space; its pivot's height lying on its side */
export const RAT_PIVOT: V3 = sc([0, 0.2, 0])
export const RAT_SIDE = 0.185 * S
/** its face (the bite lands here), the top of its head, and how far its body reaches round the pivot (the checks) */
export const RAT_FACE: V3 = sc([0.3, 0.25, 0])
export const RAT_TOP: V3 = sc([0.25, 0.37, 0])
export const RAT_BLOBS: { c: V3; r: number }[] = [
  { c: sc([-0.08, 0.19, 0]), r: 0.18 * S },
  { c: sc([0.1, 0.19, 0]), r: 0.14 * S },
  { c: sc([0.27, 0.25, 0]), r: 0.12 * S },
]

export interface Rata {
  body: THREE.BufferGeometry
  tiles: Tiles
  paper: Paper
  eyes: EyeSpec[]
}

const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

function ratParts(): { parts: Part[]; region: Map<string, RatRegion> } {
  const parts: Part[] = []
  const region = new Map<string, RatRegion>()
  const put = (p: Part, r: RatRegion) => {
    parts.push(p)
    region.set(p.name, r)
  }
  put(ellipsoid('rump', [-0.08, 0.19, 0], [0.19, 0.17, 0.17], 0), 'fur')
  put(ellipsoid('chest', [0.1, 0.19, 0], [0.15, 0.145, 0.135], 0.08), 'fur')
  put(ellipsoid('head', [0.25, 0.26, 0], [0.12, 0.11, 0.105], 0.07), 'fur')
  put(tube('snout', [[0.3, 0.245, 0], [0.42, 0.215, 0]], [0.075, 0.032], 0.05), 'fur')
  put(ellipsoid('nose', [0.447, 0.214, 0], [0.026, 0.024, 0.028], 0.012), 'pink')
  for (const side of [1, -1]) {
    // the ears: round flat discs, facing forward and a little out
    const f = norm([1, 0, -0.35 * side])
    put(ellipsoid(`ear${side}`, [0.19, 0.37, 0.095 * side], [0.02, 0.072, 0.064], 0.025, [f, [0, 1, 0], norm([0.35 * side, 0, 1])]), 'ear')
    // stubby legs, flat pink feet
    put(tube(`armL${side}`, [[0.13, 0.13, 0.075 * side], [0.15, 0.035, 0.085 * side]], [0.045, 0.032], 0.04), 'fur')
    put(ellipsoid(`haunch${side}`, [-0.1, 0.14, 0.1 * side], [0.11, 0.09, 0.07], 0.05), 'fur')
    put(tube(`legH${side}`, [[-0.07, 0.08, 0.11 * side], [-0.02, 0.035, 0.11 * side]], [0.045, 0.032], 0.04), 'fur')
    put(ellipsoid(`footF${side}`, [0.17, 0.022, 0.088 * side], [0.052, 0.022, 0.036], 0.02), 'pink')
    put(ellipsoid(`footH${side}`, [0.02, 0.022, 0.112 * side], [0.064, 0.022, 0.04], 0.02), 'pink')
  }
  put(
    tube(
      'tail',
      [
        [-0.24, 0.14, 0],
        [-0.38, 0.07, 0.03],
        [-0.52, 0.05, 0.1],
        [-0.62, 0.1, 0.17],
        [-0.66, 0.19, 0.15],
      ],
      [0.042, 0.03, 0.022, 0.016, 0.011],
      0.04,
    ),
    'pink',
  )
  return { parts, region }
}

/** The rat: meshed, painted and thinned (~3k triangles), with its eye specs. */
export function buildRata(tileW: number, tileH: number, vox: number): Rata {
  const { parts, region } = ratParts()
  const raw = fieldOf(parts)
  // (drawn at 1, built S times bigger; the feet cut flat on the ground)
  const field = (x: number, y: number, z: number) => Math.max(S * raw(x / S, y / S, z / S), -y)
  const min: V3 = sc([-0.72, -0.02, -0.26])
  const max: V3 = sc([0.5, 0.47, 0.3])
  const fine = surfaceNets(field, min, max, 0.012)
  const body = simplifyMesh(fine, { error: 0.004, weights: { normal: 2 } })

  const regionAt = (q: V3): RatRegion => {
    const p: V3 = [q[0] / S, q[1] / S, q[2] / S]
    let best = Infinity
    let name = 'rump'
    for (const q of parts) {
      const d = q.dist(...p)
      if (d < best) {
        best = d
        name = q.name
      }
    }
    const r = region.get(name) ?? 'fur'
    if (r === 'ear') {
      // the ear's inside faces forward; its back is fur
      return p[0] > 0.19 + 0.35 * Math.abs(p[2] - 0.095 * Math.sign(p[2])) - 0.004 ? 'ear' : 'fur'
    }
    if (r !== 'fur' || name.startsWith('ear')) return r
    if (name === 'rump' || name === 'chest' || name.startsWith('haunch')) {
      if (p[0] > -0.03 && p[0] < 0.07) return 'band'
      if (p[1] < 0.1 && Math.abs(p[2]) < 0.1) return 'belly'
    }
    return 'fur'
  }
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / vox) + 1) as V3
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) data[i + dims[0] * (j + dims[1] * k)] = RRI(regionAt([min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox]))

  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(raw, [0.27, 0.28, 0], norm([0.62, 0.3, 0.72 * side]))
    return { p: sc([p[0] - n[0] * 0.008, p[1] - n[1] * 0.008, p[2] - n[2] * 0.008]), n: norm([n[0] + 0.25, n[1], n[2]]), up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const paper: Paper = {
    // grey-violet fur, the sour green band, a paler belly, dusty pink ears, the bare pink
    colors: [
      [140, 128, 168],
      [176, 206, 64],
      [200, 192, 214],
      [222, 150, 170],
      [236, 168, 176],
    ],
    tileW,
    tileH,
    vox,
  }
  return { body, tiles: { data, min, dims }, paper, eyes }
}
