// PROTOTYPE — the pieces' kit (/prototype/arboles?pieces=1): what fruit, leaf chips, logs and stumps are made from, the
// house way (as jardin/props.ts builds the garden's pieces):
//   paperPiece   an SDF shape meshed, simplified down to a triangle budget, and wrapped in the tile-mosaic paper with
//                relief, painted by region (the grid painted only round the surface, as the variants do)
//   ringMaterial the pale cut face of a log or stump: growth rings painted per pixel (heartwood, sapwood, a dark bark rim,
//                a crack or two and the pith), from a `ring` attribute (the point in the cut's own frame)
//   instanced    lets a tile-mosaic material's relief turn with each instance (the fruit are drawn instanced)
import * as THREE from 'three'
import { type Field, type Part, type V3, fieldOf, surfaceNets } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import { type Paper, RELIEF, type TileLook, type Tiles, tileMaterial } from '../../paper/tileMaterial'
import type { TreeBuilt, TreeKind } from '../types'

export type Mesh = TreeBuilt['meshes'][number]
export const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3
export const built = (meshes: Mesh[]): TreeBuilt => ({ meshes, triangles: meshes.reduce((n, m) => n + tris(m.geometry), 0) })

export function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}
export const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
/** '#rrggbb' → the paper's sRGB bytes (not through THREE.Color, which would hand back linear values) */
export const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

export const LOOK: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1, ...RELIEF }

/**
 * Makes a tile-mosaic material's relief follow each instance's turn: tileMaterial takes the relief normal to view space
 * with the normalMatrix alone, which leaves out an InstancedMesh's own matrix.
 */
export function instanced<M extends THREE.Material>(m: M): M {
  const base = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    shader.vertexShader = shader.vertexShader.replace(
      'vObjToView = normalMatrix;',
      `#ifdef USE_INSTANCING
          vObjToView = normalMatrix * mat3(instanceMatrix);
        #else
          vObjToView = normalMatrix;
        #endif`,
    )
  }
  m.customProgramCacheKey = () => `${key()}-inst`
  return m
}

export interface PieceOpts {
  min: V3
  max: V3
  /** the mesher's cell */
  h: number
  /** at most this many triangles: the simplifier's error grows until it fits */
  budget: number
  /** the least error to simplify within (m) */
  error?: number
  /** region names → sRGB hex; regionOf names one per point near the surface */
  colors: Record<string, string>
  regionOf: (p: V3) => string
  vox: number
  tile: [number, number]
  look?: TileLook
  normalWeight?: number
  /** set it down: moved up or down so its lowest point is at y = 0 */
  ground?: boolean
}

/** An SDF shape, meshed, simplified to fit `budget` and papered. */
export function paperPiece(shape: Part[] | Field, o: PieceOpts): Mesh {
  const f = typeof shape === 'function' ? shape : fieldOf(shape)
  const fine = surfaceNets(f, o.min, o.max, o.h)
  const regions = Object.keys(o.colors)
  const { vox } = o
  let { min, max } = o
  let regionOf = o.regionOf
  if (o.ground) {
    fine.computeBoundingBox()
    const y0 = fine.boundingBox!.min.y
    fine.translate(0, -y0, 0)
    min = [min[0], min[1] - y0, min[2]]
    max = [max[0], max[1] - y0, max[2]]
    regionOf = (p) => o.regionOf([p[0], p[1] + y0, p[2]])
  }
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  const done = new Uint8Array(data.length)
  // only the cells at the surface are ever looked up: paint round each of the fine mesh's vertices
  const pos = fine.attributes.position!.array as Float32Array
  for (let v = 0; v < pos.length; v += 3) {
    const ci = Math.floor((pos[v]! - min[0]) / vox)
    const cj = Math.floor((pos[v + 1]! - min[1]) / vox)
    const ck = Math.floor((pos[v + 2]! - min[2]) / vox)
    for (let k = Math.max(0, ck - 1); k <= Math.min(dims[2] - 1, ck + 1); k++)
      for (let j = Math.max(0, cj - 1); j <= Math.min(dims[1] - 1, cj + 1); j++)
        for (let i = Math.max(0, ci - 1); i <= Math.min(dims[0] - 1, ci + 1); i++) {
          const c = i + dims[0] * (j + dims[1] * k)
          if (done[c]) continue
          done[c] = 1
          data[c] = Math.max(0, regions.indexOf(regionOf([min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox])))
        }
  }
  let error = o.error ?? o.h * 0.15
  let geometry = simplifyMesh(fine, { error, weights: { normal: o.normalWeight ?? 1.5 } })
  for (let i = 0; i < 24 && tris(geometry) > o.budget; i++) {
    geometry.dispose()
    error *= 1.25
    geometry = simplifyMesh(fine, { error, weights: { normal: o.normalWeight ?? 1.5 } })
  }
  fine.dispose()
  geometry.computeBoundingSphere()
  const tiles: Tiles = { data, min, dims }
  const paper: Paper = { colors: regions.map((r) => hex(o.colors[r]!)), tileW: o.tile[0], tileH: o.tile[1], vox }
  const material = instanced(tileMaterial(tiles, o.look ?? LOOK, paper).material)
  return { geometry, material }
}

