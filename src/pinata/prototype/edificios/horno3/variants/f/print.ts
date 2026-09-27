// PROTOTYPE — Horno 3, variant F (pop-up book): the printing. One matte card material whose fragment shader prints
// each face's illustration from its Ink (./press.ts): the print id and parameters, the base colour, and the face's
// print coordinates in metres. Prints are drawn flat, like a pop-up's lithographed card: riveted steel plates with
// rust streaks, louvre cladding with mullions, standing-seam roofs, grating, pipes with painted-on roundness, glass,
// banners, the book's page with its printed border, text block and compass rose. Fine detail fades to its average
// with distance (fwidth), so nothing shimmers from the garden. Paper grain on everything.
import * as THREE from 'three'

export const PRINT = {
  /** plain card (cut edges) */
  CARD: 0,
  /** riveted steel plates, rust streaks. a: rust amount, b: plate height (m), c: a fin's radius (painted roundness) */
  PLATE: 1,
  /** horizontal louvres. a: slat pitch (m), b: mullion spacing (m) */
  LOUVRE: 2,
  /** standing-seam roof, seams along y. a: seam spacing (m) */
  ROOF: 3,
  /** painted, weathered steel (trusses, railings, girders) */
  METAL: 4,
  /** a pipe's folded face, x 0 at its ridge → 1 at its silhouette edge, y along it. a: flange spacing (m) */
  PIPE: 5,
  /** platform grating */
  GRATE: 6,
  /** the book's page, in page coordinates (x from its outer edge, y from its south edge). a: width, b: height (m) */
  PAGE: 7,
  /** the page block's side: stacked leaves */
  LEAVES: 8,
  /** glazing. a: mullion spacing (m) */
  GLASS: 9,
  /** a banner. a: its height (m) */
  BANNER: 10,
  /** the book's cloth cover */
  CLOTH: 11,
  /** corrugated sheet (the hoist house). a: 1 for windows */
  CORRUGATED: 12,
  /** a glue tab: white, hatched */
  TAB: 13,
  /** the museum's sign: orange with a dark band. a: its width, b: its height (m) */
  SIGN: 14,
  /** a pop-up tree: a bark trunk below c (m), a dappled crown above */
  TREE: 15,
} as const

