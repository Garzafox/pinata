// PROTOTYPE — throwaway look test (see ./luchador.ts): the Luchadorcito's materials. Every pattern is a branch-free
// GLSL function of the rest position (see ../../humano/paint.ts). The mask: papier-mâché under a satin coat of electric
// blue, gold flames sweeping back from the eye openings, white trim round the openings, a gold star on the forehead,
// white laces up the back (the gold a little metallic, as gold paint is). His face behind it: skin, big painted eyes
// that glance and blink (uLook / uBlink), a grin. A white tee with a mask print, blue shorts with a gold stripe, a
// red satin cape with a gold star, red leather boots with white laces.
import * as THREE from 'three'
import { type Materials, type PaintedEyes, type PaintSpec, paintMaterial, plainMaterial } from '../../humano/paint'
import { sleeveEnd, upperArmDir } from '../../humano/body'
import { BOOT_TOP, CAPE_HEM, CRANIUM, EYES, MOUTH, type Opening, SHORTS_HEM, SLEEVE_UNTIL } from './luchador'

const f4 = (x: number) => x.toFixed(4)
const v3 = (p: readonly number[]) => `vec3(${p.map(f4).join(', ')})`

export const BLUE = 'vec3(0.10, 0.36, 0.90)'
export const GOLD = 'vec3(1.00, 0.74, 0.16)'
export const WHITE = 'vec3(0.97, 0.96, 0.93)'
export const SKIN = 'vec3(0.78, 0.54, 0.37)'

/** an opening's frame as GLSL constants: centre, up, across, radii (height, width) */
const openingGlsl = (name: string, o: Opening) => `
  const vec3 ${name}_C = ${v3(o.c)};
  const vec3 ${name}_UP = ${v3(o.up)};
  const vec3 ${name}_AC = ${v3(o.across)};
  const vec3 ${name}_N = ${v3(o.n)};
  const vec2 ${name}_R = vec2(${f4(o.r[1])}, ${f4(o.r[2])});`

const STAR = /* glsl */ `
float sdStar5(vec2 p, float r, float rf) {
  const vec2 k1 = vec2(0.809016994375, -0.587785252292);
  const vec2 k2 = vec2(-k1.x, k1.y);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}`

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
const MASK_DESIGN = /* glsl */ `
${STAR}
${openingGlsl('EYE', EYES[0]!)}
${openingGlsl('MOUTH', MOUTH)}
const vec3 CC = ${v3(CRANIUM.c)};
/** an opening's elliptical radius: 1 on its rim */
float ellR(vec3 p, vec3 c, vec3 n, vec3 up, vec3 ac, vec2 r) { vec3 d = p - c; return length(vec2(dot(d, up) / r.x, dot(d, ac) / r.y)) + 40.0 * max(abs(dot(d, n)) - 0.07, 0.0); }
/** one flame tongue in (arc along the side, height): a curved band tapering to a point */
float tongue(vec2 q, float s0, float y0, float slope, float curve, float len, float w, float ph) {
  float x = q.x - s0;
  float t = x / len;
  float yc = y0 + slope * x + curve * x * x + 0.008 * sin(x * 34.0 + ph) * t;
  float hw = w * pow(clamp(1.0 - t, 0.0, 1.0), 0.85);
  return max(max(abs(q.y - yc) - hw, -x), x - len);
}
/** the design: (gold, white) coverage */
vec2 design(vec3 p) {
  vec3 pm = vec3(p.x, p.y, abs(p.z));
  float R = 0.2;
  // arc from the front midline, measured along the curve; and from the back midline
  float s = atan(pm.z, p.x - CC.x) * R;
  float us = atan(p.z, p.x - CC.x) * R;
  float vb = atan(p.z, CC.x - p.x) * R;
  float front = step(0.0, p.x - CC.x + 0.05);
  // the eye openings: white trim, then a gold rim that the flames grow from
  float e = ellR(pm, EYE_C, EYE_N, EYE_UP, EYE_AC, EYE_R);
  float trimE = fill((e - 1.32) * 0.03);
  float rimE = fill((e - 1.62) * 0.03);
  // the flames: three tongues sweeping back from the eye's outer corner, curling up
  vec2 q = vec2(s, p.y);
  float fl = min(min(
      tongue(q, 0.07, 1.566, 0.38, 0.5, 0.33, 0.042, 0.0),
      tongue(q, 0.07, 1.527, 0.12, 0.42, 0.39, 0.04, 1.7)),
      tongue(q, 0.07, 1.49, -0.14, 0.4, 0.27, 0.03, 3.1));
  float flames = fill(fl) * front;
  // the mouth: white trim
  float m = ellR(p, MOUTH_C, MOUTH_N, MOUTH_UP, MOUTH_AC, MOUTH_R);
  float trimM = fill((m - 1.38) * 0.025);
  // the star on the forehead, edged white
  float st = sdStar5(vec2(us, p.y - 1.672), 0.05, 0.45);
  float starG = fill(st) * front;
  float starW = fill(st - 0.0065) * front;
  // the laces up the back: a slit, gold eyelets each side, white laces criss-crossing
  float back = step(p.x - CC.x, -0.06);
  float yl = clamp(p.y, 1.33, 1.63);
  float inLace = back * step(1.33, p.y) * step(p.y, 1.63);
  float tri = abs(fract((p.y - 1.33) / 0.034) - 0.5) * 4.0 - 1.0;
  float lace = min(abs(vb - 0.016 * tri), abs(vb + 0.016 * tri));
  float slit = inLace * fill(abs(vb) - 0.0035);
  float laces = inLace * fill(lace - 0.0036) * fill(abs(vb) - 0.019);
  float eyelet = back * fill(length(vec2(abs(vb) - 0.016, fract((yl - 1.33) / 0.034 + 0.5) * 0.034 - 0.017)) - 0.0048) * step(1.33, p.y) * step(p.y, 1.645);
  float gold = max(max(max(rimE, flames), starG), eyelet);
  float white = max(max(max(trimE, trimM), starW * (1.0 - starG)), laces);
  return vec2(gold, white) * (1.0 - slit * (1.0 - laces));
}
/** the lacing slit up the back */
float slitAt(vec3 p) {
  float vb = atan(p.z, CC.x - p.x) * 0.2;
  return step(p.x - CC.x, -0.06) * step(1.33, p.y) * step(p.y, 1.63) * fill(abs(vb) - 0.0035);
}`

