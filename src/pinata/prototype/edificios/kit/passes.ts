// PROTOTYPE — the building kit's passes over a blueprint's parts, run once as its PARTS are made
// (`joinRails(openRails(joinWalkways(parts)))`): walkways meet their decks flush, the decks' railings open where a flight
// or a walkway comes in, and the flights' handrails end in the openings' posts (one post where two railings end).
// A walkway is a railed deck whose id says catwalk, bridge or walk (WALKWAY), open (unrailed) at its two ends.
import { type Deck, type Handrail, type Part, type Stair, type V2, type V3, cornerPosts } from './parts'
import { polyDist } from './geometry'


/** a walkway: a railed deck open at both ends (the stove bridges, the catwalk, the arm's gallery) */
export const WALKWAY = /catwalk|bridge|walk/

/** where segment a → b crosses segment p → q: s along a → b, u along p → q, and the sine of the angle between them */
export function cross2(a: V2, b: V2, p: V2, q: V2) {
  const r: V2 = [b[0] - a[0], b[1] - a[1]]
  const e: V2 = [q[0] - p[0], q[1] - p[1]]
  const den = r[0] * e[1] - r[1] * e[0]
  if (Math.abs(den) < 1e-9) return undefined
  const s = ((p[0] - a[0]) * e[1] - (p[1] - a[1]) * e[0]) / den
  const u = ((p[0] - a[0]) * r[1] - (p[1] - a[1]) * r[0]) / den
  if (s < 0 || s > 1 || u < 0 || u > 1) return undefined
  return { s, u, sin: Math.abs(den) / (Math.hypot(...r) * Math.hypot(...e)) }
}

/**
 * A walkway meets the decks at its level flush: each open end is trimmed back along its sides to the edge of the deck
 * it runs onto, so no two slabs overlap (their coplanar tops flickered, and the walkway's rails ran on over the deck,
 * past and through its railing, into the stair tower's lattice) and its side rails stop where that deck's railing
 * takes over (openRails opens the deck's railing exactly as wide as the walkway, so the two meet at the corners).
 */
export function joinWalkways(parts: Part[]): Part[] {
  const inPoly = (poly: V2[], x: number, z: number) => polyDist(poly, x, z) < 0
  return parts.map((w) => {
    if (w.kind !== 'deck' || !WALKWAY.test(w.id) || !Array.isArray(w.rails) || w.outline.length !== 4) return w
    const n = 4
    const out = w.outline.map((q) => [q[0], q[1]] as V2)
    for (let e = 0; e < n; e++) {
      if (w.rails[e]) continue
      const i = e
      const j = (e + 1) % n
      const mid: V2 = [(w.outline[i]![0] + w.outline[j]![0]) / 2, (w.outline[i]![1] + w.outline[j]![1]) / 2]
      const on = parts.find((d): d is Deck => d !== w && d.kind === 'deck' && Math.abs(d.y - w.y) < 0.05 && inPoly(d.outline, mid[0], mid[1]))
      if (!on) continue
      // each end corner slides along its side to where the side enters that deck (back, or on a little if it stops
      // short of it)
      for (const [k, from] of [[i, (i + n - 1) % n], [j, (j + 1) % n]] as const) {
        const a = w.outline[from]!
        const b0 = w.outline[k]!
        if (inPoly(on.outline, a[0], a[1])) continue
        // (marched in 2 cm steps, then halved down to the edge: a corner may sit right on it)
        const len = Math.hypot(b0[0] - a[0], b0[1] - a[1])
        const at = (t: number): V2 => [a[0] + (b0[0] - a[0]) * t, a[1] + (b0[1] - a[1]) * t]
        const touches = (t: number) => polyDist(on.outline, ...at(t)) <= 1e-4
        const step = 0.02 / len
        const end = 1 + 0.5 / len
        let t = step
        while (t <= end && !touches(t)) t += step
        if (t > end) continue
        let lo = t - step
        for (let it = 0; it < 24; it++) {
          const m = (lo + t) / 2
          if (touches(m)) t = m
          else lo = m
        }
        out[k] = at(t)
      }
    }
    return { ...w, outline: out }
  })
}

/** where the (endless) line a → b crosses the line through p → q: the fraction along p → q (NaN when parallel) */
export function lineAt(p: V2, q: V2, a: V2, b: V2) {
  const r: V2 = [b[0] - a[0], b[1] - a[1]]
  const e: V2 = [q[0] - p[0], q[1] - p[1]]
  const den = r[0] * e[1] - r[1] * e[0]
  if (Math.abs(den) < 1e-9) return NaN
  return ((p[0] - a[0]) * r[1] - (p[1] - a[1]) * r[0]) / den
}

