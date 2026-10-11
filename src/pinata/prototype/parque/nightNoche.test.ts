import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CASCADE, LAMP_H, LAMP_R, MAP_MAX, type ParkLight, handedWhite, nocheGate, nocheOn, paintLights, pointDistance, pointIntensity, pool, sampleLights } from './night/noche.ts'

const lamp = (x: number, z: number): ParkLight => ({ kind: 'path', x, z, y: 0, h: LAMP_H, radius: LAMP_R, color: 0xffffff, on: 0.25 })
const grid = { x0: 0, z0: 0, cell: 2, w: 40, h: 40 }

test('pool: 1 under the lamp, 0 at its edge, falling in between', () => {
  assert.ok(Math.abs(pool(0, LAMP_H, LAMP_R) - 1) < 1e-9)
  assert.equal(pool(LAMP_R, LAMP_H, LAMP_R), 0)
  let last = 1
  for (let d = 0.5; d < LAMP_R; d += 0.5) {
    const v = pool(d, LAMP_H, LAMP_R)
    assert.ok(v < last && v >= 0, `pool(${d}) = ${v}`)
    last = v
  }
})

test("pointIntensity: three's point light on level ground matches k × pool", () => {
  const k = 0.9
  const I = pointIntensity(k, LAMP_H, LAMP_R)
  const R = pointDistance(LAMP_H, LAMP_R)
  for (const d of [0, 1, 3, 6, 8.5]) {
    const r3 = Math.hypot(d, LAMP_H)
    const win = Math.min(1, Math.max(0, 1 - (r3 / R) ** 4)) ** 2
    // three: irradiance = dotNL × colour × intensity × window / r², Lambert = albedo / π
    const real = ((1 / Math.PI) * I * (LAMP_H / r3) * win) / (r3 * r3)
    assert.ok(Math.abs(real - k * pool(d, LAMP_H, LAMP_R)) < 1e-9, `d=${d}: ${real} vs ${k * pool(d, LAMP_H, LAMP_R)}`)
  }
})

test('nocheOn: on first at the Santa Lucía arrival, last 2 km out; off by day', () => {
  assert.equal(nocheOn(CASCADE.x, CASCADE.z), 0.25)
  assert.ok(Math.abs(nocheOn(CASCADE.x + 5000, CASCADE.z) - 0.45) < 1e-9)
  assert.equal(nocheGate(0, 0.25), 0)
  assert.equal(nocheGate(1, 0.45), 1)
})

test('paintLights: a lamp at a texel centre reads its full pool there, in R only', () => {
  const bytes = paintLights([lamp(21, 21)], grid)
  assert.ok(Math.abs(sampleLights(bytes, grid, 21, 21, 0) - 1) <= MAP_MAX / 255)
  for (const ch of [1, 2, 3]) assert.equal(sampleLights(bytes, grid, 21, 21, ch), 0)
})

test('paintLights: the outermost texels stay dark (nothing smears past the map)', () => {
  const bytes = paintLights([lamp(1, 1), lamp(79, 79)], grid)
  for (let i = 0; i < grid.w; i++)
    for (const j of [0, grid.h - 1]) {
      assert.equal(bytes[(j * grid.w + i) * 4], 0)
      assert.equal(bytes[(i * grid.w + j) * 4], 0)
    }
})

// the hand-over is exact up to the map's byte quantisation (handedWhite isn't clamped: see its comment)
test('handedWhite: painted + real stays the painted alone', () => {
  const lamps = [lamp(21, 21), lamp(31, 21)]
  const bytes = paintLights(lamps, grid)
  for (const [x, z] of [[21, 21], [22, 21.5], [24, 21], [27, 23], [26, 21]] as const) {
    const painted = sampleLights(bytes, grid, x, z, 0)
    const real = pool(Math.hypot(x - 21, z - 21), LAMP_H, LAMP_R)
    const after = handedWhite(painted, x, z, [{ x: 21, z: 21, radius: LAMP_R, weight: 1 }])
    assert.ok(Math.abs(after + real - painted) <= 1e-9, `(${x}, ${z}): ${after} + ${real} vs ${painted}`)
  }
})

test('handedWhite: with no weights (a phone, or nothing pooled) it is the painted value', () => {
  assert.equal(handedWhite(0.7, 3, 4, []), 0.7)
  assert.equal(handedWhite(0.7, 3, 4, [{ x: 3, z: 4, radius: LAMP_R, weight: 0 }]), 0.7)
})
