// PROTOTYPE — the building kit's tile-mosaic paper (after paper/tileMaterial.ts, the piñatas' paper), for whole
// buildings; moved out of Horno 3's variant L (horno3/variants/l re-exports it) for the Arena. Each fragment projects onto
// the x, y or z plane (whichever the surface faces most, nudged per tile so the seams step along tile edges) and snaps
// to a loose brick grid of tiles, sized per face from the sheet's `mosaic` attribute (./sheet) and squared to the
// building's own frame (`tileFrame`: its yaw, and optionally one locked plane). Per tile: its colour or the second
// colour (`alt`), a small value drift (mostly darker, so no light speckle), a slightly darker gap round it, a turn of up
// to ±5°, a lighter lower lip, a little tilt of its normal. Every tile effect fades to its average once a tile is only a
// few pixels tall, so far away the paper reads as clean flat colour, with no moiré.
// The landmark effects (../fx) patch it on top: the tiles are laid from the rest pose so they ride with a piece through
// the intros, and the night's glow is shaded by the same tiles.
import * as THREE from 'three'

const DECL = /* glsl */ `
varying vec4 vMosaic;
varying vec4 vAlt;
varying vec3 vMPos;
varying vec3 vMN;
varying vec2 vFrame;
`

const FRAG = /* glsl */ `
${DECL}
vec4 mTile;
float mNear;
float mShade = 1.0;
float mh(vec4 p) { return fract(sin(dot(p, vec4(127.1, 311.7, 74.7, 191.3))) * 43758.5453); }
float mh2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// (MOSAIC_GRID: a straight grid, a curtain wall's panes: no slide, no jitter, no turn)
#ifdef MOSAIC_GRID
float mEdge(float k, float row) { return k; }
#else
float mEdge(float k, float row) { return k + (mh2(vec2(k, row)) - 0.5) * 0.3; }
#endif
// the loose brick grid: each row slid by its own amount, each tile's width jittered ±15%
vec2 mBrick(vec2 uv, vec2 tile, out vec2 f, out float w) {
  vec2 g = uv / tile;
  float row = floor(g.y);
#ifdef MOSAIC_GRID
  float x = g.x;
#else
  float x = g.x + mh2(vec2(row, 3.7));
#endif
  float k = floor(x);
  float a = mEdge(k, row);
  float b = mEdge(k + 1.0, row);
  if (x < a) { k -= 1.0; b = a; a = mEdge(k, row); }
  else if (x >= b) { k += 1.0; a = b; b = mEdge(k + 1.0, row); }
  w = b - a;
  f = vec2((x - a) / w, g.y - row);
  return vec2(k, row);
}
vec2 mPlane(int a, vec3 p) { return a == 0 ? p.zy : a == 1 ? p.zx : p.xy; }
`

const COLOR = /* glsl */ `
{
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
    vec2 ci = mBrick(mPlane(i, mp), tile, f, w);
    float sc = lock >= 0 ? (i == lock ? 1.0 : -1.0) : an[i] + (mh(vec4(ci, float(i), 9.0)) - 0.5) * 0.3;
    if (sc > best) { best = sc; ax = i; cid = ci; tf = f; tw = w; }
  }
  mTile = vec4(cid, float(ax) + (on[ax] > 0.0 ? 0.0 : 3.0), tile.x * 7.0 + tile.y);
  // metres per pixel, and how near (tiles big enough on screen to draw)
  float mpp = max(length(fwidth(vMPos)), 1e-4);
  mNear = 1.0 - smoothstep(0.14, 0.4, mpp / tile.y);
  // the tile's colour: its own, or the second one; far away, their mix
  float pick = step(mh(mTile + 2.7), vAlt.w);
  vec3 c = mix(diffuseColor.rgb, vAlt.rgb, mix(vAlt.w, pick, mNear));
  // value drift, mostly darker
  float v = 1.0 + (mh(mTile + 5.1) - 0.7) * 2.0 * vMosaic.z;
  // the gap: measured in the tile's own turned frame
#ifdef MOSAIC_GRID
  float ang = 0.0;
#else
  float ang = (mh(mTile + 8.3) - 0.5) * 0.175;
#endif
  vec2 half_ = vec2(tw * tile.x, tile.y) * 0.5;
  vec2 q = (tf - 0.5) * half_ * 2.0;
  q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * q;
  vec2 e = half_ - abs(q);
  float gw = min(0.05, tile.y * 0.08);
  float gap = mix(vMosaic.w, 1.0, smoothstep(0.0, gw + mpp, min(e.x, e.y)));
  // a lighter lower lip, like a laid paper square
  float lip = mix(1.05, 0.95, tf.y);
  float shade = mix(1.0 - (1.0 - vMosaic.w) * 0.12, v * gap * lip, mNear);
  diffuseColor.rgb = c * shade;
  mShade = shade;
}
`

const GLASS_NEAR = 45
const GLASS_FAR = 110
const GLASS = `
float gFar = smoothstep(${GLASS_NEAR.toFixed(1)}, ${GLASS_FAR.toFixed(1)}, length(vViewPosition));
diffuseColor.a = mix(0.62, 1.0, gFar);
diffuseColor.rgb *= mix(1.0, 0.74, gFar); // as dark as the see-through glass looked over the room behind it
`

/** the mosaic paper for a sheet's mesh; `glass` is glossy tinted paper (the gaps read as mullions), see-through up close
 * and turning solid with distance (GLASS_NEAR → GLASS_FAR m): see-through from afar, the far walls' tiles and the floor
 * behind slid across each other and shimmered. Glass draws its front faces only and writes depth, so a glass box never
 * layers its back wall over its front one. `mirror` is glossy paper, opaque at every distance, its tiles on a straight
 * grid (a curtain wall's panes, their gaps the mullions): mirror glass with nothing to see behind it (the Arena's). `grid`
 * is the matte paper on that straight grid: cladding and panel walls (the Auditorio's ribbed metal and panelled
 * fascia), which the staggered rows made read as stone */
export function mosaicMaterial({ glass = false, mirror = false, grid = false } = {}) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: glass ? 0.35 : mirror ? 0.3 : 0.95,
    metalness: 0,
    side: glass ? THREE.FrontSide : THREE.DoubleSide,
    shadowSide: THREE.BackSide,
    transparent: glass,
  })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 mosaic;\nattribute vec4 alt;\nattribute vec2 tileFrame;\n${DECL}`)
      // the rest pose (position, normal), so the tiles ride with a piece as the landmark effects (../fx) move and
      // turn it, instead of reshuffling while it swings
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMosaic = mosaic; vAlt = alt; vMPos = position; vMN = normal; vFrame = tileFrame;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${mirror || grid ? '#define MOSAIC_GRID\n' : ''}${FRAG}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}${glass ? GLASS : ''}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = normalize(normal + (vec3(mh(mTile + 1.3), mh(mTile + 17.1), mh(mTile + 33.7)) - 0.5) * 0.16 * mNear);`,
      )
      // the night's glow (the landmark effects add it to the emissive light, after <emissivemap_fragment>) goes through
      // the tiles too: lit windows and floodlit steel read as laid paper squares with their gaps, not flat slabs
      .replace('#include <lights_physical_fragment>', 'totalEmissiveRadiance *= mShade;\n#include <lights_physical_fragment>')
  }
  m.customProgramCacheKey = () => `edificios-kit-mosaic${glass ? '-glass' : ''}${mirror ? '-mirror' : ''}${grid ? '-grid' : ''}`
  return m
}