export const MASK: PaintSpec = {
  paint: /* glsl */ `
  ${MASK_DESIGN}
  vec4 paint(vec3 p, vec3 n) {
    vec2 d = design(p);
    // papier-mâché under a satin coat: faint layers of paper, a little unevenness in the paint
    float paper = 0.95 + 0.06 * fbm(p * 22.0) + 0.025 * fbm(p * 90.0);
    vec3 col = ${BLUE} * paper;
    col = mix(col, ${GOLD} * (0.96 + 0.05 * fbm(p * 60.0)), d.x);
    col = mix(col, ${WHITE} * (0.97 + 0.03 * fbm(p * 60.0)), d.y);
    // the slit under the laces, dark
    col = mix(col, vec3(0.03, 0.08, 0.25), slitAt(p) * (1.0 - d.y));
    return vec4(col, mix(0.4, 0.34, d.x));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * fbm(p * 26.0) + 0.00018 * fbm(p * 110.0); }`,
  metalMask: /* glsl */ `float metalMask(vec3 p) { vec2 d = design(p); return d.x * (1.0 - d.y); }`,
  metalness: 0.45,
  clearcoat: 0.22,
  envIntensity: 0.55,
}

// ── his face, behind the openings: big eyes that glance and blink, a grin ────────────────────────────────────────
export const FACE: PaintSpec = {
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  ${openingGlsl('EYE', EYES[0]!)}
  ${openingGlsl('MOUTH', MOUTH)}
  vec4 paint(vec3 p, vec3 n) {
    vec3 skin = ${SKIN} * (0.96 + 0.05 * fbm(p * 50.0));
    // the eye: in the opening's frame, 1 on its rim (mirrored: across points outward on both sides)
    float sz = sign(p.z);
    vec3 pm = vec3(p.x, p.y, abs(p.z));
    vec3 d = pm - EYE_C;
    vec2 E = vec2(dot(d, EYE_AC) / EYE_R.y, dot(d, EYE_UP) / EYE_R.x);
    // shadowed toward the rim of the opening (it's recessed)
    vec3 col = skin * mix(1.0, 0.72, smoothstep(0.7, 1.05, length(E)));
    float white = fill((length(E / vec2(0.86, 0.8)) - 1.0) * 0.03);
    // the iris follows uLook (in world z, so both eyes look the same way), turned in a touch
    vec2 look = vec2(uLook.x * sz * 0.34 - 0.08, uLook.y * 0.3 - 0.04);
    vec2 w = vec2(E.x * EYE_R.y, E.y * EYE_R.x);
    vec2 lk = vec2(look.x * EYE_R.y, look.y * EYE_R.x);
    float di = length(w - lk);
    vec3 eye = vec3(0.99, 0.98, 0.96);
    eye = mix(eye, vec3(0.36, 0.2, 0.09), fill(di - 0.0205));
    eye = mix(eye, vec3(0.2, 0.1, 0.04), fill(di - 0.017) * 0.5);
    eye = mix(eye, vec3(0.03, 0.02, 0.02), fill(di - 0.0105));
    eye = mix(eye, vec3(1.0), fill(length(w - lk - vec2(0.006, 0.008)) - 0.0045));
    // the lid comes down from the top while blinking
    float lid = 0.8 - 1.75 * uBlink;
    float lidDown = step(lid, E.y) * step(0.02, uBlink);
    col = mix(col, eye, white * (1.0 - lidDown));
    // the lash line along the top of the eye, and along the lid while it's down
    float top = fill((abs(length(E / vec2(0.86, 0.8)) - 1.0) - 0.07) * 0.03) * step(0.1, E.y);
    float lash = fill((abs(E.y - lid) - 0.05) * 0.03) * white * step(0.02, uBlink);
    col = mix(col, vec3(0.16, 0.08, 0.05), max(top, lash));
    // the grin, in the mouth opening: a wide open smile, top teeth, a tongue
    vec3 dm = p - MOUTH_C;
    vec2 M = vec2(dot(dm, MOUTH_AC) / MOUTH_R.y, dot(dm, MOUTH_UP) / MOUTH_R.x);
    float x2 = M.x * M.x;
    float topE = 0.12 + 0.22 * x2;
    float botE = -0.66 + 0.72 * x2;
    float inside = fill((max(M.y - topE, botE - M.y)) * 0.028) * fill((abs(M.x) - 0.84) * 0.05);
    vec3 mouth = vec3(0.42, 0.08, 0.1);
    mouth = mix(mouth, vec3(0.97, 0.95, 0.9), fill((topE - 0.2 - M.y) * 0.03));
    mouth = mix(mouth, vec3(0.9, 0.42, 0.45), fill((length((M - vec2(0.0, -0.5)) / vec2(0.42, 0.22)) - 1.0) * 0.02));
    float mshade = mix(1.0, 0.75, smoothstep(0.75, 1.05, length(M)));
    col = mix(col, skin * mshade, step(abs(M.x), 1.6) * step(abs(M.y), 1.6));
    col = mix(col, mouth, inside);
    // a darker lip line round it
    float lip = fill((abs(max(M.y - topE, botE - M.y)) - 0.06) * 0.028) * fill((abs(M.x) - 0.9) * 0.05);
    col = mix(col, vec3(0.5, 0.22, 0.16), lip * (1.0 - inside));
    return vec4(col, 0.6);
  }`,
  envIntensity: 0.3,
}

// ── the crest: gold papier-mâché, deepening to orange at the tips ────────────────────────────────────────────────
export const CREST: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float r = length(p.xy - ${v3(CRANIUM.c)}.xy);
    float t = smoothstep(0.23, 0.32, r);
    vec3 col = mix(${GOLD}, vec3(1.0, 0.45, 0.1), t) * (0.94 + 0.08 * fbm(p * 40.0));
    return vec4(col, 0.38);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0006 * fbm(p * 30.0); }`,
  metalMask: /* glsl */ `float metalMask(vec3 p) { return 1.0 - smoothstep(0.23, 0.32, length(p.xy - ${v3(CRANIUM.c)}.xy)); }`,
  metalness: 0.4,
  clearcoat: 0.22,
  envIntensity: 0.55,
}