// ── wood ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface WoodLook {
  /** the bark's tile colours (sRGB hex), as the variants paper each kind's trunk */
  bark: string[]
  /** the cut face: heartwood, sapwood, the ring lines, the thin dark layer under the bark */
  heart: string
  sap: string
  ring: string
  cambium: string
  /** how much of the radius is heartwood */
  heartR: number
  /** rings across the radius */
  rings: number
}

/** each kind's wood: the bark as the variants paper it, and the cut face the real wood shows */
export const WOOD: Record<TreeKind, WoodLook> = {
  // ahuehuete: reddish, fibrous bark; a warm rosy-tan heart in pale sapwood
  sabino: { bark: ['#7b4a32', '#94603f', '#5e3826', '#a8744c'], heart: '#c98b62', sap: '#ecd3a8', ring: '#a0643f', cambium: '#6e3f28', heartR: 0.62, rings: 11 },
  // oak: grey-brown plated bark; a pale honey wood, the heart a little darker, many close rings
  encino: { bark: ['#5a4535', '#6d5643', '#43342a', '#7c6450'], heart: '#c9a574', sap: '#ead7ae', ring: '#8f6f47', cambium: '#4d3a2c', heartR: 0.55, rings: 14 },
  // anacahuita: smooth grey-brown bark; a pale creamy wood, a small darker heart
  anacahuita: { bark: ['#7b6f63', '#8d8173', '#625850'], heart: '#c7a983', sap: '#efe3c8', ring: '#a88f6c', cambium: '#5e5147', heartR: 0.4, rings: 8 },
  // palo verde: green bark; a yellow wood with a golden heart
  paloVerde: { bark: ['#7fae4a', '#6c9a3f', '#95c25a', '#5e8a38'], heart: '#d3b25e', sap: '#eee3a2', ring: '#b39443', cambium: '#5d7f33', heartR: 0.5, rings: 9 },
}

/**
 * The cut face of wood, painted per pixel from `ring` (x, y: the point in the cut's plane over the log's radius, so 1
 * is the bark; z: a seed per face): wobbly growth rings, darker heartwood, a thin dark cambium at the rim, a crack or
 * two out from the pith. Matte, both faces, a touch of emissive so a pale stump top reads in shade.
 */
export function ringMaterial(w: WoodLook) {
  const c = (h: string) => new THREE.Color(h)
  const u = {
    uHeart: { value: c(w.heart) },
    uSap: { value: c(w.sap) },
    uRing: { value: c(w.ring) },
    uCambium: { value: c(w.cambium) },
    uShape: { value: new THREE.Vector2(w.heartR, w.rings) },
  }
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 ring;\nvarying vec3 vRing;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRing = ring;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uHeart; uniform vec3 uSap; uniform vec3 uRing; uniform vec3 uCambium; uniform vec2 uShape;
        varying vec3 vRing;
        float rh(float x) { return fract(sin(x * 91.7 + vRing.z * 37.3) * 43758.5453); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 p = vRing.xy;
          // the pith sits a little off centre, as it does
          vec2 q = p - vec2(0.07, -0.05) * (1.0 - length(p));
          float a = atan(q.y, q.x);
          float r = length(q);
          // rings: wobbly, unevenly spaced (wide good years, narrow dry ones)
          float wob = 0.035 * sin(a * 3.0 + vRing.z * 6.0) + 0.02 * sin(a * 7.0 - vRing.z * 3.0) + 0.012 * sin(a * 13.0 + r * 9.0);
          float rr = (r + wob * r) * uShape.y;
          float band = rr + 0.35 * sin(rr * 1.7 + vRing.z * 5.0);
          float fw = fwidth(band) * 2.0 + 1e-4;
          // 0 on a ring's line, 1 midway between two
          float d = 1.0 - abs(fract(band) - 0.5) * 2.0;
          float line = (1.0 - smoothstep(0.07, 0.15 + fw, d)) * (1.0 - smoothstep(0.35, 0.8, fw));
          vec3 col = mix(uHeart, uSap, smoothstep(uShape.x - 0.04, uShape.x + 0.04, r + wob * 0.5));
          // soft darker late-wood side of each ring, then its thin line
          col *= 0.94 + 0.06 * fract(band);
          col = mix(col, uRing, line * 0.75);
          // the pith
          col = mix(uRing, col, smoothstep(0.03, 0.05, r));
          // a crack or two out from the pith: thin, tapering, darker
          for (int i = 0; i < 2; i++) {
            float ca = rh(float(i)) * 6.2831 - 3.1416;
            float len = 0.35 + 0.45 * rh(float(i) + 4.0);
            float da = abs(mod(a - ca + 3.1416, 6.2831) - 3.1416) * r;
            float wcr = 0.012 * (1.0 - r / len);
            float crack = (1.0 - smoothstep(wcr, wcr + fwidth(da) + 0.004, da)) * step(r, len) * step(0.05, r);
            col = mix(col, uRing * 0.55, crack * 0.85);
          }
          // the cambium: a thin dark ring just inside the bark
          float rim = length(p);
          col = mix(col, uCambium, smoothstep(0.935 - fwidth(rim), 0.955, rim));
          diffuseColor.rgb = col;
        }`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.08;')
  }
  m.customProgramCacheKey = () => 'arboles-pieces-rings'
  return m
}
