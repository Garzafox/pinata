// PROTOTYPE — Horno 3, variant K (cartón pintado): the paint. Every piece is card cut and pressed by hand, then painted
// with a soft brush in flat, matte colours; one material paints the whole building from per-vertex attributes, so
// nothing needs UVs or textures:
//
//   kcol  (vec3)  the piece's ground colour (linear)
//   pa    (vec4)  pattern, a random per piece, u, v: the painting coordinates in metres (round a round piece, or
//                 across and up a flat face), laid by the per-kind builders (./card.ts)
//
// Over the pattern, every piece shares the cardboard: pasted paper strips in low relief (their torn edges lift a
// little), a paper fibre, and a brush that loads unevenly. All of it only ever DARKENS the paint a touch: no light
// flecks, chips or speckle (round 1's C was read as pigeon droppings), and every line fades to its average colour
// before it gets finer than a pixel, so the far view is clean colour with no moiré.
import * as THREE from 'three'
import { CIELO } from '../../../../cielo/uniforms'

/** the patterns (pa.x) */
export const PAT = {
  /** just the card and the brush */
  plain: 0,
  /** rusty structural steel: a darker, browner mottle */
  rust: 1,
  /** riveted plate courses on a vessel, with a rust-brown stain under each seam */
  plate: 2,
  /** a pipe: a rust-brown flange ring every 6 m along it */
  pipe: 3,
  /** grey louvred cladding: large panels in a few greys, a quiet louvre line, a lighter ribbed roof */
  louvre: 4,
  /** the museum hall: the louvre, and the clerestory's window band */
  hall: 5,
  /** the entrance box: darker louvres over a glazed ground floor */
  entrance: 6,
  /** glazing: panes in dark frames */
  glass: 7,
  /** a deck: faint grating on top, a darker fascia */
  grate: 8,
  /** paving flags */
  paving: 9,
  /** a planted roof: clumps of two greens */
  plant: 10,
  /** the office: blue-grey walls, window bands */
  office: 11,
  /** solar panels */
  solar: 12,
  /** the muro de riel: close vertical rails */
  rails: 13,
  /** a banner: a folded hem at the top and a stripe above the tails */
  banner: 14,
} as const

/** the palette (sRGB hex): A's rust on the steel, charcoal vessels, E's few greys on the hall */
export const HEX = {
  rustOrange: '#b5572b',
  rust: '#9a4726',
  rustBrown: '#733822',
  rustRed: '#983020',
  ochre: '#cf9a37',
  charcoal: '#3b3b41',
  charcoal2: '#303137',
  seam: '#5b3325',
  grey1: '#8a8e96',
  grey2: '#6f737c',
  grey3: '#5f636c',
  greyDark: '#4d5058',
  roof: '#a2a5ab',
  bluegrey: '#7890a2',
  glass: '#8fb2c2',
  glassDark: '#3d4f5c',
  solar: '#2f4262',
  concrete: '#cbc4b5',
  paving: '#d4cdbe',
  white: '#ede7da',
  green: '#7ea55a',
  rock: '#8b7767',
} as const

const LIB = /* glsl */ `
varying vec3 vObj;
varying vec3 vObjN;
varying vec3 vCol;
varying vec4 vPA;
float h13(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 h33(vec3 p) { return vec3(h13(p), h13(p + 17.13), h13(p + 31.71)); }
float h12(vec2 p) { return h13(vec3(p, 3.7)); }
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }
/** metres per pixel on the surface */
float kPx() { return max(length(fwidth(vObj)) * 0.7, 1e-4); }
/** how much of a detail of size s (m) survives here: 1 up close, 0 before it would turn to noise */
float keep(float s) { return smoothstep(2.0, 0.8, kPx() / s); }
/** a line of half-width w at distance d, box-filtered over the pixel */
float kline(float d, float w) { float px = kPx(); d = abs(d); return max(0.0, min(w, d + px * 0.5) - max(-w, d - px * 0.5)) / px; }
/** lines every period along x, half-width w, fading to their mean cover when finer than a pixel */
float klines(float x, float period, float w) {
  float px = kPx();
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  return mix(kline(d, w), min(1.0, 2.0 * w / period), smoothstep(0.25, 0.7, px / period));
}
/** the pasted strips: (distance to a strip's torn edge, strip id), cells of cs metres */
vec2 strips(vec3 p, float cs) {
  vec3 w = vec3(vnoise(p * 1.3), vnoise(p * 1.3 + 11.3), vnoise(p * 1.3 + 23.7)) - 0.5;
  vec3 q = p / cs + w * 0.5;
  vec3 i = floor(q); vec3 f = fract(q);
  float d1 = 9.0; float d2 = 9.0; float id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + h33(i + g + 3.1) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h13(i + g + 9.7); }
    else if (d < d2) { d2 = d; }
  }
  return vec2((sqrt(d2) - sqrt(d1)) * cs * 0.5, id);
}
`

