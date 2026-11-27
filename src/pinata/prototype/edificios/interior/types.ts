// PROTOTYPE — the landmarks' interiors' contract (/prototype/edificios?b=<key>&inside=1): each building that you go into
// has ./<key>/interior/index.ts, default-exporting a BuildingInterior. It is built in the building's own frame (the OSM
// centroid, ground at y = 0, north −z, east +x, metres), fitted inside its real shell (the exterior's blueprint: walls
// inset, floors at the real levels, its way in at a real entrance), so it can later be drawn inside the shell in the
// park. The stage draws it alone (the shell ghosted with X), walks it with the parts' colliders (../walk/colliders.ts),
// and hides each ceiling while the camera is above it (a doll's house from overhead, the room when walking).
// Interiors are the game's places to do things (the user, 2026-10-10: "make sure they dont look empty, and have things
// for the player to do inside"): its `spots` are where the player does them, and where NPCs will stand (phase 6).
import type { Part, V2, V3 } from '../kit/parts'
import type { BuildingBuilt, Spin, StageViews } from '../types'

/** what a spot is for */
export type SpotKind =
  /** someone to talk to: a guide, a guard, a ticket clerk (an NPC in phase 6) */
  | 'npc'
  /** someone selling: a ticket booth, a snack stall, a gift shop, a card shop */
  | 'vendor'
  /** something to do: a ride, a hands-on exhibit, a stage to dance on, a projector to start, a lever to pull */
  | 'activity'
  /** a mini-game or a challenge: a race, a quiz, a card table, a shooting gallery */
  | 'game'
  /** somewhere to sit and watch: a seat in the stalls, a bench before a screen */
  | 'seat'
  /** something to find or pick up: a lost Lotería card, a ticket stub, a seed packet */
  | 'pickup'
  /** where a piñata lives or turns up indoors */
  | 'pinata'
  /** a way in or out, or between floors */
  | 'door'

export interface Spot {
  id: string
  kind: SpotKind
  /** where the player stands to use it (on its floor) */
  at: V3
  /** the way it faces (rad, 0 faces +z, like a sign's) */
  yaw?: number
  /** the prompt's name: 'Taquilla', 'Alto horno: la colada' */
  label: string
  /** one line: what the player does here ('Buy a ticket for the IMAX', 'Pull the lever and watch the steel pour') */
  does: string
  /** how near (m) the gardener must be for its prompt (default 2) */
  r?: number
}

/** a box in the building's frame: `at` the middle of its floor, `yaw` (rad) turning its x (width) and z (depth), `size`
 *  [width, height, depth] */
export interface InteriorBox {
  at: V3
  yaw: number
  size: V3
}

/** a built interior: the building's mesh contract, plus ceilings the stage hides while the camera is above them */
export interface InteriorBuilt extends BuildingBuilt {
  meshes: (BuildingBuilt['meshes'][number] & {
    /** a ceiling or roof (its underside's height, m): hidden while the camera is higher than this, and it casts no sun
     *  shadow (the sun lights the rooms as if through it) */
    ceiling?: number
    /** false: it casts no sun shadow (a roof's trusses, or what hangs from them, that would stripe the floor) */
    shadow?: boolean
    /** it turns (the spin contract, ../types.ts); a ceiling may turn too */
    spin?: Spin
  })[]
}

export interface BuildingInterior {
  /** a short name for the HUD: 'Museo del Acero' */
  name: string
  /** one line: what's inside */
  blurb: string
  /** the interior's blueprint, in the kit's kinds (walls, floors, flights, blocks, rooms…), in the building's frame: the
   *  walker's colliders are made from these (../walk/colliders.ts), and its own checkBlueprint spec checks them */
  parts: readonly Part[]
  /** where the gardener starts walking: just inside the main way in, facing in (yaw: rad, as the gardener's) */
  spawn: { at: V3; yaw: number }
  /** the inside's four views: 1 at the way in (eye height), 2 across the main room, 3 a doll's house from above at an
   *  angle (the ceilings hidden), 4 the plan straight down */
  views: StageViews
  /** the places to do things */
  spots: Spot[]
  /** an interior that goes below ground (the Papalote's museum, 16 m down): where the ground opens onto it. The stage
   *  draws its lawn and its walkable ground with these holes (plan polygons, [x, z] in the building's frame); the
   *  interior brings everything under and round them: its rooms, the ramps and stairs down, and its own surface over
   *  the rooms (the plaza or a green roof, as a `ceiling` at its height: hidden from above while the gardener is
   *  below it, and kept while it's walked on) */
  ground?: { holes: V2[][] }
  /** in the park (../Landmark.tsx, ../zone.ts): the interior's rooms as boxes, together covering every room from its
   *  floor to the shell's roof (a fan or a disc: a few boxes). While the camera is in one, the exterior's near version
   *  is cut away inside all of them (the interior is the building then: its own walls, its ceilings hidden from above),
   *  and the walker drops the exterior's solids whose middle falls in one (a shed's block, a berm), walking the
   *  interior's parts instead. Keep them inside the exterior's walls, so its walls stay walls */
  rooms?: InteriorBox[]
  /** in the park: the ways in through the exterior's walls, as boxes standing on the threshold, `size` [width across,
   *  height, depth through the wall, enough to take the whole wall], facing out along yaw. The exterior's near version
   *  is cut away inside them (from outside too: you see in), and its colliders that reach into one go */
  doors?: InteriorBox[]
  /** builds it (once, cached by the page; keep it under ~3 s) */
  build: () => InteriorBuilt
}