// ── the tee: white cotton, a lucha-mask print on the chest, a blue collar ────────────────────────────────────────
const COTTON = /* glsl */ `vec3 cotton(vec3 p) { return vec3(0.95 + 0.05 * fbm(p * 70.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0)); }`
export const TEE: PaintSpec = {
  paint: /* glsl */ `
  ${COTTON}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${WHITE} * cotton(p);
    float front = step(0.05, p.x);
    // the print: a little blue lucha mask with white eyes and a gold edge, flat ink
    vec2 q = vec2(atan(p.z, p.x) * 0.15, p.y - 1.02);
    float head = length(q / vec2(0.055, 0.066)) - 1.0;
    float edge = front * fill((head - 0.14) * 0.05);
    float face = front * fill(head * 0.05);
    vec2 e = vec2(abs(q.x) - 0.022, q.y - 0.008);
    float ca = cos(0.3); float sa = sin(0.3);
    e = vec2(ca * e.x - sa * e.y, sa * e.x + ca * e.y);
    float eyes = face * fill((length(e / vec2(0.017, 0.01)) - 1.0) * 0.012);
    float mouth = face * fill((length((q - vec2(0.0, -0.034)) / vec2(0.016, 0.008)) - 1.0) * 0.01);
    col = mix(col, ${GOLD}, edge);
    col = mix(col, ${BLUE}, face);
    col = mix(col, ${WHITE}, max(eyes, mouth));
    // the ribbed collar: blue
    col = mix(col, ${BLUE} * cotton(p), step(1.222, p.y) * step(length(vec2(p.x - 0.014, p.z / 0.95)), 0.082));
    return vec4(col, 0.9);
  }`,
}