const PAINT = /* glsl */ `
const vec3 SEAM = vec3(0.105, 0.034, 0.018);
const vec3 GLASSD = vec3(0.046, 0.078, 0.107);
const vec3 FRAME = vec3(0.028, 0.030, 0.036);
/** a louvred grey wall: big panels (6 × 4.75 m) each one of three greys, a quiet louvre line, a mullion per panel */
vec3 louvreWall(vec3 c, vec2 uv, float rnd) {
  vec2 cell = floor(vec2(uv.x / 6.0, uv.y / 4.75));
  float k = h12(cell + rnd * 13.0);
  c *= k < 0.4 ? 1.0 : (k < 0.75 ? 0.88 : 1.1);
  c = mix(c, c * 0.74, klines(uv.y, 1.58, 0.07) * 0.85);
  c = mix(c, c * 0.7, klines(uv.x, 6.0, 0.07));
  return c;
}
vec3 roofSheet(vec3 c, vec2 uv) {
  c = mix(c, c * 0.72, klines(uv.x, 1.6, 0.08));
  return c;
}
vec3 panes(vec3 c, vec2 uv, vec2 cell) {
  c *= 0.9 + 0.2 * fract(uv.y / cell.y);
  c = mix(c, FRAME, max(klines(uv.x, cell.x, 0.07), klines(uv.y, cell.y, 0.07)));
  return c;
}
vec3 paintK(vec3 c, vec3 p, vec3 n) {
  int pat = int(vPA.x + 0.5);
  float rnd = vPA.y;
  vec2 uv = vPA.zw;
  bool wall = abs(n.y) < 0.3;
  bool top = n.y > 0.7;
  if (pat == 1) {
    // rust: a browner mottle in patches, never lighter
    float m = smoothstep(0.45, 0.8, vnoise(p * 0.45 + rnd * 17.0));
    c = mix(c, c * vec3(0.72, 0.64, 0.6), m * 0.55);
  } else if (pat == 2) {
    // plate courses every 3.2 m, staggered joints, a rust stain bleeding down from each seam
    float row = floor(uv.y / 3.2);
    float fy = uv.y - row * 3.2;
    float stain = exp(-(3.2 - fy) * 1.6) * (0.55 + 0.45 * vnoise(vec3(uv.x * 0.8, row * 3.1, rnd * 9.0)));
    c = mix(c, SEAM, stain * 0.35 * keep(0.6));
    float seam = max(klines(uv.y, 3.2, 0.05), klines(uv.x + mod(row, 2.0) * 2.25, 4.5, 0.045) * (1.0 - klines(uv.y, 3.2, 0.3)));
    c = mix(c, SEAM * 0.8, seam * 0.8);
  } else if (pat == 3) {
    float at = floor(uv.y / 6.0) * 6.0 + 3.0;
    c = mix(c, SEAM, kline(uv.y - at, 0.2) * 0.9);
  } else if (pat == 4 || pat == 5 || pat == 6) {
    if (wall) {
      if (pat == 6 && uv.y < 3.8) {
        c = panes(GLASSD, uv, vec2(2.2, 3.8));
      } else {
        c = louvreWall(pat == 6 ? c * 0.8 : c, uv, rnd);
        if (pat == 5 && uv.y > 26.3 && uv.y < 29.6) c = panes(GLASSD * 1.3, uv - vec2(0.0, 26.3), vec2(1.5, 3.3));
        // a dark plinth
        if (uv.y < 1.0) c *= 0.55;
      }
    } else {
      c = roofSheet(pat == 6 ? c * 0.72 : c * 1.28, uv);
    }
  } else if (pat == 7) {
    c = panes(c, uv, vec2(2.4, 2.8));
  } else if (pat == 8) {
    if (top) c = mix(c, c * 0.72, max(klines(p.x, 0.7, 0.04), klines(p.z, 0.7, 0.04)) * 0.8);
    else c *= 0.72;
  } else if (pat == 9) {
    vec2 id = floor(p.xz / 3.0);
    c *= 0.94 + 0.06 * h12(id);
    c = mix(c, c * 0.8, max(klines(p.x, 3.0, 0.05), klines(p.z, 3.0, 0.05)));
  } else if (pat == 10) {
    if (top || n.y > 0.3) {
      float cl = smoothstep(0.35, 0.65, vnoise(vec3(p.xz * 0.16, 1.0)));
      c = mix(c, c * vec3(0.72, 0.82, 0.62), cl);
      c = mix(c, c * 0.86, smoothstep(0.55, 0.75, vnoise(vec3(p.xz * 0.6, 5.0))) * keep(0.8));
    }
  } else if (pat == 11) {
    if (wall) {
      // one window band round the upper floor, a glazed ground floor
      float b = max(step(9.4, uv.y) * step(uv.y, 12.4), step(0.4, uv.y) * step(uv.y, 3.4));
      c = mix(c, panes(GLASSD * 1.4, uv, vec2(1.8, 3.0)), b);
      c = mix(c, c * 0.75, klines(uv.x, 6.0, 0.08) * (1.0 - b));
    } else c *= 0.8;
  } else if (pat == 12) {
    c = mix(c, c * 1.5, max(klines(uv.x, 1.05, 0.03), klines(uv.y, 1.7, 0.03)) * 0.6);
  } else if (pat == 13) {
    if (wall) c = mix(c, c * 0.6, klines(uv.x, 0.6, 0.1) * 0.9);
  } else if (pat == 14) {
    c = mix(c, c * 0.72, step(uv.y, 0.4) * step(0.0, uv.y));
    c = mix(c, c * 0.8, kline(uv.y - 0.75, 0.06));
  }
  return c;
}
`

