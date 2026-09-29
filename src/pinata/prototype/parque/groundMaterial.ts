// PROTOTYPE — the park's ground paper: the jardín's own (../jardin/leafGround.ts: Briznas or Flecos on the flat, soil
// on walls and where dug, sand at the water), with the park's maps (groundMap.ts) laid over it per pixel. Every edge is
// a distance drawn crisp by the pixel's own footprint (its size on the ground), so paths, avenues and plazas stay one
// clean line from the path to the sky: paths and plazas (the look's paving), avenues (the look's card), dry grass takes
// straw colours, the ground under trees darkens toward soil. Outside the map, the city's ground is plain grey card. The
// far colour (what everything fades to with distance) follows the same edges.
import * as THREE from 'three'
import { type FlatKey, leafMaterial } from '../jardin/leafGround'
import { AREA_RANGE, LINE_RANGE } from './fields'
import { type GroundMap, PATH_HALF, ROAD_HALF } from './groundMap'
import type { Look } from './looks/types'

export interface ParkGroundUniforms {
  uLines: { value: THREE.Texture }
  uAreas: { value: THREE.Texture }
  uHeight: { value: THREE.Texture }
  uMapRect: { value: THREE.Vector4 }
  uHRect: { value: THREE.Vector4 }
  [k: string]: { value: unknown }
}

export interface ParkGround {
  ground: THREE.MeshStandardMaterial
  uniforms: ParkGroundUniforms
  dispose(): void
}

const DECODE = /* glsl */ `
  uniform sampler2D uLines;
  uniform sampler2D uAreas;
  uniform vec4 uMapRect;
  // pathC / roadC: the distance to the nearest path's / avenue's centreline, pathH / roadH its half-width
  struct ParkSurf { float path; float road; float area; float water; float dry; float shade; float pathC; float pathH; float roadC; float roadH; bool inMap; };
  vec2 parkUv(vec2 P) { return (P - uMapRect.xy) / uMapRect.zw; }
  // the fields at a world point: signed distances (m, < 0 inside) and the cover fractions
  ParkSurf parkSurf(vec2 P) {
    ParkSurf s;
    vec2 muv = parkUv(P);
    s.inMap = muv.x >= 0.0 && muv.y >= 0.0 && muv.x <= 1.0 && muv.y <= 1.0;
    vec4 L = texture2D(uLines, muv);
    vec4 A = texture2D(uAreas, muv);
    s.pathC = L.r * ${LINE_RANGE.toFixed(1)};
    s.pathH = L.g * ${PATH_HALF.toFixed(1)};
    s.roadC = L.b * ${LINE_RANGE.toFixed(1)};
    s.roadH = L.a * ${ROAD_HALF.toFixed(1)};
    s.path = s.pathC - s.pathH;
    s.road = s.roadC - s.roadH;
    s.area = (A.r * 255.0 - 128.0) / 127.0 * ${AREA_RANGE.toFixed(1)};
    s.water = (A.g * 255.0 - 128.0) / 127.0 * ${AREA_RANGE.toFixed(1)};
    s.dry = A.b;
    s.shade = A.a;
    return s;
  }
  // the centreline distances (path, avenue) a pixel away, for the footprint across each line
  vec2 parkLineC(vec2 P) { return texture2D(uLines, parkUv(P)).rb * ${LINE_RANGE.toFixed(1)}; }
  // 1 inside an edge at signed distance d, 0 outside, anti-aliased over the pixel's footprint w across the edge
  float parkCover(float d, float w) { return 1.0 - smoothstep(-0.5 * w, 0.5 * w, d); }
  // how much of a pixel w across a strip (a path, an avenue) covers, its centreline c away and h half-wide: the
  // overlap of the two, so a strip thinner than a pixel stays a faint unbroken line instead of beads
  float parkStrip(float c, float h, float w) { return clamp((min(c + 0.5 * w, h) - max(c - 0.5 * w, -h)) / w, 0.0, 1.0); }
  // the look's functions live out here, where main()'s own 'fade' can't reach: main() copies it in
  float parkFade = 0.0;
`

