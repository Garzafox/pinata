// PROTOTYPE — loads Parque Fundidora's data for the page: park.json and the cover image (both built by
// scripts/parque/build-park.mjs), fetched rather than bundled so the page's script stays small. Then places the finished
// landmarks (../edificios/landmarks.ts: Horno 3, Nave Lewis and Arena Monterrey on their heroes' footprints, the chimneys
// at their frame's park point, each of their sites on its own): each one's blueprint gives its
// footprint and a flat pad for the ground under it, and the park's own data makes way for it at runtime (the OSM
// buildings it now covers aren't extruded, and trees standing on it are left out), and the paths and roads that stop
// short of its paving reach it (./joins.ts). Nave Lewis's zone follows its
// footprint (its def's `zone`), as a circle round it would take in the garden. Cintermex stands at its frame's park point
// in place of the buildings it names; where two landmarks' zones reach each other's parts, each walks both.
import { useEffect, useState } from 'react'
import type { Part, V3 } from '../edificios/kit/parts'
import { type Footprint, LANDMARKS, type LandmarkDef, footprintOf } from '../edificios/landmarks'
import type { BuildingKey } from '../edificios/types'
import coverUrl from './data/cover.png'
import parkUrl from './data/park.json?url'
import type { HeroKey, ParkData } from './data/types'
import { type Ring, centroid } from './geo'
import { GroundMap, buildGroundMap, coverClasses } from './groundMap'
import { ZONE_NEIGHBOURS, ZONE_SHAPES, type ZoneNeighbour, footprintShape } from '../edificios/zone'
import { type Pad, padFor } from './height'
import { joinPaving } from './joins'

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
const PLACED: Partial<Record<HeroKey, BuildingKey>> = { horno3: 'horno3', naveLewis: 'naveLewis', arena: 'arena' }

/** how far past the footprint the pad stays flat (m), and the zone past the farthest part */
const PAD_MARGIN = 4
const ZONE_MARGIN = 5
/** trees keep this far off any part standing on the ground (m) */
const TREE_CLEAR = 3.5
/** a landmark whose zone follows its footprint measures its LOD from points this far apart over it (m) */
const LOD_STEP = 40

