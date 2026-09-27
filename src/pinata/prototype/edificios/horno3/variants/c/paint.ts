// PROTOTYPE — Horno 3, variant C (cartonería): the paint. A cartonería figure is torn strips of paper pressed over a
// form, then painted by hand in flat folk-art colours with bold outlines, dots and zig-zags. Nothing has UVs; every
// vertex carries its painting coordinates instead, and one shader paints every piece of the building from them:
//
//   tint (vec4)  the piece's ground colour (sRGB) and a random per piece
//   pp   (vec4)  a, b, v, pattern: round a round piece (a, b) = (cos, sin) of the angle round it (interpolated as a
//                vector, so there's no seam where the angle wraps); across a flat one a = u in metres; v runs along (m)
//   pq   (vec4)  seam, W, H, R: seam = distance (m) to an inked seam or end; W × H the extent of a flat piece (m), or for
//                a round one W, H = a band's centre and half-height; R > 0 marks a round piece of that nominal radius
//
// Over the pattern, every piece shares the paper: torn strips (a warped Voronoi, each strip its own layer, with a raised
// torn edge), a brush that loads unevenly, and here and there a chip where the paint is gone and newsprint shows.
import * as THREE from 'three'

/** the patterns the shader knows (pp.w) */
export const PAT = {
  /** riveted steel: painted rings with rivet-dot rows, plate seams */
  steel: 0,
  /** a zig-zag band (orange and cream teeth between ink lines) round a round piece, at W ± H */
  zig: 1,
  /** big pipes: jointed rings, and a painter's white highlight stroke */
  pipe: 2,
  /** truss members and legs: a dot every metre or so, inked ends */
  member: 3,
  /** the pavilion: louvre stripes and mullions on the walls, ribbed roof */
  louvre: 4,
  /** a hanging banner: bordered, a flower and a wavy line */
  banner: 5,
  /** the orange horno³ sign */
  sign: 6,
  /** glazing: pale blue with white glints, inked frame */
  glass: 7,
  /** platform decks (grating on top, a riveted black fascia on the sides) */
  deck: 8,
  /** plain, with a few painted specks (stair treads, small parts) */
  plain: 9,
  /** concrete: cream, speckled */
  concrete: 10,
} as const

export const INK = '#231a22'

/** '#rrggbb' → sRGB 0…1 */
export type Rgb = [number, number, number]
export const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb
const vec = (h: string) => `vec3(${rgb(h).map((c) => c.toFixed(4)).join(', ')})`

/** the palette: folk-painted steel */
export const C = {
  rust: rgb('#8a3f22'),
  rustDark: rgb('#5e2a1a'),
  orange: rgb('#d9662b'),
  steel: rgb('#2b2528'),
  charcoal: rgb('#35302f'),
  louvre: rgb('#4b4d52'),
  roof: rgb('#6c6a6a'),
  cream: rgb('#f2e4c0'),
  concrete: rgb('#cfc6b4'),
  glass: rgb('#9cc9d6'),
  pink: rgb('#e0418f'),
  yellow: rgb('#f2c230'),
  green: rgb('#79b546'),
  red: rgb('#e5553d'),
  blue: rgb('#3f7fd0'),
  signOrange: rgb('#f08a1c'),
}

