// PROTOTYPE — throwaway look test (see ./c.ts): head option C's materials, "Alebrije". Painted copal wood, satin, never
// lacquered. The helmet is the monarch's head: black, a row of white dots round its lower edge, an orange stripe over
// the crown; the Oaxacan fine patterning (dots, thin lines, little triangles, petals) stays round the sides and back,
// the face between the eyes plain. The compound-eye domes: orange facets in fine black rays round a white eye whose
// big pupil glances and blinks (uLook, uBlink). Every pattern is branch-free, measured along the curve.
import * as THREE from 'three'
import type { V3 } from '../../../paper/sdf'
import { type PaintSpec, paintMaterial, plainMaterial } from '../../../humano/paint'
import type { HeadPaint } from './paints'
import { C_ANT_R, C_CHIN, C_CLUB, C_COIL, C_EYES, C_HELM, cAntennaPath } from './c'

const f = (x: number) => x.toFixed(4)
const v3 = (p: V3) => `vec3(${p.map(f).join(', ')})`

const PALETTE = /* glsl */ `
const vec3 ORANGE = vec3(0.96, 0.52, 0.1);
const vec3 TURQ = vec3(0.08, 0.63, 0.62);
const vec3 INK = vec3(0.095, 0.08, 0.076);
const vec3 WHT = vec3(0.97, 0.94, 0.87);
const vec3 YEL = vec3(0.99, 0.78, 0.2);
/** painted copal: the ground colour with a little grain */
vec3 wood(vec3 p, vec3 c) { return c * (0.93 + 0.09 * fbm(p * 9.0)) * (0.97 + 0.03 * sin(p.y * 170.0 + fbm(p * 6.0) * 8.0)); }
/** a row of round dots along u (period, radius), dv across */
float dots(float u, float dv, float period, float rad) { return fill(length(vec2((fract(u / period) - 0.5) * period, dv)) - rad); }
`
const WOOD = { envIntensity: 0.22 }
const bumpWood = /* glsl */ `float bump(vec3 p) { return 0.0003 * sin(p.y * 170.0 + fbm(p * 6.0) * 8.0) + 0.0005 * fbm(p * 40.0); }`

const E = C_EYES[0]!
const H = C_HELM

/** the helmet's lower edge in GLSL (see cEdge) */
const EDGE = /* glsl */ `float edgeY(float x) { return ${f(H.back)} + ${f(H.front - H.back)} * smoothstep(${f(H.rise[0])}, ${f(H.rise[1])}, x); }`

