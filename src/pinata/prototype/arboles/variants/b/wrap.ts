// PROTOTYPE — variant B's wrapping: how a piñata maker covers a papier-mâché body in rows of fringed tissue.
// A wrapped part has an axis (a polyline from its base to its tip) and its own shape (a field). Rows go on from the base
// up, one every `pitch` along the axis: at each, rays from the axis outward find the part's outline in the plane across
// the axis, and a strip is glued round that outline. Its top edge lies on the body, then it's cut into a fringe that
// falls toward the base (hanging, where `hang` says so) and lifts off at the free edge, so each row covers the glued edge
// of the one below. Where another part covers this one (the crown over the trunk's top), the row is left off.
import * as THREE from 'three'
import { type Field, type V3, gradient } from '../../../paper/sdf'

export interface Wrap {
  /** this part's own shape (the rows find its outline) */
  field: Field
  /** base → tip */
  axis: V3[]
  /** how far out from the axis to start looking for the outline */
  rMax: number
  /** the rows: first and last position along the axis (m) */
  from: number
  to: number
  pitch: number
  /** strip length (m), maybe varying with the position along the axis (0..1) */
  drop: number | ((t: number) => number)
  /** the fringed part of the strip (0..1); the rest is glued down */
  cut: number
  /** how far the free edge lifts off the body (rad) */
  flare: number
  /** 0: the fringe follows the body; 1: it hangs straight down (toward the base) */
  hang: number
  /** target length of a strip's segment along the row (m) */
  seg: number
  /** the row colours, alternated (a piñata maker's shades) */
  palette: string[]
  /** fewer vertex rows across a strip (no curl) for thin parts */
  flat?: boolean
  seed: number
}

export interface Strips {
  pos: number[]
  col: number[]
  fr: number[]
  idx: number[]
}

export const newStrips = (): Strips => ({ pos: [], col: [], fr: [], idx: [] })

