// PROTOTYPE — the park's ground paper: the jardín's own (../jardin/leafGround.ts: Briznas or Flecos on the flat, soil
// on walls and where dug; its sand by height only in the garden's own plot), with the park's maps (groundMap.ts) laid
// over it per pixel. Every edge is a distance drawn crisp by the pixel's own footprint (its size on the ground), so
// paths, avenues and plazas stay one clean line from the path to the sky: paths and plazas (the look's paving), avenues
// (the look's card), dry grass takes straw colours, the ground under trees darkens toward soil, a beach along every
// shore, and the water itself (the look's, with ripples, the sky's reflection and a glint): the ground lies flat at the
// water line there (height.ts), so every shore line is the map's, fixed in the world however the terrain's triangles
// morph. Outside the map, the city's ground is plain grey card. The
// far colour (what everything fades to with distance) follows the same edges: once the far swatches are baked
// (swatches.ts: this same shader in bake mode, photographing each surface), it is those swatches, mixed by the maps.
// The terrain's copy (terrain.tsx) builds its own vertices: each is a place on a quadtree node's grid (cdlod.ts), slid
// toward the coarser grids by distance and lifted to the height map, and each pixel takes its normal from that map.
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms'
import { type FlatKey, leafMaterial } from '../jardin/leafGround'
import { SPAN } from '../jardin/terrain'
import { EYE_HEIGHT, HOLE, LEAF, MORPH, PATCH, RANGE, ROOT, SKIRT } from './cdlod'
import { AREA_RANGE, LINE_RANGE } from './fields'
import { BEACH, type GroundMap, PATH_HALF, ROAD_HALF } from './groundMap'
import type { Look } from './looks/types'
import { SURFACES as LAYERS, SWATCH_M } from './swatches'

export interface ParkGroundUniforms {
  uLines: { value: THREE.Texture }
  uAreas: { value: THREE.Texture }
  /** the water's depth at its channel's middle (groundMap.ts' room) */
  uRoom: { value: THREE.Texture }
  uHeight: { value: THREE.Texture }
  uMapRect: { value: THREE.Vector4 }
  uHRect: { value: THREE.Vector4 }
  /** the terrain's ranges (cdlod.ts' RANGE), scaled for the view's aspect by the terrain as it picks its nodes */
  uRange: { value: number[] }
  /** the far swatches (a placeholder until the bake lands), whether they're on, and the bake's forced surface */
  uSwatches: { value: THREE.DataArrayTexture }
  uSwatchOn: { value: number }
  uSurface: { value: number }
  /** the sky's (../cielo): the ripples' clock, and the night and shade the water's reflection takes */
  uClock: { value: number }
  uNight: { value: number }
  uShade: { value: THREE.Color }
  [k: string]: { value: unknown }
}

export interface ParkGround {
  ground: THREE.MeshStandardMaterial
  /** the same paper on the terrain's patches (terrain.tsx): the vertices placed on the GPU (PARK_TERRAIN) */
  terrain: THREE.MeshStandardMaterial
  uniforms: ParkGroundUniforms
  /** the same shader in bake mode: albedo only, no fade, one surface forced (by setSurface, an index of SURFACES) */
  bake: THREE.MeshStandardMaterial
  setSurface(k: number): void
  /** the baked swatches, or null to go back to the averaged far colours */
  setSwatches(t: THREE.DataArrayTexture | null): void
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
  // dry grass takes straw colours; under the trees, darker toward soil
  const vec3 PARK_STRAW = vec3(1.35, 1.1, 0.6);
  vec3 parkShaded(vec3 c, vec2 P) { return mix(c * 0.7, soilAt(P, 0.0), 0.45); }
  // the far swatches: one layer a surface, in SURFACES' order (swatches.ts)
  uniform sampler2DArray uSwatches;
  uniform float uSwatchOn;
  uniform float uSurface;
  // leafGround's sand and pond earth are by height: only in the garden's own plot (its dug pond under the jardín's water
  // plane); the park's beach and water are by the shore map
  bool parkJardin(vec2 p) { return max(abs(p.x), abs(p.y)) < ${(SPAN / 2 + 0.5).toFixed(1)}; }
  // the water: the sky's uniforms, and the water's noise (the look's lookWater and the ripples)
  uniform float uClock;
  uniform float uNight;
  uniform vec3 uShade;
  float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wn(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(wh(i), wh(i + vec2(1, 0)), u.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), u.x), u.y); }
  // where a band of water from depth D inward starts at P (depth there: its distance in from the shore): at D where
  // the channel is D + r deep at its middle (the room map, from the polygons themselves); where it's shallower, deeper
  // in by half as much again as it falls short, so the band narrows to a point and ends cleanly, instead of a sliver
  // along a channel only just deep enough, beading as the distance bytes wobble round D
  uniform sampler2D uRoom;
  float parkBandEdge(vec2 P, float depth, float D, float r) {
    float m = textureLod(uRoom, parkUv(P), 0.0).r * ${AREA_RANGE.toFixed(1)};
    return D + 1.5 * max(D + r - m, 0.0);
  }
  // how much of the pixel is water, and the water's normal (world): set in main(), read at the roughness, the normal
  // and the sky's reflection
  float parkWet = 0.0;
  vec3 parkWaterN = vec3(0.0, 1.0, 0.0);
