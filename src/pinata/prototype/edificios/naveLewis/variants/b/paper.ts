// PROTOTYPE — Nave Lewis, variant B ("Mosaico de materiales"): the paper. The kit's tile mosaic (../../../kit/mosaic.ts,
// Horno 3 L's paper), copied here and taught one paper per material: each face carries a `weave` (which paper and its
// numbers) and a `finish` (its roughness and how much sky it mirrors), so one material still paints the whole nave:
//   tile        L's loose mosaic (corten, walls)
//   grid        square panes and slabs on a straight grid (glass, wall panels, paving, the tiled panel, water)
//   corrugated  long lapped sheets with ribs down the slope, lit by a rippled normal (the roofs)
//   brick       a running bond with pale mortar (the annex)
//   mesh        perforated plate: real round holes, cut out up close (the entrance crowns)
//   foil        mirror facets: each facet mirrors a painted sky and ground, its seams drawn (the Domo, the tubes)
//   stone       speckled stone (the pillars, the benches, the platform)
//   grass       small tiles in two greens with darker blade flecks
//   leaf        round overlapping leaves (hedges, topiary, bushes)
//   slats       vertical slats with real gaps (the corten bins)
//   rungs       a ladder's rungs cut out of one card
// Every fine print fades to its own average once it's only a few pixels across (ribs, holes, speckles, seams, mortar),
// so there is no moiré far away, and every value drift is mostly darker, so nothing reads as a light blotch. The glass
// is see-through up close and solid tint beyond 45–110 m, as L's. The landmark effects (../../../fx) patch it on top.
import * as THREE from 'three'
import { CIELO } from '../../../../cielo/uniforms'

/** the papers (a face's weave.x) */
export const WEAVE = { tile: 0, grid: 1, corrugated: 2, brick: 3, mesh: 4, foil: 5, stone: 6, grass: 7, leaf: 8, water: 9, slats: 10, rungs: 11 } as const
export type WeaveKind = keyof typeof WEAVE

const DECL = /* glsl */ `
varying vec4 vMosaic;
varying vec4 vAlt;
varying vec3 vMPos;
varying vec3 vMN;
varying vec2 vFrame;
varying vec4 vWeave;
varying vec2 vFinish;
varying vec3 vBary;
varying vec3 vWPos;
`

const FRAG = /* glsl */ `
${DECL}
uniform vec3 uBShade;
uniform float uBNight;
vec4 mTile;
float mNear;
float mShade = 1.0;
vec3 mGlow = vec3(0.0);
float mTilt = 1.0;
vec3 mRibDir = vec3(0.0);
float mRib = 0.0;
float mh(vec4 p) { return fract(sin(dot(p, vec4(127.1, 311.7, 74.7, 191.3))) * 43758.5453); }
float mh2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// mode 0: L's loose brick grid (rows slid, widths jittered); 1: a straight grid; 2: a running bond (every other row half a tile)
float mEdge(float k, float row, int mode) { return mode == 0 ? k + (mh2(vec2(k, row)) - 0.5) * 0.3 : k; }
vec2 mBrick(vec2 uv, vec2 tile, int mode, out vec2 f, out float w) {
  vec2 g = uv / tile;
  float row = floor(g.y);
  float x = g.x + (mode == 0 ? mh2(vec2(row, 3.7)) : mode == 2 ? 0.5 * mod(row, 2.0) : 0.0);
  float k = floor(x);
  float a = mEdge(k, row, mode);
  float b = mEdge(k + 1.0, row, mode);
  if (x < a) { k -= 1.0; b = a; a = mEdge(k, row, mode); }
  else if (x >= b) { k += 1.0; a = b; b = mEdge(k + 1.0, row, mode); }
  w = b - a;
  f = vec2((x - a) / w, g.y - row);
  return vec2(k, row);
}
vec2 mPlane(int a, vec3 p) { return a == 0 ? p.zy : a == 1 ? p.zx : p.xy; }
// the painted world a mirror shows: pale sky over a blue zenith, the paving and the park below, a soft horizon
vec3 mSky(vec3 r) {
  vec3 sky = mix(vec3(0.95, 0.96, 0.98), vec3(0.52, 0.68, 0.9), smoothstep(0.02, 0.75, r.y));
  vec3 gnd = mix(vec3(0.56, 0.52, 0.46), vec3(0.3, 0.35, 0.25), smoothstep(-0.05, -0.45, r.y));
  return mix(gnd, sky, smoothstep(-0.06, 0.06, r.y));
}
`

