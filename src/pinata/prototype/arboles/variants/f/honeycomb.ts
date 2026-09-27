// PROTOTYPE — variant F's honeycomb tissue paper (papel panal): a ball, dome, teardrop, cone or fan is a stack of thin
// tissue sheets that share a spine (the axis) and are fanned open round it. Each sheet is glued to its neighbours along
// lines across it, alternately to the one before and the one after, so opened it zig-zags between them: at the surface
// the sheets' edges draw the lattice of diamond cells that is the honeycomb's signature, each cell a tube running in to
// the spine. Every sheet is one strip of quads from the spine out to the rim (it's flat radially), zig-zagging along the
// spine; all of them are merged into one geometry per tree. Lit as tissue: each facet by its own normal (the lattice
// catches the light cell by cell), blended with the shape's outward normal (so a ball still reads round), shadowed
// deep toward the spine and glowing a little (thin paper lets light through).
import * as THREE from 'three'
import type { V3 } from '../../../paper/sdf'

export interface Comb {
  /** the point on the spine where u = 0 */
  origin: V3
  /** the spine's direction (unit) */
  axis: V3
  /** the direction at angle 0, roughly perpendicular to the spine */
  ref: V3
  /** the outline, as (u along the spine, radius) nodes in increasing u; each node is a glue line (a zig or a zag) */
  profile: [number, number][]
  /** the angle the sheets are fanned over (rad); a full turn for a ball */
  arc: [number, number]
  /** how many sheets (even for a full turn, so the zig-zag closes) */
  sheets: number
  /** the tissue colours, one picked per sheet */
  colors: THREE.Color[]
  /** how dark the tissue gets deep at the spine (0 black, 1 as bright as the rim) */
  deep?: number
  /** each glue strip's width, as a fraction of the glue lines' spacing (0: diamond cells) */
  glue?: number
  /** each facet one triangle to the spine instead of a quad (half the triangles; default) */
  wedge?: boolean
  rand: () => number
}

/** a small flat paper piece (a flower): a fan of triangles round a centre, with its own colours */
export interface Fan {
  centre: V3
  /** the ring round it */
  ring: V3[]
  centreColor: THREE.Color
  ringColor: THREE.Color
  /** its outward normal */
  n: V3
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

export class CombBuilder {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  out: number[] = []
  cell: number[] = []

  /** `depth`: 0 at the paper's edge → 1 deep at the spine; `deep`: how dark it gets there */
  private vert(p: V3, n: V3, c: THREE.Color, o: V3, depth = 0, deep = 1) {
    this.pos.push(...p)
    this.nor.push(...n)
    this.col.push(c.r, c.g, c.b)
    this.out.push(...o)
    this.cell.push(depth, deep)
  }

