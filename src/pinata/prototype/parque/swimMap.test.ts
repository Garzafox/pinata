import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { ParkData } from './data/types.ts'
import { AREA_RANGE, bilinear, gridOver, polygonInside, polygonSdf } from './fields.ts'
import { LAND_CLEAR, OPEN_WATER, swimCells } from './swimMap.ts'
import type { Ring } from './geo.ts'

const square = (x: number, z: number, side: number): Ring => [[x, z], [x + side, z], [x + side, z + side], [x, z + side]]
const park: ParkData = JSON.parse(readFileSync(new URL('./data/park.json', import.meta.url), 'utf8'))

function build(rect: { x0: number; z0: number; x1: number; z1: number }, water: ParkData['water'], walk: Ring) {
  const g = gridOver(rect, 2)
  const wg = gridOver(rect, 1)
  const sdf = polygonSdf(g, water.flatMap((w) => [w.ring, ...w.holes]), AREA_RANGE)
  const ring = polygonInside(wg, [walk])
  const land = (i: number, j: number) => ring[j * wg.w + i] === 1 && bilinear(g, sdf, 1, 0, wg.x0 + i + 0.5, wg.z0 + j + 0.5) >= LAND_CLEAR
  const swim = swimCells(wg, g, water, (k) => ring[k] === 1, land)
  const cell = (x: number, z: number) => [Math.floor(x - wg.x0), Math.floor(z - wg.z0)] as const
  return {
    wg,
    land,
    swim,
    swims: (x: number, z: number) => swim[cell(x, z)[1] * wg.w + cell(x, z)[0]] === 1,
    walks: (x: number, z: number) => land(...cell(x, z)),
  }
}

const rect = { x0: 0, z0: 0, x1: 120, z1: 60 }
const water = (ring: Ring) => ({ ring, holes: [], name: null })

test('a lake is open from the shore to the middle, with no gap between the land and the water', () => {
  const m = build(rect, [water(square(10, 10, 40))], square(1, 1, 58))
  assert.ok(m.swims(30, 30))
  assert.ok(!m.walks(30, 30))
  for (let x = 2; x < 30; x += 0.5) assert.ok(m.walks(x, 30) || m.swims(x, 30), `a gap at x = ${x}`)
})

test('a pool smaller than OPEN_WATER stays closed', () => {
  const side = Math.sqrt(OPEN_WATER) - 4
  const m = build(rect, [water(square(10, 10, side))], square(1, 1, 58))
  assert.ok(!m.swims(10 + side / 2, 10 + side / 2))
})

test('water with no way in from the land stays closed, so it cannot trap the gardener', () => {
  const m = build(rect, [water(square(60, 5, 50))], square(1, 1, 50))
  assert.ok(!m.swims(85, 30))
})

test('in the park, the lake and the canal are open and every swim cell reaches the land', () => {
  const m = build(park.map, park.water, park.walk)
  const count = (name: string) => {
    let n = 0
    for (const w of park.water.filter((q) => q.name === name)) {
      const inside = polygonInside(m.wg, [w.ring])
      for (let k = 0; k < inside.length; k++) if (inside[k] && m.swim[k]) n++
    }
    return n
  }
  assert.ok(count('Lago Aceración') > 15000)
  assert.ok(count('Canal Santa Lucía') > 1000)
  assert.ok(!m.swims(143, -84), 'a small pool is open')
  const seen = new Uint8Array(m.swim.length)
  const queue: number[] = []
  for (let k = 0; k < m.swim.length; k++) if (m.land(k % m.wg.w, Math.floor(k / m.wg.w))) seen[k] = 1, queue.push(k)
  for (const k of queue)
    for (const n of [k - 1, k + 1, k - m.wg.w, k + m.wg.w]) if (m.swim[n] && !seen[n]) seen[n] = 1, queue.push(n)
  assert.equal(m.swim.reduce((s, v, k) => s + (v && !seen[k] ? 1 : 0), 0), 0)
})
