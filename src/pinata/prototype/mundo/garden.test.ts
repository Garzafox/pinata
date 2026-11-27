import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GardenPlot, normalizeGarden } from './garden.ts'
import { PLOT, tileCentre } from '../jardin/grid.ts'
import { CELLS, Heightfield } from '../jardin/terrain.ts'

// tile (4, 4) is under water
const plot = () => new GardenPlot({ dry: (tx, tz) => !(tx === 4 && tz === 4) })
/** a tiny ground for the save tests */
const SMALL = 9

test('pieces go on free, dry tiles of the plot, one a tile, and block walking there', () => {
  const g = plot()
  const p = g.place('arbol', 2, 3, 5, 0)!
  assert.equal(p.rot, 1)
  assert.equal(g.place('maceta', 2, 3, 0, 0), null)
  assert.equal(g.place('maceta', 4, 4, 0, 0), null)
  assert.equal(g.place('maceta', -1, 0, 0, 0), null)
  assert.equal(g.place('maceta', PLOT, 0, 0, 0), null)
  assert.equal(g.pieceAt(2, 3), p)
  assert.equal(g.blocked(tileCentre(2), tileCentre(3)), true)
  assert.equal(g.blocked(tileCentre(3), tileCentre(3)), false)
  assert.equal(g.remove(p.id), true)
  assert.equal(g.remove(p.id), false)
  assert.equal(g.free(2, 3), true)
})

test('crops take a tile too, are walked among, and are harvested only when ripe', () => {
  const g = plot()
  const c = g.sow('zanahoria', 5, 5, 10)!
  assert.equal(g.sow('maiz', 5, 5, 10), null)
  assert.equal(g.place('arbol', 5, 5, 0, 0), null)
  assert.equal(g.cropAt(5, 5), c)
  assert.equal(g.blocked(tileCentre(5), tileCentre(5)), false)
  assert.equal(g.harvest(c.id, 10 + 47), null)
  const h = g.harvest(c.id, 10 + 48)!
  assert.equal(h.food, 'zanahoria')
  assert.equal(g.cropAt(5, 5), null)
  assert.equal(g.free(5, 5), true)
  assert.equal(g.harvest(c.id, 1000), null)
})

test('every change is told, with new arrays, and ids never repeat', () => {
  const g = plot()
  let told = 0
  const off = g.on(() => told++)
  const before = g.pieces
  const a = g.place('maceta', 1, 1, 0, 0)!
  assert.notEqual(g.pieces, before)
  const b = g.sow('maiz', 2, 1, 0)!
  g.remove(a.id)
  const c = g.place('nopal', 1, 1, 0, 0)!
  assert.equal(told, 4)
  assert.equal(new Set([a.id, b.id, c.id]).size, 3)
  off()
  g.remove(c.id)
  assert.equal(told, 4)
})

test('a garden saved and loaded comes back as it was', () => {
  const g = plot()
  g.place('comedero', 1, 2, 3, 0)
  g.sow('cempasuchil', 6, 7, 30)
  const saved = { ...g.toJSON(), h: new Float32Array(SMALL).fill(0.5), wall: new Float32Array(SMALL), life: { residents: [{ id: 3 }] } }
  const back = normalizeGarden(structuredClone(saved), SMALL, ['comedero', 'maceta'])!
  const h = plot()
  h.load(back)
  assert.deepEqual(h.pieces, g.pieces)
  assert.deepEqual(h.crops, g.crops)
  assert.equal(h.free(1, 2), false)
  assert.equal(h.cropAt(6, 7)?.kind, 'cempasuchil')
  assert.ok(h.nextId > Math.max(...g.pieces.map((p) => p.id), ...g.crops.map((c) => c.id)))
  assert.equal(back.h[0], 0.5)
  assert.deepEqual(back.life, { residents: [{ id: 3 }] })
})

test('a saved garden is cleaned: odd pieces and crops dropped, a bad ground refused', () => {
  const ground = { h: Array(SMALL).fill(0), wall: Array(SMALL).fill(0) }
  const g = normalizeGarden(
    {
      ...ground,
      pieces: [
        { id: 1, key: 'arbol', tx: 0, tz: 0, rot: 7, at: 0 },
        { id: 2, key: 'castillo', tx: 1, tz: 0, rot: 0, at: 0 },
        { id: 3, key: 'maceta', tx: 0, tz: 0, rot: 0, at: 0 },
        { id: 1, key: 'maceta', tx: 2, tz: 0, rot: 0, at: 0 },
        { id: 4, key: 'maceta', tx: PLOT, tz: 0, rot: 0, at: 0 },
      ],
      crops: [
        { id: 5, kind: 'maiz', tx: 3, tz: 3, at: 2 },
        { id: 6, kind: 'fresa', tx: 4, tz: 3, at: 2 },
        { id: 7, kind: 'maiz', tx: 0, tz: 0, at: 2 },
      ],
      nextId: 'x',
    },
    SMALL,
    ['arbol', 'maceta'],
  )!
  assert.deepEqual(g.pieces.map((p) => [p.id, p.rot]), [[1, 3]])
  assert.deepEqual(g.crops.map((c) => c.id), [5])
  assert.equal(g.nextId, 1)
  assert.ok(g.h instanceof Float32Array)
  assert.equal(normalizeGarden({ ...ground, h: [1, 2] }, SMALL, ['arbol']), null)
  assert.equal(normalizeGarden(null, SMALL, ['arbol']), null)
})

test("the ground's heights and wall paint come back from a save, a wrong-sized one refused", () => {
  const a = new Heightfield()
  a.sculpt('dig', 4, 3, 1.7, 0.5)
  a.sculpt('cantera', -3, -3, 1.3, 0.5)
  a.flush()
  const b = new Heightfield()
  const v = b.version
  assert.equal(b.restore(structuredClone(a.h), structuredClone(a.wall)), true)
  assert.ok(b.version > v)
  assert.equal(b.at(4, 3), a.at(4, 3))
  assert.ok(b.at(4, 3) < -0.1)
  assert.ok(b.dugAt(4, 3) > 0.1)
  assert.deepEqual(b.wall, a.wall)
  assert.equal(b.restore(new Float32Array(3), new Float32Array(CELLS)), false)
  assert.equal(CELLS, a.h.length)
})
