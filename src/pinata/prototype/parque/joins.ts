// PROTOTYPE — the park's paths and roads meet a landmark's paving cleanly (the user: "roads dont connect cleanly with
// the pavement of buildings"). OSM's ways end where their mappers stopped and run where the real kerbs are, not where a
// blueprint lays its plazas and lots, so the park drew strips of lawn between the two. Two fixes, on the data, before
// the ground map is built:
//   ends   a way's end that is a dead end (no other way's vertex within JOIN m, and not on another way) and points at
//          a landmark's ground paving within REACH m is carried on along its last segment into it, TUCK m past its half
//          width, so its round cap lies under the paving's edge whatever the angle it meets it at
//   slivers a path's vertex just outside the paving (its edge within HUG m of it: Horno 3's paths along its plaza's
//          sides, half a metre off) slides straight toward it until the path's edge is TUCK m under it (a segment
//          that runs along the paving is first given a vertex every STEP m, so a long straight run slides too; those that
//          didn't move, and aren't next to one that did, go again). A vertex several
//          paths share moves as one (by its position), so no junction comes apart; roads (the city's streets, whose
//          kerbs the landmarks' lots were laid to) and any vertex a road shares stay put.
// Ends already on the paving, ends pointing past it, and ways further off are left as they are.
import type { XZ } from './geo'

/** a dead end has no other way's vertex this close (m) */
const JOIN = 1
/** how far a dead end is carried on to reach the paving (m) */
const REACH = 25
/** how far past its half width a way runs under the paving's edge (m) */
const TUCK = 0.5
/** a path whose edge comes this close to the paving (m) is slid under it: a sliver of lawn (Horno 3's are 0.5–1.1 m),
 *  not a verge (a strip of lawn a couple of metres wide between a path and a plaza reads as meant) */
const HUG = 1.25
/** a segment running that close is given a vertex this often (m) */
const STEP = 2

interface Way {
  line: XZ[]
  width: number
}

const inRing = (r: readonly XZ[], x: number, z: number) => {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (r[i]![1] > z !== r[j]![1] > z && x < ((r[j]![0] - r[i]![0]) * (z - r[i]![1])) / (r[j]![1] - r[i]![1]) + r[i]![0]) c = !c
  return c
}

/** the nearest point of a segment to (x, z) */
function nearestOn(x: number, z: number, [ax, az]: XZ, [bx, bz]: XZ): XZ {
  const ex = bx - ax
  const ez = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
  return [ax + t * ex, az + t * ez]
}

/** where a ray from (x, z) along (dx, dz) (unit) first crosses a ring's edge, as its distance; Infinity if it doesn't */
function rayToRing(r: readonly XZ[], x: number, z: number, dx: number, dz: number) {
  let best = Infinity
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, az] = r[j]!
    const [bx, bz] = r[i]!
    const ex = bx - ax
    const ez = bz - az
    const den = dx * ez - dz * ex
    if (Math.abs(den) < 1e-9) continue
    const t = ((ax - x) * ez - (az - z) * ex) / den
    const s = ((ax - x) * dz - (az - z) * dx) / den
    if (t > 0 && s >= 0 && s <= 1) best = Math.min(best, t)
  }
  return best
}

/**
 * The paths and roads with their dead ends carried on to the paving and their slivers closed (see the header); new
 * objects only for the ways it changed, and how many ends and vertices it moved.
 */