async function placeLandmarks(park: ParkData, step: (what: string) => Promise<void>): Promise<{ park: ParkData; landmarks: ParkLandmark[] }> {
  const landmarks: ParkLandmark[] = []
  let buildings = park.buildings
  let trees = park.trees
  let points = park.points
  let water = park.water
  // every landmark's paving on the ground (its plazas and lots: concrete decks at ground level), in the world
  const paving: [number, number][][] = []
  const placements: { key: BuildingKey; hero: HeroKey | null; at: [number, number] }[] = []
  // (for the zones' meeting, after: each site's parts and plan, each footprint zone's plan)
  const siteZones: { id: string; parts: readonly Part[]; footprint: Footprint; at: [number, number] }[] = []
  const shapedZones: { id: string; footprint: Footprint; at: [number, number] }[] = []
  const wholes: { id: string; parts: readonly Part[]; footprint: Footprint; at: [number, number] }[] = []
  for (const [hero, key] of Object.entries(PLACED) as [HeroKey, BuildingKey][]) {
    const b = park.buildings.find((x) => x.hero === hero)
    if (b) placements.push({ key, hero, at: centroid(b.ring) })
  }
  for (const def of Object.values(LANDMARKS)) if (def.at) placements.push({ key: def.key, hero: null, at: [def.at[0], def.at[1]] })
  for (const { key, hero, at } of placements) {
    const def = LANDMARKS[key]
    await step(def.name.split(' · ')[0]!)
    const all = await def.parts()
    const [cx, cz] = at
    for (const q of all) if (q.kind === 'deck' && q.role === 'concrete' && q.y - q.thick <= 0.05 && q.y <= 0.2) paving.push(q.outline.map(([x, z]) => [x + cx, z + cz]))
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
      // the park's own buildings inside the blueprint's plan (most of their corners), besides the hero: covered by it now;
      // or the ones the landmark names (Cintermex, in the city ring: its city buildings go too, the park's gate stays)
      const inPlan = (r: Ring) => r.filter(([x, z]) => x - cx > footprint.x0 && x - cx < footprint.x1 && z - cz > footprint.z0 && z - cz < footprint.z1).length >= r.length / 2
      const named = def.buildings
      const covered = named ? (k === 0 ? buildings.filter((o) => named.includes(o.id)) : []) : buildings.filter((o) => !o.city && !o.hero && inPlan(o.ring))
      if (import.meta.env.DEV && covered.length) console.info(`[parque] ${key} covers OSM buildings ${covered.map((o) => o.id).join(', ')}`)
      buildings = buildings.filter((o) => !covered.includes(o))
      // the park's water mostly inside its plan: the landmark builds its own (the Prieto's fountains) or paves it over
      // (the Papalote's round, mapped as a pool), so it isn't painted into the ground under the landmark's decks
      const inside = (r: Ring) => r.filter(([x, z]) => footprint.covers(x - cx, z - cz)).length >= r.length / 2
      const drowned = water.filter((w) => inside(w.ring))
      if (import.meta.env.DEV && drowned.length) console.info(`[parque] ${key} covers ${drowned.length} of the park's water bodies`)
      water = water.filter((w) => !drowned.includes(w))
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
        siteZones.push({ id: `${key}-${k + 1}`, parts, footprint, at })
        centres.push([sx, pad.y, sz])
      } else if (def.zone === 'footprint') {
        // the zone ZONE_MARGIN past every part on the ground (../edificios/zone.ts footprintShape); its circle, for the
        // ground patch and the park's buildings in it, reaches the farthest cell of the footprint itself (the parts'
        // plan bounds overshoot a long skewed plaza's)
        let reach = 0
        for (let x = footprint.x0; x < footprint.x1; x++) for (let z = footprint.z0; z < footprint.z1; z++) if (footprint.covers(x, z)) reach = Math.max(reach, Math.hypot(x, z))
        shapedZones.push({ id: key, footprint, at })
        zones.push({ id: key, centre: [cx, cz], radius: reach + 1 + ZONE_MARGIN })
        // its LOD measures from the nearest of points LOD_STEP m apart over its footprint (a phone off its west tip is
        // 100 m from it but 250 m from its centre)
        centres.push([cx, pad.y, cz])
        for (let x = Math.ceil(footprint.x0 / LOD_STEP) * LOD_STEP; x < footprint.x1; x += LOD_STEP)
          for (let z = Math.ceil(footprint.z0 / LOD_STEP) * LOD_STEP; z < footprint.z1; z += LOD_STEP) if (footprint.covers(x, z)) centres.push([cx + x, pad.y, cz + z])
      } else {
        zones.push({ id: key, centre: [cx, cz], radius: footprint.radius + ZONE_MARGIN })
        centres.push([cx, pad.y, cz])
      }
      if (!def.sites) wholes.push({ id: key, parts, footprint, at })
    }
    // the park's placeholders it stands in for (the chimneys' cylinders)
    if (def.replaces) points = points.filter((q) => q.kind !== def.replaces)
    landmarks.push({ def, id: key, hero, origin: [cx, pads[0]!.y, cz], pads, zones, centres, covers: (x, z) => covers.some((c) => c(x, z)) })
  }
  // a landmark whose pad takes in a site of one spread over several (Nave Lewis's plan, the chimneys' Lewis stack beside
  // its Pabellón 2) stands at that one's height, so the two are one flat ground where they meet (the sites' height is
  // shared by all seven, so it's the one that gives way)
  const meets = (a: Pad, b: Pad) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1
  const standAt = (l: ParkLandmark, y: number) => {
    for (const p of l.pads) p.y = y
    l.origin[1] = y
    for (const c of l.centres) c[1] = y
  }
  const bySite = new Set<ParkLandmark>()
  for (const l of landmarks) {
    if (l.def.sites) continue
    const site = landmarks.find((o) => o.def.sites && o.pads.some((q) => l.pads.some((p) => meets(p, q))))
    if (!site) continue
    const y = site.pads[0]!.y
    if (import.meta.env.DEV) console.info(`[parque] ${l.id} meets ${site.id}'s pads: it stands at their height (${l.origin[1].toFixed(2)} → ${y.toFixed(2)} m)`)
    standAt(l, y)
    bySite.add(l)
  }
  // whole landmarks whose pads meet each other stand at one height too (Niños CONARTE's pad overlapped the Papalote's:
  // each flat on its own rectangle at its own height, the Papalote's 15 cm higher showed through Niños' paving): each
  // group of them that meet takes the height of one that meets a site, else of the first placed (the older landmark
  // keeps its height); one that meets a site keeps that site's
  const wholeOnes = landmarks.filter((l) => !l.def.sites)
  const grouped = new Set<ParkLandmark>()
  for (const first of wholeOnes) {
    if (grouped.has(first)) continue
    const group = [first]
    grouped.add(first)
    for (let i = 0; i < group.length; i++)
      for (const o of wholeOnes) if (!grouped.has(o) && o.pads.some((q) => group[i]!.pads.some((p) => meets(p, q)))) grouped.add(o), group.push(o)
    if (group.length < 2) continue
    const y = (group.find((l) => bySite.has(l)) ?? first).pads[0]!.y
    for (const l of group) {
      if (bySite.has(l) || l.origin[1] === y) continue
      if (import.meta.env.DEV) console.info(`[parque] ${l.id} meets ${group.map((o) => o.id).filter((id) => id !== l.id).join(', ')}'s pads: it stands at their height (${l.origin[1].toFixed(2)} → ${y.toFixed(2)} m)`)
      standAt(l, y)
    }
  }
  // a zone that follows its footprint takes in the sites of a landmark spread over several that come within its margin
  // (the chimneys' Lewis stack, 3 m off Nave Lewis's Pabellón 2): two walkers overlapping would each walk through the
  // other's parts, so the site's own zone goes, and this one walks the site's parts as well, its shape round both
  const fromSites = new Map<string, ZoneNeighbour[]>()
  const plan = (f: Footprint, [ax, az]: [number, number]) => ({ covers: (x: number, z: number) => f.covers(x - ax, z - az), bounds: [ax + f.x0, az + f.z0, ax + f.x1, az + f.z1] })
  for (const s of shapedZones) {
    const own = landmarks.find((l) => l.zones.some((z) => z.id === s.id))!
    const plans = [plan(s.footprint, s.at)]
    const shape0 = footprintShape(plans[0]!.covers, plans[0]!.bounds as [number, number, number, number], ZONE_MARGIN)
    const neighbours: ZoneNeighbour[] = []
    for (const site of siteZones) {
      // (a site another footprint zone has already taken in has no zone of its own left)
      const l = landmarks.find((o) => o.zones.some((z) => z.id === site.id))
      if (!l) continue
      const z = l.zones.find((q) => q.id === site.id)!
      if (l === own || shape0.outside(z.centre[0], z.centre[1]) > z.radius) continue
      l.zones = l.zones.filter((q) => q !== z)
      plans.push(plan(site.footprint, site.at))
      neighbours.push({ parts: site.parts, offset: [l.origin[0] - own.origin[0], l.origin[1] - own.origin[1], l.origin[2] - own.origin[2]] })
      if (import.meta.env.DEV) console.info(`[parque] ${s.id}'s zone takes in ${site.id}'s (its walker walks both)`)
    }
    const bounds = plans.reduce((b, p) => [Math.min(b[0]!, p.bounds[0]!), Math.min(b[1]!, p.bounds[1]!), Math.max(b[2]!, p.bounds[2]!), Math.max(b[3]!, p.bounds[3]!)], plans[0]!.bounds)
    ZONE_SHAPES.set(s.id, plans.length > 1 ? footprintShape((x, z) => plans.some((p) => p.covers(x, z)), bounds as [number, number, number, number], ZONE_MARGIN) : shape0)
    if (neighbours.length) ZONE_NEIGHBOURS.set(s.id, neighbours)
    fromSites.set(s.id, neighbours)
  }
  // a whole landmark's circle that reaches a site's (gate A2's, 165 m inside the Arena's 224 m circle) takes it in the
  // same way: the circle's walker took over first and walked the gardener straight through the gate's booth, whose own
  // walker only took over 6 m from its centre. The site's zone goes, the circle grows to reach past it, and this walker
  // walks the site's parts as well
  for (const l of landmarks) {
    if (l.def.sites || l.def.zone === 'footprint') continue
    const own = l.zones[0]
    if (!own) continue
    const neighbours: ZoneNeighbour[] = []
    for (const site of siteZones) {
      const o = landmarks.find((q) => q.zones.some((z) => z.id === site.id))
      if (!o || o === l) continue
      const z = o.zones.find((q) => q.id === site.id)!
      const d = Math.hypot(z.centre[0] - own.centre[0], z.centre[1] - own.centre[1])
      if (d >= own.radius + z.radius) continue
      o.zones = o.zones.filter((q) => q !== z)
      own.radius = Math.max(own.radius, d + z.radius)
      neighbours.push({ parts: site.parts, offset: [o.origin[0] - l.origin[0], o.origin[1] - l.origin[1], o.origin[2] - l.origin[2]] })
      if (import.meta.env.DEV) console.info(`[parque] ${l.id}'s zone takes in ${site.id}'s (its walker walks both)`)
    }
    if (neighbours.length) fromSites.set(l.id, neighbours)
  }
  // two whole landmarks whose zones reach each other's parts (the Arena's circle takes in Cintermex's north edge): each
  // walker walks the other's parts as well, so neither walks through the other where they meet
  const inZone = (l: ParkLandmark, x: number, z: number) =>
    l.zones.some((zn) => {
      const shape = ZONE_SHAPES.get(zn.id)
      return shape ? shape.outside(x, z) <= 0 : Math.hypot(x - zn.centre[0], z - zn.centre[1]) <= zn.radius
    })
  for (const a of wholes) {
    const la = landmarks.find((l) => l.id === a.id)!
    // (built afresh on every load: the map outlives a reload)
    const list = [...(fromSites.get(a.id) ?? [])]
    for (const b of wholes) {
      if (b === a) continue
      const lb = landmarks.find((l) => l.id === b.id)!
      let meets = false
      for (let x = b.footprint.x0; x < b.footprint.x1 && !meets; x += 4)
        for (let z = b.footprint.z0; z < b.footprint.z1 && !meets; z += 4) meets = b.footprint.covers(x, z) && inZone(la, b.at[0] + x, b.at[1] + z)
      if (!meets) continue
      list.push({ parts: b.parts, offset: [lb.origin[0] - la.origin[0], lb.origin[1] - la.origin[1], lb.origin[2] - la.origin[2]], key: lb.def.key })
      if (import.meta.env.DEV) console.info(`[parque] ${a.id}'s zone reaches ${b.id}'s parts (its walker walks both)`)
    }
    if (list.length) ZONE_NEIGHBOURS.set(a.id, list)
    else ZONE_NEIGHBOURS.delete(a.id)
  }
  // the paths and roads meet the landmarks' paving cleanly (./joins.ts)
  await step('caminos')
  const { paths, roads, ends, slid } = joinPaving(park.paths, park.roads, paving)
  if (import.meta.env.DEV && ends + slid) console.info(`[parque] the ways meet the landmarks' paving: ${ends} dead ends carried on to it, ${slid} vertices slid under its edge`)
  return { park: { ...park, buildings, trees, points, water, paths, roads }, landmarks }
}