const LIB = /* glsl */ `
varying vec3 vObj;
varying vec3 vObjN;
varying vec4 vTint;
varying vec4 vPP;
varying vec4 vPQ;
uniform vec3 uInk;
const float TAU = 6.2831853;
const vec3 INKS = ${vec(INK)};
const vec3 CREAM = ${vec('#f5e8c6')};
const vec3 ORANGE = ${vec('#e8752c')};
const vec3 GOLD = ${vec('#f4b736')};
const vec3 TEAL = ${vec('#2f9c95')};

float h13(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 h33(vec3 p) { return vec3(h13(p), h13(p + 17.13), h13(p + 31.71)); }
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }
/** 1 where d < 0 (metres), antialiased over the pixel's footprint on the surface */
float aa(float d) { float w = max(length(fwidth(vObj)) * 0.6, 1e-4); return smoothstep(w, -w, d); }
/** how much detail of size s (m) survives at this pixel: fades a painted motif out before it turns to noise far away */
float keep(float s) { return smoothstep(2.2, 0.9, length(fwidth(vObj)) / s); }

/** the torn strips: (distance to the strip's edge, strip id), cells of cs metres */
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

/** the coordinate round a round piece in metres (or across a flat one), and a period that fits a whole number of times */
float arcU() { return vPQ.w > 0.0 ? atan(vPP.y, vPP.x) * vPQ.w : vPP.x; }
float fitP(float p) { return vPQ.w > 0.0 ? TAU * vPQ.w / max(1.0, floor(TAU * vPQ.w / p + 0.5)) : p; }
/** a row of dots along u at v = at, spacing sp, radius r */
float dotRow(float u, float v, float at, float sp, float r) {
  float pu = fitP(sp);
  float du = (fract(u / pu) - 0.5) * pu;
  return aa(length(vec2(du, v - at)) - r);
}
/** a stroke (an ink line) along u at v = at, half-width w, a little wobbly like a brush */
float line(float u, float v, float at, float w) { return aa(abs(v - at + 0.03 * sin(u * 1.7 + at)) - w); }
/** the teeth of a zig-zag between v = a and v = b: 1 below the zig line, 0 above */
float zigFill(float u, float v, float a, float b, float tooth) {
  float pu = fitP(tooth);
  float t = abs(fract(u / pu) - 0.5) * 2.0;
  return aa(v - mix(a, b, t));
}
`

