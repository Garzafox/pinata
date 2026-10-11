// PROTOTYPE — the park's ground open over the interiors below ground (./types.ts `ground.holes`: the Papalote's museum,
// Horno 3's level −1): up to HOLE_SLOTS landmarks each hold a slot, a mask of their holes drawn on a canvas over the
// holes' bounds (world x, z), which the park's ground shader (../../parque/groundMaterial.ts) discards its pixels
// through while the slot is on. ../Landmark.tsx turns its slot on while its interior is drawn (the interior's own roof
// and plaza cover the hole then); off, the rect moves out of the world and nothing is cut.
import * as THREE from 'three'
import type { V2 } from '../kit/parts'

export const HOLE_SLOTS = 4
/** the mask's cell (m), unless the holes are too big for MAX_PX at it */
const CELL = 0.25
const MAX_PX = 2048
const OFF = new THREE.Vector4(1e9, 1e9, 1, 1)

const blank = (() => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  t.needsUpdate = true
  return t
})()

/** the ground shader's uniforms (shared by every copy of it): per slot its rect (x0, z0, width, depth) and its mask */
export const HOLE_UNIFORMS = {
  uHoleRect: { value: Array.from({ length: HOLE_SLOTS }, () => OFF.clone()) },
  uHole0: { value: blank as THREE.Texture },
  uHole1: { value: blank as THREE.Texture },
  uHole2: { value: blank as THREE.Texture },
  uHole3: { value: blank as THREE.Texture },
}
const MASKS = [HOLE_UNIFORMS.uHole0, HOLE_UNIFORMS.uHole1, HOLE_UNIFORMS.uHole2, HOLE_UNIFORMS.uHole3]

/** the ground shader's part: at the top of main(), a pixel over an on slot's mask is discarded (not in the swatches'
 *  bake) */
export const HOLE_GLSL = /* glsl */ `
uniform vec4 uHoleRect[${HOLE_SLOTS}];
uniform sampler2D uHole0;
uniform sampler2D uHole1;
uniform sampler2D uHole2;
uniform sampler2D uHole3;
bool parkHoleIn(int i, sampler2D m) {
  vec2 q = (vWPos.xz - uHoleRect[i].xy) / uHoleRect[i].zw;
  return q.x >= 0.0 && q.y >= 0.0 && q.x <= 1.0 && q.y <= 1.0 && texture2D(m, q).r > 0.5;
}`
export const HOLE_MAIN = /* glsl */ `
#ifndef PARK_BAKE
if (parkHoleIn(0, uHole0) || parkHoleIn(1, uHole1) || parkHoleIn(2, uHole2) || parkHoleIn(3, uHole3)) discard;
#endif`

export interface HoleSlot {
  /** cuts the ground (or not) */
  show: (on: boolean) => void
  release: () => void
}

const taken = new Set<number>()

/** a slot for these holes (world x, z rings), off; null if every slot is taken */
export function holeSlot(rings: readonly (readonly V2[])[]): HoleSlot | null {
  if (!rings.length) return null
  const i = [...Array(HOLE_SLOTS).keys()].find((k) => !taken.has(k))
  if (i === undefined) {
    console.warn('[interior holes] every slot is taken')
    return null
  }
  taken.add(i)
  const xs = rings.flatMap((r) => r.map((p) => p[0]))
  const zs = rings.flatMap((r) => r.map((p) => p[1]))
  const x0 = Math.min(...xs) - 1
  const z0 = Math.min(...zs) - 1
  const w = Math.max(...xs) + 1 - x0
  const d = Math.max(...zs) + 1 - z0
  const cell = Math.max(CELL, w / MAX_PX, d / MAX_PX)
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w / cell)
  canvas.height = Math.ceil(d / cell)
  const g = canvas.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = '#fff'
  for (const r of rings) {
    g.beginPath()
    r.forEach(([x, z], k) => (k ? g.lineTo((x - x0) / cell, (z - z0) / cell) : g.moveTo((x - x0) / cell, (z - z0) / cell)))
    g.closePath()
    g.fill()
  }
  // (row 0 at z0: v follows z)
  const tex = new THREE.CanvasTexture(canvas)
  tex.flipY = false
  tex.generateMipmaps = false
  tex.minFilter = THREE.LinearFilter
  const rect = new THREE.Vector4(x0, z0, w, d)
  MASKS[i]!.value = tex
  let on = false
  return {
    show: (v) => {
      if (v === on) return
      on = v
      HOLE_UNIFORMS.uHoleRect.value[i]!.copy(v ? rect : OFF)
    },
    release: () => {
      HOLE_UNIFORMS.uHoleRect.value[i]!.copy(OFF)
      MASKS[i]!.value = blank
      tex.dispose()
      taken.delete(i)
    },
  }
}
