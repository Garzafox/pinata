// PROTOTYPE — throwaway look test (see ./curandera.ts): the Curandera's materials. Every pattern is a branch-free GLSL
// function of the rest position (see ../../humano/paint.ts). The mask is barro negro: burnished black clay with a soft
// silvery sheen (a little metal, mid roughness), the incised lines matte black and without sheen, one turquoise
// accent (the irises and a small sun on the brow). Its painted eyes glance and blink (uLook, uBlink).
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import { MASK_C, MOON_BITE, MOON_C, RAY_STEP, SLEEVE_UNTIL } from './curandera'

const f = (x: number) => x.toFixed(4)

// the clay: what's cut into it (0…1), the turquoise inlay, the eye's dark opening; shared by paint, bump and metalMask
const CLAY = /* glsl */ `
uniform vec2 uLook;
uniform float uBlink;
const vec3 MC = vec3(${f(MASK_C[0])}, ${f(MASK_C[1])}, 0.0);
/** a dot of radius r at q (incised) */
float dotAt(vec2 q, float r) { return fill(length(q) - r); }
/** a thin incised line of half-width w along |d| = 0 */
float line(float d, float w) { return fill(abs(d) - w); }
vec3 marks(vec3 p, vec3 n) {
  float cut = 0.0;
  float turq = 0.0;
  float hole = 0.0;
  // ── the rays: polar about the face's axis
  vec2 q = vec2(p.y - MC.y, p.z);
  float r = length(q);
  float ang = atan(q.y, q.x);
  float k = floor(ang / ${f(RAY_STEP)} + 0.5);
  float du = (ang - k * ${f(RAY_STEP)}) * r;
  float isLong = 1.0 - abs(mod(k, 2.0));
  float plate = step(0.175, r) * step(p.x, 0.035);
  // a centre line from the root, broken by the calado on the long rays; two dots toward the tip
  float cl = line(du, 0.0022) * step(r, mix(0.215, 0.195, isLong));
  float dots = isLong * (dotAt(vec2(du, r - 0.253), 0.0048) + dotAt(vec2(du, r - 0.276), 0.0038));
  cut += plate * max(cl, dots);
  // ── the face, measured along its curve
  float face = step(0.1, p.x) * step(0.0, n.x);
  float u = atan(p.z, p.x - MC.x + 0.02) * 0.17;
  float v = p.y;
  float au = abs(u);
  // eyes: almond openings under heavy lids; the lid comes down with uBlink
  vec2 e = vec2(au - 0.064, v - 1.549);
  float rr = length(e / vec2(0.041, 0.017));
  float lidY = mix(0.002, -0.017, uBlink);
  float open = face * step(rr, 1.0) * step(e.y, lidY) * step(-0.016, e.y);
  vec2 se = vec2(u - sign(u) * 0.064, v - 1.549);
  vec2 look = vec2(uLook.x * 0.013, -0.004 + uLook.y * 0.003);
  float iris = open * dotAt(se - look, 0.011);
  hole += open * (1.0 - iris);
  turq += iris;
  // the lid's edge, and a crease above it
  cut += face * line(rr - 1.0, 0.085) * step(-0.004, e.y) * step(au, 0.11);
  cut += face * line(e.y - lidY, 0.0016) * step(rr, 1.0);
  cut += face * line(length(e / vec2(0.05, 0.028)) - 1.0, 0.05) * step(0.004, e.y) * step(au, 0.11);
  // the mouth's line between the lips; the corners tucked in
  cut += face * line(v - 1.44 - 3.0 * u * u, 0.0017) * step(au, 0.036);
  // nostrils
  cut += step(0.19, p.x) * dotAt(vec2(au - 0.013, v - 1.487), 0.0045);
  // cheeks: a star-burst, a dot and eight short rays
  vec2 cq = vec2(au - 0.1, v - 1.482);
  float ca = atan(cq.y, cq.x);
  float ck = floor(ca / 0.7854 + 0.5) * 0.7854;
  vec2 cr = vec2(cos(ck), sin(ck));
  float along = dot(cq, cr);
  cut += face * max(dotAt(cq, 0.0055), line(dot(cq, vec2(-cr.y, cr.x)), 0.0016) * step(0.011, along) * step(along, 0.027));
  // the brow: a small turquoise sun, incised rays round it
  vec2 bq = vec2(u, v - 1.632);
  float bl = length(bq);
  turq += face * dotAt(bq, 0.0105);
  float ba = atan(bq.y, bq.x);
  cut += face * line(bl - 0.015, 0.0016);
  cut += face * step(0.019, bl) * step(bl, 0.03) * line(abs(fract(ba * 1.9099 + 0.5) - 0.5) * bl * 3.2, 0.0018);
  // chin: three dots
  cut += face * (dotAt(vec2(u, v - 1.395), 0.004) + dotAt(vec2(au - 0.018, v - 1.4), 0.0035));
  // the face's frame: an incised ring round it and a row of dots outside
  float rim = step(0.0, p.x) * step(0.0, n.x);
  cut += rim * line(r - 0.158, 0.0018);
  cut += rim * dotAt(vec2((fract(ang * 5.093 + 0.5) - 0.5) * r * 0.1963, r - 0.168), 0.0036);
  return vec3(min(cut, 1.0), min(turq, 1.0), min(hole, 1.0));
}
`

