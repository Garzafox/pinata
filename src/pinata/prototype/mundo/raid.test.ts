import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim, RAID_RANGE } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { GardenPlot } from './garden.ts'
import { RAID_TAG, Raids } from './raid.ts'
import { tileCentre } from '../jardin/grid.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const setup = () => {
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const plot = new GardenPlot({ dry: () => true })
  return { sim, plot, raids: new Raids() }
}
/** 2 game days after 8:00 on day 0: a zanahoria sown at 8 is ripe */
const NOW = 8 + 48
const NOON = 12

test('by day, one ripe crop a wild kind eats lies out as food where it grows; the cempasúchil never does', () => {
  const { sim, plot, raids } = setup()
  plot.sow('cempasuchil', 2, 2, 0)
  const z = plot.sow('zanahoria', 4, 4, 8)!
  plot.sow('maiz', 6, 6, 8)
  assert.equal(raids.sync(sim, plot, 8 + 10, NOON), null)
  assert.equal(sim.groundFood.length, 0)
  raids.sync(sim, plot, NOW, NOON)
  const f = sim.tagged(RAID_TAG)!
  assert.deepEqual([f.food, f.x, f.z, f.bites], ['zanahoria', tileCentre(z.tx), tileCentre(z.tz), 1])
  raids.sync(sim, plot, NOW, NOON)
  assert.equal(sim.groundFood.length, 1)
})

test('eaten by a wild piñata, the crop is gone from the garden and said', () => {
  const { sim, plot, raids } = setup()
  const z = plot.sow('zanahoria', 4, 4, 8)!
  raids.sync(sim, plot, NOW, NOON)
  sim.groundFood = []
  const eaten = raids.sync(sim, plot, NOW, NOON)
  assert.equal(eaten?.id, z.id)
  assert.equal(plot.crops.length, 0)
})

test('taken by the gardener first, or at night, the food goes back', () => {
  const { sim, plot, raids } = setup()
  const z = plot.sow('zanahoria', 4, 4, 8)!
  raids.sync(sim, plot, NOW, NOON)
  assert.equal(raids.sync(sim, plot, NOW, 20), null)
  assert.equal(sim.tagged(RAID_TAG), null)
  raids.sync(sim, plot, NOW, NOON)
  plot.harvest(z.id, NOW)
  assert.equal(raids.sync(sim, plot, NOW, NOON), null)
  assert.equal(sim.groundFood.length, 0)
  assert.equal(raids.exposed, null)
})

test('a crop lying out draws a wild piñata that eats it from RAID_RANGE, farther than it sees', () => {
  const { sim, plot, raids } = setup()
  plot.sow('zanahoria', 10, 10, 8)
  raids.sync(sim, plot, NOW, NOON)
  const w = sim.population.add(KINDS.conejo, { x: 45, z: 0 })
  assert.ok(sim.groundFor(w, 20).pull > 0)
  w.x = RAID_RANGE + 5
  assert.equal(sim.groundFor(w, 20).pull, 0)
  // thrown food as far off isn't
  raids.sync(sim, plot, NOW, 22)
  sim.place('zanahoria', 45, 0, 1)
  w.x = 0
  assert.equal(sim.groundFor(w, 20).pull, 0)
})

test('a new day clears the ground: the food is forgotten and the crop stays, not counted as eaten', () => {
  const { sim, plot, raids } = setup()
  plot.sow('zanahoria', 4, 4, 8)
  raids.sync(sim, plot, NOW, NOON)
  assert.ok(sim.tagged(RAID_TAG))
  sim.clearGround()
  raids.clear()
  assert.equal(raids.sync(sim, plot, NOW, 20), null)
  assert.equal(plot.crops.length, 1)
  assert.equal(raids.exposed, null)
})