  add(c: Comb) {
    const a = norm(c.axis)
    const e1 = norm(sub(c.ref, [a[0] * dot(c.ref, a), a[1] * dot(c.ref, a), a[2] * dot(c.ref, a)]))
    const e2 = cross(a, e1)
    const full = Math.abs(c.arc[1] - c.arc[0] - Math.PI * 2) < 1e-3
    const S = c.sheets
    const step = (c.arc[1] - c.arc[0]) / S
    const count = full ? S : S + 1
    const deep = c.deep ?? 0.32
    const prof = c.profile
    // the outline's outward normal at each node, in (u, radius)
    const pn = prof.map((_, j) => {
      const p0 = prof[Math.max(0, j - 1)]!
      const p1 = prof[Math.min(prof.length - 1, j + 1)]!
      const du = p1[0] - p0[0]
      const dr = p1[1] - p0[1]
      const l = Math.hypot(du, dr) || 1
      return [-dr / l, du / l] as [number, number]
    })
    const at = (u: number, r: number, th: number): V3 => {
      const cs = Math.cos(th) * r
      const sn = Math.sin(th) * r
      return [c.origin[0] + a[0] * u + e1[0] * cs + e2[0] * sn, c.origin[1] + a[1] * u + e1[1] * cs + e2[1] * sn, c.origin[2] + a[2] * u + e1[2] * cs + e2[2] * sn]
    }
    const radial = (th: number): V3 => [e1[0] * Math.cos(th) + e2[0] * Math.sin(th), e1[1] * Math.cos(th) + e2[1] * Math.sin(th), e1[2] * Math.cos(th) + e2[2] * Math.sin(th)]
    // each glue line is a strip `glue` of the spacing wide, where a sheet runs flat against its neighbour (so the cells
    // between come out six-sided, as in real papel panal); 0 makes diamonds
    const g = c.glue ?? 0.34
    const wedge = c.wedge ?? true
    const last = prof.length - 1
    const nodes: { x: number; line: number }[] = []
    for (let k = 0; k <= last; k++) {
      if (g <= 0) nodes.push({ x: k, line: k })
      else {
        const x0 = Math.max(0, k - g / 2)
        const x1 = Math.min(last, k + g / 2)
        nodes.push({ x: x0, line: k }, { x: x1, line: k })
      }
    }
    const lerp = (x: number) => {
      const j = Math.min(last - 1, Math.floor(x))
      const f = x - j
      const p0 = prof[j]!
      const p1 = prof[j + 1]!
      const n0 = pn[j]!
      const n1 = pn[j + 1]!
      const nu = n0[0] + (n1[0] - n0[0]) * f
      const nr = n0[1] + (n1[1] - n0[1]) * f
      const l = Math.hypot(nu, nr) || 1
      return { u: p0[0] + (p1[0] - p0[0]) * f, r: p0[1] + (p1[1] - p0[1]) * f, nu: nu / l, nr: nr / l }
    }
    const at2 = nodes.map((nd) => lerp(nd.x))
    const rim = new THREE.Color()
    for (let i = 0; i < count; i++) {
      const base = c.colors[Math.floor(c.rand() * c.colors.length)]!
      rim.copy(base).multiplyScalar(0.9 + c.rand() * 0.2)
      const th0 = c.arc[0] + (full ? i + 0.5 : i) * step
      // the zig-zag: toward the next sheet on one glue line, toward the one before on the next (the end sheets of a fan
      // are glued flat to its covers)
      const sign = (k: number) => ((i + k) % 2 === 0 ? 1 : -1)
      const flat = (k: number) => !full && ((i === 0 && sign(k) < 0) || (i === S && sign(k) > 0))
      const ang = (k: number) => (flat(k) ? th0 : th0 + (sign(k) * step) / 2)
      const side = radial(th0 + Math.PI / 2)
      for (let q = 0; q < nodes.length - 1; q++) {
        const n0 = nodes[q]!
        const n1 = nodes[q + 1]!
        // a glue strip is shared by two sheets: the one gluing forward draws it
        if (n0.line === n1.line && sign(n0.line) < 0 && !flat(n0.line)) continue
        if (n1.x - n0.x < 1e-6) continue
        const p0 = at2[q]!
        const p1 = at2[q + 1]!
        const t0 = ang(n0.line)
        const t1 = ang(n1.line)
        const A0 = at(p0.u, 0, t0)
        const A1 = at(p1.u, 0, t1)
        const R0 = at(p0.u, p0.r, t0)
        const R1 = at(p1.u, p1.r, t1)
        // the facet's own normal: across the rim edge, turned to the sheet's side (so alternate facets lean opposite ways)
        const mid = radial((t0 + t1) / 2)
        let n = norm(cross(mid, sub(R1, R0)))
        if (dot(n, side) < 0) n = [-n[0], -n[1], -n[2]]
        const r0 = radial(t0)
        const r1 = radial(t1)
        const o0 = norm([a[0] * p0.nu + r0[0] * p0.nr, a[1] * p0.nu + r0[1] * p0.nr, a[2] * p0.nu + r0[2] * p0.nr])
        const o1 = norm([a[0] * p1.nu + r1[0] * p1.nr, a[1] * p1.nu + r1[1] * p1.nr, a[2] * p1.nu + r1[2] * p1.nr])
        if (wedge) {
          // one triangle from the rim edge to the spine: the sliver it leaves open toward the spine is deep in the dark of
          // the cell (and lets a little light through, as tissue does)
          const Am: V3 = [(A0[0] + A1[0]) / 2, (A0[1] + A1[1]) / 2, (A0[2] + A1[2]) / 2]
          const om = norm([o0[0] + o1[0], o0[1] + o1[1], o0[2] + o1[2]])
          this.vert(Am, n, rim, om, 1, deep)
          this.vert(R1, n, rim, o1, 0, deep)
          this.vert(R0, n, rim, o0, 0, deep)
          continue
        }
        this.vert(A0, n, rim, o0, 1, deep)
        this.vert(A1, n, rim, o1, 1, deep)
        this.vert(R1, n, rim, o1, 0, deep)
        this.vert(A0, n, rim, o0, 1, deep)
        this.vert(R1, n, rim, o1, 0, deep)
        this.vert(R0, n, rim, o0, 0, deep)
      }
    }
  }

