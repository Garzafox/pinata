import assert from 'node:assert/strict'
import test from 'node:test'
import { type Strip, Wake } from './wake.ts'

const sea = () => 10
const run = (wake: Wake, fps: number, seconds: number, path: (t: number) => [number, number], from = 0, water: 'swim' | 'dry' = 'swim') => {
  for (let i = 1; i <= Math.round(seconds * fps); i++) {
    const [x, z] = path(from + i / fps)
    wake.step(1 / fps, x, z, water)
  }
}
const straight = (speed: number) => (t: number): [number, number] => [speed * t, 0]
const points = (strips: Strip[]) => strips.flat()
const length = (strips: Strip[]) => Math.max(0, ...points(strips).map((p) => p.x)) - Math.min(...points(strips).map((p) => p.x))
const swum = (speed: number, fps = 60, seconds = 4) => {
  const wake = new Wake()
  wake.step(0, 0, 0, 'swim')
  run(wake, fps, seconds, straight(speed))
  return wake
}

const crosses = (a: Strip, b: Strip) => {
  const side = (p: { x: number; z: number }, q: { x: number; z: number }, r: { x: number; z: number }) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x))
  for (let i = 1; i < a.length; i++)
    for (let j = 1; j < b.length; j++)
      if (side(a[i - 1]!, a[i]!, b[j - 1]!) * side(a[i - 1]!, a[i]!, b[j]!) < 0 && side(b[j - 1]!, b[j]!, a[i - 1]!) * side(b[j - 1]!, b[j]!, a[i]!) < 0) return true
  return false
}
const anyCross = (left: Strip[], right: Strip[]) => left.some((a) => right.some((b) => crosses(a, b)))

test('straight: two lines open in a V behind the swimmer', () => {
  const wake = swum(2.2)
  const { left, right } = wake.strips(sea)
  assert.equal(left.length, 1)
  assert.equal(right.length, 1)
  const head = 2.2 * 4
  for (const [strip, sign] of [[left[0]!, -1], [right[0]!, 1]] as const) {
    assert.ok(strip.length > 8)
    assert.ok(strip.every((p) => p.x <= head + 0.5 && Math.sign(p.z) === sign))
    const near = strip.reduce((a, b) => (b.x > a.x ? b : a))
    const far = strip.reduce((a, b) => (b.x < a.x ? b : a))
    assert.ok(Math.abs(near.z) < 0.45, `starts at the body, ${near.z}`)
    assert.ok(Math.abs(far.z) > 1, `opens, ${far.z}`)
    assert.ok(far.alpha < 0.1 && near.alpha > 0.5, 'fades to the tail')
  }
})

test('the lines are longer at a higher speed', () => {
  assert.ok(length(swum(3.5).strips(sea).left) > length(swum(2.2).strips(sea).left) * 1.3)
})

test('the same at 20 and at 144 frames a second', () => {
  const a = swum(2.2, 20).strips(sea).left[0]!
  const b = swum(2.2, 144).strips(sea).left[0]!
  assert.ok(Math.abs(a.length - b.length) <= 1, `${a.length} ${b.length}`)
  for (const p of a) assert.ok(Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.z - q.z))) < 0.2)
})

test('turn: the lines bend with the path and do not cross', () => {
  for (const radius of [0.4, 1, 2.5]) {
    const wake = new Wake()
    const speed = 2.2
    const bend = (t: number): [number, number] => {
      const s = speed * t
      if (s < 4) return [s, 0]
      const a = Math.min((s - 4) / radius, Math.PI)
      const after = s - 4 - Math.PI * radius
      return after > 0 ? [4 - after, 2 * radius] : [4 + radius * Math.sin(a), radius * (1 - Math.cos(a))]
    }
    wake.step(0, 0, 0, 'swim')
    for (let i = 1; i <= 60 * 5; i++) {
      wake.step(1 / 60, ...bend(i / 60), 'swim')
      if (i % 6) continue
      const { left, right } = wake.strips(sea)
      assert.ok(!anyCross(left, right), `radius ${radius} at ${i / 60} s`)
    }
    assert.ok(points(wake.strips(sea).left).some((p) => Math.abs(p.z) > 0.3))
  }
})

test('stop: the lines fade and leave a soft ripple', () => {
  const wake = swum(2.2)
  assert.equal(wake.strips(sea).ripple, null)
  const stay = () => [2.2 * 4, 0] as [number, number]
  const alpha = () => Math.max(0, ...points(wake.strips(sea).left).map((p) => p.alpha))
  const before = alpha()
  run(wake, 60, 1, stay)
  assert.ok(alpha() < before)
  run(wake, 60, 3, stay)
  const { left, right, ripple } = wake.strips(sea)
  assert.equal(points(left).length + points(right).length, 0)
  assert.ok(ripple && ripple.every((p) => p.alpha < 0.5 && Math.hypot(p.x - 2.2 * 4, p.z) < 1.2))
})

test('a paused game holds the wake still', () => {
  const wake = swum(2.2)
  const before = JSON.stringify(wake.strips(sea))
  for (let i = 0; i < 200; i++) wake.step(0, 2.2 * 4, 0, 'swim')
  assert.equal(JSON.stringify(wake.strips(sea)), before)
})

test('the lines end at the shore', () => {
  const wake = swum(2.2)
  const into = (x: number, z: number) => Math.min(x - 6, 1 - z)
  const { left, right } = wake.strips(into)
  const all = [...points(left), ...points(right)]
  assert.ok(all.length > 0)
  assert.ok(all.every((p) => into(p.x, p.z) > 0.05))
})

test('out of the water: the wake goes away within a second', () => {
  const wake = swum(2.2)
  run(wake, 60, 1, straight(2.2), 4, 'dry')
  const { left, right, ripple } = wake.strips(sea)
  assert.equal(points(left).length + points(right).length, 0)
  assert.equal(ripple, null)
})

test('a move to another place starts a new wake', () => {
  const wake = swum(2.2)
  wake.step(1 / 60, 40, 30, 'swim')
  const { left, right } = wake.strips(sea)
  assert.equal(points(left).length + points(right).length, 0)
  run(wake, 60, 1, (t) => [40 + 2.2 * t, 30])
  assert.ok(points(wake.strips(sea).left).every((p) => p.x >= 39.5 && p.z > 25))
})

test('turn back and turn at a right angle: the two lines do not cross', () => {
  const corners: Record<string, (s: number) => [number, number]> = {
    back: (s) => [s < 4 ? s : 8 - s, 0],
    'right angle': (s) => (s < 4 ? [s, 0] : [4, s - 4]),
  }
  for (const [name, at] of Object.entries(corners)) {
    const wake = new Wake()
    wake.step(0, 0, 0, 'swim')
    for (let i = 1; i <= 60 * 4; i++) {
      wake.step(1 / 60, ...at((2.2 * i) / 60), 'swim')
      const { left, right } = wake.strips(sea)
      assert.ok(!anyCross(left, right), `${name} at ${i / 60} s`)
    }
  }
})