`

const SURFACES = /* glsl */ `
  #ifdef PARK_BAKE
  {
    // bake mode: no maps, one surface forced, as it looks inside a big patch of it (swatches.ts)
    int k = int(uSurface + 0.5);
    float w = length(vec2(length(dFdx(P)), length(dFdy(P)))) + 1e-4;
    vec3 nB = N;
    if (k == 1) leafCol *= PARK_STRAW;
    else if (k == 2) leafCol = parkShaded(leafCol, P);
    else if (k == 3) leafCol = lookPath(P, -1.0, w, nB);
    else if (k == 4) leafCol = lookRoad(P, -3.0, 6.0, w, nB);
    else if (k == 5) leafCol = mix(leafCol, uPal[6] * (0.9 + T.h * 0.2), 0.85);
    far = leafCol;
  }
  #else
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
    float wWater = length(vec2(dFdx(s.water), dFdy(s.water))) + 1e-4;
    // the pixel's footprint along x and along z (m), for the water's look and its ripples
    float pxW = max(length(vec2(dPx.x, dPy.x)), length(vec2(dPx.y, dPy.y))) + 1e-4;
    // the far swatches' coordinates, at two scales, the second turned and offset so the repeat never lines up, with
    // their footprints (the lookups sit in branches, so they take their gradients from here). v runs to −z, as the
    // bake's camera saw it, so the swatch isn't a mirror image of the near paper.
    vec2 Pm = vec2(P.x, -P.y);
    mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
    vec2 ua = Pm / ${SWATCH_M.toFixed(1)};
    vec2 uadx = vec2(dPx.x, -dPx.y) / ${SWATCH_M.toFixed(1)};
    vec2 uady = vec2(dPy.x, -dPy.y) / ${SWATCH_M.toFixed(1)};
    vec2 ub = turn * Pm / 31.0 + 0.37;
    vec2 ubdx = turn * vec2(dPx.x, -dPx.y) / 31.0;
    vec2 ubdy = turn * vec2(dPy.x, -dPy.y) / 31.0;
    #define SW(k) mix(textureGrad(uSwatches, vec3(ua, k), uadx, uady).rgb, textureGrad(uSwatches, vec3(ub, k), ubdx, ubdy).rgb, 0.35)
    // a little jitter so a paper edge isn't ruler-straight up close
    float jit = (lnoise(P * 1.3) - 0.5) * 0.2 * (1.0 - fade);
    if (!s.inMap) {
      leafCol = vec3(0.78, 0.75, 0.72) * (0.92 + 0.08 * lnoise(P * 0.2));
      leafN = N;
      far = leafCol;
    } else {
      float dryK = smoothstep(0.3, 0.7, s.dry + jit);
      leafCol = mix(leafCol, leafCol * PARK_STRAW, dryK);
      far = mix(far, far * PARK_STRAW, s.dry);
      float shadeK = smoothstep(0.35, 0.8, s.shade + jit);
      leafCol = mix(leafCol, parkShaded(leafCol, P), shadeK);
      far = mix(far, far * 0.75, s.shade);
      // the beach: a band along every shore by the shore map, crisp by the pixel, the same near and far (the far
      // swatch is this very sand, baked); paths cross it
      float beach = parkCover(s.water - ${BEACH.toFixed(2)}, wWater);
      if (beach > 0.0) {
        leafCol = mix(leafCol, mix(leafCol, uPal[6] * (0.9 + T.h * 0.2), 0.85), beach);
        far = mix(far, mix(far, uPal[6], 0.85), beach);
      }
      // paving: paths and plazas, then avenues over them, each by its own edge; the look draws only where it shows
      float pave = max(parkStrip(s.pathC, s.pathH - jit, wLine.x), parkCover(s.area + jit, wArea));
      float road = parkStrip(s.roadC, s.roadH - jit, wLine.y);
      #ifdef LOOK_EDGE
      {
        // the look's lawn just outside the nearest edge (a path's, a plaza's or an avenue's), under the paving
        float dPave = min(s.path, s.area);
        float dE = min(dPave, s.road) + jit;
        float wE = s.road < dPave ? wLine.y : s.path < s.area ? wLine.x : wArea;
        if (dE > 0.0 && dE < 1.0) leafCol *= lookEdge(P, dE, wE);
      }
      #endif
      if (pave > 0.0) {
        bool onPath = s.path < s.area;
        vec3 nP = N;
        vec3 cP = lookPath(P, (onPath ? s.path : s.area) + jit, onPath ? wLine.x : wArea, nP);
        leafCol = mix(leafCol, cP, pave);
        leafN = normalize(mix(leafN, nP, pave));
      }
      if (road > 0.0) {
        vec3 nR = N;
        vec3 cR = lookRoad(P, s.road + jit, s.roadH - jit, wLine.y, nR);
        leafCol = mix(leafCol, cR, road);
        leafN = normalize(mix(leafN, nR, road));
      }
      // far: the same edges (crisp at any distance: the cover is by the pixel), in the paving's average colours
      far = mix(far, LOOK_FAR_PATH, pave);
      far = mix(far, LOOK_FAR_ROAD, road);
      // or, once baked, the swatches: the near paper photographed, mixed by the same factors, and the shore's sand
      if (uSwatchOn > 0.5 && fade > 0.0) {
        // dry and shade by the near's own thresholds (so the shade stays under the trees, as near), eased back to the
        // plain cover where a pixel spans a map texel or more (a threshold of a 2 m map would crawl there)
        float soft = smoothstep(0.5, 2.0, max(length(dPx), length(dPy)));
        float dryF = mix(smoothstep(0.3, 0.7, s.dry), s.dry, soft);
        float shadeF = mix(smoothstep(0.35, 0.8, s.shade), s.shade, soft);
        vec3 fFar = SW(0.0);
        if (dryF > 0.0) fFar = mix(fFar, SW(1.0), dryF);
        if (shadeF > 0.0) fFar = mix(fFar, SW(2.0), shadeF);
        if (beach > 0.0) fFar = mix(fFar, SW(5.0), beach);
        if (pave > 0.0) fFar = mix(fFar, SW(3.0), pave);
        if (road > 0.0) fFar = mix(fFar, SW(4.0), road);
        // a slow macro tone (mowing-stripe-like on lawns), so a far lawn reads as a lawn, not a tile
        float macro = 0.93 + 0.07 * lnoise(P * 0.012) + 0.03 * sin(dot(P, vec2(0.06, 0.02)));
        far = fFar * macro;
      }
      // the water, over everything (a path running into it ends at the shore line), its edge the map's shore, crisp by
      // the pixel; the same colour near and far, so no ring where the near fades out
      parkWet = parkCover(s.water, wWater);
      if (parkWet > 0.0) {
        vec3 cW = lookWater(P, s.water, pxW, -s.water);
        leafCol = mix(leafCol, cW, parkWet);
        far = mix(far, cW, parkWet);
        // ripples: two slow layers, as a tilt; faded as they shrink under a few pixels (far: calm, with glints)
        float t = uClock;
        vec2 q1 = P * 0.35 + vec2(t * 0.05, t * 0.03);
        vec2 q2 = P * 0.9 - vec2(t * 0.04, -t * 0.06);
        float e = 0.05;
        vec2 g1 = vec2(wn(q1 + vec2(e, 0.0)) - wn(q1 - vec2(e, 0.0)), wn(q1 + vec2(0.0, e)) - wn(q1 - vec2(0.0, e))) / (2.0 * e);
        vec2 g2 = vec2(wn(q2 + vec2(e, 0.0)) - wn(q2 - vec2(e, 0.0)), wn(q2 + vec2(0.0, e)) - wn(q2 - vec2(0.0, e))) / (2.0 * e);
        float k1 = 1.0 - smoothstep(0.15, 0.6, pxW * 0.35);
        float k2 = 1.0 - smoothstep(0.15, 0.6, pxW * 0.9);
        vec2 g = g1 * 0.06 * k1 + g2 * 0.03 * k2;
        parkWaterN = normalize(vec3(-g.x, 1.0, -g.y));
      }
    }
    #undef SW
  }
  #endif
