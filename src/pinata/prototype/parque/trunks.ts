// PROTOTYPE — the park's trees as solid trunks (docs/pinata-logic-and-behaviour.md, decisions 47 and 48): a circle a
// tree at its trunk's foot, from its kind's trunk at the garden tree's size, widened as the tree is (treePlace.ts's
// girthOf). The gardener and the piñatas slide round them.
import { HEIGHT } from '../arboles/types'
import { type Circle, Trunks } from '../mundo/collide'
import { TREE_KINDS, type ParkData, type TreeKind } from './data/types'
import { girthOf } from './treePlace'

/** each kind's trunk radius at the garden tree's size (m): a touch inside the drawn bark, so you brush it */
export const TRUNK: Record<TreeKind, number> = { sabino: 0.45, encino: 0.3, anacahuita: 0.18, paloVerde: 0.15 }
/** the gardener's radius against a trunk (m) */
export const GARDENER_R = 0.3

/** every tree's trunk as a circle at its foot */
export function trunkCircles(park: ParkData): Circle[] {
  const circles: Circle[] = []
  for (let t = 0; t < park.trees.length / 4; t++) {
    const kind = TREE_KINDS[park.trees[t * 4 + 2]!]
    if (!kind) continue
    const size = park.trees[t * 4 + 3]! / HEIGHT[kind]
    circles.push({ x: park.trees[t * 4]!, z: park.trees[t * 4 + 1]!, r: TRUNK[kind] * girthOf(kind, size) })
  }
  return circles
}

export const trunksOf = (park: ParkData) => new Trunks(trunkCircles(park))
