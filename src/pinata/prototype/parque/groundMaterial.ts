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
// Depth from the sky: the trees' painted shadows, everywhere, following the sun (a march toward it through the crown
// map, groundMap.ts), giving way to the real shadows inside the sun's shadow patch; and paper-layer edges, the lawn a
// sheet lying over the paths, plazas, avenues and water (a thin drop shadow on the lower side away from the sun, a light
// rim on the lawn's cut edge toward it; a look can turn the layers over, tune or drop them). Both are the key light's:
// the lights' loop takes them with the real shadow, the darker of the two, to one cool shade, so neither doubles nor
// seams where the other begins (sun.tsx sets the sun's uniforms each frame).
// The terrain's copy (terrain.tsx) builds its own vertices: each is a place on a quadtree node's grid (cdlod.ts), slid
// toward the coarser grids by distance and lifted to the height map, and each pixel takes its normal from that map.
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms'
import { type FlatKey, leafMaterial } from '../jardin/leafGround'
import { SPAN } from '../jardin/terrain'
import { EYE_HEIGHT, HOLE, LEAF, MORPH, PATCH, RANGE, ROOT, SKIRT } from './cdlod'
import { AREA_RANGE, LINE_RANGE } from './fields'
import { BEACH, CROWN_HALF, CROWN_MID, CROWN_STEP, type GroundMap, PATH_HALF, ROAD_HALF } from './groundMap'
import type { Look } from './looks/types'
import { SUN_SHADE, SUN_SHADE_GLSL } from './sunShade'
import { SURFACES as LAYERS, SWATCH_M } from './swatches'
import { HOLE_GLSL, HOLE_MAIN, HOLE_UNIFORMS } from '../edificios/interior/holes'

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
  /** the trees' painted shadows: the crown map and its rectangle (world x0, z0, w, h), the casters' mask and its */
  uCrowns: { value: THREE.Texture }
  uCrownRect: { value: THREE.Vector4 }
  uCasters: { value: THREE.Texture }
  uCastRect: { value: THREE.Vector4 }
  /** the key light (sun.tsx, each frame): toward it (world), its shadow matrix (world → the shadow map's 0–1), its
   * patch's half-size (m), whether its real shadows are drawn (0/1), and how strong the painted shadows and the paper
   * edges are (0–1: by its height and the night) */
  uSunDir: { value: THREE.Vector3 }
  uSunShadow: { value: THREE.Matrix4 }
  uSunPatch: { value: number }
  uSunReal: { value: number }
  uPaint: { value: number }
  uEdgeSun: { value: number }
  /** not in the GLSL: the key light itself (sun.tsx sets it), whose shadow matrix the ground's materials copy just
   * before they're drawn, after the frame's shadow pass (onBeforeRender), so the hand-over is never a frame behind */
  uSunLight: { value: THREE.DirectionalLight | null }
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
  // the trees' painted shadows (groundMap.ts' crown map and casters' mask) and the key light (sun.tsx)
  uniform sampler2D uCrowns;
  uniform vec4 uCrownRect;
  uniform sampler2D uCasters;
  uniform vec4 uCastRect;
  uniform vec3 uSunDir;
  uniform mat4 uSunShadow;
  uniform float uSunPatch;
  uniform float uSunReal;
  uniform float uPaint;
  uniform float uEdgeSun;
  // how much of the key light's direct light reaches the pixel past the painted shadows and the paper edges' drop
  // shadows (the lights' loop takes it with the real shadow's), and how much the lawn's cut edge lifts its colour
  float parkSun = 1.0;
  float parkRim = 0.0;
  // the crowns over Q: their cover (0–1, a dome a crown) and height (m); none past the map (its margin, clamped)
  vec2 parkCrown(vec2 Q) { return textureLod(uCrowns, (Q - uCrownRect.xy) / uCrownRect.zw, 0.0).rg * vec2(1.0, ${(255 * CROWN_STEP).toFixed(1)}); }
  // 1 under the crown of a tree casting a real shadow (the casters' mask), 0 elsewhere
  float parkCaster(vec2 Q) {
    vec2 uv = (Q - uCastRect.xy) / uCastRect.zw;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    return textureLod(uCasters, uv, 0.0).r;
  }
  // how much the painted shadows give way to the real ones at W: none outside the real shadow patch (in the light's
  // frame, as the shadow map is drawn), all 8 m inside its edge, over a band from 2 m
  float parkHand(vec3 W) {
    vec4 s = uSunShadow * vec4(W, 1.0);
    vec3 uv = s.xyz / s.w;
    float e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)) * 2.0 * uSunPatch;
    return uSunReal * smoothstep(2.0, 8.0, e) * step(0.0, uv.z) * step(uv.z, 1.0);
  }
  // the painted shadow at W (0–1): the ray from it toward the sun marched at 12 heights from 0.8 m to the tallest crowns'
  // (at most 45 m out), in a crown where its height there is within the crown's mass (an ellipsoid: CROWN_MID of its
  // height, CROWN_HALF of it either side at its foot, none at its rim), softened over half a step; a crown whose tree
  // casts a real shadow gives way inside the real shadow's patch
  float parkTreeShadow(vec3 W) {
    float hl = length(uSunDir.xz);
    float tanE = uSunDir.y / max(hl, 1e-3);
    vec2 d = uSunDir.xz / max(hl, 1e-4);
    // (12 steps: 8 bead a long low sun's shadows, whose steps then outgrow the crowns)
    float h0 = 0.8;
    float dh = (clamp(45.0 * tanE, 2.0, 21.0) - h0) / 12.0;
    float soft = 0.5 * dh + 0.15;
    float hand = parkHand(W);
    float occ = 0.0;
    for (int k = 0; k < 12; k++) {
      float h = h0 + (float(k) + 0.5) * dh;
      vec2 Q = W.xz + d * (h / tanE);
      vec2 cr = parkCrown(Q);
      float hw = ${CROWN_HALF.toFixed(2)} * cr.y * cr.x;
      float o = (1.0 - smoothstep(hw - soft, hw + soft, abs(h - ${CROWN_MID.toFixed(2)} * cr.y))) * smoothstep(0.0, 0.1, cr.x);
      if (hand > 0.0) o *= 1.0 - hand * parkCaster(Q);
      occ = max(occ, o);
      if (occ > 0.99) break;
    }
    return occ;
  }
  // the fields the paper edges lie along, at Q (explicit LOD: read in a branch): the paving's (paths, plazas, avenues:
  // the nearest) or the shore's, each + on the lawn's (the land's) side
  float parkEdgeField(vec2 Q, bool shore) {
    vec2 uv = parkUv(Q);
    vec4 A = textureLod(uAreas, uv, 0.0);
    if (shore) return (A.g * 255.0 - 128.0) / 127.0 * ${AREA_RANGE.toFixed(1)};
    vec4 L = textureLod(uLines, uv, 0.0);
    float path = L.r * ${LINE_RANGE.toFixed(1)} - L.g * ${PATH_HALF.toFixed(1)};
    float road = L.b * ${LINE_RANGE.toFixed(1)} - L.a * ${ROAD_HALF.toFixed(1)};
    return min(min(path, road), (A.r * 255.0 - 128.0) / 127.0 * ${AREA_RANGE.toFixed(1)});
  }