  fan(f: Fan) {
    const k = f.ring.length
    for (let i = 0; i < k; i++) {
      const p = f.ring[i]!
      const q = f.ring[(i + 1) % k]!
      const n = norm(cross(sub(p, f.centre), sub(q, f.centre)))
      const nn: V3 = dot(n, f.n) < 0 ? [-n[0], -n[1], -n[2]] : n
      this.vert(f.centre, nn, f.centreColor, f.n, 1, 1)
      this.vert(p, nn, f.ringColor, f.n, 1, 1)
      this.vert(q, nn, f.ringColor, f.n, 1, 1)
    }
  }

  get triangles() {
    return this.pos.length / 9
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('outward', new THREE.Float32BufferAttribute(this.out, 3))
    g.setAttribute('cell', new THREE.Float32BufferAttribute(this.cell, 2))
    g.computeBoundingSphere()
    return g
  }
}

/** the tissue: vertex colours, both sides, each facet's normal blended with the shape's outward normal, a little glow */
export function tissueMaterial({ sheet = 0.35, out = 1, glow = 0.14, band = 0.3 }: { sheet?: number; out?: number; glow?: number; band?: number } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uMix = { value: new THREE.Vector4(sheet, out, glow, band) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 outward;\nattribute vec2 cell;\nvarying vec3 vOutward;\nvarying vec2 vCell;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvOutward = normalize(normalMatrix * outward);\nvCell = cell;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uMix;\nvarying vec3 vOutward;\nvarying vec2 vCell;')
      // bright at the paper's edge (a thin highlit lip), falling off fast into the dark of the cells
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat dd = vCell.x;\ndiffuseColor.rgb *= mix(1.0 + 0.25 * (1.0 - smoothstep(0.0, 0.04, dd)), vCell.y, pow(smoothstep(0.0, uMix.w, dd), 0.8));',
      )
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(normal * uMix.x + normalize(vOutward) * uMix.y);\nnonPerturbedNormal = normal;',
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uMix.z;')
  }
  m.customProgramCacheKey = () => 'arboles-f-tissue'
  return m
}

// ── outlines (u, radius), in increasing u ────────────────────────────────────────────────────────────────────────

/** a ball of radius r round u = 0, n glue lines pole to pole (evenly by angle) */
export const ballProfile = (r: number, n: number, squash = 1): [number, number][] =>
  Array.from({ length: n + 1 }, (_, j) => {
    const f = (Math.PI * j) / n
    return [-Math.cos(f) * r * squash, Math.sin(f) * r] as [number, number]
  })

/** a dome of radius r on its flat base at u = 0, rising to u = r·squash */
export const domeProfile = (r: number, n: number, squash = 1): [number, number][] =>
  Array.from({ length: n + 1 }, (_, j) => {
    const f = (Math.PI / 2) * (j / n)
    return [Math.sin(f) * r * squash, Math.cos(f) * r] as [number, number]
  })

/** a teardrop: a round top at u = 0, bulging to r, tapering to a point at u = len */
export const dropProfile = (r: number, len: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, j) => {
    const t = j / n
    // round shoulder in the top third, then a long taper
    const w = t < 0.3 ? Math.sin((t / 0.3) * (Math.PI / 2)) : Math.pow(1 - (t - 0.3) / 0.7, 0.85)
    return [t * len, Math.max(0, w) * r] as [number, number]
  })

/** a bell: its skirt's rim (radius r) at u = 0, pulled in at the waist, domed to the top at u = h */
export const bellProfile = (r: number, h: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, j) => {
    const t = j / n
    const w = t < 0.3 ? 1 - 0.3 * Math.sin((t / 0.3) * (Math.PI / 2)) : 0.7 * Math.sqrt(Math.max(0, 1 - ((t - 0.3) / 0.7) ** 2))
    return [t * h, w * r] as [number, number]
  })

/** a lens: a shallow underside (`below` of r deep, `nb` glue lines) under a taller dome (`above` of r high, `nt`) */
export const lensProfile = (r: number, below: number, above: number, nb: number, nt: number): [number, number][] =>
  Array.from({ length: nb + nt + 1 }, (_, j) => {
    const f = j < nb ? (Math.PI / 2) * (j / nb) : Math.PI / 2 + (Math.PI / 2) * ((j - nb) / nt)
    const c = -Math.cos(f)
    return [c * r * (c < 0 ? below : above), Math.sin(f) * r] as [number, number]
  })

/** a fan's block: sheets of radius r, `depth` thick along the spine */
export const fanProfile = (r: number, depth: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, j) => [(j / n - 0.5) * depth, r] as [number, number])
