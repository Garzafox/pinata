// PROTOTYPE — crepe-paper cards: small tapered paper strips rooted on a surface and lifted off it, merged into one
// geometry (one draw call however many). The same cards make a cempasúchil's pompom (pointing out of a ball), a tree's
// fringe (hanging off the canopy) and the crepe lawn (standing up off the ground). The material can sway them in the
// wind and push them aside around whatever walks through (up to four walkers: x, z, radius, strength).
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'

export interface Card {
  /** root, on the surface */
  p: V3
  /** the surface's normal there */
  up: V3
  /** the way it lies along the surface (projected onto it) */
  dir: V3
  /** how far it lifts off the surface (rad): 0 lies flat, π/2 stands straight out */
  lift: number
  len: number
  wid: number
  color: THREE.Color
}

export interface Cards {
  geometry: THREE.BufferGeometry
  /** each vertex's offset from its card's root, so the cards can be moved (reseated on a changed ground) */
  offsets: Float32Array
  count: number
}

export function buildCards(cards: Card[]): Cards {
  const n = cards.length
  const pos = new Float32Array(n * 4 * 3)
  const nor = new Float32Array(n * 4 * 3)
  const col = new Float32Array(n * 4 * 3)
  const root = new Float32Array(n * 4 * 3)
  const tip = new Float32Array(n * 4)
  const offsets = new Float32Array(n * 4 * 3)
  const idx = new Uint32Array(n * 6)
  const up = new THREE.Vector3()
  const t = new THREE.Vector3()
  const s = new THREE.Vector3()
  const nn = new THREE.Vector3()
  const corner = new THREE.Vector3()
  cards.forEach((c, k) => {
    up.set(...c.up).normalize()
    t.set(...c.dir)
    t.addScaledVector(up, -t.dot(up))
    if (t.lengthSq() < 1e-6) t.set(1, 0, 0).addScaledVector(up, -up.x)
    t.normalize()
    s.crossVectors(up, t).normalize()
    // along the surface, tipped up by `lift`
    t.multiplyScalar(Math.cos(c.lift)).addScaledVector(up, Math.sin(c.lift))
    nn.crossVectors(t, s).normalize()
    const quad = [
      [-0.5, 0],
      [0.5, 0],
      [0.35, 1],
      [-0.35, 1],
    ] as const
    quad.forEach(([w, l], q) => {
      const v = k * 4 + q
      corner.copy(s).multiplyScalar(w * c.wid).addScaledVector(t, l * c.len)
      offsets.set([corner.x, corner.y, corner.z], v * 3)
      pos.set([c.p[0] + corner.x, c.p[1] + corner.y, c.p[2] + corner.z], v * 3)
      nor.set([nn.x, nn.y, nn.z], v * 3)
      // the root a touch darker, as crepe is where it's glued
      const shade = l === 0 ? 0.8 : 1
      col.set([c.color.r * shade, c.color.g * shade, c.color.b * shade], v * 3)
      root.set(c.p, v * 3)
      tip[v] = l
    })
    idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geometry.setAttribute('root', new THREE.BufferAttribute(root, 3))
  geometry.setAttribute('tip', new THREE.BufferAttribute(tip, 1))
  geometry.setIndex(new THREE.BufferAttribute(idx, 1))
  geometry.computeBoundingSphere()
  return { geometry, offsets, count: n }
}

/** Moves every card's root to the ground under it (`hide` folds a card away, e.g. under water). */
export function reseat(cards: Cards, groundY: (x: number, z: number) => number, hide: (y: number) => boolean) {
  const pos = cards.geometry.attributes.position as THREE.BufferAttribute
  const root = cards.geometry.attributes.root as THREE.BufferAttribute
  for (let k = 0; k < cards.count; k++) {
    const v0 = k * 4
    const x = root.getX(v0)
    const z = root.getZ(v0)
    const y = groundY(x, z)
    const off = hide(y) ? 0 : 1
    for (let q = 0; q < 4; q++) {
      const v = v0 + q
      root.setY(v, y)
      pos.setXYZ(v, x + cards.offsets[v * 3]! * off, y + cards.offsets[v * 3 + 1]! * off, z + cards.offsets[v * 3 + 2]! * off)
    }
  }
  pos.needsUpdate = true
  root.needsUpdate = true
  cards.geometry.computeBoundingSphere()
}

export interface CrepeUniforms {
  uTime: { value: number }
  uWalk: { value: THREE.Vector4[] }
}

/** Crepe paper: matte, both faces, the vertex colours; with `sway`, wind and walkers bend the cards' tips. */
export function crepeMaterial({ sway = false, wind = 0.02 }: { sway?: boolean; wind?: number } = {}) {
  const uniforms: CrepeUniforms = { uTime: { value: 0 }, uWalk: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) } }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 })
  if (sway) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec3 root;
          attribute float tip;
          uniform float uTime;
          uniform vec4 uWalk[4];`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float bend = tip * tip;
          transformed.x += sin(uTime * 1.7 + root.x * 0.9 + root.z * 0.6) * ${wind.toFixed(3)} * bend;
          transformed.z += cos(uTime * 1.3 + root.z * 0.8) * ${(wind * 0.6).toFixed(3)} * bend;
          for (int i = 0; i < 4; i++) {
            vec2 d = root.xz - uWalk[i].xy;
            float dist = length(d);
            float k = (1.0 - smoothstep(0.0, uWalk[i].z, dist)) * uWalk[i].w;
            if (k > 0.0) {
              transformed.xz += (d / max(dist, 1e-3)) * k * 0.14 * bend;
              transformed.y -= k * 0.1 * bend;
            }
          }`,
        )
    }
    material.customProgramCacheKey = () => `crepe-sway-${wind}`
  }
  return { material, uniforms }
}

/** Cards pointing out of a ball: a cempasúchil's pompom. */
export function pompomCards(r: number, count: number, palette: string[], seed = 1): Card[] {
  let s = seed
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  const cols = palette.map((c) => new THREE.Color(c))
  const cards: Card[] = []
  for (let i = 0; i < count; i++) {
    // a Fibonacci sphere, lower half thinned (the pompom sits on its stem)
    const y = 1 - (i / (count - 1)) * 1.6
    const rr = Math.sqrt(1 - y * y)
    const th = i * 2.399963
    const n: V3 = [Math.cos(th) * rr, y, Math.sin(th) * rr]
    cards.push({
      p: [n[0] * r * 0.55, n[1] * r * 0.55, n[2] * r * 0.55],
      up: n,
      dir: [-n[2], 0.3, n[0]],
      lift: 0.9 + rand() * 0.5,
      len: r * (0.75 + rand() * 0.3),
      wid: r * 0.55,
      color: cols[Math.floor(rand() * cols.length)]!.clone().multiplyScalar(0.9 + rand() * 0.2),
    })
  }
  return cards
}
