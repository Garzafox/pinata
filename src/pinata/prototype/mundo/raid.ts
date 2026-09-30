// PROTOTYPE — wild piñatas come for the garden's ripe crops (docs/pinata-logic-and-behaviour.md, decision 82). By day,
// one ripe crop that a wild kind eats (a zanahoria for the conejos, maíz for the gallos) lies out as food on the ground
// where it grows, tagged RAID_TAG, so a wild piñata that eats it and smells it (within RAID_RANGE, fauna/sim.ts) comes
// for it the way it comes for thrown food — and, while it's there, can be fed, tamed and caught like any other. When
// it's eaten, the crop is gone from the garden; when the gardener or a resident takes the crop first, or night falls,
// the food goes too. One crop at a time, and one eaten a game day: once a crop has been eaten no other lies out until the
// next day (so a single conejo doesn't take the whole bed; it isn't saved, after a reload the next day's raid just
// comes). Pure: the page calls `sync` every frame and says what was eaten.
import type { KindKey } from '../fauna/kinds.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { CROPS, type Crop, type CropKey, ripe } from './crops.ts'
import type { GardenPlot } from './garden.ts'
import { tileCentre } from '../jardin/grid.ts'

/** the tag on a raided crop's food */
export const RAID_TAG = 'raid'
/** the crops wild piñatas come for, and who comes */
export const RAIDERS: Partial<Record<CropKey, KindKey>> = { zanahoria: 'conejo', maiz: 'gallo' }
/** the hours they come (by day) */
export const RAID_HOURS = { from: 7, to: 19 }

/** one raid a game day: once `sync` returns an eaten crop, no raid food goes out again until the next day (not saved) */
export class Raids {
  /** the crop lying out as food, and its food's id */
  exposed: { crop: number; food: number } | null = null
  /** the game day a crop was last eaten on: no raid food goes out again that day */
  eatenDay = -1

  /** the ground was cleared (a new day): forget the food, the crop stays */
  clear() {
    this.exposed = null
  }

  /**
   * Once a frame at `now` (game hours; `hours` the hour of the day): lays out a ripe crop by day, takes it back when it's
   * gone or at night, and returns the crop a wild piñata ate (it's gone from the garden then), if one did.
   */
  sync(sim: FaunaSim, plot: GardenPlot, now: number, hours: number): Crop | null {
    const day = hours >= RAID_HOURS.from && hours < RAID_HOURS.to
    const e = this.exposed
    if (e) {
      const crop = plot.crops.find((c) => c.id === e.crop)
      const food = sim.groundFood.find((f) => f.id === e.food)
      if (!food) {
        // eaten: the crop goes with it (unless it had gone already)
        this.exposed = null
        if (crop && ripe(crop, now)) {
          plot.harvest(crop.id, now)
          this.eatenDay = Math.floor(now / 24)
          return crop
        }
        return null
      }
      if (crop && ripe(crop, now) && day) return null
      // taken by the gardener or a resident, or night: the food goes back
      sim.takeTagged(RAID_TAG)
      this.exposed = null
    }
    if (!day || Math.floor(now / 24) <= this.eatenDay) return null
    const next = plot.crops.find((c) => RAIDERS[c.kind] && ripe(c, now))
    const food = next && CROPS[next.kind].food
    if (!next || !food) return null
    this.exposed = { crop: next.id, food: sim.place(food, tileCentre(next.tx), tileCentre(next.tz), 1, RAID_TAG) }
    return null
  }
}