/**
 * The night, on top of the landmark effects (../../../fx/night.ts), which patchFx splices in between kE0 and kNightK:
 * `fx` is what they added. The paint keeps the fx's light but draws its own glazing, so the lit windows are the ones
 * painted by day: the glass role's glow is cut into panes by dark frames; the entrance's glazed ground floor, the
 * office's window bands and the hall's clerestory light up pane by pane through the dusk (each pane its own moment),
 * in place of the fx's generic window grid, with a warm wash on the entrance's louvres above the glass.
 */
const NIGHT = /* glsl */ `
uniform float kNight;
uniform float kLook;
float kPaneFrame(vec2 uv, vec2 cell) { return max(klines(uv.x, cell.x, 0.07), klines(uv.y, cell.y, 0.07)); }
/** lit panes of size cell over uv (from y0), each switching on at its own point and some left dark */
float kLitPanes(vec2 uv, vec2 cell, float rnd, float share) {
  vec2 id = floor(uv / cell);
  float h = h12(id + rnd * 31.0);
  float on = smoothstep(0.3, 0.34, kNight - 0.12 * rnd - 0.1 * h12(id + 7.7 + rnd * 5.0));
  float lit = step(1.0 - share, h);
  return (1.0 - kPaneFrame(uv, cell)) * on * mix(0.12, 1.0, lit) * (0.8 + 0.35 * h12(id + 3.3));
}
vec3 kNightK(vec3 fx, vec3 n) {
  int pat = int(vPA.x + 0.5);
  float rnd = vPA.y;
  vec2 uv = vPA.zw;
  bool wall = abs(n.y) < 0.3;
  vec3 warm = mix(vec3(1.0, 0.72, 0.38), vec3(1.0, 0.74, 0.42), kLook);
  if (pat == 7) {
    // glazing: the fx's glow, through the painted frames (walls; the disc's ribs frame it on top)
    return wall ? fx * mix(1.0, 0.1, kPaneFrame(uv, vec2(2.4, 2.8))) : fx;
  }
  if (kNight < 0.2) return fx;
  if (pat == 6) {
    // the entrance: its glazed ground floor lit, a warm wash on the dark louvres above it
    if (!wall) return vec3(0.0);
    if (uv.y < 3.8) return warm * 1.1 * kLitPanes(uv, vec2(2.2, 3.8), rnd, 0.75);
    float on = smoothstep(0.3, 0.36, kNight - 0.12 * rnd);
    return warm * on * 0.2 * exp(-(uv.y - 3.8) / 1.1);
  }
  if (pat == 11) {
    // the office: its two window bands
    if (!wall) return vec3(0.0);
    if (uv.y > 9.4 && uv.y < 12.4) return warm * 1.25 * kLitPanes(uv - vec2(0.0, 9.4), vec2(1.8, 3.0), rnd, 0.7);
    if (uv.y > 0.4 && uv.y < 3.4) return warm * 1.25 * kLitPanes(uv - vec2(0.0, 0.4), vec2(1.8, 3.0), rnd, 0.8);
    return vec3(0.0);
  }
  if (pat == 5 && wall && uv.y > 26.3 && uv.y < 29.6) {
    // the hall's clerestory: a dim warm band (the hall stays dark so the steel pops), warmer in the storybook
    return fx + warm * mix(0.35, 0.6, kLook) * kLitPanes(uv - vec2(0.0, 26.3), vec2(1.5, 3.3), rnd, 0.6);
  }
  return fx;
}
`