`

const f1 = (v: number) => v.toFixed(1)

/** the terrain's vertex header: the node each instance draws, the height map, and cdlod.ts' `morph` */
const TERRAIN_HEAD = /* glsl */ `
  attribute vec4 aNode; // x0, z0, size, level
  uniform sampler2D uHeight;
  uniform vec4 uHRect;
  uniform float uRange[${RANGE.length}];
  float parkH(vec2 xz) { return textureLod(uHeight, (xz - uHRect.xy) / uHRect.zw, 0.0).r; }
  // cdlod.ts' morph, line for line: from the node's own level up to three more, the distance from where the vertex has
  // got to sets how far that level's odd vertices slide onto their even neighbours; once all the way, on to the next
  // level's grid. The origin chunk's edge (the collar's vertices) never slides. Returns the place and the grid's
  // spacing there.
  vec3 parkMorph(vec2 p, float level) {
    vec2 q = p;
    float c = ${f1(LEAF / PATCH)} * exp2(level);
    float cEff = c;
    if (abs(max(abs(p.x), abs(p.y)) - ${f1(HOLE)}) < 0.01) return vec3(q, cEff);
    int l0 = int(level + 0.5);
    int top = min(l0 + 3, ${RANGE.length - 1});
    for (int l = l0; l <= top; l++) {
      float r = uRange[l];
      float d = length(vec3(q.x - cameraPosition.x, cameraPosition.y * ${EYE_HEIGHT.toFixed(2)}, q.y - cameraPosition.z));
      float m = clamp((d - ${MORPH.toFixed(2)} * r) / (${(1 - MORPH).toFixed(2)} * r), 0.0, 1.0);
      cEff = c * (1.0 + m);
      if (m <= 0.0) break;
      q -= mod(floor((q - vec2(${f1(ROOT.x0)}, ${f1(ROOT.z0)})) / c + 0.5), 2.0) * m * c;
      if (m < 1.0) break;
      c *= 2.0;
    }
    return vec3(q, cEff);
  }
