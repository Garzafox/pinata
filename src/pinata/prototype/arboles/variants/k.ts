// PROTOTYPE — variant K, "Mezcla con flecos": to settle C's leaf style against A's, C's trees made in A's paper. The
// encino and the anacahuita are C's (its limbs, forks and twigs, its clumps: as many, where they are and as big), each
// of C's pompoms turned into a blob of A's clump, so every clump is A's lumpy crepe-fringe skirt round a dark core,
// glued top-down in hanging rows; the anacahuita keeps A's white paper trumpets among the fringe. The sabino (the
// user's favourite of A's) and the palo verde (a draw) are A's as they are. Compare with L: the same four trees with
// C's encino and anacahuita left in pompoms.
import * as THREE from 'three'
import { gradient, type V3 } from '../../paper/sdf'
import type { TreeBuilt, TreeKind, TreeVariant } from '../types'
import a from './a'
import { FringeBuilder, type Mesh, rng, trumpet, tris } from './a/kit'
import c from './c'
import { fringeOn, splitC } from './k/fromC'

/** C's wood (tagged trunk by C), A's fringe (canopy) and, if any, A's trumpets (flowers) */
const built = (wood: TreeBuilt['meshes'][number], canopy: Mesh, flowers?: Mesh): TreeBuilt => {
  const out: TreeBuilt['meshes'] = [wood, { ...canopy, part: 'canopy' }]
  if (flowers) out.push({ ...flowers, part: 'flowers' })
  return { meshes: out, triangles: out.reduce((n, m) => n + tris(m.geometry), 0) }
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): TreeBuilt {
  const { wood, pompoms } = splitC(c.build('encino'), 0.55)
  const rand = rng(23)
  // A's encino fringe: short dense dark-green ruffles
  const k = fringeOn(pompoms, { shrink: 0.74, squat: 0.8, lift: 0.1 }, 0.2, '#1a351b', {
    rowGap: 0.3,
    wid: 0.15,
    spacing: 1.08,
    len: [0.32, 0.46],
    lift: [0.25, 0.55],
    droop: 0.35,
    skip: 0,
    rolls: ['#2f6a30', '#3c7a36', '#275a2a', '#4a8a3c'],
    root: 0.45,
    tipB: 1.15,
    shadeY: [3.0, 6],
    segs: 1,
  }, rand, 0.3)
  return built(wood, k.mesh)
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const { wood, pompoms } = splitC(c.build('anacahuita'), 0.4)
  const rand = rng(37)
  const roots: V3[] = []
  // A's anacahuita fringe: soft grey-green, twisted
  const k = fringeOn(pompoms, { shrink: 0.78, squat: 0.85, lift: 0.08 }, 0.18, '#43523e', {
    rowGap: 0.24,
    wid: 0.17,
    spacing: 1.04,
    len: [0.34, 0.5],
    lift: [0.25, 0.7],
    droop: 0.5,
    twist: 1.4,
    skip: 0,
    rolls: ['#98ab8d', '#869a7d', '#a8b99b', '#7a8f71'],
    root: 0.5,
    tipB: 1.12,
    shadeY: [1.4, 4],
    hugY: 0.3,
  }, rand, 0.5, roots)
  // A's white trumpets with yellow throats, in little clusters over the clumps' tops, out through the fringe
  const white = new THREE.Color('#fbf8ef')
  const throat = new THREE.Color('#f4c63a')
  const up = roots.filter((p) => gradient(k.f, ...p, 0.02)[1] > 0.1)
  const blooms = new FringeBuilder()
  for (let i = 0; i < 20; i++) {
    const p0 = up[Math.floor(rand() * up.length)]!
    const out = new THREE.Vector3(...gradient(k.f, ...p0, 0.02))
    const n = 3 + Math.floor(rand() * 3)
    for (let j = 0; j < n; j++) {
      const jit = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.28)
      const p = new THREE.Vector3(...p0).add(jit).addScaledVector(out, 0.1 + rand() * 0.05)
      const dir = out.clone().multiplyScalar(0.9).add(new THREE.Vector3(0, 0.35, 0)).add(jit.clone().multiplyScalar(2))
      trumpet(blooms, p, dir, 0.15 + rand() * 0.04, rand() * 6.28, throat, white)
    }
  }
  return built(wood, k.mesh, blooms.build())
}

const BUILD: Record<TreeKind, () => TreeBuilt> = {
  sabino: () => a.build('sabino'),
  encino,
  anacahuita,
  paloVerde: () => a.build('paloVerde'),
}

export default {
  name: 'Mezcla con flecos',
  blurb: "A's crepe flecos on C's branching: C's encino and anacahuita (its limbs and clumps) in fringe; A's sabino and palo verde",
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