const mask: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  ${EDGE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(H.c)};
    float az = abs(p.z);
    // round the head, measured along the curve (0 at the front, ±π at the back)
    float th = atan(p.z, q.x);
    float u = th * 0.2;
    vec3 col = wood(p, INK);
    // ── the lower edge: a black rim with a row of white dots, all round
    float v = p.y - edgeY(p.x);
    float rim = step(v, 0.034);
    col = mix(col, WHT, rim * dots(u, v - 0.018, 0.024, 0.0055));
    // ── round the back and sides: an orange band standing on the rim, black triangles, white dots between them,
    // edged in thin white lines; a turquoise line with black ticks above it
    float backSide = smoothstep(0.07, 0.03, q.x);
    float vb = (v - 0.036) / 0.036;
    float band = backSide * step(0.0, vb) * step(vb, 1.0);
    col = mix(col, ORANGE * (0.93 + 0.09 * fbm(p * 9.0)), band);
    col = mix(col, INK, band * teeth(u + 0.012, vb - 0.08, 0.024, 0.72));
    col = mix(col, WHT, band * dots(u, (vb - 0.78) * 0.036, 0.024, 0.0032));
    col = mix(col, WHT, backSide * (fill(abs(vb) - 0.05) + fill(abs(vb - 1.0) - 0.05)) * step(-0.2, vb) * step(vb, 1.2));
    float vt = v - 0.088;
    float tl = backSide * fill(abs(vt) - 0.0045);
    col = mix(col, TURQ, tl);
    col = mix(col, INK, tl * fill(abs(fract(u / 0.012) - 0.5) - 0.12));
    // ── over the crown: an orange stripe from the forehead's top to the nape band, white-edged, a row of little black
    // diamonds down its middle
    // (the angle over the crown in the midline's plane: 0 at the front, π/2 on top, π at the back; the stripe starts
    // in a point above the forehead)
    float a = atan(q.y, q.x);
    float sw = 0.036 * smoothstep(0.98, 1.3, a);
    float inB = step(0.0, vb - 1.1) * step(0.98, a);
    float st = inB * fill(az - sw);
    col = mix(col, ORANGE * (0.93 + 0.09 * fbm(p * 9.0)), st);
    col = mix(col, WHT, inB * fill(abs(az - sw) - 0.0035));
    float el = a * 0.2;
    float dm = abs((fract(el / 0.034) - 0.5) * 0.034) + az * 1.1 - 0.011;
    col = mix(col, INK, st * step(1.3, a) * fill(dm));
    // ── each side, behind the eye: a painted flower (an orange heart with white dots, a black ring, turquoise petals)
    vec2 fl = vec2(q.x + 0.075, p.y - 1.585);
    float fr = length(fl);
    float fa = atan(fl.y, fl.x);
    float side = smoothstep(0.55, 0.75, abs(n.z));
    float petal = fr - (0.047 + 0.012 * cos(fa * 8.0));
    col = mix(col, TURQ, side * fill(petal));
    col = mix(col, INK, side * fill(abs(petal) - 0.003));
    col = mix(col, INK, side * fill(fr - 0.031));
    col = mix(col, ORANGE, side * fill(fr - 0.026));
    col = mix(col, WHT, side * fill(length(vec2((fract(fa * 7.0 / 6.2832) - 0.5) * 6.2832 * 0.017 / 7.0, fr - 0.017)) - 0.0028));
    col = mix(col, YEL, side * fill(fr - 0.008));
    // ── inside the rim, underneath: dark bare wood
    col = mix(col, vec3(0.16, 0.1, 0.07), smoothstep(-0.55, -0.8, n.y) * step(v, 0.02));
    return vec4(col, 0.66);
  }`,
  bump: bumpWood,
}

/** the compound-eye domes (and their painted pupils, which glance and blink) */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  ...WOOD,
  uniforms,
  paint: /* glsl */ `
  ${PALETTE}
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sz = sign(p.z);
    vec3 c = vec3(${f(E.c[0])}, ${f(E.c[1])}, sz * ${f(E.c[2])});
    vec3 n0 = normalize(vec3(${f(E.n[0])}, ${f(E.n[1])}, sz * ${f(E.n[2])}));
    vec3 d = normalize(p - c);
    vec3 up0 = normalize(vec3(0.0, 1.0, 0.0) - n0 * n0.y);
    vec3 sd0 = cross(n0, up0);
    float k0 = dot(d, n0);
    float ang = atan(dot(d, sd0), dot(d, up0));
    // the facets: orange, fine black rays from the eye out, a ring of white dots near the rim
    vec3 col = wood(p, ORANGE);
    float rays = fill(abs(fract(ang * 28.0 / 6.2832) - 0.5) - 0.08);
    col = mix(col, INK, rays * 0.85);
    col = mix(col, WHT, fill(length(vec2((fract(ang * 22.0 / 6.2832 + 0.5) - 0.5) * 6.2832 / 22.0, (k0 - 0.47) * 1.4)) - 0.085));
    // the eye: a white disc facing a little forward, ringed in black
    vec3 sc = normalize(mix(n0, vec3(1.0, 0.0, 0.0), 0.3));
    float ks = dot(d, sc);
    col = mix(col, INK, fill(0.79 - ks));
    col = mix(col, WHT, fill(0.815 - ks));
    // the pupil: big and round, looking forward, glancing
    vec3 fw = normalize(mix(n0, vec3(1.0, -0.02, 0.0), 0.55));
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) - fw * fw.y);
    vec3 sd = cross(fw, up);
    vec3 L = normalize(fw + sd * uLook.x * 0.3 + up * uLook.y * 0.22);
    float kp = dot(d, L);
    col = mix(col, TURQ * 0.8, fill(0.905 - kp));
    col = mix(col, INK, fill(0.925 - kp));
    col = mix(col, WHT, fill(0.994 - dot(d, normalize(L + up * 0.2 + sd * 0.1 * sz))));
    col = mix(col, WHT, fill(0.998 - dot(d, normalize(L - up * 0.13 - sd * 0.12 * sz))));
    // the lid: black wood coming down over it, its edge a thin white line
    float ly = dot(d, up0);
    float edge = mix(1.05, -1.05, uBlink);
    col = mix(col, INK, fill(edge - ly));
    col = mix(col, WHT, fill(abs(ly - edge) - 0.03) * step(0.02, uBlink));
    return vec4(col, 0.5);
  }`,
})

/** the carved rims round the domes: turquoise, black ticks */
const rim: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  vec4 paint(vec3 p, vec3 n) {
    float sz = sign(p.z);
    vec3 n0 = normalize(vec3(${f(E.n[0])}, ${f(E.n[1])}, sz * ${f(E.n[2])}));
    vec3 e = p - vec3(${f(E.p[0])}, ${f(E.p[1])}, sz * ${f(E.p[2])});
    vec3 up0 = normalize(vec3(0.0, 1.0, 0.0) - n0 * n0.y);
    float a = atan(dot(e, cross(n0, up0)), dot(e, up0));
    vec3 col = wood(p, TURQ);
    col = mix(col, INK, fill(abs(fract(a * 24.0 / 6.2832) - 0.5) - 0.1));
    return vec4(col, 0.62);
  }`,
}