`

/** in place of three's normal and position: the vertex's place, slid and lifted (the skirt row hung below) */
const TERRAIN_BODY = /* glsl */ `
  float parkCell = aNode.z / ${f1(PATCH)};
  vec3 parkM = parkMorph(aNode.xy + position.xz * parkCell, aNode.w);
  vec2 parkXZ = parkM.xy;
  float parkE = max(parkM.z, 2.0);
  vec3 objectNormal = normalize(vec3(parkH(parkXZ - vec2(parkE, 0.0)) - parkH(parkXZ + vec2(parkE, 0.0)), 2.0 * parkE, parkH(parkXZ - vec2(0.0, parkE)) - parkH(parkXZ + vec2(0.0, parkE))));
  vec3 parkPos = vec3(parkXZ.x, parkH(parkXZ) - position.y * ${f1(SKIRT)}, parkXZ.y);
  #ifdef USE_TANGENT
  vec3 objectTangent = vec3(1.0, 0.0, 0.0);
  #endif
`

/** a stand-in for the swatches until the bake lands (never shown: uSwatchOn is 0 till then), one texel a layer */
function placeholder() {
  const t = new THREE.DataArrayTexture(new Uint8Array(4 * LAYERS.length).fill(128), 1, 1, LAYERS.length)
  t.needsUpdate = true
  return t
}

export function parkGroundMaterial(flat: FlatKey, map: GroundMap, look: Look): ParkGround {
  const tex = map.textures
  const blank = placeholder()
  const uniforms: ParkGroundUniforms = {
    uLines: { value: tex.lines },
    uAreas: { value: tex.areas },
    uRoom: { value: tex.room },
    uHeight: { value: tex.height },
    uMapRect: { value: new THREE.Vector4(map.rect.x0, map.rect.z0, map.grid.w * map.grid.cell, map.grid.h * map.grid.cell) },
    uHRect: { value: new THREE.Vector4(map.hgrid.x0, map.hgrid.z0, map.hgrid.w * map.hgrid.cell, map.hgrid.h * map.hgrid.cell) },
    uSwatches: { value: blank },
    uSwatchOn: { value: 0 },
    uSurface: { value: 0 },
    uRange: { value: [...RANGE] },
    uClock: CIELO.uniforms.uClock,
    uNight: CIELO.uniforms.uNight,
    uShade: CIELO.uniforms.uShade,
  }
  const make = (kind: 'ground' | 'bake' | 'terrain') => {
    const m = leafMaterial(flat).material
    const base = m.onBeforeCompile
    m.onBeforeCompile = (shader, renderer) => {
      base.call(m, shader, renderer)
      Object.assign(shader.uniforms, uniforms)
      shader.fragmentShader = patch(shader.fragmentShader, look)
      if (kind !== 'terrain') return
      shader.vertexShader = terrainVertex(shader.vertexShader)
      shader.fragmentShader = terrainFragment(shader.fragmentShader)
    }
    if (kind === 'bake') m.defines = { PARK_BAKE: '' }
    if (kind === 'terrain') m.defines = { PARK_TERRAIN: '' }
    m.customProgramCacheKey = () => `parque-ground-${kind}-${flat}-${look.name}`
    return m
  }
  const ground = make('ground')
  const bake = make('bake')
  const terrain = make('terrain')
  return {
    ground,
    terrain,
    uniforms,
    bake,
    setSurface: (k) => void (uniforms.uSurface.value = k),
    setSwatches: (t) => {
      uniforms.uSwatches.value = t ?? blank
      uniforms.uSwatchOn.value = t ? 1 : 0
    },
    dispose: () => {
      ground.dispose()
      terrain.dispose()
      bake.dispose()
      blank.dispose()
    },
  }
}

/** leafGround.ts (another session's file) owns these anchors; if one is gone, fail loudly rather than lose the park */
function swap(src: string, anchor: string, by: string) {
  if (!src.includes(anchor)) throw new Error(`parkGroundMaterial: anchor ${JSON.stringify(anchor)} not found in leafGround's fragment shader`)
  return src.replace(anchor, by)
}