const rng = (seed: number) => {
  let s = seed * 7919 + 13
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/** a point and its (smoothed) direction along a polyline, at arc length s */
function along(axis: V3[], s: number): { p: THREE.Vector3; t: THREE.Vector3 } {
  const seg: { a: THREE.Vector3; d: THREE.Vector3; len: number }[] = []
  for (let i = 0; i < axis.length - 1; i++) {
    const a = new THREE.Vector3(...axis[i]!)
    const d = new THREE.Vector3(...axis[i + 1]!).sub(a)
    const len = d.length()
    seg.push({ a, d: d.normalize(), len })
  }
  let acc = 0
  for (let i = 0; i < seg.length; i++) {
    const g = seg[i]!
    if (s <= acc + g.len || i === seg.length - 1) {
      const u = Math.max(0, s - acc)
      const p = g.a.clone().addScaledVector(g.d, u)
      const t = g.d.clone()
      // ease the direction round a bend, so rows fan instead of jumping
      const ease = 0.25
      if (i > 0 && u < ease) t.lerp(seg[i - 1]!.d, 0.5 * (1 - u / ease))
      if (i < seg.length - 1 && g.len - u < ease) t.lerp(seg[i + 1]!.d, 0.5 * (1 - (g.len - u) / ease))
      return { p, t: t.normalize() }
    }
    acc += g.len
  }
  return { p: new THREE.Vector3(...axis[0]!), t: new THREE.Vector3(0, 1, 0) }
}

export const axisLength = (axis: V3[]) => {
  let l = 0
  for (let i = 0; i < axis.length - 1; i++) l += Math.hypot(axis[i + 1]![0] - axis[i]![0], axis[i + 1]![1] - axis[i]![1], axis[i + 1]![2] - axis[i]![2])
  return l
}

/** the outermost crossing of f along the ray, or -1 */
function outline(f: Field, o: THREE.Vector3, d: THREE.Vector3, rMax: number) {
  const step = Math.min(0.05, rMax / 12)
  let t = rMax
  if (f(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) < 0) return -1
  for (let k = 1; t > 0; k++) {
    t = Math.max(0, rMax - k * step)
    if (f(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) < 0) {
      let lo = t
      let hi = Math.min(rMax, t + step)
      for (let i = 0; i < 10; i++) {
        const m = (lo + hi) / 2
        if (f(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) < 0) lo = m
        else hi = m
      }
      return (lo + hi) / 2
    }
  }
  return -1
}

/** the first crossing into f walking from `o` along d, or -1 */
function firstHit(f: Field, o: THREE.Vector3, d: THREE.Vector3, max: number) {
  const step = 0.02
  if (f(o.x, o.y, o.z) < 0) return -1
  for (let t = step; t <= max; t += step) {
    if (f(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) < 0) {
      let lo = t - step
      let hi = t
      for (let i = 0; i < 10; i++) {
        const m = (lo + hi) / 2
        if (f(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) < 0) hi = m
        else lo = m
      }
      return (lo + hi) / 2
    }
  }
  return -1
}

/** move a point out of the whole body, to `clear` off its surface */
function clearOf(core: Field, p: THREE.Vector3, clear: number) {
  for (let i = 0; i < 3; i++) {
    const d = core(p.x, p.y, p.z)
    if (d >= clear) return
    const g = gradient(core, p.x, p.y, p.z, 0.01)
    p.x += g[0] * (clear - d)
    p.y += g[1] * (clear - d)
    p.z += g[2] * (clear - d)
  }
}

/**
 * Glues `w`'s rows into `out`. `core` is the whole body (strips stay outside it); `covers` are the other parts, where
 * a row is left off if its glued edge would be inside one.
 */
export function wrapRows(out: Strips, w: Wrap, core: Field, covers: Field[]) {
  const rand = rng(w.seed)
  const pal = w.palette.map((c) => new THREE.Color(c))
  const down = new THREE.Vector3()
  const n1 = new THREE.Vector3()
  const n2 = new THREE.Vector3()
  const dir = new THREE.Vector3()
  const nrm = new THREE.Vector3()
  const tan = new THREE.Vector3()
  const hangDir = new THREE.Vector3()
  const fdir = new THREE.Vector3()
  const span = w.to - w.from
  const vr = w.flat ? 3 : 4
  const frame = (s: number) => {
    const { p: o, t } = along(w.axis, s)
    const ref = Math.abs(t.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)
    const a = ref.clone().addScaledVector(t, -ref.dot(t)).normalize()
    return { o, t, a, b: new THREE.Vector3().crossVectors(t, a) }
  }
  const meanR = (s: number) => {
    const { o, a, b } = frame(s)
    let sum = 0
    let k = 0
    for (let i = 0; i < 8; i++) {
      const th = (i / 8) * Math.PI * 2
      const rr = outline(w.field, o, dir.copy(a).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th)), w.rMax)
      if (rr >= 0) {
        sum += rr
        k++
      }
    }
    return k ? sum / k : 0
  }
  // rows an even `pitch` apart over the body's surface (not along the axis), so a dome's top is as closely covered as its sides
  const rowsAt: number[] = []
  for (let s = w.from; s <= w.to + 1e-6; ) {
    rowsAt.push(s)
    const e = 0.04
    const dr = (meanR(Math.min(s + e, w.to + 0.04)) - meanR(Math.max(0, s - e))) / (2 * e)
    s += Math.max(w.pitch * 0.12, w.pitch / Math.sqrt(1 + dr * dr))
  }
  let lastS = -1
  let lastCapS = -1
  let maxR = 0
  let lastR = 0
  const row = (r: number, s: number, cap: boolean) => {
    // the top knot is fringe almost from its middle, a little tuft
    const cutR = cap ? 0.9 : w.cut
    const tRow = span > 0 ? Math.min(1, (s - w.from) / span) : 0
    const drop0 = typeof w.drop === 'number' ? w.drop : w.drop(tRow)
    // the top knot: one last strip glued round the very top, its fringe fanning out over the last row's glued edge
    const drop = cap ? Math.max(drop0, lastR * 1.4) : drop0
    const { o, t, a: fa, b: fb } = frame(s)
    down.copy(t).negate()
    n1.copy(fa)
    n2.copy(fb)
    const ray = (a: number) => dir.copy(n1).multiplyScalar(Math.cos(a)).addScaledVector(n2, Math.sin(a))
    // measure the outline roughly, then cut the row into even segments
    let perim = 0
    let prev: THREE.Vector3 | null = null
    let first: THREE.Vector3 | null = null
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2
      const rr = outline(w.field, o, ray(a), w.rMax)
      if (rr < 0) continue
      const q = o.clone().addScaledVector(dir, rr)
      if (prev) perim += q.distanceTo(prev)
      else first = q
      prev = q
    }
    if (prev && first) perim += prev.distanceTo(first)
    if (!cap && perim < 0.05) return
    // near the top the rows get too small to cut: the top knot covers from here
    const rNow = perim / (Math.PI * 2)
    if (!cap) maxR = Math.max(maxR, rNow)
    if (!cap && lastS >= 0 && rNow < Math.max(1.5 * w.seg, 0.6 * drop) && rNow < maxR * 0.4) {
      lastS = Infinity
      return
    }
    if (!cap && lastS === Infinity) return
    if (!cap) {
      lastS = s
      lastCapS = s
      lastR = perim / (Math.PI * 2)
    }
    // the very top: dropping onto the body from above the last row
    const above = o.clone().addScaledVector(t, lastR + 0.3)
    const apexAt = cap ? firstHit(w.field, above, down, lastR + 0.6) : -1
    if (cap && apexAt < 0) return
    const apex = above.clone().addScaledVector(down, apexAt)
    const n = cap ? Math.max(8, Math.round((lastR * Math.PI * 2) / w.seg)) : Math.max(6, Math.round(perim / w.seg))
    const phase = rand() * Math.PI * 2
    const color = pal[r % pal.length]!.clone().multiplyScalar(0.95 + rand() * 0.1)
    const rowSeed = rand()
    const lift0 = 0.01 + (r % 2) * 0.006
    // columns of the strip: glued top, where the cuts start, (mid-fringe), free edge
    const cols: (number | null)[] = []
    let u = 0
    let last: THREE.Vector3 | null = null
    for (let k = 0; k <= n; k++) {
      const a = phase + (k / n) * Math.PI * 2
      const rr = cap ? 0 : outline(w.field, o, ray(a), w.rMax)
      if (cap) ray(a)
      if (rr < 0) {
        cols.push(null)
        last = null
        continue
      }
      const P = cap ? apex.clone() : o.clone().addScaledVector(dir, rr)
      if (cap) u = (k / n) * Math.PI * 2 * lastR
      else if (last) u += P.distanceTo(last)
      last = P
      const g = gradient(w.field, P.x, P.y, P.z, 0.01)
      nrm.set(...g)
      // hidden under another part: leave this bit of the row off
      let covered = false
      for (const c of covers) if (c(P.x, P.y, P.z) < -0.02) covered = true
      if (covered) {
        cols.push(null)
        continue
      }
      // down the body, toward the base
      tan.copy(cap ? dir : down).addScaledVector(nrm, -(cap ? dir : down).dot(nrm))
      if (tan.lengthSq() < 1e-4) tan.copy(dir)
      tan.normalize()
      hangDir.copy(tan).lerp(down, cap ? 0 : w.hang).normalize()
      // the fringe's way: hanging, tipped out by `lift`, and never lying flatter on the body than half of that (on a
      // dome's top, where hanging would push it into the body, it still stands off, so its cuts show)
      const lifted = (out: THREE.Vector3, lift: number) => {
        out.copy(hangDir).multiplyScalar(Math.cos(lift)).addScaledVector(nrm, Math.sin(lift)).normalize()
        const min = Math.sin(lift * 0.6)
        const k = out.dot(nrm)
        if (k < min) out.addScaledVector(nrm, min - k).normalize()
        return out
      }
      const g0 = drop * (1 - cutR)
      const flare = (cap ? Math.max(0.4, w.flare) : w.flare) * (0.8 + rand() * 0.4)
      const v0 = P.clone().addScaledVector(nrm, lift0)
      clearOf(core, v0, lift0)
      const v1 = v0.clone().addScaledVector(tan, g0)
      clearOf(core, v1, lift0 + 0.004)
      const pts = [v0, v1]
      const fl = drop * cutR
      if (vr === 4) {
        lifted(fdir, flare * 0.45)
        const v2 = v1.clone().addScaledVector(fdir, fl * 0.5)
        clearOf(core, v2, lift0 + 0.01)
        lifted(fdir, flare)
        const v3 = v2.clone().addScaledVector(fdir, fl * 0.5)
        clearOf(core, v3, lift0 + 0.02)
        pts.push(v2, v3)
      } else {
        lifted(fdir, flare * 0.7)
        const v2 = v1.clone().addScaledVector(fdir, fl)
        clearOf(core, v2, lift0 + 0.015)
        pts.push(v2)
      }
      const vs = vr === 4 ? [0, 1 - cutR, 1 - cutR / 2, 1] : [0, 1 - cutR, 1]
      if (cap) {
        // the top knot drapes over the dome: each point dropped onto the body from above, the tips lifting a little
        const extra = vr === 4 ? [0, 0.006, 0.03, 0.07] : [0, 0.006, 0.06]
        for (let i = 1; i < vr; i++) {
          const q = apex.clone().addScaledVector(dir, drop * vs[i]!).addScaledVector(t, 1)
          const hit = firstHit(w.field, q, down, 3)
          if (hit < 0) continue
          q.addScaledVector(down, hit)
          const gq = gradient(w.field, q.x, q.y, q.z, 0.01)
          pts[i]!.set(q.x + gq[0] * (lift0 + extra[i]!), q.y + gq[1] * (lift0 + extra[i]!), q.z + gq[2] * (lift0 + extra[i]!))
          clearOf(core, pts[i]!, lift0)
        }
      }
      // under the row above it's darker; the free edge catches the light
      const shade = cap ? [0.85, 0.9, 1.0, 1.08] : vr === 4 ? [0.6, 0.82, 0.98, 1.08] : [0.6, 0.85, 1.06]
      const base = out.pos.length / 3
      pts.forEach((q, i) => {
        out.pos.push(q.x, q.y, q.z)
        out.col.push(color.r * shade[i]!, color.g * shade[i]!, color.b * shade[i]!)
        out.fr.push(u, vs[i]!, 1 - cutR, rowSeed)
      })
      cols.push(base)
    }
    // the quads between neighbouring columns, wound to face outward
    const A = new THREE.Vector3()
    const B = new THREE.Vector3()
    const C = new THREE.Vector3()
    const m = new THREE.Vector3()
    for (let k = 0; k < n; k++) {
      const c0 = cols[k]
      const c1 = cols[k + 1]
      if (c0 == null || c1 == null) continue
      for (let i = 0; i < vr - 1; i++) {
        const a = c0 + i
        const b = c1 + i
        const c = c1 + i + 1
        const d = c0 + i + 1
        // the quad's normal from its diagonals (robust where a cap's top edge shrinks to a point)
        A.fromArray(out.pos, c * 3).sub(B.fromArray(out.pos, a * 3))
        C.fromArray(out.pos, b * 3).sub(B.fromArray(out.pos, d * 3))
        m.crossVectors(C, A)
        // outward = away from the axis point
        A.fromArray(out.pos, a * 3).sub(o)
        if (m.dot(A) >= 0) out.idx.push(a, b, c, a, c, d)
        else out.idx.push(a, c, b, a, d, c)
      }
    }
  }
  rowsAt.forEach((s, r) => row(r, s, false))
  if (lastS >= 0) row(rowsAt.length, lastCapS, true)
}

/** the merged strips as one geometry */
export function stripGeometry(s: Strips) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3))
  g.setAttribute('fr', new THREE.Float32BufferAttribute(s.fr, 4))
  g.setIndex(s.idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
