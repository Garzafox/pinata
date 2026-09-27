// PROTOTYPE — loads Parque Fundidora's data for the page: park.json and the cover image (both built by
// scripts/parque/build-park.mjs), fetched rather than bundled so the page's script stays small.
import { useEffect, useState } from 'react'
import coverUrl from './data/cover.png'
import parkUrl from './data/park.json?url'
import type { ParkData } from './data/types'
import { GroundMap, buildGroundMap } from './groundMap'

export interface Loaded {
  park: ParkData
  cover: HTMLImageElement
  ground: GroundMap
}

export function useLoaded(): Loaded | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  useEffect(() => {
    let live = true
    const cover = new Image()
    cover.src = coverUrl
    Promise.all([fetch(parkUrl).then((r) => r.json() as Promise<ParkData>), cover.decode()]).then(([park]) => {
      if (live) setLoaded({ park, cover, ground: buildGroundMap(park, cover) })
    })
    return () => void (live = false)
  }, [])
  return loaded
}
