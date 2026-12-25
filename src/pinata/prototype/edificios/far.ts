// PROTOTYPE — any landmark's far version, derived from its blueprint (any PARTS list): the silhouette in a few thousand
// triangles, for the park to draw past its near range (~250 m) and from the garden 570 m off. One flat card mesh in
// the style's own colours (one colour a part and role, from the caller: the average of its paper), vertex-coloured, so
// the whole landmark is one draw call. Per kind:
//   vessel   a coarser lathe (at most 12 sides, no bands; laid over on its axis)   pipe    open 6-sided runs (thin ones dropped)
//   truss    an open lattice as its chords and its ties (no braces); a narrow one a solid box
//   beam, box, wall, sign   a box                                   deck    its top and its fascia (no rails)
//   hall     the massing's own shed (its own section, if it has one)   disc    rim, glass and hub, 16 sides
//   slope    its plane, coarse                                      canopy  one card (and its posts)
//   stair, flags, rock, anything under `minSize`: dropped
// Every vertex is tagged for the landmark effects (./fx/tag.ts: aPart, aRole), so the far version lights up at night
// with the near one's rig (and, for a landmark spread over sites, with its site, ./sites.ts: each hands over on its
// own). `stubs` are the dropped parts as plain boxes, never drawn: with the far mesh they give the rig every part's
// extent (build a rig from `[geometry, ...stubs]` and the near version's parts light the same way).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { tagPart } from './fx/tag'
import { boundsOf, planeY, vesselAxes } from './kit/geometry'
import { piecesOf, trussMembers, vaultPieces, vesselLathe } from './kit/massing'
import type { Part, Role, V3 } from './kit/parts'
import { tagSite } from './sites'

export interface FarOptions {
  /** the roles' order (the aRole index) */
  roles: readonly Role[]
  /** a piece's colour: the part and the role it's painted in */
  color: (p: Part, role: Role) => string
  /** parts whose bounds are smaller than this every way (m) are dropped (signs are kept: they glow) */
  minSize?: number
  /** pipes thinner than this (m, radius) are dropped */
  minPipe?: number
  /** a landmark spread over sites: each part's site (./sites.ts siteOfParts), tagged on every vertex (`aSite`) for the
   *  per-site dither; the one mesh stays one draw call */
  siteOf?: Uint8Array
}

export interface FarBuilt {
  geometry: THREE.BufferGeometry
  triangles: number
  /** the dropped parts as tagged boxes, for the effects rig only */
  stubs: THREE.BufferGeometry[]
}

/** a lattice this wide or more is drawn open (its chords and ties), narrower a solid box */
const OPEN = 2.5
/** how far a deck's fascia stands in from its outline, so it shares no plane with a wall or a fascia on the same edge */
const FASCIA_INSET = 0.09
const UP = new THREE.Vector3(0, 1, 0)
const v = (p: V3) => new THREE.Vector3(p[0], p[1], p[2])

function fromTris(t: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3))
  return g
}

const quad = (t: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) =>
  t.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z)

/** across (w) and the other way (d) of a member from → to; a vertical one turned by yaw */
function frame(from: THREE.Vector3, to: THREE.Vector3, yaw = 0) {
  const a = to.clone().sub(from).normalize()
  const w = Math.abs(a.y) > 0.985 ? new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)) : new THREE.Vector3().crossVectors(a, UP).normalize()
  const d = new THREE.Vector3().crossVectors(w, a).normalize()
  return { w, d }
}

/** a box from → to, its section sw × sd along w and d; its ends capped when `caps` */
function member(t: number[], from: THREE.Vector3, to: THREE.Vector3, w: THREE.Vector3, d: THREE.Vector3, sw: number, sd: number, caps = true) {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => w.clone().multiplyScalar((i! * sw) / 2).add(d.clone().multiplyScalar((j! * sd) / 2)))
  const A = c.map((o) => from.clone().add(o))
  const B = c.map((o) => to.clone().add(o))
  for (let k = 0; k < 4; k++) quad(t, A[k]!, A[(k + 1) % 4]!, B[(k + 1) % 4]!, B[k]!)
  if (caps) {
    quad(t, A[3]!, A[2]!, A[1]!, A[0]!)
    quad(t, B[0]!, B[1]!, B[2]!, B[3]!)
  }
}

