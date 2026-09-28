// PROTOTYPE — a ride's cabin: a small papercraft car, level on its incline. A rust frame (floor, roof, corner posts,
// waist rails, rust sheet below the glass on its long sides) with a yellow roof, glass above the waist, its uphill and
// downhill ends open to hop through, and a little carriage on its uphill underside with two wheel pairs sitting on the
// incline. Each face gets its own shade of the paper (a cut-out look), and every vertex is tagged for the landmark
// effects (../fx/tag.ts) with its ride's part, so it lights up with the building at night.
// Local frame: x across, +z uphill, y up, the floor's centre at the origin.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Role, ROLES } from '../horno3/blueprint'
import { tagPart } from '../fx/tag'
import { CABIN, type RideDef } from './rides'

const RUST = new THREE.Color('#b0532b')
const RUST_DARK = new THREE.Color('#7c3a1e')
const ROOF = new THREE.Color('#e6b43c')
const GLASS = new THREE.Color('#a9dcea')
const WHEEL = new THREE.Color('#2e2a28')

/** the cabins' two materials (shared by all cabins; the stage patches them for the effects) */
export function cabinMaterials() {
  return {
    paper: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }),
  }
}
export type CabinMaterials = ReturnType<typeof cabinMaterials>

/** a piece's colour, shaded face by face (a slightly different sheet of paper each) */
function paint(g: THREE.BufferGeometry, base: THREE.Color, seed: number, spread = 0.07) {
  const n = g.attributes.position!.count
  const c = new Float32Array(n * 3)
  const col = new THREE.Color()
  let s = seed * 9301 + 49297
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  // a face at a time (six vertices: two triangles)
  const per = 6
  for (let v = 0; v < n; v += per) {
    const k = 1 + (rnd() - 0.5) * 2 * spread
    col.setRGB(base.r * k, base.g * k, base.b * k)
    for (let j = v; j < Math.min(n, v + per); j++) col.toArray(c, j * 3)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
  return g
}

const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z)

/** the cabin's two geometries (paper, glass) for a ride, tagged with its part */
export function cabinGeometry(ride: RideDef) {
  const { hw, hd, h } = CABIN
  const role = (r: Role) => ROLES.indexOf(r)
  const paper: THREE.BufferGeometry[] = []
  const glass: THREE.BufferGeometry[] = []
  let seed = ride.part
  const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)
  const put = (g: THREE.BufferGeometry, color: THREE.Color, r: Role) => paper.push(tagPart(paint(flat(g), color, seed++), ride.part, role(r)))
  const pane = (g: THREE.BufferGeometry) => glass.push(tagPart(paint(flat(g), GLASS, seed++, 0.03), ride.part, role('glass')))
  const waist = 1.0
  // floor and roof
  put(box(2 * hw, 0.14, 2 * hd, 0, -0.07, 0), RUST_DARK, 'rust')
  put(box(2 * hw + 0.24, 0.12, 2 * hd + 0.24, 0, h + 0.06, 0), ROOF, 'accent')
  put(box(2 * hw - 0.3, 0.16, 2 * hd - 0.3, 0, h + 0.2, 0), ROOF, 'accent')
  // corner posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box(0.12, h, 0.12, sx * (hw - 0.06), h / 2, sz * (hd - 0.06)), RUST, 'rust')
  // the long sides: rust sheet to the waist, a rail, glass above
  for (const sx of [-1, 1]) {
    put(box(0.05, waist, 2 * hd - 0.12, sx * (hw - 0.03), waist / 2, 0), RUST, 'rust')
    put(box(0.1, 0.09, 2 * hd, sx * (hw - 0.05), waist, 0), RUST_DARK, 'rust')
    pane(box(0.03, h - waist - 0.1, 2 * hd - 0.14, sx * (hw - 0.05), (h + waist) / 2, 0))
  }
  // the open ends: a lintel over each doorway, a knee rail across (the gardener hops over it), glass in the top band
  for (const sz of [-1, 1]) {
    put(box(2 * hw, 0.12, 0.1, 0, h - 0.06, sz * (hd - 0.05)), RUST_DARK, 'rust')
    put(box(2 * hw, 0.07, 0.07, 0, 0.55, sz * (hd - 0.05)), RUST, 'rust')
  }
  // the carriage: a wedge under the floor's uphill edge, its underside along the incline, two wheel pairs on it
  const th = ride.angle
  const L = 0.8
  const tan = Math.tan(th)
  const shape = new THREE.Shape([new THREE.Vector2(hd - L, 0), new THREE.Vector2(hd, 0), new THREE.Vector2(hd - L, -L * tan)])
  const cw = 2 * hw - 0.5
  put(new THREE.ExtrudeGeometry(shape, { depth: cw, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(cw / 2, 0, 0), RUST_DARK, 'rust')
  const nz = -Math.sin(th)
  const ny = Math.cos(th)
  for (const sx of [-1, 1])
    for (const z of [hd - 0.15, hd - L + 0.15]) {
      const y = -tan * (hd - z)
      put(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10).rotateZ(Math.PI / 2).translate(sx * (cw / 2 + 0.06), y - ny * 0.02, z - nz * 0.02), WHEEL, 'steel')
    }
  const merged = (list: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(list, false)
    for (const x of list) x.dispose()
    g.computeBoundingSphere()
    return g
  }
  return { paper: merged(paper), glass: merged(glass) }
}