const endOf = (s: number) => sleeveEnd(s, SLEEVE_UNTIL)
export const SLEEVE: PaintSpec = {
  paint: /* glsl */ `
  ${COTTON}
  vec4 paint(vec3 p, vec3 n) {
    float right = step(0.0, p.z);
    vec3 ax = normalize(mix(${v3(upperArmDir(-1))}, ${v3(upperArmDir(1))}, right));
    vec3 at = mix(${v3(endOf(-1).at)}, ${v3(endOf(1).at)}, right);
    float along = dot(p - at, ax);
    vec3 col = ${WHITE} * cotton(p);
    // a blue rib at the hem with a gold line above it
    col = mix(col, ${GOLD} * cotton(p), fill(abs(along + 0.03) - 0.004));
    col = mix(col, ${BLUE} * cotton(p), step(-0.023, along));
    return vec4(col, 0.9);
  }`,
}

// ── blue shorts, a gold stripe down each side ────────────────────────────────────────────────────────────────────
export const SHORTS: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.12, 0.3, 0.8) * (0.9 + 0.12 * fbm(p * 45.0));
    // a soft sheen of sports cloth
    col *= 0.96 + 0.04 * sin((p.y * 0.8 + p.x) * 800.0);
    float stripe = fill(abs(p.x + 0.004) - 0.013) * step(0.13, abs(p.z));
    col = mix(col, ${GOLD}, stripe);
    // a white piping at the hems
    col = mix(col, ${WHITE}, fill(abs(p.y - ${f4(SHORTS_HEM + 0.013)}) - 0.004) * step(0.02, abs(p.z)));
    return vec4(col, mix(0.62, 0.5, stripe));
  }`,
}

// ── the cape: red satin, a big gold star on the back, a gold hem ─────────────────────────────────────────────────
export const CAPE: PaintSpec = {
  paint: /* glsl */ `
  ${STAR}
  vec4 paint(vec3 p, vec3 n) {
    vec3 red = vec3(0.86, 0.1, 0.12);
    // satin: soft long folds of sheen down its length
    float sheen = 0.93 + 0.07 * sin(p.z * 60.0 + 2.0 * fbm(p * 8.0));
    vec3 col = red * sheen;
    float outside = step(n.x, 0.15);
    float st = sdStar5(vec2(p.z, p.y - 1.03), 0.1, 0.45);
    float hem = ${f4(CAPE_HEM)} + 0.035 * pow(p.z / 0.16, 2.0);
    float trim = fill(p.y - hem - 0.016);
    col = mix(col, ${GOLD}, max(fill(st) * outside, trim));
    // the lining: a shade darker
    col *= mix(0.8, 1.0, outside);
    return vec4(col, 0.34);
  }`,
  clearcoat: 0.25,
  envIntensity: 0.6,
}

// ── red leather boots: white laces up the front, a white padded top and a white sole ─────────────────────────────
export const BOOT: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.84, 0.12, 0.13) * (0.93 + 0.08 * fbm(p * 40.0));
    float v = p.z - sign(p.z) * 0.1;
    // the lace panel: from the instep up the front of the shaft
    float panel = step(0.07, p.y) * step(p.y, ${f4(BOOT_TOP - 0.03)}) * step(0.0, p.x) * step(0.35, n.x);
    float tri = abs(fract(p.y / 0.03) - 0.5) * 4.0 - 1.0;
    float lace = min(abs(v - 0.018 * tri), abs(v + 0.018 * tri));
    col = mix(col, col * 0.7, panel * fill(abs(v) - 0.026));
    col = mix(col, ${WHITE}, panel * fill(lace - 0.0032) * fill(abs(v) - 0.02));
    // the padded top and the sole
    float white = max(step(${f4(BOOT_TOP - 0.024)}, p.y), step(p.y, 0.027));
    col = mix(col, ${WHITE} * (0.95 + 0.05 * fbm(p * 60.0)), white);
    return vec4(col, mix(0.4, 0.7, white));
  }`,
  clearcoat: 0.25,
  envIntensity: 0.5,
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const mats: Materials = {
    skin: plainMaterial('#c68a5e', 0.6),
    mask: P(MASK),
    face: P({ ...FACE, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }),
    crest: P(CREST),
    tee: P(TEE),
    sleeve: P(SLEEVE),
    shorts: P(SHORTS),
    cape: P(CAPE),
    tie: plainMaterial('#d0161c', 0.42),
    boot: P(BOOT),
    band: plainMaterial('#ffbd29', 0.5),
  }
  return { mats, eyes }
}
