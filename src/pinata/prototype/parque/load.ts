// PROTOTYPE — loads Parque Fundidora's data for the page: park.json and the cover image (both built by
// scripts/parque/build-park.mjs), fetched rather than bundled so the page's script stays small. Then places the finished
// landmarks (../edificios/landmarks.ts: Horno 3 and Arena Monterrey on their heroes' footprints, the chimneys at their
// frame's park point, each of their sites on its own): each one's blueprint gives its
// footprint and a flat pad for the ground under it, and the park's own data makes way for it at runtime (the OSM
// buildings it now covers aren't extruded, and trees standing on it are left out).
import { useEffect, useState } from 'react'
import type { V3 } from '../edificios/kit/parts'
import { LANDMARKS, type LandmarkDef, footprintOf } from '../edificios/landmarks'
import type { BuildingKey } from '../edificios/types'
import coverUrl from './data/cover.png'
import parkUrl from './data/park.json?url'
import type { HeroKey, ParkData } from './data/types'
import { type Ring, centroid } from './geo'
import { GroundMap, buildGroundMap, coverClasses } from './groundMap'
import { type Pad, padFor } from './height'

/** a landmark standing in the park */
export interface ParkLandmark {
  def: LandmarkDef
  /** its name on the page (its key) */
  id: string
  /** the hero whose footprint it stands on; null for one placed at a park point (its def's `at`: the chimneys) */
  hero: HeroKey | null
  /** its frame in the park: its centre (its hero's footprint centroid, or its `at`), ground at the pad */
  origin: V3
  /** the flat ground under it: one pad, or one a site for a landmark spread over sites (all at the frame's height) */
  pads: Pad[]
  /** its zones' circles (world x, z; m): a little past its farthest part, or one a site */
  zones: { id: string; centre: [number, number]; radius: number }[]
  /** its sites' centres (world), for its LOD */
  centres: V3[]
  /** whether a world point is on the landmark's footprint (no grass there) */
  covers: (x: number, z: number) => boolean
}

export interface Loaded {
  park: ParkData
  cover: HTMLImageElement
  ground: GroundMap
  landmarks: ParkLandmark[]
}

/** the heroes that have a finished landmark (the landmarks with an `at` are placed there as well) */
const PLACED: Partial<Record<HeroKey, BuildingKey>> = { horno3: 'horno3', arena: 'arena' }

/** how far past the footprint the pad stays flat (m), and the zone past the farthest part */
const PAD_MARGIN = 4
const ZONE_MARGIN = 5
/** trees keep this far off any part standing on the ground (m) */
const TREE_CLEAR = 3.5

async function placeLandmarks(park: ParkData): Promise<{ park: ParkData; landmarks: ParkLandmark[] }> {
  const landmarks: ParkLandmark[] = []
  let buildings = park.buildings
  let trees = park.trees
  let points = park.points
  const placements: { key: BuildingKey; hero: HeroKey | null; at: [number, number] }[] = []
  for (const [hero, key] of Object.entries(PLACED) as [HeroKey, BuildingKey][]) {
    const b = park.buildings.find((x) => x.hero === hero)
    if (b) placements.push({ key, hero, at: centroid(b.ring) })
  }
  for (const def of Object.values(LANDMARKS)) if (def.at) placements.push({ key: def.key, hero: null, at: [def.at[0], def.at[1]] })
  for (const { key, hero, at } of placements) {
    const def = LANDMARKS[key]
    const all = await def.parts()
    const [cx, cz] = at
    // one site (the whole landmark), or one a site of a landmark spread over several; a spread one's pads all take the
    // roll's height at its frame's centre (the one frame puts every part's foot at y 0), which differs from the roll at
    // its sites by well under half a metre, eased out over the pad's margin
    const sites = def.sites?.map((groups) => all.filter((p) => groups.includes(p.group))) ?? [all]
    const shared = def.sites ? padFor(cx, cz, cx, cz).y : null
    const pads: Pad[] = []
    const zones: ParkLandmark['zones'] = []
    const centres: V3[] = []
    const covers: ((x: number, z: number) => boolean)[] = []
    for (const [k, parts] of sites.entries()) {
      const footprint = footprintOf(parts, 0.5)
      const grown = footprintOf(parts, TREE_CLEAR)
      const pad = padFor(cx + footprint.x0 - PAD_MARGIN, cz + footprint.z0 - PAD_MARGIN, cx + footprint.x1 + PAD_MARGIN, cz + footprint.z1 + PAD_MARGIN)
      if (shared !== null) pad.y = shared
      pads.push(pad)
      // the park's own buildings inside the blueprint's plan (most of their corners), besides the hero: covered by it now
      const inPlan = (r: Ring) => r.filter(([x, z]) => x - cx > footprint.x0 && x - cx < footprint.x1 && z - cz > footprint.z0 && z - cz < footprint.z1).length >= r.length / 2
      const covered = buildings.filter((o) => !o.city && !o.hero && inPlan(o.ring))
      if (import.meta.env.DEV && covered.length) console.info(`[parque] ${key} covers OSM buildings ${covered.map((o) => o.id).join(', ')}`)
      buildings = buildings.filter((o) => !covered.includes(o))
      const kept: number[] = []
      let dropped = 0
      for (let t = 0; t < trees.length; t += 4) {
        if (grown.covers(trees[t]! - cx, trees[t + 1]! - cz)) dropped++
        else kept.push(trees[t]!, trees[t + 1]!, trees[t + 2]!, trees[t + 3]!)
      }
      if (import.meta.env.DEV && dropped) console.info(`[parque] ${key}${def.sites ? ` site ${k + 1}` : ''}: ${dropped} trees on its footprint left out`)
      trees = kept
      covers.push((x, z) => footprint.covers(x - cx, z - cz))
      if (def.sites) {
        // the site's circle round its own plan's middle
        const sx = cx + (footprint.x0 + footprint.x1) / 2
        const sz = cz + (footprint.z0 + footprint.z1) / 2
        const reach = Math.hypot(footprint.x1 - footprint.x0, footprint.z1 - footprint.z0) / 2
        zones.push({ id: `${key}-${k + 1}`, centre: [sx, sz], radius: reach + ZONE_MARGIN })
        centres.push([sx, pad.y, sz])
      } else {
        zones.push({ id: key, centre: [cx, cz], radius: footprint.radius + ZONE_MARGIN })
        centres.push([cx, pad.y, cz])
      }
    }
    // the park's placeholders it stands in for (the chimneys' cylinders)
    if (def.replaces) points = points.filter((q) => q.kind !== def.replaces)
    landmarks.push({ def, id: key, hero, origin: [cx, pads[0]!.y, cz], pads, zones, centres, covers: (x, z) => covers.some((c) => c(x, z)) })
  }
  return { park: { ...park, buildings, trees, points }, landmarks }
}

export function useLoaded(): Loaded | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  useEffect(() => {
    let live = true
    let ground: GroundMap | null = null
    const cover = new Image()
    cover.src = coverUrl
    Promise.all([fetch(parkUrl).then((r) => r.json() as Promise<ParkData>), cover.decode()])
      .then(([raw]) => placeLandmarks(raw))
      .then(({ park, landmarks }) => {
        if (!live) return
        ground = buildGroundMap(park, coverClasses(cover), landmarks.flatMap((l) => l.pads))
        setLoaded({ park, cover, ground, landmarks })
      })
    return () => {
      live = false
      // the maps' textures go with the page
      ground?.dispose()
    }
  }, [])
  return loaded
}