/** the paving's average colours (the far until the swatches are baked), unless the look gives its own */
const FAR_DEFAULTS = /* glsl */ `
  #ifndef LOOK_FAR_PATH
  #define LOOK_FAR_PATH vec3(0.78, 0.7, 0.6)
  #endif
  #ifndef LOOK_FAR_ROAD
  #define LOOK_FAR_ROAD vec3(0.147, 0.133, 0.125)
  #endif
`

function patch(f: string, look: Look) {
  // at file scope, just before main(): leafGround's helpers (lh, lnoise, soilAt, stoneAt, the flat pattern) are all
  // above it by then; the maps' decoding, then the look's functions (their 'fade' is the file-scope copy)
  f = swap(f, 'void main() {', `${DECODE}\n${look.ground.replace(/\bfade\b/g, 'parkFade')}\n${look.water.replace(/\bfade\b/g, 'parkFade')}\n${FAR_DEFAULTS}\nvoid main() {`)
  // leafGround's sand and pond earth by height: the garden's plot only (the park's are by the shore map, below)
  for (const y of ['0.16', '0.02']) f = swap(f, `if (vWPos.y < uWater + ${y})`, `if (parkJardin(vWPos.xz) && vWPos.y < uWater + ${y})`)
  const FADE = 'float fade = smoothstep(uFade.x, uFade.y, distance(cameraPosition, vWPos));'
  // (in bake mode the near look is what's photographed, however far the bake's camera)
  f = swap(f, FADE, `${FADE}\n#ifdef PARK_BAKE\nfade = 0.0;\n#endif\nparkFade = fade;`)
  const MIX = 'diffuseColor.rgb = mix(leafCol, far, fade);'
  f = swap(f, MIX, `${SURFACES}\n${MIX}`)
  // bake mode's output is the albedo, unlit (the scene's lights and the time of day light the swatches where they're drawn)
  const OUT = '#include <opaque_fragment>'
  f = swap(f, OUT, `#ifdef PARK_BAKE\ngl_FragColor = vec4(diffuseColor.rgb, 1.0);\n#else\n${OUT}\n#endif`)
  // the water: its low roughness (the sun and the moon glint on it), its rippled normal, and the sky it reflects
  const ROUGH = '#include <roughnessmap_fragment>'
  f = swap(f, ROUGH, `${ROUGH}\nroughnessFactor = mix(roughnessFactor, 0.18, parkWet);`)
  const NORMAL = 'normal = normalize((viewMatrix * vec4(leafN, 0.0)).xyz);'
  f = swap(f, NORMAL, `${NORMAL}\nif (parkWet > 0.0) normal = normalize(mix(normal, (viewMatrix * vec4(parkWaterN, 0.0)).xyz, parkWet));`)
  const FOG = '#include <fog_fragment>'
  return swap(f, FOG, `${SKY}\n${FOG}`)
}