/** the park's data once loaded, the error that stopped it, or while loading the step it's on (shown on the page, so a
 *  phone that never gets there says where it stopped) */
export function useLoaded(): Loaded | Error | string {
  const [loaded, setLoaded] = useState<Loaded | Error | string>('datos')
  useEffect(() => {
    let live = true
    let ground: GroundMap | null = null
    const t0 = performance.now()
    // (a task's break after each, so the page shows it before the step's work starts)
    const step = (what: string) => {
      if (import.meta.env.DEV) console.info(`[parque] load: ${what} at ${Math.round(performance.now() - t0)} ms`)
      if (live) setLoaded(what)
      return new Promise<void>((resolve) => setTimeout(resolve, 0))
    }
    // an error thrown outside the chain below (a timer's, a module's) stops the load as well
    const fail = (e: unknown) => {
      console.error('[parque] failed to load', e)
      if (live) setLoaded(e instanceof Error ? e : new Error(String(e)))
    }
    const onError = (e: ErrorEvent) => fail(e.error ?? e.message)
    const onRejection = (e: PromiseRejectionEvent) => fail(e.reason)
    addEventListener('error', onError)
    addEventListener('unhandledrejection', onRejection)
    const cover = new Image()
    // its load, not decode(): Chrome holds a decode back while the page is hidden (a background tab, one driven over
    // CDP), so the park waited on it for ever; drawing it into coverClasses' canvas decodes it anyway
    const coverLoaded = new Promise<void>((resolve, reject) => {
      cover.onload = () => resolve()
      cover.onerror = () => reject(new Error(`the cover image didn't load (${coverUrl})`))
    })
    cover.src = coverUrl
    Promise.all([fetch(parkUrl).then((r) => r.json() as Promise<ParkData>), coverLoaded])
      .then(([raw]) => placeLandmarks(raw, step))
      .then(async ({ park, landmarks }) => {
        await step('suelo')
        if (!live) return
        ground = buildGroundMap(park, coverClasses(cover), landmarks.flatMap((l) => l.pads))
        setLoaded({ park, cover, ground, landmarks })
      })
      .catch(fail)
      .finally(() => {
        removeEventListener('error', onError)
        removeEventListener('unhandledrejection', onRejection)
      })
    return () => {
      live = false
      removeEventListener('error', onError)
      removeEventListener('unhandledrejection', onRejection)
      // the maps' textures go with the page
      ground?.dispose()
    }
  }, [])
  return loaded
}