export function joinPaving<P extends Way, R extends Way>(paths: readonly P[], roads: readonly R[], paving: readonly (readonly XZ[])[]) {
  const all: Way[] = [...paths, ...roads]
  if (!paving.length) return { paths: [...paths], roads: [...roads], ends: 0, slid: 0 }
  const onPaving = (x: number, z: number) => paving.some((r) => inRing(r, x, z))
  const key = (p: XZ) => `${p[0]},${p[1]}`
  const toPaving = (x: number, z: number) => {
    let best: XZ | null = null
    let d = Infinity
    for (const r of paving)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const q = nearestOn(x, z, r[j]!, r[i]!)
        const dq = Math.hypot(q[0] - x, q[1] - z)
        if (dq < d) [d, best] = [dq, q]
      }
    return { d, best }
  }
  // the paths' segments that run along the paving, a vertex every STEP m
  const box = paving.flat().reduce<[number, number, number, number]>((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity])
  const dense = paths.map((w) => {
    const half = w.width / 2
    const out: XZ[] = [w.line[0]!]
    for (let i = 1; i < w.line.length; i++) {
      const [a, b] = [w.line[i - 1]!, w.line[i]!]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const n = Math.ceil(len / STEP)
      const reach = half + HUG + len
      const nearBox = Math.max(a[0], b[0]) > box[0] - reach && Math.min(a[0], b[0]) < box[2] + reach && Math.max(a[1], b[1]) > box[1] - reach && Math.min(a[1], b[1]) < box[3] + reach
      let runs = false
      if (nearBox && n > 1) for (let k = 0; k <= n && !runs; k++) runs = toPaving(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n).d < half + HUG
      if (runs) for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
      out.push(b)
    }
    return out.length === w.line.length ? w : { ...w, line: out }
  })

  // slivers: each path vertex (by position) outside the paving whose widest path's edge comes within HUG of it
  const widest = new Map<string, number>()
  for (const w of dense) for (const p of w.line) widest.set(key(p), Math.max(widest.get(key(p)) ?? 0, w.width / 2))
  for (const w of roads) for (const p of w.line) widest.delete(key(p))
  const moved = new Map<string, XZ>()
  for (const [k, half] of widest) {
    const [x, z] = k.split(',').map(Number) as XZ
    if (onPaving(x, z)) continue
    const { d, best } = toPaving(x, z)
    if (!best || d - half > HUG || d <= half - TUCK) continue
    const k2 = (d - (half - TUCK)) / d
    moved.set(k, [x + (best[0] - x) * k2, z + (best[1] - z) * k2])
  }
  const original = new Set(paths.flatMap((w) => w.line.map(key)))
  const slide = (w: Way) => {
    if (!w.line.some((p) => moved.has(key(p)))) return w.line
    const hit = w.line.map((p) => moved.has(key(p)))
    return w.line.filter((p, i) => original.has(key(p)) || hit[i] || hit[i - 1] || hit[i + 1]).map((p) => moved.get(key(p)) ?? p)
  }
  const lines = [...dense, ...roads].map(slide)

  // ends: the vertices of every way bucketed on a JOIN grid, to tell a junction from a dead end
  const cell = (x: number, z: number) => `${Math.floor(x / JOIN)},${Math.floor(z / JOIN)}`
  const nodes = new Map<string, { p: XZ; w: number }[]>()
  lines.forEach((l, w) => {
    for (const p of l) {
      const c = cell(p[0], p[1])
      const list = nodes.get(c)
      if (list) list.push({ p, w })
      else nodes.set(c, [{ p, w }])
    }
  })
  const joined = (p: XZ, self: number) => {
    const cx = Math.floor(p[0] / JOIN)
    const cz = Math.floor(p[1] / JOIN)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) for (const q of nodes.get(`${cx + i},${cz + j}`) ?? []) if (q.w !== self && Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < JOIN) return true
    // on another way's body (a service road ending in the avenue it turns into)
    return lines.some((l, w) => {
      if (w === self) return false
      const half = all[w]!.width / 2
      for (let i = 1; i < l.length; i++) {
        const q = nearestOn(p[0], p[1], l[i - 1]!, l[i]!)
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < half) return true
      }
      return false
    })
  }
  let ends = 0
  const out = lines.map((line0, w) => {
    let line = line0
    if (line.length < 2) return line
    for (const first of [true, false]) {
      const n = line.length
      const end = first ? line[0]! : line[n - 1]!
      const prev = first ? line[1]! : line[n - 2]!
      if (onPaving(end[0], end[1]) || joined(end, w)) continue
      const len = Math.hypot(end[0] - prev[0], end[1] - prev[1])
      if (len < 1e-6) continue
      const dx = (end[0] - prev[0]) / len
      const dz = (end[1] - prev[1]) / len
      const t = Math.min(...paving.map((r) => rayToRing(r, end[0], end[1], dx, dz)))
      if (t > REACH) continue
      const k = t + all[w]!.width / 2 + TUCK
      const to: XZ = [end[0] + dx * k, end[1] + dz * k]
      line = first ? [to, ...line] : [...line, to]
      ends++
    }
    return line
  })
  // a way neither slid nor carried on keeps its own line (a path's added vertices go again)
  const base = [...dense, ...roads].map((w) => w.line)
  const back = <W extends Way>(w: W, i: number): W => (out[i] === base[i] ? w : { ...w, line: out[i]! })
  return { paths: paths.map((w, i) => back(w, i)), roads: roads.map((w, i) => back(w, paths.length + i)), ends, slid: moved.size }
}