const GLSL = /* glsl */ `
varying vec2 vPUv;
varying vec4 vInk;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float gFw;
/** 1 while a detail of this size is resolvable, fading to 0 as it shrinks below a couple of pixels */
float fade(float size) { return 1.0 - smoothstep(size * 0.25, size * 0.6, gFw); }
/** repeating lines of width w, every period, centred on multiples of period */
float lines(float x, float period, float w) {
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  float hw = max(w * 0.5, gFw * 0.5);
  return (1.0 - smoothstep(hw - gFw * 0.6, hw + gFw * 0.6, d)) * min(1.0, w / max(gFw, 1e-4)) * fade(period);
}
/** one line of width w at x0 */
float lineAt(float x, float x0, float w) {
  float hw = max(w * 0.5, gFw * 0.5);
  return (1.0 - smoothstep(hw - gFw * 0.6, hw + gFw * 0.6, abs(x - x0))) * min(1.0, w / max(gFw, 1e-4));
}
vec3 printInk(vec3 c) {
  vec2 p = vPUv;
  gFw = max(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))) + 1e-5;
  int id = int(vInk.x + 0.5);
  // paper grain, everywhere
  c *= 1.0 + (vn(p * 9.0) - 0.5) * 0.10 * fade(0.2);
  if (id == 1) {
    // riveted steel plates with rust
    float ph = vInk.z > 0.0 ? vInk.z : 2.4;
    float st = vn(vec2(p.x * 0.9, p.y * 0.08)) * 0.6 + vn(p * 0.45 + 7.0) * 0.4;
    c = mix(c, vec3(0.32, 0.105, 0.035), smoothstep(0.42, 0.8, st) * vInk.y);
    float row = floor(p.y / ph);
    float seam = max(lines(p.y, ph, 0.16), lines(p.x + row * 1.7, 3.4, 0.14));
    c *= 1.0 - 0.6 * seam;
    float ry = fract(p.y / ph) * ph;
    float rd = min(abs(ry - 0.4), abs(ph - ry - 0.4));
    float rx = abs(fract(p.x / 0.7) - 0.5) * 0.7;
    float riv = 1.0 - smoothstep(0.1 - gFw, 0.1 + gFw, length(vec2(rx, rd)));
    c = mix(c, c * 2.1 + 0.015, riv * fade(0.7));
    // painted roundness on a silhouette fin: lit near the axis, falling dark toward the silhouette
    if (vInk.w > 0.0) c *= mix(1.3, 0.6, smoothstep(0.05, 1.0, abs(p.x) / vInk.w));
  } else if (id == 2) {
    // louvres: a light lip on top of each slat, its shadow below; light mullions; panel joints
    float pitch = vInk.y;
    float t = fract(p.y / pitch);
    float lip = smoothstep(0.7, 0.82, t);
    float sh = 1.0 - smoothstep(0.0, 0.4, t);
    c *= mix(1.0, (1.0 + 0.55 * lip) * (1.0 - 0.5 * sh), fade(pitch));
    c = mix(c, vec3(0.52, 0.54, 0.56), lines(p.x, vInk.z, 0.32));
    c *= 1.0 - 0.35 * lines(p.y, 4.4, 0.12);
  } else if (id == 3) {
    // standing seams
    c *= 1.0 + 0.45 * lines(p.x, vInk.y, 0.16);
    c *= 1.0 - 0.25 * lines(p.x + vInk.y * 0.5, vInk.y, 0.08);
    c *= 0.94 + 0.12 * vn(vec2(p.x * 0.2, p.y * 0.6));
  } else if (id == 4) {
    // painted steel, weathered
    c *= 0.85 + 0.3 * vn(p * 2.3);
    c = mix(c, c * 0.5, smoothstep(0.6, 0.9, vn(p * 0.6 + 13.0)) * 0.7);
  } else if (id == 5) {
    // a pipe's face: painted roundness (bright at the ridge, dark at the silhouette), flanges, rust
    float u = clamp(p.x, 0.0, 1.0);
    c *= mix(1.35, 0.55, u * u);
    c += vec3(0.05) * (1.0 - smoothstep(0.08, 0.2, u));
    float fl = lines(p.y, vInk.y, 0.45);
    c = mix(c, c * 1.8, fl);
    c *= 1.0 - 0.5 * lines(p.y + 0.4, vInk.y, 0.1);
    c = mix(c, vec3(0.25, 0.09, 0.03), smoothstep(0.6, 0.9, vn(vec2(p.x * 3.0, p.y * 0.12))) * 0.5);
  } else if (id == 6) {
    // grating
    c *= 1.0 - 0.4 * max(lines(p.x, 0.7, 0.12), lines(p.y, 0.7, 0.12));
    c *= 0.85 + 0.3 * vn(p * 1.3);
  } else if (id == 7) {
    // the page: a printed double border, a text block, a compass rose
    float W = vInk.y, H = vInk.z;
    vec3 ink = vec3(0.30, 0.22, 0.18);
    float d = min(min(p.x, W - p.x), min(p.y, H - p.y));
    c = mix(c, ink, 0.85 * max(lineAt(d, 3.0, 0.35), lineAt(d, 4.0, 0.14)));
    float row = floor(p.y / 1.6);
    float len = 30.0 - 9.0 * h21(vec2(row, 3.0));
    float txt = step(7.5, p.x) * step(p.x, len) * step(7.5, p.y) * step(p.y, 22.0);
    txt *= lines(p.y - 0.8, 1.6, 0.6);
    float cap = step(7.5, p.x) * step(p.x, 20.0) * step(23.2, p.y) * step(p.y, 25.2);
    c = mix(c, ink, max(txt * 0.45, cap * 0.8));
    vec2 q = p - vec2(15.0, H - 15.0);
    float r = length(q);
    float an = atan(q.y, q.x);
    float star = 7.5 * (0.18 + 0.82 * pow(abs(cos(2.0 * an)), 10.0));
    float star2 = 4.6 * (0.2 + 0.8 * pow(abs(sin(2.0 * an)), 10.0));
    float fill = 1.0 - smoothstep(-gFw, gFw, r - max(star, star2));
    float hf = step(0.0, sin(an * 4.0 + 0.7853)) ;
    c = mix(c, mix(ink, vec3(0.75, 0.22, 0.25), step(star2, star) * hf), fill * 0.75);
    c = mix(c, ink, 0.8 * max(lineAt(r, 5.6, 0.18), lineAt(r, 6.2, 0.1)));
  } else if (id == 8) {
    c *= 1.0 - 0.28 * lines(p.y, 0.05, 0.02);
  } else if (id == 9) {
    // glass: dark frames, a sky reflection
    c += 0.18 * smoothstep(0.45, 0.55, fract((p.x * 0.6 + p.y) * 0.09)) * (1.0 - smoothstep(0.55, 0.7, fract((p.x * 0.6 + p.y) * 0.09)));
    c = mix(c, vec3(0.03, 0.035, 0.04), max(lines(p.x, vInk.y, 0.18), lines(p.y, 2.6, 0.18)));
  } else if (id == 10) {
    // a banner: white rules and a row of papel-picado dots near the top
    float h = vInk.y;
    c = mix(c, vec3(1.0), max(lineAt(p.y, h - 0.5, 0.14), lineAt(p.y, h - 2.1, 0.08)));
    vec2 q = vec2(abs(fract(p.x / 0.45) - 0.5) * 0.45, p.y - (h - 1.3));
    c = mix(c, vec3(1.0), (1.0 - smoothstep(0.1 - gFw, 0.1 + gFw, length(q))) * fade(0.45));
    c = mix(c, vec3(1.0), 0.8 * step(0.4, p.y) * step(p.y, h - 3.0) * lines(p.y, 0.7, 0.16) * step(0.35, p.x) * step(p.x, 0.35 + 1.0 * h21(vec2(floor(p.y / 0.7), 1.0))));
  } else if (id == 11) {
    // cloth: a weave and a blind-stamped rule
    c *= 0.92 + 0.08 * (lines(p.x, 0.25, 0.08) + lines(p.y, 0.25, 0.08));
  } else if (id == 12) {
    // corrugated sheet, windows in rows
    c *= mix(1.0, 0.82 + 0.3 * (0.5 + 0.5 * sin(p.x * 6.2831 / 0.55)), fade(0.55));
    if (vInk.y > 0.5) {
      vec2 w = vec2(abs(fract(p.x / 2.4) - 0.5) * 2.4, abs(fract(p.y / 3.4) - 0.5) * 3.4);
      float win = (1.0 - smoothstep(0.5 - gFw, 0.5 + gFw, w.x)) * (1.0 - smoothstep(0.75 - gFw, 0.75 + gFw, w.y));
      c = mix(c, vec3(0.03, 0.04, 0.05), win * fade(2.4));
    }
  } else if (id == 13) {
    // a glue tab
    c *= 1.0 - 0.14 * lines(p.x + p.y, 0.7, 0.18);
  } else if (id == 14) {
    // the sign: orange, a dark band along the bottom, three white bars (the logo's furnace)
    float W = vInk.y, H = vInk.z;
    c = mix(c, vec3(0.02), step(p.y, H * 0.28));
    for (int i = 0; i < 3; i++) {
      float x0 = 1.0 + float(i) * 0.9;
      float bar = step(x0, p.x) * step(p.x, x0 + 0.5) * step(H * 0.38, p.y) * step(p.y, H * (0.62 + 0.1 * float(i)));
      c = mix(c, vec3(1.0), bar);
    }
    c = mix(c, vec3(1.0), 0.9 * step(4.2, p.x) * step(p.x, W - 1.0) * lines(p.y - H * 0.6, H, 0.9) * step(0.5, fract(p.x / 1.6) + 0.35));
  }
  else if (id == 15) {
    if (p.y < vInk.w) c = vec3(0.17, 0.085, 0.04) * (0.8 + 0.4 * vn(p * vec2(4.0, 0.6)));
    else {
      c *= 0.78 + 0.45 * smoothstep(0.35, 0.75, vn(p * 1.3 + 3.0));
      c *= mix(0.7, 1.08, smoothstep(vInk.w, vInk.w + 3.5, p.y));
      vec2 q = fract(p / vec2(0.9, 0.8) + vec2(0.5 * floor(p.y / 0.8), 0.0) * 0.5) - 0.5;
      c = mix(c, c * 1.4 + 0.02, (1.0 - smoothstep(0.2, 0.28, length(q))) * fade(0.9) * 0.55);
    }
  }
  return c;
}
`

/** the pop-up's card: matte paper, the prints, both sides lit */
export function printMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 puv;\nattribute vec4 ink;\nvarying vec2 vPUv;\nvarying vec4 vInk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPUv = puv;\nvInk = ink;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = printInk(diffuseColor.rgb);')
  }
  m.customProgramCacheKey = () => 'horno3-f-print'
  return m
}