const PAINT = /* glsl */ `
vec3 paint(vec3 p, vec3 n) {
  vec3 col = vTint.rgb;
  float u = arcU();
  float v = vPP.z;
  int pat = int(vPP.w + 0.5);
  float rnd = vTint.w;
  if (pat == 0) {
    // riveted steel: bold painted rings every 6 m (orange, inked both sides, a cream rivet row), plate seams between
    float per = 6.0;
    float at = floor(v / per) * per + per * 0.5;
    float k = keep(0.5);
    float band = aa(abs(v - at) - 0.32);
    col = mix(col, ORANGE, band * k);
    col = mix(col, INKS, (line(u, v, at - 0.36, 0.07) + line(u, v, at + 0.36, 0.07)) * k);
    col = mix(col, CREAM, dotRow(u, v, at, 0.9, 0.13) * keep(0.3));
    // plates: an ink seam every 3 m round, with a column of orange rivets beside it
    float pu = fitP(3.2);
    float du = (fract((u + floor(v / per) * 1.3) / pu) - 0.5) * pu;
    float seamV = aa(abs(du) - 0.05) * keep(0.25);
    col = mix(col, INKS, seamV * 0.9);
    float rv = (fract(v / 0.8) - 0.5) * 0.8;
    col = mix(col, ORANGE, aa(length(vec2(abs(du) - 0.28, rv)) - 0.09) * keep(0.25) * (1.0 - band));
  } else if (pat == 1) {
    // a zig-zag band: orange teeth up into cream, between ink lines, dots in each tooth
    float c = vPQ.y; float hh = vPQ.z;
    float inb = aa(abs(v - c) - hh);
    float teeth = zigFill(u, v, c - hh * 0.75, c + hh * 0.75, 2.4);
    vec3 z = mix(CREAM, ORANGE, teeth);
    float pu = fitP(2.4);
    float du = (fract(u / pu) - 0.5) * pu;
    z = mix(z, INKS, aa(length(vec2(du, v - (c - hh * 0.35))) - 0.16) * keep(0.3));
    col = mix(col, z, inb * keep(0.6));
    col = mix(col, INKS, (line(u, v, c - hh, 0.09) + line(u, v, c + hh, 0.09)) * keep(0.4));
  } else if (pat == 2) {
    // pipes: an orange ring at each joint (7 m) with a cream dot row, and the painter's white highlight stroke
    float per = 7.0;
    float at = floor(v / per) * per + per * 0.5;
    col = mix(col, ORANGE, aa(abs(v - at) - 0.22) * keep(0.4));
    col = mix(col, INKS, (line(u, v, at - 0.26, 0.05) + line(u, v, at + 0.26, 0.05)) * keep(0.3));
    col = mix(col, CREAM, dotRow(u, v, at + 0.7, 0.75, 0.1) * keep(0.25));
    vec3 L = normalize(vec3(-0.35, 0.75, 0.55));
    float hl = smoothstep(0.935, 0.955, dot(n, L)) * step(0.3, fract(v / 3.1 + rnd)) * keep(0.3);
    col = mix(col, vec3(0.86, 0.83, 0.76), hl * 0.7);
  } else if (pat == 3) {
    // truss members: a painted dot every 1.4 m, a cream stripe along the lit side
    float rv = (fract(v / 1.4) - 0.5) * 1.4;
    float side = dot(n, normalize(vec3(-0.3, 0.8, 0.5)));
    col = mix(col, INKS, aa(length(vec2(rv, (side - 0.2) * 0.4)) - 0.11) * keep(0.25));
    col = mix(col, GOLD, smoothstep(0.82, 0.86, side) * step(0.3, fract(v / 2.3 + rnd)) * 0.8);
  } else if (pat == 4) {
    if (n.y < 0.5) {
      // walls: louvre blades (a lit edge, an inked shadow under it), cream mullions between panels
      float bl = 0.85;
      float fb = fract(v / bl);
      col = mix(col, col * 1.7, aa(abs(fb - 0.8) * bl - 0.1) * keep(0.2));
      col = mix(col, INKS, aa(abs(fb - 0.6) * bl - 0.05) * keep(0.14) * 0.85);
      float pu = fitP(4.6);
      float du = (fract(u / pu) - 0.5) * pu;
      col = mix(col, CREAM, aa(abs(du) - 0.16) * keep(0.25));
      col = mix(col, INKS, aa(abs(abs(du) - 0.22) - 0.045) * keep(0.15));
      // a painted frieze under the eaves: orange teeth into cream between ink lines
      float c = vPQ.y; float hh = vPQ.z;
      if (hh > 0.0) {
        vec3 z = mix(CREAM, ORANGE, zigFill(u, v, c - hh * 0.7, c + hh * 0.7, 1.6));
        col = mix(col, z, aa(abs(v - c) - hh) * keep(0.4));
        col = mix(col, INKS, (line(u, v, c - hh, 0.07) + line(u, v, c + hh, 0.07)) * keep(0.3));
      }
    } else {
      // roof: lighter ribbed sheet, ribs as ink lines round the slope with a light stripe above
      col = mix(col * 1.55, vec3(0.62, 0.6, 0.58), 0.35);
      float bl = 0.55;
      float fb = fract(v / bl);
      col = mix(col, INKS, aa(abs(fb - 0.5) * bl - 0.04) * keep(0.1) * 0.6);
      col = mix(col, col * 1.2, aa(abs(fb - 0.7) * bl - 0.07) * keep(0.14));
    }
  } else if (pat == 5 || pat == 6 || pat == 7) {
    // flat boards (u across, v up): an inked border, then the motif
    float W = vPQ.y; float H = vPQ.z;
    vec2 q = vec2(u - W * 0.5, v - H * 0.5);
    float edge = min(W * 0.5 - abs(q.x), H * 0.5 - abs(q.y));
    if (pat == 5) {
      // banner: a cream flower near the top, a wavy cream line down the middle, a zig-zag hem
      float fr = length(q - vec2(0.0, H * 0.28));
      float th = atan(q.y - H * 0.28, q.x);
      float pr = W * 0.26 * (0.55 + 0.45 * abs(cos(2.5 * th)));
      col = mix(col, CREAM, aa(fr - pr));
      col = mix(col, GOLD, aa(fr - W * 0.08));
      col = mix(col, CREAM, aa(abs(q.x - 0.18 * W * sin(q.y * 2.2)) - 0.07) * step(q.y, H * 0.08));
      col = mix(col, INKS, zigFill(u, v, 0.15, 0.55, 0.5) * 0.9);
      col = mix(col, INKS, aa(edge - 0.08));
    } else if (pat == 6) {
      // the sign: an orange board with a black panel, the letters in cream, a gold furnace mark
      float inner = min(W * 0.5 - 0.35 - abs(q.x), H * 0.5 - 0.35 - abs(q.y));
      col = mix(col, INKS, aa(-inner));
      vec2 g = vec2(q.x / (H * 0.6), q.y / (H * 0.6));
      float s = 1e3;
      // h o r n o ³, glyphs 0.55 wide, drawn as strokes
      float x0 = -1.5;
      // h
      s = min(s, abs(g.x - x0) + max(0.0, abs(g.y) - 0.35) * 2.0);
      vec2 a = g - vec2(x0 + 0.2, -0.05); s = min(s, max(abs(length(a) - 0.2), -a.y) + max(0.0, -a.y - 0.0));
      s = min(s, abs(g.x - x0 - 0.4) + max(0.0, abs(g.y + 0.2) - 0.15) * 2.0);
      // o
      s = min(s, abs(length(g - vec2(x0 + 0.8, -0.15)) - 0.2));
      // r
      s = min(s, abs(g.x - x0 - 1.2) + max(0.0, abs(g.y + 0.15) - 0.2) * 2.0);
      a = g - vec2(x0 + 1.4, -0.12); s = min(s, max(abs(length(a) - 0.2), -a.y) + max(0.0, a.x) * 2.0);
      // n
      s = min(s, abs(g.x - x0 - 1.6) + max(0.0, abs(g.y + 0.15) - 0.2) * 2.0);
      a = g - vec2(x0 + 1.8, -0.1); s = min(s, max(abs(length(a) - 0.2), -a.y));
      s = min(s, abs(g.x - x0 - 2.0) + max(0.0, abs(g.y + 0.22) - 0.12) * 2.0);
      // o
      s = min(s, abs(length(g - vec2(x0 + 2.4, -0.15)) - 0.2));
      // ³
      a = g - vec2(x0 + 2.8, 0.3); s = min(s, max(abs(length(a) - 0.1), -a.x - 0.05));
      a = g - vec2(x0 + 2.8, 0.12); s = min(s, max(abs(length(a) - 0.1), -a.x - 0.05));
      col = mix(col, CREAM, aa(s * H * 0.6 - 0.09) * step(0.0, inner));
      // the furnace mark, left of the letters
      vec2 m = g - vec2(x0 - 0.55, -0.12);
      float mark = max(abs(m.x) - 0.12 - 0.08 * m.y, abs(m.y) - 0.25);
      col = mix(col, GOLD, aa(mark * H * 0.6) * step(0.0, inner));
      col = mix(col, INKS, aa(edge - 0.06));
    } else {
      // glass: pale blue, two white glints, a black frame and mullions
      float gl = aa(abs(q.x + q.y * 0.6 - W * 0.12) - 0.12) + aa(abs(q.x + q.y * 0.6 - W * 0.12 - 0.45) - 0.05);
      col = mix(col, vec3(0.96, 0.97, 0.95), min(gl, 1.0) * 0.85);
      float pu = 2.2;
      float du = (fract(u / pu) - 0.5) * pu;
      col = mix(col, INKS, aa(abs(du) - 0.07));
      col = mix(col, INKS, aa(edge - 0.16));
    }
  } else if (pat == 8) {
    if (abs(n.y) > 0.6) {
      // deck: grating, a painted grid of rust lines on orange, a black rim painted round it
      vec2 g = fract(p.xz / 0.7);
      float grid = max(aa(abs(g.x - 0.5) * 0.7 - 0.04), aa(abs(g.y - 0.5) * 0.7 - 0.04));
      col = mix(col, col * 0.62, grid * keep(0.2));
    } else {
      // fascia: black with orange rivets
      col = INKS * 1.4;
      col = mix(col, ORANGE, aa(length(vec2((fract(u / 0.9) - 0.5) * 0.9, (fract(v / 0.9) - 0.5) * 0.9)) - 0.12) * keep(0.3));
    }
  } else if (pat == 9) {
    col = mix(col, col * 0.7, step(0.8, vnoise(p * 3.0)) * keep(0.3));
  } else if (pat == 10) {
    col = mix(col, col * 0.82, aa(length(fract(p.xz / 1.1 + p.y * 0.3) - 0.5) - 0.08) * keep(0.2));
    col = mix(col, TEAL, zigFill(u, v, 0.3, 0.9, 1.2) * step(v, 1.2) * 0.9);
  }
  return col;
}
`