const COLOR = /* glsl */ `
{
  int wk = int(vWeave.x + 0.5);
  int mode = (wk == 0 || wk == 7 || wk == 8) ? 0 : (wk == 3 || wk == 2) ? 2 : 1;
  // into the building's turned frame
  float fc = cos(vFrame.x);
  float fs = sin(vFrame.x);
  vec3 mp = vec3(vMPos.x * fc - vMPos.z * fs, vMPos.y, vMPos.x * fs + vMPos.z * fc);
  vec3 on = normalize(vec3(vMN.x * fc - vMN.z * fs, vMN.y, vMN.x * fs + vMN.z * fc));
  vec3 an = abs(on);
  int lock = int(floor(vFrame.y + 0.5));
  vec2 tile = vMosaic.xy;
  int ax = 0;
  float best = -1.0;
  vec2 cid = vec2(0.0);
  vec2 tf = vec2(0.5);
  float tw = 1.0;
  for (int i = 0; i < 3; i++) {
    vec2 f;
    float w;
    vec2 ci = mBrick(mPlane(i, mp), tile, mode, f, w);
    float sc = lock >= 0 ? (i == lock ? 1.0 : -1.0) : an[i] + (mode == 0 ? (mh(vec4(ci, float(i), 9.0)) - 0.5) * 0.3 : 0.0);
    if (sc > best) { best = sc; ax = i; cid = ci; tf = f; tw = w; }
  }
  vec2 muv = mPlane(ax, mp);
  mTile = vec4(cid, float(ax) + (on[ax] > 0.0 ? 0.0 : 3.0), tile.x * 7.0 + tile.y);
  // metres per pixel, and how near (the tile's short side big enough on screen to draw)
  float mpp = max(length(fwidth(vMPos)), 1e-4);
  mNear = 1.0 - smoothstep(0.14, 0.4, mpp / min(tile.x, tile.y));
  float pick = step(mh(mTile + 2.7), vAlt.w);
  vec3 c = mix(diffuseColor.rgb, vAlt.rgb, mix(vAlt.w, pick, mNear));
  // value drift, mostly darker
  float v = 1.0 + (mh(mTile + 5.1) - 0.7) * 2.0 * vMosaic.z;
  float ang = mode == 0 ? (mh(mTile + 8.3) - 0.5) * 0.175 : 0.0;
  vec2 half_ = vec2(tw * tile.x, tile.y) * 0.5;
  vec2 q = (tf - 0.5) * half_ * 2.0;
  q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * q;
  vec2 e = half_ - abs(q);
  float gw = min(0.05, min(tile.x, tile.y) * 0.08);
  float inTile = smoothstep(0.0, gw + mpp, min(e.x, e.y));
  // leaves: round, the corners between them dark
  if (wk == 8) inTile = 1.0 - smoothstep(0.86, 1.02 + mpp / tile.y, length((tf - 0.5) * 2.0));
  float gap = mix(vMosaic.w, 1.0, inTile);
  float lip = mode == 0 ? mix(1.05, 0.95, tf.y) : 1.0;
  float shade = mix(1.0 - (1.0 - vMosaic.w) * 0.12, v * gap * lip, mNear);
  mTilt = mode == 0 ? 1.0 : 0.3;
  if (wk == 3) {
    // brick: pale mortar in the joints (far off, a touch of it in the brick's colour)
    vec3 mortar = vWeave.yzw;
    c = mix(mix(c, mortar, 0.12), mix(mortar, c * v, inTile), mNear);
    shade = 1.0;
  } else if (wk == 2) {
    // corrugated: ribs across the sheet's width, shaded and lit through a rippled normal; far off, their average
    float pitch = vWeave.y;
    float rf = 1.0 - smoothstep(0.1, 0.3, mpp / pitch);
    float ph = 6.2831853 * muv.x / pitch;
    shade *= mix(1.0 - vWeave.z * 0.5, 1.0 - vWeave.z * (0.5 + 0.5 * cos(ph)), rf);
    vec3 zt = ax == 0 ? vec3(0.0, 0.0, 1.0) : ax == 1 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    mRibDir = normalize(vec3(zt.x * fc + zt.z * fs, zt.y, -zt.x * fs + zt.z * fc));
    mRib = sin(ph) * 0.5 * rf;
  } else if (wk == 4) {
    // perforated plate: staggered round holes, cut out up close, shrinking to nothing as they get small on screen
    float pitch = vWeave.y;
    float hf = 1.0 - smoothstep(0.06, 0.2, mpp / pitch);
    vec2 g = muv / pitch;
    g.x += 0.5 * mod(floor(g.y), 2.0);
    if (length(fract(g) - 0.5) < vWeave.z * hf) discard;
    shade *= mix(0.78, 1.0, hf);
  } else if (wk == 10) {
    // slats with real gaps
    float hf = 1.0 - smoothstep(0.06, 0.2, mpp / vWeave.y);
    if (hf > 0.5 && fract(muv.x / vWeave.y) < vWeave.z) discard;
    shade *= mix(0.8, 1.0, hf);
  } else if (wk == 11) {
    // a ladder's rungs: only the rungs are kept; far away, none (the rails carry the ladder)
    float hf = 1.0 - smoothstep(0.06, 0.2, mpp / vWeave.y);
    if (hf < 0.5 || fract(muv.y / vWeave.y) > vWeave.z) discard;
  } else if (wk == 5) {
    // foil: each facet mirrors the painted sky at its own angle, a little brighter or duller, its seams dark
    float fh = mh(vec4(floor(vMN * 60.0 + 0.5), 4.0));
    vec3 vd = normalize(vWPos - cameraPosition);
    vec3 env = mSky(reflect(vd, normalize(vMN)));
    c = diffuseColor.rgb * env * (1.0 - vWeave.z + 2.0 * vWeave.z * fh);
    shade = 1.0;
    if (vWeave.y > 0.0) {
      float be = min(min(vBary.x, vBary.y), vBary.z);
      float bw = fwidth(be);
      float sf = 1.0 - smoothstep(0.015, 0.05, bw);
      shade *= mix(1.0, mix(0.5, 1.0, smoothstep(vWeave.y, vWeave.y + bw * 1.5, be)), sf);
    }
    mTilt = 0.0;
  }
  if (wk == 6 || wk == 7) {
    // speckles (stone) or blade flecks (grass): some small cells darker; far away, their average
    vec2 cell = vWeave.y * (wk == 7 ? vec2(1.0, 2.6) : vec2(1.0));
    vec2 sc = floor(muv / cell);
    float h = mh(vec4(sc, float(ax), 3.0));
    float sp = step(1.0 - vWeave.z, h) * (0.6 + 0.4 * mh(vec4(sc, 1.0, 7.0)));
    float sf = 1.0 - smoothstep(0.25, 0.7, mpp / vWeave.y);
    shade *= 1.0 - vWeave.w * mix(vWeave.z * 0.8, sp, sf);
  }
  // the painted sky a glossy paper mirrors (glass, water, glaze, steel)
  if (vFinish.y > 0.0) {
    vec3 vd = normalize(vWPos - cameraPosition);
    mGlow = mSky(reflect(vd, normalize(vMN))) * vFinish.y;
  }
  diffuseColor.rgb = c * shade;
  mShade = shade;
}
`

