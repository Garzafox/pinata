import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AREA } from './areas.ts'
import { SEEDS } from './items.ts'
import { type PickupWorld, Pickups, RICH, SHAKE } from './pickups.ts'
import { WILD } from './levels.ts'

// an encino, a sabino, a palo verde and 60 more encinos far off, over a 2 × 2 area square of lawn
const trees = [10, 10, 1, 6, 30, 10, 0, 9, 50, 10, 3, 5]
for (let i = 0; i < 60; i++) trees.push(20 + i * 3, 200, 1, 6)
const world: PickupWorld = { trees, bounds: { x0: 0, z0: 0, x1: 2 * AREA, z1: 2 * AREA }, lawn: (x, z) => z > 100 && z < 150, open: (_x, z) => z > 100 }
const all = (p: Pickups) => p.near(AREA, AREA, 400)

test('fruit lies only under the trees that bear food, the same way every time', () => {
  const a = new Pickups(world)
  const b = new Pickups(world)
  const fruit = all(a).filter((p) => p.tree !== undefined)
  assert.ok(fruit.length > 20)
  assert.ok(fruit.every((p) => p.tree !== 1))
  assert.ok(fruit.every((p) => (p.tree === 2 ? p.item === 'semillas' : p.item === 'bellota')))
  assert.deepEqual(all(a).map((p) => p.id), all(b).map((p) => p.id))
  assert.ok(fruit.every((p) => Math.hypot(p.x - trees[p.tree! * 4]!, p.z - trees[p.tree! * 4 + 1]!) <= 2.4 + 1e-9))
})

test('trébol grows only on the lawn', () => {
  const clover = all(new Pickups(world)).filter((p) => p.item === 'trebol')
  assert.ok(clover.length > 0)
  assert.ok(clover.every((p) => world.lawn(p.x, p.z)))
})

test('one card an area a day, on open ground, different spots on different days', () => {
  const p = new Pickups(world, 3)
  const cards = all(p).filter((q) => q.item === 'carta')
  assert.ok(cards.length >= 1 && cards.length <= 4)
  assert.ok(cards.every((c) => world.open(c.x, c.z)))
  const areas = new Set(cards.map((c) => `${Math.floor(c.x / AREA)},${Math.floor(c.z / AREA)}`))
  assert.equal(areas.size, cards.length)
  p.newDay(4)
  const next = all(p).filter((q) => q.item === 'carta')
  assert.notDeepEqual(next.map((c) => [c.x, c.z]), cards.map((c) => [c.x, c.z]))
})

test('a pickup is taken once, and back at dawn', () => {
  const p = new Pickups(world)
  const first = all(p)[0]!
  assert.equal(p.take(first.id), first.item)
  assert.equal(p.take(first.id), null)
  assert.ok(!all(p).some((q) => q.id === first.id))
  p.newDay(1)
  assert.ok(all(p).some((q) => q.id === first.id))
  assert.equal(p.take('nothing'), null)
})

test('a food tree shakes once a day, a tree bearing nothing never', () => {
  const p = new Pickups(world)
  const drops = p.shake(0)
  assert.ok(drops.length >= 1 && drops.length <= SHAKE)
  assert.ok(drops.every((d) => d.item === 'bellota'))
  assert.deepEqual(p.shake(0), [])
  assert.deepEqual(p.shake(1), [])
  assert.ok(p.near(10, 10, 3).some((q) => q.id === drops[0]!.id))
  p.newDay(1)
  assert.ok(p.shake(0).length >= 1)
})

test("today's taking and shaking survive a save on the same day only", () => {
  const p = new Pickups(world, 2)
  const f = all(p).find((q) => q.tree !== undefined)!
  p.take(f.id)
  p.shake(f.tree!)
  const saved = JSON.parse(JSON.stringify(p))
  const same = new Pickups(world, 2)
  same.restore(saved)
  assert.equal(same.take(f.id), null)
  assert.deepEqual(same.shake(f.tree!), [])
  const later = new Pickups(world, 3)
  later.restore(saved)
  assert.equal(later.take(f.id), f.item)
})

