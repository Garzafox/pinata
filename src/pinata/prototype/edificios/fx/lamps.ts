// PROTOTYPE — the plaza lamps: a paper lantern on a slim post at every point of a 16 m grid that falls on a part lit
// GROUND (the paving) and clear of anything standing (checked on a small top-down mask of the tagged geometry), two
// InstancedMeshes; the lantern heads light up with the sky's uNight. The same grid, as a tiny texture, tells the night
// effect (./night.ts) where to lay the pools of light on the paving.
import * as THREE from 'three'
import type { Schedule } from './assemble'
import { type Plan, rasterize } from './map'
import { CIELO } from '../../cielo/uniforms'

export const LAMP_CELL = 16

export interface Lamps {
  /** 1 where a lamp stands, cell by cell from `origin` */
  texture: THREE.DataTexture
  /** origin x, z, cell size, count */
  grid: THREE.Vector4
  group: THREE.Group | null
  /** lights the lanterns (no allocation) */
  update: () => void
  dispose: () => void
}

export function lamps(geometries: THREE.BufferGeometry[], s: Schedule, isGround: (part: number) => boolean, isStanding: (part: number) => boolean, enabled: boolean): Lamps {
  const S = 512
  const plan: Plan = { cx: s.center.x, cz: s.center.y, side: 2 * s.radius + 20 }
  const ox = plan.cx - plan.side / 2
  const oz = plan.cz - plan.side / 2
  const gw = Math.max(1, Math.ceil(plan.side / LAMP_CELL))
  const data = new Float32Array(gw * gw * 4)
  const spots: [number, number][] = []
  if (enabled) {
    const draw = (keep: (p: number) => boolean) => {
      const c = document.createElement('canvas')
      c.width = c.height = S
      const x = c.getContext('2d', { willReadFrequently: true })!
      rasterize(x, geometries, keep, plan, S)
      return x.getImageData(0, 0, S, S).data
    }
    const ground = draw(isGround)
    const standing = draw(isStanding)
    const at = (m: Uint8ClampedArray, x: number, z: number) => {
      const px = Math.floor(((x - ox) / plan.side) * S)
      const pz = Math.floor(((z - oz) / plan.side) * S)
      if (px < 0 || pz < 0 || px >= S || pz >= S) return 0
      return m[(pz * S + px) * 4 + 3]!
    }
    for (let j = 0; j < gw; j++) for (let i = 0; i < gw; i++) {
      const x = ox + (i + 0.5) * LAMP_CELL
      const z = oz + (j + 0.5) * LAMP_CELL
      if (!at(ground, x, z)) continue
      let clear = true
      for (let a = 0; a < 8 && clear; a++) if (at(standing, x + Math.cos(a * 0.785) * 3, z + Math.sin(a * 0.785) * 3) || at(standing, x, z)) clear = false
      if (!clear) continue
      data[(j * gw + i) * 4] = 1
      spots.push([x, z])
    }
  }
  const texture = new THREE.DataTexture(data, gw, gw, THREE.RGBAFormat, THREE.FloatType)
  texture.minFilter = texture.magFilter = THREE.NearestFilter
  texture.needsUpdate = true
  const grid = new THREE.Vector4(ox, oz, spots.length ? LAMP_CELL : 0, spots.length)

  let group: THREE.Group | null = null
  let head: THREE.MeshLambertMaterial | null = null
  const disposables: { dispose: () => void }[] = [texture]
  if (spots.length) {
    group = new THREE.Group()
    group.userData.perf = 'fx'
    const postG = new THREE.CylinderGeometry(0.07, 0.1, 4.2, 6).translate(0, 2.1, 0)
    const headG = new THREE.CylinderGeometry(0.28, 0.34, 0.8, 8).translate(0, 4.5, 0)
    const postM = new THREE.MeshLambertMaterial({ color: '#3a3430' })
    head = new THREE.MeshLambertMaterial({ color: '#f4ead4', emissive: '#000000' })
    const posts = new THREE.InstancedMesh(postG, postM, spots.length)
    const heads = new THREE.InstancedMesh(headG, head, spots.length)
    const m = new THREE.Matrix4()
    spots.forEach(([x, z], k) => {
      m.makeTranslation(x, 0.12, z)
      posts.setMatrixAt(k, m)
      heads.setMatrixAt(k, m)
    })
    posts.castShadow = true
    for (const o of [posts, heads]) o.raycast = () => {}
    group.add(posts, heads)
    disposables.push(postG, headG, postM, head)
  }
  const warm = new THREE.Color('#ffc27a')
  return {
    texture,
    grid,
    group,
    update: () => {
      if (!head) return
      const on = THREE.MathUtils.smoothstep(CIELO.uniforms.uNight.value, 0.26, 0.34)
      head.emissive.copy(warm).multiplyScalar(1.6 * on)
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  }
}