/** a flight's plan: its direction, the square to it, its half-width, and its two side lines (the stringers', where the
 *  handrails stand) run on `ext` m past each end */
export function flightPlan(st: Stair, ext = 0) {
  const d2: V2 = [st.to[0] - st.from[0], st.to[2] - st.from[2]]
  const l = Math.hypot(...d2)
  const u: V2 = [d2[0] / l, d2[1] / l]
  const side: V2 = [-u[1], u[0]]
  const hw = st.width / 2
  const line = (s: number, t: number): V2 => [st.from[0] + u[0] * t + side[0] * s * hw, st.from[2] + u[1] * t + side[1] * s * hw]
  return { u, side, hw, l, sides: [-1, 1].map((s) => [line(s, -ext), line(s, l + ext)] as [V2, V2]) }
}

/**
 * Where a stair or a walkway comes onto a railed deck, the deck's railing is cut open: the edge it crosses is split
 * and the piece across the opening loses its rail (a flight crossing the edge at rail height, or a walkway at the
 * deck's level). So no railing ever runs across a stair head or a bridge's mouth. A flight's opening runs exactly from
 * where one of its side lines crosses the edge to where the other does, so the deck's railing ends in a post right
 * where the flight's handrail meets it (joinRails); a walkway's is as wide as the walkway.
 */
export function openRails(parts: Part[]): Part[] {
  const walkways = parts.filter((w): w is Deck => w.kind === 'deck' && WALKWAY.test(w.id) && Array.isArray(w.rails))
  return parts.map((d) => {
    if (d.kind !== 'deck' || d.rails === false) return d
    const n = d.outline.length
    const flags = d.outline.map((_, i) => (Array.isArray(d.rails) ? !!d.rails[i] : true))
    const cuts: { edge: number; u0: number; u1: number }[] = []
    const cut = (a: V2, b: V2, half: number, yAt?: (s: number) => number, sides?: [V2, V2][]) => {
      for (let i = 0; i < n; i++) {
        if (!flags[i]) continue
        const p = d.outline[i]!
        const q = d.outline[(i + 1) % n]!
        const hit = cross2(a, b, p, q)
        if (!hit) continue
        if (yAt) {
          const y = yAt(hit.s)
          if (y < d.y - 0.3 || y > d.y + 1.2) continue
        }
        const du = Math.min(3 * half, half / Math.max(hit.sin, 0.2)) / Math.hypot(q[0] - p[0], q[1] - p[1])
        let [u0, u1] = [hit.u - du, hit.u + du]
        // (a flight: from one side line's crossing to the other's)
        const us = (sides ?? []).map(([sa, sb]) => lineAt(p, q, sa, sb))
        if (us.length && us.every(Number.isFinite)) [u0, u1] = [Math.min(...us), Math.max(...us)]
        cuts.push({ edge: i, u0: Math.max(0, u0), u1: Math.min(1, u1) })
      }
    }
    for (const st of parts) {
      if (st.kind !== 'stair') continue
      // the flight's plan line, run on half a metre past each end
      const d2: V2 = [st.to[0] - st.from[0], st.to[2] - st.from[2]]
      const l = Math.hypot(...d2)
      const ext = 0.5 / l
      const a: V2 = [st.from[0] - d2[0] * ext, st.from[2] - d2[1] * ext]
      const b: V2 = [st.to[0] + d2[0] * ext, st.to[2] + d2[1] * ext]
      cut(a, b, st.width / 2, (s) => st.from[1] + (st.to[1] - st.from[1]) * (s * (1 + 2 * ext) - ext), flightPlan(st, 0.5).sides)
    }
    for (const w of walkways) {
      if (w === d || Math.abs(w.y - d.y) > 0.3) continue
      // its centre line, from the middle of one open end to the other's, run on a metre each way
      const open = w.outline.map((_, i) => i).filter((i) => !(w.rails as boolean[])[i])
      if (open.length !== 2) continue
      const mid = (i: number): V2 => {
        const p = w.outline[i]!
        const q = w.outline[(i + 1) % w.outline.length]!
        return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      }
      // an open end lying along one of this deck's railed edges (joinWalkways trimmed it flush): the opening is exactly
      // that end
      let flush = false
      for (const k of open) {
        const P = w.outline[k]!
        const Q = w.outline[(k + 1) % w.outline.length]!
        for (let i = 0; i < n; i++) {
          if (!flags[i]) continue
          const p = d.outline[i]!
          const q = d.outline[(i + 1) % n]!
          const e: V2 = [q[0] - p[0], q[1] - p[1]]
          const l2 = e[0] * e[0] + e[1] * e[1]
          const along = (x: V2) => ((x[0] - p[0]) * e[0] + (x[1] - p[1]) * e[1]) / l2
          const off = (x: V2) => Math.abs((x[0] - p[0]) * e[1] - (x[1] - p[1]) * e[0]) / Math.sqrt(l2)
          const [uP, uQ] = [along(P), along(Q)]
          if (off(P) > 0.02 || off(Q) > 0.02 || Math.min(1, Math.max(uP, uQ)) - Math.max(0, Math.min(uP, uQ)) < 1e-3) continue
          cuts.push({ edge: i, u0: Math.max(0, Math.min(uP, uQ)), u1: Math.min(1, Math.max(uP, uQ)) })
          flush = true
        }
      }
      if (flush) continue
      const [m0, m1] = [mid(open[0]!), mid(open[1]!)]
      const u: V2 = [m1[0] - m0[0], m1[1] - m0[1]]
      const ul = Math.hypot(...u)
      // (its half-width: from the centre line square to a side)
      const side = w.outline[(open[0]! + 1) % w.outline.length]!
      const half = Math.abs((side[0] - m0[0]) * u[1] - (side[1] - m0[1]) * u[0]) / ul
      cut([m0[0] - u[0] / ul, m0[1] - u[1] / ul], [m1[0] + u[0] / ul, m1[1] + u[1] / ul], half)
    }
    if (!cuts.length) return d
    const outline: V2[] = []
    const rails: boolean[] = []
    for (let i = 0; i < n; i++) {
      const p = d.outline[i]!
      const q = d.outline[(i + 1) % n]!
      const at = (u: number): V2 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]
      // this edge's openings, merged, in order
      const mine = cuts.filter((c) => c.edge === i).sort((x, y) => x.u0 - y.u0)
      const spans: [number, number][] = []
      for (const c of mine) {
        const last = spans[spans.length - 1]
        if (last && c.u0 <= last[1]) last[1] = Math.max(last[1], c.u1)
        else spans.push([c.u0, c.u1])
      }
      outline.push(p)
      let u = 0
      for (const [u0, u1] of spans) {
        if (u0 > u + 1e-4) {
          rails.push(flags[i]!)
          outline.push(at(u0))
        } else if (outline.length > 1 && u0 <= 1e-4) {
          // the opening starts at the corner
        }
        rails.push(false)
        if (u1 < 1 - 1e-4) outline.push(at(u1))
        u = u1
      }
      if (u < 1 - 1e-4) rails.push(flags[i]!)
    }
    return { ...d, outline, rails }
  })
}