/** a flat card strip from p to q, lying in the plane with normal n */
function strip(t: number[], p: THREE.Vector3, q: THREE.Vector3, n: THREE.Vector3, width: number) {
  const s = new THREE.Vector3().crossVectors(n, q.clone().sub(p)).normalize().multiplyScalar(width / 2)
  quad(t, p.clone().sub(s), q.clone().sub(s), q.clone().add(s), p.clone().add(s))
}

/** a part's far pieces (role, geometry), or null to drop it */
function farPieces(p: Part, o: Required<Pick<FarOptions, 'minSize' | 'minPipe'>>): { role: Role; geometry: THREE.BufferGeometry }[] | null {
  const b = boundsOf(p)
  const size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2])
  if (p.kind !== 'sign' && size < o.minSize) return null
  const t: number[] = []
  switch (p.kind) {
    case 'vessel': {
      const sides = Math.max(6, Math.min(12, Math.round((p.sides ?? 16) * 0.6)))
      const g = p.sweep ? vesselLathe(p, sides) : new THREE.LatheGeometry(p.profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), sides)
      if (p.yaw) g.rotateY(p.yaw)
      const f = vesselAxes(p)
      if (f) g.applyMatrix4(new THREE.Matrix4().makeBasis(v(f[0]), v(f[1]), v(f[2])))
      return [{ role: p.role, geometry: g.translate(...p.at) }]
    }
    case 'pipe': {
      if (p.r < o.minPipe) return null
      const gs: THREE.BufferGeometry[] = []
      const pts = p.closed ? [...p.points, p.points[0]!] : p.points
      for (let i = 1; i < pts.length; i++) {
        const a = v(pts[i - 1]!)
        const c = v(pts[i]!)
        const len = a.distanceTo(c)
        if (len < 1e-3) continue
        const g = new THREE.CylinderGeometry(p.r, p.r, len + p.r * 0.6, 6, 1, true)
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, c.clone().sub(a).normalize()))
        gs.push(g.translate(...a.clone().add(c).multiplyScalar(0.5).toArray()))
      }
      return gs.map((geometry) => ({ role: p.role, geometry }))
    }
    case 'truss': {
      if (Math.max(p.width, p.depth) >= OPEN) {
        for (const m of trussMembers(p)) {
          if (m.kind === 'chord') member(t, v(m.a), v(m.b), v(m.w), v(m.d), m.sw * 1.4, m.sd * 1.4, false)
          else if (m.kind === 'tie') strip(t, v(m.a), v(m.b), v(m.d), m.sw * 1.4)
        }
      } else {
        const from = v(p.from)
        const to = v(p.to)
        const { w, d } = frame(from, to, p.yaw)
        member(t, from, to, w, d, p.width, p.depth)
      }
      return [{ role: p.role, geometry: fromTris(t) }]
    }
    case 'beam': {
      const from = v(p.from)
      const to = v(p.to)
      const { w, d } = frame(from, to, p.yaw)
      member(t, from, to, w, d, p.width, p.depth)
      return [{ role: p.role, geometry: fromTris(t) }]
    }
    case 'deck': {
      const n = p.outline.length
      const shape = new THREE.Shape(p.outline.map(([x, z]) => new THREE.Vector2(x, -z)))
      const top = new THREE.ShapeGeometry(shape, 1).rotateX(-Math.PI / 2).translate(0, p.y, 0)
      const winding = Math.sign(p.outline.reduce((sum, [x, z], i) => sum + x * p.outline[(i + 1) % n]![1] - p.outline[(i + 1) % n]![0] * z, 0))
      for (let i = 0; i < n; i++) {
        const [x0, z0] = p.outline[i]!
        const [x1, z1] = p.outline[(i + 1) % n]!
        const inset = (FASCIA_INSET * winding) / (Math.hypot(x1 - x0, z1 - z0) || 1)
        const [dx, dz] = [-(z1 - z0) * inset, (x1 - x0) * inset]
        const at = (x: number, y: number, z: number) => new THREE.Vector3(x + dx, y, z + dz)
        quad(t, at(x0, p.y - p.thick, z0), at(x1, p.y - p.thick, z1), at(x1, p.y, z1), at(x0, p.y, z0))
      }
      return [
        { role: p.role, geometry: top },
        { role: p.role, geometry: fromTris(t) },
      ]
    }
    case 'box':
    case 'wall':
    case 'sign':
    case 'hall':
      return piecesOf(p)
    case 'vault':
      return vaultPieces(p, 16, false)
    case 'disc': {
      const [x, top, z] = p.at
      const rim = new THREE.CylinderGeometry(p.r + 0.4, p.r + 0.4, top, 16, 1, true).translate(x, top / 2, z)
      const glass = new THREE.CircleGeometry(p.r, 16).rotateX(-Math.PI / 2).translate(x, top - 0.6, z)
      const hub = new THREE.CylinderGeometry(p.hub, p.hub, 0.9, 8).translate(x, top, z)
      return [
        { role: p.role, geometry: rim },
        { role: p.role, geometry: hub },
        { role: 'glass', geometry: glass },
      ]
    }
    case 'slope': {
      const shape = new THREE.Shape(p.outline.map(([x, z]) => new THREE.Vector2(x, -z)))
      for (const h of p.holes) shape.holes.push(new THREE.Path().absarc(h.at[0], -h.at[1], h.r, 0, Math.PI * 2, true))
      const g = new THREE.ShapeGeometry(shape, 3)
      const pos = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i)
        const z = -pos.getY(i)
        pos.setXYZ(i, x, Math.max(0.05, planeY(p.plane, x, z)), z)
      }
      return [{ role: p.role, geometry: g }]
    }
    case 'canopy': {
      const [c0, c1, c2, c3] = p.corners.map(v) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
      quad(t, c0, c1, c2, c3)
      const out = [{ role: p.role, geometry: fromTris(t) }]
      if (p.posts) {
        const s: number[] = []
        for (const c of [c0, c1, c2, c3]) member(s, new THREE.Vector3(c.x, 0, c.z), c, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 0.3, 0.3, false)
        out.push({ role: 'steel', geometry: fromTris(s) })
      }
      return out
    }
    case 'stair':
    case 'flags':
    case 'rock':
      return null
  }
}