export interface PaintSettings {
  /** ink line half-width along seams and piece ends, m */
  seamW: number
  /** the torn strips' size, m */
  strip: number
  /** share of strips chipped to bare newsprint */
  chip: number
  /** how far the strips stand in relief, m */
  relief: number
}

/** the one cartonería material every piece of the building is painted with */
export function cartonMaterial(s: PaintSettings): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.66, metalness: 0 })
  const ink = new THREE.Color(INK)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSeamW = { value: s.seamW }
    shader.uniforms.uChip = { value: s.chip }
    shader.uniforms.uStrip = { value: s.strip }
    shader.uniforms.uRelief = { value: s.relief }
    shader.uniforms.uInk = { value: new THREE.Vector3(ink.r, ink.g, ink.b) }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 tint;
        attribute vec4 pp;
        attribute vec4 pq;
        varying vec3 vObj;
        varying vec3 vObjN;
        varying vec4 vTint;
        varying vec4 vPP;
        varying vec4 vPQ;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vObj = position; vObjN = normal; vTint = tint; vPP = pp; vPQ = pq;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIB}\nuniform float uSeamW;\nuniform float uChip;\nuniform float uStrip;\nuniform float uRelief;\n${PAINT}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 cN = normalize(vObjN);
        vec2 cStrip = strips(vObj, uStrip);
        vec3 cCol = paint(vObj, cN);
        // the brush loads unevenly, and each strip under the paint takes it a little differently
        cCol *= 0.92 + 0.13 * fbm(vObj * 0.45) + 0.07 * (cStrip.y - 0.5);
        // chips: the paint gone, newsprint under it (rows of type), a torn white rim
        float cChip = step(cStrip.y, uChip) * step(0.5, vPQ.x) * keep(0.5);
        float cRows = step(0.45, fract(vObj.y / 0.2)) * step(0.4, vnoise(vec3((vObj.x + vObj.z) * 9.0, floor(vObj.y / 0.2), 3.0)));
        vec3 cNews = mix(vec3(0.8, 0.77, 0.69), vec3(0.4, 0.38, 0.37), cRows * 0.8 * keep(0.15));
        cNews = mix(cNews, vec3(0.93, 0.91, 0.86), aa(cStrip.x - 0.06));
        cCol = mix(cCol, cNews, cChip);
        vec3 cLin = pow(max(cCol, 0.0), vec3(2.2));
        // ink along the seams between pieces and round the ends of members
        cLin = mix(cLin, uInk, aa(vPQ.x - uSeamW));
        // and the painter's outline round the edge of every round form, as it turns away
        float cRim = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        cLin = mix(cLin, uInk, smoothstep(0.3, 0.14, cRim) * step(1.0, vPQ.w) * 0.85);
        diffuseColor.rgb *= cLin;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // the strips' relief: each strip its own layer, its torn edge standing up, paper fibre over all
          float hh = uRelief * (0.5 * cStrip.y + smoothstep(0.2, 0.0, cStrip.x) * 0.9 + 0.3 * vnoise(vObj * 6.0));
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          float dhx = dFdx(hh);
          float dhy = dFdy(hh);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          normal = normalize(abs(det) * normal - grad);
        }`,
      )
  }
  m.customProgramCacheKey = () => 'carton-horno3-c'
  return m
}
