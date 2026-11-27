// Walk tests for a building on the edificios stage, headless (docs/pinata-buildings.md §3.7): the real Walker (Rapier's
// KinematicCharacterController) among the blueprint's walk colliders (walk/colliders.ts, with the stage's fenced ground
// slab), driven by goals like a tap, in Node. No dev server or browser.
//
//   node scripts/edificios/walk.mjs <building> [cx cz r0 r1] [runs] [speed] [--free]
//        → random sprints from a ring (r0…r1 m round (cx, cz), in the building's frame) to its far side, through
//          the building, each up to 25 s: counts runs that end stuck inside something (overlapping for more than 3
//          frames), that climb over 0.8 m (walked round, not over), that tunnel under the ground, and the one-frame
//          overlaps the walker resolves itself, by collider
//   defaults: the ring 1.1…1.5 × the building's reach round its origin, 300 runs, speed 8 (the 8× sprints)
//   --free: every start (and goal) on free ground: none inside or on top of something (a floor over 0.5 m, or no room
//          for the body), which a ring round a long building otherwise puts in it or on its roof (a start the walker is
//          put down on a roof from reads as a climb, one inside a block as stuck)
//
// The runs stay on the stage's ground slab (±REACH, fenced). A building's own checks (standing on its plazas, reaching
// its doors, its rides) are best added as a small script beside it that imports this file's `harness`.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const [b, ...rest] = process.argv.slice(2)
if (!b) {
  console.log('usage: walk.mjs <building> [cx cz r0 r1] [runs] [speed]')
  process.exit(1)
}
const free = rest.includes('--free')
const nums = rest.filter((a) => !a.startsWith('--')).map(Number)
const root = resolve(import.meta.dirname, '../..')
const pnpm = join(root, 'node_modules/.pnpm')
// (Rapier comes with @react-three/rapier, from pnpm's store; esbuild isn't a dependency: npx fetches it once)
const rapier = join(pnpm, readdirSync(pnpm).find((d) => d.startsWith('@react-three+rapier@')), 'node_modules/@dimforge/rapier3d-compat')
const E = join(root, 'src/pinata/prototype/edificios')

const entry = /* ts */ `
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { PARTS } from '${E}/${b}/blueprint'
import { REACH, collidersFor } from '${E}/walk/colliders'
import { Walker } from '${E}/walk/walker'
import { distanceTo } from '${E}/kit/geometry'

const [cx = 0, cz = 0, r0 = 0, r1 = 0, runs = 300, speed = 8] = ${JSON.stringify(nums)}
await RAPIER.init({})
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
const w = new Walker()
w.build(world as any, RAPIER as any, collidersFor(PARTS))
console.log('${b}:', w.colliderCount, 'colliders', JSON.stringify(w.counts))
const cam = new THREE.PerspectiveCamera()
const g: any = { pos: new THREE.Vector3(), yaw: 0, goal: null, ride: null }
const names = (w as any).names as Map<number, string>
const core = new RAPIER.Capsule(0.85 - 0.3 - 0.02, 0.3 - 0.02)
const what = () => {
  let s = ''
  world.intersectionsWithShape(w.at, { x: 0, y: 0, z: 0, w: 1 }, core, (c: any) => (names.has(c.handle) && (s += names.get(c.handle) + ' '), true))
  return s.trim()
}
// the ring: given, or round the parts' reach on the ground
let [R0, R1] = [r0, r1]
if (!R0) {
  let m = 0
  for (const p of PARTS) if (p.kind !== 'deck') for (const q of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let r = 250; r > 0; r -= 2) if (distanceTo(p, [cx + q[0] * r, 1, cz + q[1] * r]) === 0) { m = Math.max(m, r); break }
  ;[R0, R1] = [m * 1.1 + 5, m * 1.5 + 10]
}
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const at = (a: number) => {
  for (let k = 0; k < 60; k++, a += 7) {
    const r = R0 + rnd() * (R1 - R0)
    const q = [cx + r * Math.sin(a), cz - r * Math.cos(a)]
    if (Math.abs(q[0]) >= REACH - 8 || Math.abs(q[1]) >= REACH - 8) continue
    if (${free}) {
      const f = w.floorNear(q[0], q[1], 0.3, 1, 3)
      if (f === null || f > 0.5 || !w.fits(q[0], q[1], f)) continue
    }
    return q
  }
  return [cx, cz - R0]
}
let stuck = 0, climbed = 0, tunnelled = 0
const brief: Record<string, number> = {}
for (let i = 0; i < runs; i++) {
  const a = rnd() * Math.PI * 2
  const from = at(a)
  const to = at(a + Math.PI * (0.67 + rnd() * 0.67))
  w.place(from[0], 0.3, from[1])
  world.step()
  g.goal = new THREE.Vector3(to[0], 0, to[1])
  let over = 0, worst = 0, top = -9, low = 9, first = ''
  for (let t = 0; t < 25 && g.goal; t += 1 / 60) {
    w.update(1 / 60, speed, true, cam, g, 1)
    world.step()
    top = Math.max(top, w.feet)
    low = Math.min(low, w.feet)
    if (w.overlapping()) {
      worst = Math.max(worst, ++over)
      first ||= what() + ' @' + w.at.toArray().map((v) => v.toFixed(1)).join(',')
    } else over = 0
  }
  if (worst > 3 || w.overlapping()) {
    stuck++
    if (stuck <= 8) console.log('  stuck', i, first, '(' + worst + ' frames)')
  } else if (first) brief[first.split(' @')[0]!] = (brief[first.split(' @')[0]!] ?? 0) + 1
  if (top > 0.8) { climbed++; if (climbed <= 8) console.log('  climbed', i, 'to', top.toFixed(2)) }
  if (low < -0.3) { tunnelled++; if (tunnelled <= 8) console.log('  tunnelled', i, 'to', low.toFixed(2)) }
}
console.log('ring', R0.toFixed(0), '…', R1.toFixed(0), 'm, speed', speed + '×:', runs, 'runs:', stuck, 'stuck,', climbed, 'climbed,', tunnelled, 'tunnelled; one-frame overlaps it resolved', JSON.stringify(brief), '; controller', w.cost.mean.toFixed(3), 'ms')
`

const dir = mkdtempSync(join(tmpdir(), 'edificios-walk-'))
writeFileSync(join(dir, 'entry.ts'), entry)
execFileSync('npx', ['--yes', 'esbuild', join(dir, 'entry.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${join(dir, 'walk.mjs')}`, '--log-level=error',
  `--alias:@dimforge/rapier3d-compat=${rapier}`, `--alias:three=${join(root, 'node_modules/three')}`, '--define:import.meta.env.DEV=false'], { stdio: 'inherit' })
await import(join(dir, 'walk.mjs'))
