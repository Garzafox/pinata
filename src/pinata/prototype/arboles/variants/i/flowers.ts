// PROTOTYPE — variant I's paper flowers: the anacahuita's white trumpets, each a five-lobed white paper cup pushed in to
// a yellow throat, tucked between the canopy's sheets. Laid into a PaperStack (drawn with both faces).
import * as THREE from 'three'
import type { PaperStack, Rand } from './layers'

const srgb = (h: string) => new THREE.Color().setStyle(h, THREE.SRGBColorSpace)
const THROAT = srgb('#e9a91c')
const THROAT2 = srgb('#f8d95a')
const PETAL = srgb('#fbf8ef')
const PETAL2 = srgb('#efeee6')

/** A trumpet flower at c, opening along n, `size` m across the lobes' tips. */
export function trumpet(out: PaperStack, c: THREE.Vector3, n: THREE.Vector3, size: number, rand: Rand) {
  const lobes = 5
  const per = 3
  const N = lobes * per
  const u = new THREE.Vector3(0, 1, 0).cross(n)
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0)
  u.normalize()
  const v = new THREE.Vector3().crossVectors(n, u).normalize()
  const r = size / 2
  const spin = rand() * Math.PI * 2
  const petal = rand() < 0.5 ? PETAL : PETAL2
  const p = new THREE.Vector3()
  const at = (radius: number, a: number, depth: number) =>
    p
      .copy(c)
      .addScaledVector(u, Math.cos(a) * radius)
      .addScaledVector(v, Math.sin(a) * radius)
      .addScaledVector(n, depth)
  const throat = out.pos.length / 3
  const q = at(0, 0, -r * 0.9)
  out.vert(q.x, q.y, q.z, n.x, n.y, n.z, THROAT)
  const mid = out.pos.length / 3
  for (let i = 0; i < N; i++) {
    const a = spin + (i / N) * Math.PI * 2
    at(r * 0.34, a, -r * 0.35)
    out.vert(p.x, p.y, p.z, n.x, n.y, n.z, THROAT2)
  }
  const rim = out.pos.length / 3
  const prof = [0.62, 1, 0.96]
  for (let i = 0; i < N; i++) {
    const a = spin + (i / N) * Math.PI * 2 + 0.12
    const k = prof[i % per]!
    at(r * k * (0.92 + rand() * 0.16), a, r * 0.12 * k)
    out.vert(p.x, p.y, p.z, n.x, n.y, n.z, petal)
  }
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N
    out.idx.push(throat, mid + i, mid + j)
    out.idx.push(mid + i, rim + i, rim + j, mid + i, rim + j, mid + j)
  }
}
