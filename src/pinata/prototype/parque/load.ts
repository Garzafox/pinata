// PROTOTYPE — loads Parque Fundidora's data for the page: park.json and the cover image (both built by
// scripts/parque/build-park.mjs), fetched rather than bundled so the page's script stays small. Then places the finished
// landmarks (../edificios/landmarks.ts: Horno 3 and Arena Monterrey so far) on their heroes' footprints: each one's blueprint gives its
// footprint and a flat pad for the ground under it, and the park's own data makes way for it at runtime (the OSM
// buildings it now covers aren't extruded, and trees standing on it are left out).
import { useEffect, useState } from 'react'
import type { V3 } from '../edificios/kit/parts'
import { type Footprint, LANDMARKS, type LandmarkDef, footprintOf } from '../edificios/landmarks'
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
  hero: HeroKey
  /** its frame in the park: its centre (its hero's footprint centroid), ground at the pad */
  origin: V3
  pad: Pad
  /** where it stands on the ground (its own frame): tight (grass) and grown (trees) */
  footprint: Footprint
  /** the zone's circle (m): a little past its farthest part */
  radius: number
  /** whether a world point is on the landmark's footprint (no grass there) */
  covers: (x: number, z: number) => boolean
}

export interface Loaded {
  park: ParkData
  cover: HTMLImageElement
  ground: GroundMap
  landmarks: ParkLandmark[]
}

/** the heroes that have a finished landmark */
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
  for (const [hero, key] of Object.entries(PLACED) as [HeroKey, BuildingKey][]) {
    const b = park.buildings.find((x) => x.hero === hero)
    if (!b) continue
    const def = LANDMARKS[key]
    const parts = await def.parts()
    const [cx, cz] = centroid(b.ring)
    const footprint = footprintOf(parts, 0.5)
    const grown = footprintOf(parts, TREE_CLEAR)
    const pad = padFor(cx + footprint.x0 - PAD_MARGIN, cz + footprint.z0 - PAD_MARGIN, cx + footprint.x1 + PAD_MARGIN, cz + footprint.z1 + PAD_MARGIN)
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
    if (import.meta.env.DEV && dropped) console.info(`[parque] ${key}: ${dropped} trees on its footprint left out`)
    trees = kept
    landmarks.push({
      def,
      hero,
      origin: [cx, pad.y, cz],
      pad,
      footprint,
      radius: footprint.radius + ZONE_MARGIN,
      covers: (x, z) => footprint.covers(x - cx, z - cz),
    })
  }
  return { park: { ...park, buildings, trees }, landmarks }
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
        ground = buildGroundMap(park, coverClasses(cover), landmarks.map((l) => l.pad))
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