/** the proboscis: yellow, ringed black */
const coil: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  vec4 paint(vec3 p, vec3 n) {
    vec2 q = vec2(p.y - ${f(C_COIL.c[1] + 0.004)}, p.z);
    float a = atan(q.x, q.y);
    vec3 col = wood(p, ORANGE);
    col = mix(col, INK, fill(abs(fract(a * 6.0 / 6.2832) - 0.5) - 0.09));
    return vec4(col, 0.6);
  }`,
}

/** the antennae: black stalks ringed white, orange clubs with a black tip, turquoise sockets */
const ant = [1, -1].map((s) => cAntennaPath(s))
const antenna: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  vec4 paint(vec3 p, vec3 n) {
    float sz = sign(p.z);
    vec3 root = vec3(${f(ant[0]![0]![0])}, ${f(ant[0]![0]![1])}, sz * ${f(ant[0]![0]![2])});
    vec3 tip = vec3(${f(ant[0]![5]![0])}, ${f(ant[0]![5]![1])}, sz * ${f(ant[0]![5]![2])});
    float along = length(p - root);
    vec3 col = wood(p, INK);
    col = mix(col, WHT, fill(abs(fract(along / 0.034) - 0.5) - 0.1) * step(0.03, along));
    // the club (past the stalk's tip)
    float club = smoothstep(${f(C_ANT_R * 1.15)}, ${f(C_ANT_R * 1.5)}, length(p - tip) - 0.0) * step(0.0, dot(p - tip, normalize(tip - root)) + 0.01);
    float cz = dot(p - tip, normalize(tip - root));
    vec3 cc = wood(p, ORANGE);
    cc = mix(cc, INK, step(${f(C_CLUB.len * 1.2)}, cz));
    cc = mix(cc, WHT, fill(cell(p * 260.0).x - 0.2) * step(cz, ${f(C_CLUB.len * 1.1)}));
    col = mix(col, cc, step(0.012, cz + 0.003));
    // the socket
    col = mix(col, TURQ, fill(along - 0.026) * step(0.0, 0.03 - along));
    return vec4(col, 0.62);
  }`,
}

/** the girl's chin and her small smile */
const face: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.79, 0.545, 0.385);
    float front = smoothstep(0.4, 0.7, n.x);
    float sy = p.y - (${f(C_CHIN.mouth)} + 22.0 * p.z * p.z);
    col = mix(col, vec3(0.45, 0.13, 0.12), front * fill(abs(sy) - 0.0022) * fill(abs(p.z) - 0.02));
    return vec4(col, 0.62);
  }`,
}

/** the fuzzy collar: black fur flecked with white dots */
const ruff: PaintSpec = {
  paint: /* glsl */ `
  ${PALETTE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = INK * (0.8 + 0.45 * fbm(p * 160.0));
    vec2 c = cell(p * 42.0);
    col = mix(col, WHT * (0.85 + 0.15 * fbm(p * 200.0)), fill(c.x - 0.22 - 0.06 * fbm(p * 150.0)) * step(0.55, c.y));
    return vec4(col, 0.9);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0012 * fbm(p * 180.0); }`,
  envIntensity: 0.15,
}

const hair: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.13, 0.085, 0.07) * (0.8 + 0.4 * fbm(vec3(p.x * 30.0, p.y * 220.0, p.z * 30.0)));
    return vec4(col, 0.7);
  }`,
}

export const paint: HeadPaint = (env, eyes) => {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  return {
    cMask: P(mask),
    cEye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
    cRim: P(rim),
    cCoil: P(coil),
    cAntenna: P(antenna),
    cFace: P(face),
    cRuff: P(ruff),
    cHair: P(hair),
    cBow: plainMaterial('#ef8418', 0.68),
  }
}