`

/** the paper edges' tuning, unless the look gives its own (looks/types.ts) */
const EDGE_DEFAULTS = /* glsl */ `
  #ifndef LOOK_EDGE_SHADOW
  #define LOOK_EDGE_SHADOW 0.75
  #endif
  #ifndef LOOK_EDGE_SHADOW_W
  #define LOOK_EDGE_SHADOW_W 0.05
  #endif
  #ifndef LOOK_EDGE_SHADOW_SOFT
  #define LOOK_EDGE_SHADOW_SOFT 0.3
  #endif
  #ifndef LOOK_EDGE_RIM
  #define LOOK_EDGE_RIM 0.8
  #endif
  #ifndef LOOK_EDGE_RIM_W
  #define LOOK_EDGE_RIM_W 0.04
  #endif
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
    // the trees' painted shadow (its march has no derivatives; its edge's footprint is taken here, before any branch)
    float treeOcc = uPaint > 0.0 ? parkTreeShadow(vWPos) : 0.0;
    float treeAA = fwidth(treeOcc);
    // the buildings' painted shadows (sunShade.ts: a map of their depth from the sun; explicit LOD, no derivatives),
    // folded into the same painted term as the trees'
    float bldOcc = uPaint > 0.0 ? parkBuildingShade(vWPos, vec3(0.0, 1.0, 0.0)) : 0.0;
    if (!s.inMap) {
      leafCol = vec3(0.78, 0.75, 0.72) * (0.92 + 0.08 * lnoise(P * 0.2));
      parkSun *= 1.0 - uPaint * bldOcc;
      leafN = N;
      far = leafCol;
    } else {
      // the far colour first, with the covers it and the near paper share; the near paper follows, where it shows
      far = mix(far, far * PARK_STRAW, s.dry);
      far = mix(far, far * 0.75, s.shade);
      // the beach: a band along every shore by the shore map, crisp by the pixel, the same near and far (the far
      // swatch is this very sand, baked); paths cross it
      float beach = parkCover(s.water - ${BEACH.toFixed(2)}, wWater);
      if (beach > 0.0) far = mix(far, mix(far, uPal[6], 0.85), beach);
      // paving: paths and plazas, then avenues over them, each by its own edge; the look draws only where it shows
      float pave = max(parkStrip(s.pathC, s.pathH - jit, wLine.x), parkCover(s.area + jit, wArea));
      float road = parkStrip(s.roadC, s.roadH - jit, wLine.y);
      // (past the fade the near paper is thrown away: leafGround skips its own the same way)
      if (fade < 1.0) {
        float dryK = smoothstep(0.3, 0.7, s.dry + jit);
        leafCol = mix(leafCol, leafCol * PARK_STRAW, dryK);
        float shadeK = smoothstep(0.35, 0.8, s.shade + jit);
        leafCol = mix(leafCol, parkShaded(leafCol, P), shadeK);
        if (beach > 0.0) leafCol = mix(leafCol, mix(leafCol, uPal[6] * (0.9 + T.h * 0.2), 0.85), beach);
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
      // the trees' painted shadows: a cut paper edge (at half the march's cover, a pixel wide), eased back to the plain
      // cover once a pixel spans a map texel (a threshold of a 2 m map would crawl there), gone once it spans a few (the
      // crowns are then under a pixel or two)
      if (uPaint > 0.0) {
        float pxM = max(length(dPx), length(dPy));
        float aa = clamp(treeAA, 0.02, 0.5);
        float sh = mix(smoothstep(0.5 - aa, 0.5 + aa, treeOcc), treeOcc, smoothstep(0.5, 2.0, pxM)) * (1.0 - smoothstep(2.5, 6.0, pxM));
        parkSun *= 1.0 - uPaint * max(sh, bldOcc);
      }
      #ifndef LOOK_PAPER_EDGE_OFF
      // the paper edges: at the nearest of the paving's edge and the shore, the upper sheet's side + (the lawn over the
      // paving, or the paving over the lawn for a look that lays its paving on it: LOOK_PAVE_UP; the land over the water
      // always), the edge's direction from the field's slope (read either side of the pixel); a drop shadow on the
      // lower side where the sun is over the upper one, a rim on the upper sheet's cut edge where the sun faces it. At
      // least 1.8 and 1.5 pixels wide, so they read from the sky; gone once the paving's under a pixel
      if (uEdgeSun > 0.0) {
        float dPave = min(min(s.path, s.area), s.road);
        float wPave = s.road < min(s.path, s.area) ? wLine.y : s.path < s.area ? wLine.x : wArea;
        #ifdef LOOK_PAVE_UP
        float ePave = -(dPave + jit);
        #else
        float ePave = dPave + jit;
        #endif
        bool shore = abs(s.water) < abs(ePave);
        float e = shore ? s.water : ePave;
        float pxE = shore ? wWater : wPave;
        float hl = length(uSunDir.xz);
        float tanE = uSunDir.y / max(hl, 1e-3);
        float ws = max(LOOK_EDGE_SHADOW_W * clamp(0.7 / tanE, 0.7, 3.0), 1.8 * pxE);
        float wr = max(LOOK_EDGE_RIM_W, 1.5 * pxE);
        float farK = 1.0 - smoothstep(0.6, 1.5, pxE);
        if (e > -ws - pxE && e < wr + pxE && farK > 0.0 && hl > 1e-3) {
          float gs = 0.75;
          vec2 n = vec2(parkEdgeField(P + vec2(gs, 0.0), shore) - parkEdgeField(P - vec2(gs, 0.0), shore), parkEdgeField(P + vec2(0.0, gs), shore) - parkEdgeField(P - vec2(0.0, gs), shore));
          #ifdef LOOK_PAVE_UP
          if (!shore) n = -n;
          #endif
          float c = dot(n / max(length(n), 1e-4), uSunDir.xz / hl);
          // (a paving edge under the water isn't drawn)
          float k = uEdgeSun * farK * (shore ? 1.0 : 1.0 - parkWet);
          float x = -e;
          float sk = smoothstep(-0.5 * pxE, 0.5 * pxE, x) * (1.0 - smoothstep(ws - max(LOOK_EDGE_SHADOW_SOFT * ws, 0.5 * pxE), ws + 0.5 * pxE, x));
          parkSun *= 1.0 - LOOK_EDGE_SHADOW * k * sk * smoothstep(0.0, 0.35, c);
          float rk = smoothstep(-0.5 * pxE, 0.5 * pxE, e) * (1.0 - smoothstep(wr - 0.5 * pxE, wr + 0.5 * pxE, e));
          parkRim = LOOK_EDGE_RIM * k * rk * smoothstep(0.0, 0.35, -c);
        }
      }
      #endif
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
    uCrowns: { value: tex.crowns },
    uCrownRect: { value: new THREE.Vector4(map.crowns.grid.x0, map.crowns.grid.z0, map.crowns.grid.w * map.crowns.grid.cell, map.crowns.grid.h * map.crowns.grid.cell) },
    uCasters: { value: tex.casters },
    uCastRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunShadow: { value: new THREE.Matrix4() },
    uSunPatch: { value: 30 },
    uSunReal: { value: 0 },
    uPaint: { value: 0 },
    uEdgeSun: { value: 0 },
    uSunLight: { value: null },
  }
  // the key light's shadow matrix as the shadow map was just drawn (three writes it in the shadow pass, after useFrame)
  const sunMatrix = () => {
    const l = uniforms.uSunLight.value
    if (l) uniforms.uSunShadow.value.copy(l.shadow.matrix)
  }
  const make = (kind: 'ground' | 'bake' | 'terrain') => {
    const m = leafMaterial(flat).material
    const base = m.onBeforeCompile
    m.onBeforeCompile = (shader, renderer) => {
      base.call(m, shader, renderer)
      Object.assign(shader.uniforms, uniforms, SUN_SHADE, HOLE_UNIFORMS)
      shader.fragmentShader = patch(shader.fragmentShader, look)
      if (kind !== 'terrain') return
      shader.vertexShader = terrainVertex(shader.vertexShader)
      shader.fragmentShader = terrainFragment(shader.fragmentShader)
    }
    if (kind === 'bake') m.defines = { PARK_BAKE: '' }
    if (kind === 'terrain') m.defines = { PARK_TERRAIN: '' }
    m.customProgramCacheKey = () => `parque-ground-${kind}-${flat}-${look.name}`
    if (kind !== 'bake') m.onBeforeRender = sunMatrix
    // the ground is drawn after the other opaque objects (terrain.tsx), so what stands in front of it has written its depth
    // first; one depth step back, so it still loses every exact tie to what was laid flush on it, as it did drawn first
    if (kind !== 'bake') Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 1 })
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
  f = swap(f, 'void main() {', `${DECODE}\n${SUN_SHADE_GLSL}\n${HOLE_GLSL}\n${look.ground.replace(/\bfade\b/g, 'parkFade')}\n${look.water.replace(/\bfade\b/g, 'parkFade')}\n${FAR_DEFAULTS}\n${EDGE_DEFAULTS}\n${KEY}\nvoid main() {`)
  // the ground opens over the landmarks' interiors below ground while they're drawn (../edificios/interior/holes.ts)
  f = swap(f, 'void main() {', `void main() {\n${HOLE_MAIN}`)
  // leafGround's sand and pond earth by height: the garden's plot only (the park's are by the shore map, below)
  for (const y of ['0.16', '0.02']) f = swap(f, `if (vWPos.y < uWater + ${y})`, `if (parkJardin(vWPos.xz) && vWPos.y < uWater + ${y})`)
  const FADE = 'float fade = smoothstep(uFade.x, uFade.y, distance(cameraPosition, vWPos));'
  // (in bake mode the near look is what's photographed, however far the bake's camera)
  f = swap(f, FADE, `${FADE}\n#ifdef PARK_BAKE\nfade = 0.0;\n#endif\nparkFade = fade;`)
  const MIX = 'diffuseColor.rgb = mix(leafCol, far, fade);'
  // (the lawn's rim on the colour drawn, near or far)
  f = swap(f, MIX, `${SURFACES}\n${MIX}\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.03, parkRim);`)
  f = swap(f, '#include <lights_fragment_begin>', keyLight())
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
 * three's lights' loop with the key light's shade: each directional light's real shadow is kept aside (parkReal), and
 * the key light's (the one toward uSunDir: the sun, the moon) direct light takes the darker of it (exactly as three
 * draws it) and the painted shadows (parkSun, down to a cool shade a few % of the light), so real and painted shadows
 * on the ground are one tone and where the painted give way to the real (and the real end at their patch's edge)
 * nothing doubles or seams; any other
 * directional light takes its real shadow as three does. Anchored on three 0.186's chunk: if it changes, this throws.
 */
function keyLight() {
  let c = THREE.ShaderChunk.lights_fragment_begin
  const at = c.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )')
  if (at < 0) throw new Error('parkGroundMaterial: the directional lights\' block not found in lights_fragment_begin')
  let dir = c.slice(at)
  const info = 'getDirectionalLightInfo( directionalLight, directLight );'
  const shadow =
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;'
  const re = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
  for (const a of [info, shadow, re]) if (!dir.includes(a)) throw new Error(`parkGroundMaterial: anchor ${JSON.stringify(a)} not found in lights_fragment_begin's directional lights`)
  dir = dir
    .replace(info, `${info}\n\t\tparkReal = 1.0;`)
    .replace(shadow, shadow.replace('directLight.color *=', 'parkReal ='))
    .replace(re, `parkKey( directLight, directionalLight.direction, parkReal );\n\t\t${re}`)
  c = c.slice(0, at) + dir
  return /* glsl */ `
  float parkReal = 1.0;
  ${c}`
}

/** the painted shadows' shade on the ground (the share of the key light's direct light left in them: a cool one), and
 * parkKey: the key light takes the darker of its real shadow (as three draws it) and the painted */
const KEY = /* glsl */ `
  const vec3 PARK_SHADE = vec3(0.02, 0.035, 0.08);
  void parkKey(inout IncidentLight l, vec3 dir, float real) {
    vec3 key = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
    // (the real shadow exactly as three draws it; the painted ones to the cool shade, a few % of the light, so the two
    // are the same tone within a shade)
    if (dot(dir, key) > 0.999) l.color *= min(vec3(real), mix(PARK_SHADE, vec3(1.0), parkSun));
    else l.color *= real;
  }
`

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
