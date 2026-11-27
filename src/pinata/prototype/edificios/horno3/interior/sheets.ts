// PROTOTYPE — Horno 3's interior: what the build (./build) and the dressing (./dress) share: the sheets the paper is
// laid on (the kit's Sheet, one mesh each), the unlit glow sheet, small block and drum helpers, the hall frame's
// directions and facings, and each science-museum station's frame (./blueprint EXHIBITS).
import * as THREE from 'three'
import type { Paint } from '../../kit/paint'
import type { V3 } from '../../kit/parts'
import type { Sheet } from '../../kit/sheet'
import { CEIL, EXHIBITS, FLOOR, GALLERY, H, HALL_YAW, onCircle } from './blueprint'

export const C = Math.cos(HALL_YAW)
export const S = Math.sin(HALL_YAW)
export const TAU = Math.PI * 2
/** yaws (0 faces +z) for facing along the hall frame's axes */
export const FACE = { hx: Math.atan2(C, -S), hmx: Math.atan2(-C, S), hz: HALL_YAW, hmz: HALL_YAW + Math.PI } as const
/** a hall-frame direction → world */
export const Hd = (x: number, y: number, z: number): V3 => [x * C + z * S, y, -x * S + z * C]

export interface Sheets {
  paper: Sheet
  glass: Sheet
  /** the ceilings, by the height under which each shows */
  ceil: Record<keyof typeof CEIL | 'trusses', Sheet>
}

/** an unlit, vertex-coloured sheet: molten steel, embers, lamps, screens' light */
export class Glow {
  pos: number[] = []
  col: number[] = []
  private c = new THREE.Color()
  tri(a: V3, b: V3, d: V3, hex: string, hex2 = hex, hex3 = hex2) {
    for (const [p, h] of [[a, hex], [b, hex2], [d, hex3]] as const) {
      this.pos.push(...p)
      this.c.set(h)
      this.col.push(this.c.r, this.c.g, this.c.b)
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, hex: string, hex2 = hex) {
    this.tri(a, b, c, hex, hex, hex2)
    this.tri(a, c, d, hex, hex2, hex2)
  }
  /** a small box of light (a lamp's shade, a flame) */
  box(at: V3, size: V3, yaw: number, hex: string, hex2 = hex) {
    const g = new THREE.BoxGeometry(...size).translate(0, size[1] / 2, 0).rotateY(yaw).translate(...at).toNonIndexed()
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3)
      this.tri(v[0]!, v[1]!, v[2]!, v[0]![1] > at[1] + size[1] / 2 ? hex2 : hex, v[1]![1] > at[1] + size[1] / 2 ? hex2 : hex, v[2]![1] > at[1] + size[1] / 2 ? hex2 : hex)
    }
    g.dispose()
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
  get triangles() {
    return this.pos.length / 9
  }
}

/** a block (centre of its foot, size across / up / along, yaw) */
export function block(sh: Sheet, paint: Paint, at: V3, size: V3, yaw = 0) {
  const g = new THREE.BoxGeometry(...size).translate(0, size[1] / 2, 0).rotateY(yaw).translate(...at)
  sh.use(paint, yaw).geometry(g)
}
/** a block in the hall frame */
export const hblock = (sh: Sheet, paint: Paint, x: number, y: number, z: number, size: V3) => block(sh, paint, H(x, y, z), size, HALL_YAW)
/** an upright cylinder */
export function drum(sh: Sheet, paint: Paint, at: V3, r: number, h: number, n = 10) {
  sh.use(paint).geometry(new THREE.CylinderGeometry(r, r, h, n).translate(at[0], at[1] + h / 2, at[2]))
}
/** a cylinder lying along `dir` (unit, level), centred at `at` */
export function roller(sh: Sheet, paint: Paint, at: V3, r: number, len: number, yaw: number, n = 12) {
  sh.use(paint).geometry(new THREE.CylinderGeometry(r, r, len, n).rotateZ(Math.PI / 2).rotateY(yaw).translate(...at))
}

/** a science-museum station's frame: its foot's middle, its yaw (facing the atrium), its size, and a local point →
 *  world (u across, v up, w toward the atrium) */
export function station(id: string) {
  const e = EXHIBITS.find((q) => q.id === id)!
  const y = e.level < 0 ? FLOOR.low : FLOOR.acero
  const [x, z] = onCircle((e.deg * Math.PI) / 180, e.r)
  const [cx, cz] = GALLERY.c
  const yaw = Math.atan2(cx - x, cz - z)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const at: V3 = [x, y, z]
  const P = (u: number, v: number, w: number): V3 => [x + u * c + w * s, y + v, z - u * s + w * c]
  return { at, yaw, size: e.size, y, P, deg: e.deg, r: e.r }
}