/**
 * the sky the water reflects, by Fresnel on its rippled normal (near, ripples catch it on their slopes; far, where
 * they've faded, the water is a calm sheet): the horizon's colour (the fog's) low, a zenith tint higher. The game's
 * day sky is peach, which would turn the lake to milk, so the zenith tint is a paper blue by day, taking the horizon's
 * gold as uShade warms (golden hour, dusk), and the night's deep blue by uNight; the reflection is fainter by day (blue
 * water with a sheen) and full once the sky has colour.
 */
const SKY = /* glsl */ `
  #ifndef PARK_BAKE
  if (parkWet > 0.0) {
    vec3 V = normalize(cameraPosition - vWPos);
    float fres = pow(1.0 - max(dot(V, parkWaterN), 0.0), 5.0);
    vec3 R = reflect(-V, parkWaterN);
    #ifdef USE_FOG
      vec3 horizon = fogColor;
    #else
      vec3 horizon = uShade;
    #endif
    // warm: 0 under a white (noon) or blue (night) shade, 1 at golden hour's #f6d2bc
    float warm = clamp((1.0 - uShade.b / max(uShade.r, 1e-3)) * 2.2, 0.0, 1.0);
    float night = smoothstep(0.3, 0.9, uNight);
    vec3 zenith = mix(mix(vec3(0.33, 0.58, 0.79), horizon, warm * 0.85), vec3(0.01, 0.023, 0.133), night);
    vec3 sky = mix(horizon, zenith, smoothstep(0.0, 0.3, R.y));
    float k = mix(0.01 + 0.28 * fres, 0.12 + 0.75 * fres, max(warm, night * 0.5));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, sky, k * parkWet);
  }
  #endif
`

/** the terrain's vertices (leafGround's vertex shader, after its own patch): three's object normal and position become
 * the node's slid and lifted vertex; leafGround's lines after '#include <begin_vertex>' (vWPos, vWN) stay after it */
function terrainVertex(v: string) {
  const need = (a: string) => {
    if (!v.includes(a)) throw new Error(`parkGroundMaterial: anchor ${JSON.stringify(a)} not found in the terrain's vertex shader`)
  }
  for (const a of ['#include <common>', '#include <beginnormal_vertex>', '#include <begin_vertex>']) need(a)
  return v
    .replace('#include <common>', `#include <common>\n${TERRAIN_HEAD}`)
    .replace('#include <beginnormal_vertex>', TERRAIN_BODY)
    .replace('#include <begin_vertex>', 'vec3 transformed = parkPos;')
}

/** the terrain's pixels take their normal from the height map (±2 m, its own cell), so the far ground is shaded by its
 * real shape rather than by the coarse grid it's drawn on */
function terrainFragment(f: string) {
  f = swap(f, 'void main() {', `uniform sampler2D uHeight;\nuniform vec4 uHRect;\nfloat parkH(vec2 xz) { return texture2D(uHeight, (xz - uHRect.xy) / uHRect.zw).r; }\nvoid main() {`)
  return swap(
    f,
    'vec3 N = vWN;',
    'vec3 N = normalize(vec3(parkH(vWPos.xz - vec2(2.0, 0.0)) - parkH(vWPos.xz + vec2(2.0, 0.0)), 4.0, parkH(vWPos.xz - vec2(0.0, 2.0)) - parkH(vWPos.xz + vec2(0.0, 2.0))));',
  )
}