const SURFACES = /* glsl */ `
  {
    ParkSurf s = parkSurf(P);
    // the pixel's footprint on the ground (m) across each edge. An area's distance is smooth at its edge, so its screen
    // derivatives give that directly. A line's centreline distance folds at the centreline, so a derivative taken
    // across it (dFdx pairs pixels either side) reads near zero; instead take this pixel's own differences to its
    // neighbours on both sides, keeping the larger: the fold lies on one side only, and a distance never changes
    // faster than across the line. (All before any branch: derivatives want every pixel in step.)
    vec2 dPx = dFdx(P);
    vec2 dPy = dFdy(P);
    vec2 c = vec2(s.pathC, s.roadC);
    vec2 gx = max(abs(parkLineC(P + dPx) - c), abs(c - parkLineC(P - dPx)));
    vec2 gy = max(abs(parkLineC(P + dPy) - c), abs(c - parkLineC(P - dPy)));
    vec2 wLine = sqrt(gx * gx + gy * gy) + 1e-4;
    float wArea = length(vec2(dFdx(s.area), dFdy(s.area))) + 1e-4;
    // a little jitter so a paper edge isn't ruler-straight up close
    float jit = (lnoise(P * 1.3) - 0.5) * 0.2 * (1.0 - fade);
    if (!s.inMap) {
      leafCol = vec3(0.78, 0.75, 0.72) * (0.92 + 0.08 * lnoise(P * 0.2));
      leafN = N;
      far = leafCol;
    } else {
      vec3 straw = vec3(1.35, 1.1, 0.6);
      float dryK = smoothstep(0.3, 0.7, s.dry + jit);
      leafCol = mix(leafCol, leafCol * straw, dryK);
      far = mix(far, far * straw, s.dry);
      float shadeK = smoothstep(0.35, 0.8, s.shade + jit);
      leafCol = mix(leafCol, mix(leafCol * 0.7, soilAt(P, 0.0), 0.45), shadeK);
      far = mix(far, far * 0.75, s.shade);
      // paving: paths and plazas, then avenues over them, each by its own edge; the look draws only where it shows
      float pave = max(parkStrip(s.pathC, s.pathH - jit, wLine.x), parkCover(s.area + jit, wArea));
      float road = parkStrip(s.roadC, s.roadH - jit, wLine.y);
      if (pave > 0.0) {
        bool onPath = s.path < s.area;
        vec3 nP = N;
        vec3 cP = lookPath(P, (onPath ? s.path : s.area) + jit, onPath ? wLine.x : wArea, nP);
        leafCol = mix(leafCol, cP, pave);
        leafN = normalize(mix(leafN, nP, pave));
      }
      if (road > 0.0) {
        vec3 nR = N;
        vec3 cR = lookRoad(P, s.road + jit, wLine.y, nR);
        leafCol = mix(leafCol, cR, road);
        leafN = normalize(mix(leafN, nR, road));
      }
      // far: the same edges (crisp at any distance: the cover is by the pixel), in the paving's average colours
      far = mix(far, vec3(0.78, 0.7, 0.6), pave);
      far = mix(far, vec3(0.147, 0.133, 0.125), road);
    }
  }
`

export function parkGroundMaterial(flat: FlatKey, map: GroundMap, look: Look): ParkGround {
  const leaf = leafMaterial(flat)
  const m = leaf.material
  const tex = map.textures
  const uniforms: ParkGroundUniforms = {
    uLines: { value: tex.lines },
    uAreas: { value: tex.areas },
    uHeight: { value: tex.height },
    uMapRect: { value: new THREE.Vector4(map.rect.x0, map.rect.z0, map.grid.w * map.grid.cell, map.grid.h * map.grid.cell) },
    uHRect: { value: new THREE.Vector4(map.hgrid.x0, map.hgrid.z0, map.hgrid.w * map.hgrid.cell, map.hgrid.h * map.hgrid.cell) },
  }
  const base = m.onBeforeCompile
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = patch(shader.fragmentShader, look)
  }
  m.customProgramCacheKey = () => `parque-ground-${flat}-${look.name}`
  return { ground: m, uniforms, dispose: () => m.dispose() }
}

/** leafGround.ts (another session's file) owns these anchors; if one is gone, fail loudly rather than lose the park */
function swap(src: string, anchor: string, by: string) {
  if (!src.includes(anchor)) throw new Error(`parkGroundMaterial: anchor ${JSON.stringify(anchor)} not found in leafGround's fragment shader`)
  return src.replace(anchor, by)
}

function patch(f: string, look: Look) {
  // at file scope, just before main(): leafGround's helpers (lh, lnoise, soilAt, stoneAt, the flat pattern) are all
  // above it by then; the maps' decoding, then the look's functions (their 'fade' is the file-scope copy)
  f = swap(f, 'void main() {', `${DECODE}\n${look.ground.replace(/\bfade\b/g, 'parkFade')}\nvoid main() {`)
  const FADE = 'float fade = smoothstep(uFade.x, uFade.y, distance(cameraPosition, vWPos));'
  f = swap(f, FADE, `${FADE}\nparkFade = fade;`)
  const MIX = 'diffuseColor.rgb = mix(leafCol, far, fade);'
  return swap(f, MIX, `${SURFACES}\n${MIX}`)
}