export const MASK: PaintSpec = {
  paint: /* glsl */ `
  ${CLAY}
  vec4 paint(vec3 p, vec3 n) {
    // burnished clay: soft polishing strokes, a little uneven
    float stroke = fbm(vec3(p.x * 30.0, p.y * 90.0 + p.z * 40.0, p.z * 90.0));
    vec3 col = vec3(0.3, 0.3, 0.32) * (0.88 + 0.22 * stroke);
    float rough = 0.34 + 0.14 * stroke;
    vec3 m = marks(p, n);
    col = mix(col, vec3(0.055, 0.052, 0.05), m.x);
    rough = mix(rough, 0.92, m.x);
    col = mix(col, vec3(0.03), m.z);
    rough = mix(rough, 0.95, m.z);
    col = mix(col, vec3(0.2, 0.78, 0.74), m.y);
    rough = mix(rough, 0.3, m.y);
    return vec4(col, rough);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { vec3 m = marks(p, normalize(vObjN)); return -0.0007 * m.x + 0.0003 * fbm(p * 70.0); }`,
  metalMask: /* glsl */ `float metalMask(vec3 p) { vec3 m = marks(p, normalize(vObjN)); return 1.0 - max(max(m.x, m.y), m.z); }`,
  metalness: 0.55,
  envIntensity: 1.25,
}

export const MOON: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float stroke = fbm(vec3(p.x * 30.0, p.y * 90.0, p.z * 90.0));
    vec3 col = vec3(0.3, 0.3, 0.32) * (0.88 + 0.22 * stroke);
    float rough = 0.34 + 0.14 * stroke;
    // an incised line following the outer edge, and three dots along the crescent
    vec2 q = p.yz - vec2(${f(MOON_C[1])}, ${f(MOON_C[2])});
    vec2 b = p.yz - vec2(${f(MOON_BITE[1])}, ${f(MOON_BITE[2])});
    float face = step(0.5, abs(n.x));
    float inCres = step(0.084, length(b));
    float cut = face * inCres * fill(abs(length(q) - 0.074) - 0.0018);
    float a = atan(q.y, q.x);
    cut += face * inCres * step(length(b), 0.11) * fill(length(vec2((fract(a * 1.3 + 0.5) - 0.5) * 0.05, length(q) - 0.052)) - 0.005);
    cut = min(cut, 1.0);
    col = mix(col, vec3(0.055), cut);
    rough = mix(rough, 0.92, cut);
    return vec4(col, rough);
  }`,
  metalness: 0.55,
  envIntensity: 1.25,
}

const WHITE = /* glsl */ `vec3 cotton(vec3 p) { return vec3(0.97, 0.96, 0.93) * (0.95 + 0.05 * fbm(p * 70.0)) * (0.98 + 0.02 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0)); }`
const RED = 'vec3(0.72, 0.1, 0.14)'

export const BLOUSE: PaintSpec = {
  // white cotton, the neckline embroidered in one colour: a row of triangles, a line, little cross-stitches
  paint: /* glsl */ `
  ${WHITE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = cotton(p);
    vec3 d3 = (p - vec3(0.025, 1.27, 0.0)) / vec3(1.0, 0.9, 1.0);
    float v = (length(d3) - 0.072) / 0.034;
    float band = step(0.0, v) * step(v, 1.0);
    float u = atan(p.z, p.x - 0.025) * 0.09;
    float e = teeth(u, v, 0.016, 0.42) + fill(abs(v - 0.58) - 0.045);
    vec2 cs = vec2((fract(u / 0.011) - 0.5) * 0.011, (v - 0.82) * 0.034);
    e += fill(abs(abs(cs.x) - abs(cs.y)) - 0.0009) * step(max(abs(cs.x), abs(cs.y)), 0.0035);
    col = mix(col, ${RED}, band * min(e, 1.0));
    return vec4(col, 0.93);
  }`,
}

export const SLEEVE: PaintSpec = {
  paint: /* glsl */ `
  ${WHITE}
  ${sleeveBand(SLEEVE_UNTIL, 0.034)}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = cotton(p);
    vec3 sb = sleeveBand(p);
    float e = teeth(sb.y, sb.z - 0.08, 0.016, 0.42) + fill(abs(sb.z - 0.62) - 0.05);
    col = mix(col, ${RED}, sb.x * min(e, 1.0));
    return vec4(col, 0.93);
  }`,
}

export const SKIRT: PaintSpec = {
  // indigo enredo: fine paler pinstripes, the wrap's edge down the front left, two stripes above the hem
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.13, 0.17, 0.38) * (0.9 + 0.14 * fbm(p * vec3(60.0, 12.0, 60.0)));
    float a = atan(p.z, p.x);
    float u = a * 0.2;
    col = mix(col, vec3(0.3, 0.38, 0.62), 0.55 * fill(abs(fract(u / 0.022) - 0.5) * 0.022 - 0.0009));
    float edge = a + 0.42;
    col = mix(col, vec3(0.05, 0.06, 0.16), fill(abs(edge * 0.2 + 0.004) - 0.003) * step(p.y, 0.98));
    col = mix(col, vec3(0.55, 0.68, 0.9), fill(abs(edge * 0.2 - 0.002) - 0.0022) * step(p.y, 0.98));
    col = mix(col, vec3(0.55, 0.7, 0.92), fill(abs(p.y - 0.165) - 0.006));
    col = mix(col, vec3(0.95, 0.93, 0.88), fill(abs(p.y - 0.145) - 0.0035));
    return vec4(col, 0.95);
  }`,
}