const GLASS_NEAR = 45
const GLASS_FAR = 110
const GLASS = `
float gFar = smoothstep(${GLASS_NEAR.toFixed(1)}, ${GLASS_FAR.toFixed(1)}, length(vViewPosition));
diffuseColor.a = mix(0.62, 1.0, gFar);
diffuseColor.rgb *= mix(1.0, 0.74, gFar);
`

/** B's paper for a sheet's mesh (./sheet); `glass`: see-through up close, solid tint beyond GLASS_NEAR → GLASS_FAR m,
 *  front faces only and writing depth (as the kit's glass) */
export function paperMaterial({ glass = false } = {}) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0,
    side: glass ? THREE.FrontSide : THREE.DoubleSide,
    shadowSide: THREE.BackSide,
    transparent: glass,
  })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBShade = CIELO.uniforms.uShade
    shader.uniforms.uBNight = CIELO.uniforms.uNight
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute vec4 mosaic;\nattribute vec4 alt;\nattribute vec2 tileFrame;\nattribute vec4 weave;\nattribute vec2 finish;\nattribute vec3 bary;\n${DECL}`,
      )
      // the rest pose (position, normal), so the papers ride with a piece as the landmark effects move it
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMosaic = mosaic; vAlt = alt; vMPos = position; vMN = normal; vFrame = tileFrame; vWeave = weave; vFinish = finish; vBary = bary;',
      )
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}${glass ? GLASS : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vFinish.x;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = normalize(normal + (vec3(mh(mTile + 1.3), mh(mTile + 17.1), mh(mTile + 33.7)) - 0.5) * 0.16 * mNear * mTilt);
if (mRib != 0.0) normal = normalize(normal + (viewMatrix * vec4(mRibDir, 0.0)).xyz * mRib);`,
      )
      // the night's glow goes through the tiles; the mirrored sky fades with the daylight
      .replace(
        '#include <lights_physical_fragment>',
        'totalEmissiveRadiance *= mShade;\ntotalEmissiveRadiance += mGlow * uBShade * (1.0 - uBNight);\n#include <lights_physical_fragment>',
      )
  }
  m.customProgramCacheKey = () => `nave-lewis-b-paper${glass ? '-glass' : ''}`
  return m
}