/** the one painted-cardboard material every piece of the building is drawn with */
export function cartonPintadoMaterial(o: { strip: number; relief: number } = { strip: 1.6, relief: 0.03 }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.BackSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uStrip = { value: o.strip }
    shader.uniforms.uRelief = { value: o.relief }
    // the sky's night and look (../../../../cielo), under the paint's own names so they never clash with the fx's
    shader.uniforms.kNight = CIELO.uniforms.uNight
    shader.uniforms.kLook = CIELO.uniforms.uLook
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 kcol;
        attribute vec4 pa;
        varying vec3 vObj;
        varying vec3 vObjN;
        varying vec3 vCol;
        varying vec4 vPA;`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vObj = position; vObjN = normal; vCol = kcol; vPA = pa;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIB}\nuniform float uStrip;\nuniform float uRelief;\n${PAINT}\n${NIGHT}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 kN = normalize(vObjN);
        vec2 kStrip = strips(vObj, uStrip);
        vec3 kCol = paintK(vCol, vObj, kN);
        // the soft brush: loads unevenly in broad strokes, each strip under it drinks a little differently; only darker
        float kFar = keep(0.4);
        kCol *= 0.92 + 0.08 * fbm(vObj * vec3(0.35, 0.9, 0.35) + vPA.y * 5.0);
        kCol *= 1.0 - (0.05 * kStrip.y + 0.03 * exp(-kStrip.x * kStrip.x * 30.0)) * kFar;
        diffuseColor.rgb *= kCol;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // the strips' low relief (the torn edges lifting where they overlap) and the paper's fibre
          float hh = uRelief * (exp(-kStrip.x * kStrip.x * 30.0) * 0.8 + 0.25 * vnoise(vObj * 5.0)) * keep(0.5);
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          float dhx = dFdx(hh);
          float dhy = dFdy(hh);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          normal = normalize(abs(det) * normal - grad);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 kE0 = totalEmissiveRadiance;
        #include <emissivemap_fragment>
        totalEmissiveRadiance = kE0 + kNightK(totalEmissiveRadiance - kE0, kN);`,
      )
  }
  m.customProgramCacheKey = () => 'carton-pintado-horno3-k'
  return m
}