/** how close a handrail's end must come to a deck's post to end in it (m), and how far a short level return reaches */
export const POST_JOIN = 0.03
export const RETURN_REACH = 0.3

/**
 * The railings join up. A flight's handrails run from post to post: where the flight leaves the deck at its foot to
 * where it reaches the deck at its head, each side ending in the post the deck's railing opening (openRails) stands
 * there, at the same height over the same floor; on the ground (or a deck without railings) the flight stands its own
 * end posts; where a deck's post stands a few cm off the handrail's line along the edge (a stairwell a hand wider than
 * its flight), a short level return carries the handrail to it. And where two railings end on the same spot (a walkway's
 * side rail at a deck's opening, a landing's railing running on from a bridge's), one post serves both: the walkway's
 * (or the later part's) is left out.
 */
export function joinRails(parts: Part[]): Part[] {
  const railed = parts.filter((d): d is Deck => d.kind === 'deck' && d.rails !== false)
  const posts = new Map(railed.map((d) => [d, cornerPosts(d).map((i) => d.outline[i]!)]))
  const out = parts.map((p): Part => {
    if (p.kind !== 'stair' || p.rails === false) return p
    const { u, side, hw, l } = flightPlan(p)
    const ends = ([p.from, p.to] as const).map((end, k) => {
      const dir = k === 0 ? 1 : -1
      const deck = railed.find((d) => Math.abs(d.y - end[1]) < 0.05 && polyDist(d.outline, end[0], end[2]) <= 0.05)
      const own = (s: number) => ({ at: [end[0] + side[0] * s * hw, end[1], end[2] + side[1] * s * hw] as V3, post: true, ret: null as V3 | null })
      if (!deck) return [own(-1), own(1)]
      // the edge the flight leaves the deck by: its middle line's crossing nearest the end, toward the other end
      const a: V2 = [end[0] - u[0] * dir * 0.5, end[2] - u[1] * dir * 0.5]
      const b: V2 = [end[0] + u[0] * dir * l, end[2] + u[1] * dir * l]
      const n = deck.outline.length
      let best: { i: number; s: number } | null = null
      for (let i = 0; i < n; i++) {
        const hit = cross2(a, b, deck.outline[i]!, deck.outline[(i + 1) % n]!)
        if (hit && (!best || Math.abs(hit.s * (l + 0.5) - 0.5) < Math.abs(best.s * (l + 0.5) - 0.5))) best = { i, s: hit.s }
      }
      if (!best) return [own(-1), own(1)]
      const P = deck.outline[best.i]!
      const Q = deck.outline[(best.i + 1) % n]!
      return [-1, 1].map((s) => {
        const o: V2 = [end[0] + side[0] * s * hw, end[2] + side[1] * s * hw]
        const t = lineAt(P, Q, o, [o[0] + u[0], o[1] + u[1]])
        if (!Number.isFinite(t)) return own(s)
        const at: V3 = [P[0] + (Q[0] - P[0]) * t, deck.y, P[1] + (Q[1] - P[1]) * t]
        // the deck's posts: one right there carries it; one a little off along the edge takes a return
        let near: V2 | null = null
        let dn = Infinity
        for (const q of posts.get(deck)!) {
          const dq = Math.hypot(q[0] - at[0], q[1] - at[2])
          if (dq < dn) [near, dn] = [q, dq]
        }
        if (near && dn <= POST_JOIN) return { at, post: false, ret: null }
        // (a return runs along the edge's line)
        const onEdge = !!near && Math.abs((near[0] - P[0]) * (Q[1] - P[1]) - (near[1] - P[1]) * (Q[0] - P[0])) / Math.hypot(Q[0] - P[0], Q[1] - P[1]) < POST_JOIN
        if (near && dn <= RETURN_REACH && onEdge) return { at, post: false, ret: [near[0], deck.y, near[1]] as V3 }
        return { at, post: true, ret: null }
      })
    })
    const hand = (k: 0 | 1): Handrail => {
      const [f, h] = [ends[0]![k]!, ends[1]![k]!]
      return { foot: f.at, head: h.at, posts: [f.post ? f.at : null, h.post ? h.at : null], returns: [f.ret, h.ret] }
    }
    return { ...p, handrails: [hand(0), hand(1)] }
  })
  // two flights side by side (a switchback's) end their inner handrails a hand apart on the same landing edge: one post
  // between them carries both
  const own = out.flatMap((p) => (p.kind === 'stair' && p.handrails ? p.handrails.flatMap((h) => [0, 1].map((e) => ({ h, e }))) : [])).filter(({ h, e }) => h.posts[e])
  own.forEach(({ h, e }, i) => {
    const q = h.posts[e]
    if (!q) return
    for (const o of own.slice(i + 1)) {
      const r = o.h.posts[o.e]
      if (r && o.h !== h && Math.abs(r[1] - q[1]) < 0.02 && Math.hypot(r[0] - q[0], r[2] - q[2]) < 0.2) {
        h.posts[e] = [(q[0] + r[0]) / 2, q[1], (q[2] + r[2]) / 2]
        o.h.posts[o.e] = null
        break
      }
    }
  })
  // one post where two railings end together
  const shared = new Map<Deck, Set<number>>()
  railed.forEach((d, i) => {
    for (const e of railed.slice(i + 1)) {
      if (Math.abs(d.y - e.y) > 0.05) continue
      // (the walkway gives its post up to the deck; else the later part)
      const [keep, give] = WALKWAY.test(e.id) && !WALKWAY.test(d.id) ? [d, e] : WALKWAY.test(d.id) && !WALKWAY.test(e.id) ? [e, d] : [d, e]
      for (const gi of cornerPosts(give)) {
        const g = give.outline[gi]!
        if (cornerPosts(keep).some((ki) => Math.hypot(keep.outline[ki]![0] - g[0], keep.outline[ki]![1] - g[1]) <= POST_JOIN)) {
          const set = shared.get(give) ?? new Set<number>()
          set.add(gi)
          shared.set(give, set)
        }
      }
    }
  })
  return out.map((p) => (p.kind === 'deck' && shared.has(p) ? { ...p, sharedPosts: [...shared.get(p)!].sort((x, y) => x - y) } : p))
}