/** the part's bounds as a box (a stub for the effects rig) */
function stub(p: Part) {
  const b = boundsOf(p)
  const s = [0, 1, 2].map((i) => Math.max(0.05, b.max[i]! - b.min[i]!)) as V3
  return new THREE.BoxGeometry(...s).translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2)
}

/** a landmark's far version from its parts (in its own frame: centred, ground at y 0) */
export function buildFar(parts: readonly Part[], opts: FarOptions): FarBuilt {
  const o = { minSize: opts.minSize ?? 3.5, minPipe: opts.minPipe ?? 0.5 }
  const list: THREE.BufferGeometry[] = []
  const stubs: THREE.BufferGeometry[] = []
  const col = new THREE.Color()
  parts.forEach((p, i) => {
    const pieces = farPieces(p, o)
    if (!pieces) {
      stubs.push(tagPart(stub(p), i, opts.roles.indexOf(p.role)))
      return
    }
    for (const piece of pieces) {
      const g0 = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry
      if (g0 !== piece.geometry) piece.geometry.dispose()
      for (const k of Object.keys(g0.attributes)) if (k !== 'position') g0.deleteAttribute(k)
      const n = g0.attributes.position!.count
      col.set(opts.color(p, piece.role))
      const c = new Float32Array(n * 3)
      for (let k = 0; k < n; k++) col.toArray(c, k * 3)
      g0.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
      tagPart(g0, i, opts.roles.indexOf(piece.role))
      if (opts.siteOf) tagSite(g0, opts.siteOf[i]!)
      list.push(g0)
    }
  })
  const geometry = list.length ? mergeGeometries(list) : new THREE.BufferGeometry()
  for (const g of list) g.dispose()
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return { geometry, triangles: (geometry.attributes.position?.count ?? 0) / 3, stubs }
}

/** the far version's material: flat card in the vertex colours, both sides (open lattices, single cards) */
export function farMaterial() {
  return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })
}