export const FAJA: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.72, 0.12, 0.14) * (0.9 + 0.12 * fbm(p * 50.0));
    // woven: fine light stripes round the sash, a row of small diamonds between them
    float wv = (p.y - 0.875) / 0.115;
    float onBand = step(0.0, wv) * step(wv, 1.0) * step(0.0, p.y - 0.87);
    col = mix(col, vec3(0.97, 0.9, 0.78), onBand * (fill(abs(wv - 0.2) - 0.035) + fill(abs(wv - 0.8) - 0.035)));
    float u = atan(p.z, p.x) * 0.2;
    vec2 dq = vec2((fract(u / 0.028) - 0.5) * 0.028, (wv - 0.5) * 0.115);
    col = mix(col, vec3(0.97, 0.78, 0.25), onBand * fill(abs(dq.x) + abs(dq.y) - 0.009));
    return vec4(col, 0.9);
  }`,
}

export const REBOZO: PaintSpec = {
  // a rose rebozo de bolita: jaspe (ikat) flecks, and bands of stripes before the fringed ends
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.78, 0.16, 0.44) * (0.92 + 0.12 * fbm(p * 60.0));
    vec2 c = cell(vec3(p.x * 70.0, p.y * 26.0, p.z * 70.0));
    col = mix(col, vec3(0.97, 0.66, 0.8), fill(c.x - 0.17) * step(0.6, c.y));
    col = mix(col, vec3(0.42, 0.06, 0.22), fill(c.x - 0.16) * step(c.y, 0.2));
    float ends = step(p.y, 0.8);
    float s = fract((p.y - 0.665) / 0.028);
    col = mix(col, vec3(0.98, 0.9, 0.93), ends * step(0.72, p.y) * fill(abs(s - 0.5) - 0.12));
    col = mix(col, vec3(0.42, 0.06, 0.22), ends * step(p.y, 0.72) * fill(abs(s - 0.5) - 0.18));
    return vec4(col, 0.9);
  }`,
}

export const HAIR: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float s = vnoise(vec3(p.x * 30.0, p.y * 420.0, p.z * 420.0)); return vec4(vec3(0.1, 0.075, 0.065) * (0.75 + 0.6 * s), 0.42); }`,
  bump: `float bump(vec3 p) { return 0.0009 * vnoise(vec3(p.x * 30.0, p.y * 420.0, p.z * 420.0)); }`,
  clearcoat: 0.25,
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const leaf = new THREE.MeshStandardMaterial({ color: '#4f8a2e', roughness: 0.55, side: THREE.DoubleSide })
  const clay = new THREE.MeshStandardMaterial({ color: '#a4532c', roughness: 0.85, side: THREE.DoubleSide })
  const ember = new THREE.MeshStandardMaterial({ color: '#3b2a22', roughness: 0.9, emissive: '#ff5a14', emissiveIntensity: 0.55 })
  const smoke = new THREE.MeshStandardMaterial({ color: '#eceaf2', roughness: 1, transparent: true, opacity: 0.3, depthWrite: false })
  return {
    eyes,
    mats: {
      skin: plainMaterial('#8a573a', 0.62),
      blouse: P(BLOUSE),
      sleeve: P(SLEEVE),
      skirt: P(SKIRT),
      faja: P(FAJA),
      rebozo: P(REBOZO),
      hair: P(HAIR),
      ribbon: plainMaterial('#c0282e', 0.55),
      sole: plainMaterial('#7a4a26', 0.7),
      mask: P({ ...MASK, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }),
      moon: P(MOON),
      stem: plainMaterial('#5d6b2a', 0.7),
      tie: plainMaterial('#c0282e', 0.6),
      leaf,
      clay,
      ember,
      smoke,
    },
  }
}