test('extra spots (the nopal\'s tunas) hang where they are put, are taken once, and are back at dawn', () => {
  const p = new Pickups({ ...world, extra: [{ id: 'tuna:0', item: 'tuna', x: 3, y: 1.1, z: 4 }] }, 0)
  const t = p.near(3, 4, 1).find((q) => q.id === 'tuna:0')
  assert.ok(t && t.y === 1.1 && t.item === 'tuna')
  assert.equal(p.take('tuna:0'), 'tuna')
  assert.ok(!p.near(3, 4, 1).some((q) => q.id === 'tuna:0'))
  p.newDay(1)
  assert.ok(p.near(3, 4, 1).some((q) => q.id === 'tuna:0'))
})

test('a pouch of seeds an area a day on open ground, apart from the card, any of the three seeds', () => {
  const p = new Pickups(world, 3)
  const pouches = all(p).filter((q) => q.id.startsWith('p'))
  assert.ok(pouches.length >= 1 && pouches.length <= 4)
  assert.ok(pouches.every((q) => (SEEDS as readonly string[]).includes(q.item) && world.open(q.x, q.z)))
  const cards = all(p).filter((q) => q.item === 'carta')
  assert.ok(pouches.every((q) => cards.every((c) => c.x !== q.x || c.z !== q.z)))
  const kinds = new Set<string>()
  for (let d = 0; d < 30; d++) {
    p.newDay(d)
    for (const q of all(p)) if (q.id.startsWith('p')) kinds.add(q.item)
  }
  assert.equal(kinds.size, SEEDS.length)
})

test('the extra spots can be swapped (a nopal placed or taken away), and what was taken stays taken', () => {
  const p = new Pickups({ ...world, extra: [{ id: 'tuna:1:0', item: 'tuna', x: 3, z: 4 }] }, 0)
  p.take('tuna:1:0')
  p.setExtra([{ id: 'tuna:1:0', item: 'tuna', x: 3, z: 4 }, { id: 'tuna:2:0', item: 'tuna', x: 30, z: 4 }])
  assert.ok(!p.near(3, 4, 1).some((q) => q.id === 'tuna:1:0'))
  assert.ok(p.near(30, 4, 1).some((q) => q.id === 'tuna:2:0'))
  p.setExtra([])
  assert.ok(!p.near(30, 4, 1).some((q) => q.id === 'tuna:2:0'))
  assert.equal(p.take('tuna:2:0'), null)
})

test('a far area (level RICH and up) has a second pouch of seeds; a near one has one', () => {
  const far = (RICH - 1) * WILD.perDistance + AREA
  const at = (x0: number) => new Pickups({ trees: [], bounds: { x0, z0: 0, x1: x0 + AREA, z1: AREA }, lawn: () => false, open: () => true }, 2)
  const pouches = (p: Pickups) => p.near(p.world.bounds.x0 + AREA / 2, AREA / 2, AREA).filter((q) => q.id.startsWith('p'))
  assert.equal(pouches(at(0)).length, 1)
  assert.equal(pouches(at(Math.ceil(far / AREA) * AREA)).length, 2)
})

test('a dropped stack lies where it fell until the next day, and a same-day save keeps it', () => {
  const a = new Pickups(world, 3)
  const d = a.drop('maiz', 5, 60, 120)
  assert.deepEqual(a.near(60, 120, 1).map((p) => [p.id, p.n]), [[d.id, 5]])
  const b = new Pickups(world, 3)
  b.restore(JSON.parse(JSON.stringify(a.toJSON())))
  assert.deepEqual(b.near(60, 120, 1).map((p) => [p.item, p.n]), [['maiz', 5]])
  assert.equal(b.take(d.id), 'maiz')
  assert.equal(b.near(60, 120, 1).length, 0)
  a.newDay(4)
  assert.equal(a.near(60, 120, 1).length, 0)
})
