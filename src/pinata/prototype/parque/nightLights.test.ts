import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { ParkData, ParkPath, ParkWater } from './data/types.ts'
import { inside, segDist } from './geo.ts'
import { CLUSTER, MIN_GAP, type PlaceInput, placeLights } from './night/lights.ts'

const base = (o: Partial<PlaceInput>): PlaceInput => ({ paths: [], water: [], trees: [], ground: () => 0, blocked: () => false, forecourts: [], ...o })
const path = (line: [number, number][], width = 4, kind = 'footway'): ParkPath => ({ line, width, kind, surface: null })
const pond = (x0: number, z0: number, s: number, name: string | null = null): ParkWater => ({ ring: [[x0, z0], [x0 + s, z0], [x0 + s, z0 + s], [x0, z0 + s]], holes: [], name })
const of = (ls: ReturnType<typeof placeLights>, kind: string) => ls.filter((l) => l.kind === kind)

test('a lamp every 24 m along a path, alternating sides, 0.8 m off its edge', () => {
  const ls = of(placeLights(base({ paths: [path([[0, 0], [100, 0]])] })), 'path')
  assert.deepEqual(ls.map((l) => Math.round(l.x)), [12, 36, 60, 84])
  assert.deepEqual(ls.map((l) => Math.sign(l.z)), [1, -1, 1, -1])
  for (const l of ls) assert.ok(Math.abs(Math.abs(l.z) - 2.8) < 1e-9)
})

test('no lamp in water, on blocked ground, or by a trunk', () => {
  const ls = of(
    placeLights(base({ paths: [path([[0, 0], [100, 0]])], water: [pond(30, -10, 12)], blocked: (x) => x > 70, trees: [12, 3.5, 0, 6] })),
    'path',
  )
  assert.deepEqual(ls.map((l) => Math.round(l.x)), [60])
})

test(`lamps keep ${MIN_GAP} m apart where paths run side by side`, () => {
  const ls = of(placeLights(base({ paths: [path([[0, 0], [100, 0]]), path([[0, 6], [100, 6]])] })), 'path')
  for (const a of ls) for (const b of ls) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= MIN_GAP)
})

test('a lamp never stands on any path', () => {
  const paths = [path([[0, 0], [100, 0]]), path([[36, -50], [36, 50]])]
  const ls = of(placeLights(base({ paths })), 'path')
  for (const l of ls) for (const p of paths) for (let k = 1; k < p.line.length; k++) assert.ok(segDist([l.x, l.z], p.line[k - 1]!, p.line[k]!) - p.width / 2 >= 0.3, `lamp at ${l.x}, ${l.z}`)
})

test('steps get a lamp at the top and the bottom only', () => {
  const ls = of(placeLights(base({ paths: [path([[0, 0], [0, 30]], 3, 'steps')] })), 'path')
  assert.equal(ls.length, 2)
  assert.deepEqual(ls.map((l) => Math.round(l.z)).sort((a, b) => a - b), [0, 30])
})

test('edge markers ring the canal, outside the water, 6 m apart', () => {
  const canal = pond(0, 0, 60, 'Canal Santa Lucía')
  const ls = of(placeLights(base({ water: [canal] })), 'edge')
  assert.equal(ls.length, 40)
  for (const l of ls) assert.ok(!inside([l.x, l.z], canal.ring))
})

test('lake markers only where a path runs by', () => {
  const ls = of(placeLights(base({ water: [pond(0, 0, 60, 'Lago Aceración')], paths: [path([[0, -3], [60, -3]], 2)] })), 'edge')
  assert.equal(ls.length, 10)
  for (const l of ls) assert.ok(l.z < 0)
})

test('string trees: only by the canal arrival, nearest first, at most 40', () => {
  const trees: number[] = []
  for (let k = 0; k < 50; k++) trees.push(-350 + k * 2, 674, 1, 6)
  trees.push(0, 0, 1, 6)
  const ls = of(placeLights(base({ trees, paths: [path([[-400, 670], [-220, 670]])] })), 'string')
  assert.equal(ls.length, CLUSTER.max)
  for (const l of ls) assert.ok(l.tree! < 50)
  const d = ls.map((l) => Math.hypot(l.x - CLUSTER.x, l.z - CLUSTER.z))
  assert.deepEqual(d, [...d].sort((a, b) => a - b))
})

test('uplights: the 3 nearest trees round each forecourt', () => {
  const trees = [12, 0, 1, 6, 14, 0, 1, 6, 16, 0, 1, 6, 18, 0, 1, 6, 100, 0, 1, 6]
  const ls = of(placeLights(base({ trees, forecourts: [{ x: 0, z: 0, radius: 10 }] })), 'up')
  assert.deepEqual(ls.map((l) => l.tree), [0, 1, 2])
})

test('the same park gives the same lights', () => {
  const i = base({ paths: [path([[0, 0], [300, 40]]), path([[10, -40], [80, 90]])], water: [pond(100, 10, 30, 'Canal Santa Lucía')] })
  assert.deepEqual(placeLights(i), placeLights(i))
})

test('the real park: about the real lamp count, a small string cluster, none in water', () => {
  const park = JSON.parse(readFileSync(new URL('./data/park.json', import.meta.url), 'utf8')) as ParkData
  const wet = (x: number, z: number) => park.water.some((w) => inside([x, z], w.ring))
  const ls = placeLights({ paths: park.paths, water: park.water, trees: park.trees, ground: () => 0, blocked: (x, z) => !inside([x, z], park.walk), forecourts: [] })
  const lamps = of(ls, 'path')
  // (inside the walkable ring only: ~800 at 24 m; the real park's ~1,500 also light roads and lots outside it)
  assert.ok(lamps.length >= 700 && lamps.length <= 1700, `${lamps.length} path lamps`)
  assert.ok(of(ls, 'edge').length >= 100, `${of(ls, 'edge').length} edge markers`)
  const strings = of(ls, 'string').length
  assert.ok(strings >= 10 && strings <= 40, `${strings} string trees`)
  for (const l of lamps) assert.ok(!wet(l.x, l.z))
})
