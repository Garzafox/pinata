// PROTOTYPE — the Centro de las Artes's interiors: drawing in the naves' frame (../info.ts: u along them, v across, y up)
// on the kit's sheets (../../kit/sheet: one mesh per paper), the way ../variants/l/kinds does outside. A block's faces
// are named by their side ('-u', '+u', '-v', '+v', 'top', 'bottom') so a wall can take one paper inside a room and
// another outside it, and a block standing on a floor leaves its underside out (it would only z-fight the floor).
import * as THREE from 'three'
import type { Paint } from '../../kit/paint'
import type { V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { AXIS, HALL_U, N } from '../info'

/** the tile frame: the naves' (rows along their walls) */
export const FRAME = HALL_U
const C = Math.cos(AXIS)
const S = Math.sin(AXIS)
/** a frame direction (du, dv) in the world */
export const dirW = (du: number, dv: number, dy = 0): V3 => [C * du + S * dv, dy, S * du - C * dv]
export const W = N

export type Face = '-u' | '+u' | '-v' | '+v' | 'top' | 'bottom'
export type R4 = [number, number, number, number]

/** a paper per face, or one for all */
export type Papers = Paint | Partial<Record<Face | 'rest', Paint>>
const isPaint = (p: Papers): p is Paint => 'color' in p

/** a block on the plan rectangle u0…u1 × v0…v1, from y0 to y1; without its underside unless asked, less `skip` */
export function block(sh: Sheet, papers: Papers, [u0, v0, u1, v1]: R4, y0: number, y1: number, { bottom = false, skip = [] as Face[] } = {}) {
  const pick = (f: Face): Paint => (isPaint(papers) ? papers : (papers[f] ?? papers.rest!))
  const lay = (f: Face, vs: V3[], out: V3) => {
    if (skip.includes(f)) return
    sh.use(pick(f), FRAME).face(vs, out)
  }
  lay('-u', [W(u0, y0, v0), W(u0, y0, v1), W(u0, y1, v1), W(u0, y1, v0)], dirW(-1, 0))
  lay('+u', [W(u1, y0, v0), W(u1, y0, v1), W(u1, y1, v1), W(u1, y1, v0)], dirW(1, 0))
  lay('-v', [W(u0, y0, v0), W(u1, y0, v0), W(u1, y1, v0), W(u0, y1, v0)], dirW(0, -1))
  lay('+v', [W(u0, y0, v1), W(u1, y0, v1), W(u1, y1, v1), W(u0, y1, v1)], dirW(0, 1))
  lay('top', [W(u0, y1, v0), W(u1, y1, v0), W(u1, y1, v1), W(u0, y1, v1)], [0, 1, 0])
  if (bottom) lay('bottom', [W(u0, y0, v0), W(u1, y0, v0), W(u1, y0, v1), W(u0, y0, v1)], [0, -1, 0])
}

/** a flat rectangle lying level at y (a floor's inlay, a rug), facing up */
export function flat(sh: Sheet, paint: Paint, [u0, v0, u1, v1]: R4, y: number) {
  sh.use(paint, FRAME).face([W(u0, y, v0), W(u1, y, v0), W(u1, y, v1), W(u0, y, v1)], [0, 1, 0])
}

/** a rectangle standing in the plane u = const (facing ±u) or v = const (facing ±v): a pane, a band, a window */
export function pane(sh: Sheet, paint: Paint, plane: 'u' | 'v', at: number, a0: number, a1: number, y0: number, y1: number, facing: 1 | -1) {
  const P = (a: number, y: number) => (plane === 'u' ? W(at, y, a) : W(a, y, at))
  sh.use(paint, FRAME).face([P(a0, y0), P(a1, y0), P(a1, y1), P(a0, y1)], plane === 'u' ? dirW(facing, 0) : dirW(0, facing))
}

/** a bar between two frame points (u, y, v), w × d */
export function bar(sh: Sheet, paint: Paint, a: V3, b: V3, w: number, d = w) {
  sh.use(paint, FRAME).bar(W(...a), W(...b), w, d)
}

/** any geometry made about the origin, turned to the frame and set at a frame point (u, y, v); `yaw` turns it first
 *  about the up axis (in the frame's sense: 0 keeps its +x along +u) */
export function shape(sh: Sheet, paint: Paint, g: THREE.BufferGeometry, [u, y, v]: V3, yaw = 0) {
  g.rotateY(yaw)
  // local x → +u, local z → +v, y up (the frame's axes in the world; a reflection, so each triangle is rewound outward)
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...dirW(1, 0)), new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dirW(0, 1)))
  g.applyMatrix4(m)
  const at = W(u, y, v)
  g.translate(at[0], at[1], at[2])
  g.computeBoundingBox()
  const c = new THREE.Vector3()
  g.boundingBox!.getCenter(c)
  sh.use(paint, FRAME).geometry(g, (q) => [q[0] - c.x, q[1] - c.y, q[2] - c.z])
}

/** the world point and normal of a print on a face: (u, y, v) on the face, its facing in the frame */
export const printAt = (u: number, y: number, v: number, du: number, dv: number): [V3, V3] => [W(u, y, v), dirW(du, dv)]
