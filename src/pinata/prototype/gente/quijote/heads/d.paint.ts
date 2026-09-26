// PROTOTYPE — throwaway look test (see ./d.ts): head option D's materials. Branch-free GLSL of the rest position, as
// ../paint.ts: the weathered face (warm peach, sun-worn ruddiness on the cheeks and nose, a cool jaw, soft shade under
// the brow and the eyes), heavy-lidded eyes with a calm level gaze that glance and blink, grey hair with a combed grain,
// and the morion: matte silver-grey steel like his punched-tin breastplate, punched rows round the skull, the comb and
// the guards, rivets, patchy wear, rust-brown and dark stains in the creases and the dents.
import * as THREE from 'three'
import { type PaintSpec, paintMaterial } from '../../../humano/paint'
import { DENTS, DY, EYES, EYE_Y, EYE_Z, HELM, LIDS, helmMatrix } from './d'
import type { HeadPaint } from './types'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const SKIN = '#d9956a'
const RUDDY = '#c46a4c'
const COOL = '#a88f8c'
const SHADE = '#a86e52'
const GREY = '#bfbab2'

/** how far out to the side the eyes face */
const EN_Z = Math.abs(EYES[0]!.n[2] / Math.hypot(...EYES[0]!.n))

const FACE: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    p.y -= ${f(DY)};
    // sun-worn skin: warm peach, faintly mottled
    vec3 col = ${vec3(SKIN)} * (0.95 + 0.07 * fbm(p * 9.0)) * (0.97 + 0.04 * vnoise(p * 70.0));
    float front = smoothstep(0.05, 0.12, p.x);
    // weathered ruddiness: broad on the cheeks and over the nose, blotchy
    float ck = 1.0 - smoothstep(0.1, 1.0, length(vec2(p.y - 1.515, abs(p.z) - 0.098) / vec2(0.05, 0.05)));
    float nz = 1.0 - smoothstep(0.2, 1.0, length(vec3(p.x - 0.24, p.y - 1.49, p.z) / vec3(0.04, 0.05, 0.03)));
    float blot = 0.75 + 0.5 * fbm(p * 24.0 + 7.0);
    col = mix(col, ${vec3(RUDDY)}, clamp((0.5 * front * ck + 0.42 * nz) * blot, 0.0, 0.7));
    // the lip, a dull rose
    float lip = 1.0 - smoothstep(0.5, 1.0, length(vec3(p.x - 0.19, p.y - 1.426, p.z) / vec3(0.03, 0.012, 0.026)));
    col = mix(col, vec3(0.62, 0.36, 0.3), 0.6 * lip);
    // a cool shade along the jaw, under the beard
    col = mix(col, ${vec3(COOL)}, 0.55 * (1.0 - smoothstep(1.42, 1.5, p.y)));
    // weary shade round the eyes: under the brow, and a violet-brown under the bags
    vec2 eo = vec2(p.y - ${f(EYE_Y)}, abs(p.z) - ${f(EYE_Z)});
    float sock = 1.0 - smoothstep(0.5, 1.1, length(eo / vec2(0.04, 0.056)));
    col = mix(col, ${vec3(SHADE)} * 0.92, front * 0.45 * sock);
    float bag = 1.0 - smoothstep(0.3, 1.0, length(vec2(p.y - ${f(EYE_Y - 0.047)}, abs(p.z) - ${f(EYE_Z + 0.004)}) / vec2(0.01, 0.03)));
    col = mix(col, vec3(0.6, 0.42, 0.4), 0.35 * front * bag);
    // the gentle dips under the cheekbones
    float dip = 1.0 - smoothstep(0.25, 1.0, length(vec3(p.x - 0.14, p.y - 1.47, abs(p.z) - 0.094) / vec3(0.05, 0.05, 0.04)));
    col = mix(col, ${vec3(SHADE)}, 0.14 * dip);
    // the folds from the nose's wings to the moustache
    vec2 fo = vec2(abs(p.z) - 0.036 - 0.4 * (1.476 - p.y), p.y - 1.455);
    col = mix(col, ${vec3(SHADE)}, 0.4 * front * step(abs(fo.y), 0.022) * fill(abs(fo.x) - 0.0025));
    // the scalp, grey under the hair
    // (and at the temples, where the hair runs forward under the helmet)
    float scalp = max(smoothstep(0.0, -0.03, p.x) * step(1.4, p.y) * step(abs(p.z), 0.13), smoothstep(0.1, 0.13, abs(p.z)) * smoothstep(1.53, 1.57, p.y) * smoothstep(0.1, 0.06, p.x));
    col = mix(col, ${vec3(GREY)} * 0.85, scalp);
    return vec4(col, 0.8);
  }`,
  envIntensity: 0.15,
}

/** the eyeballs: a warm hazel iris gazing level (uLook glances it); the lids' edges painted just under the carved ones */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, -0.02 + 0.18 * uLook.y, ${f(EN_Z * 0.5)} * sd + 0.36 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.93, 0.91, 0.86);
    col = mix(col, vec3(0.46, 0.4, 0.28), fill(di - 0.44));
    col = mix(col, vec3(0.26, 0.22, 0.16), fill(di - 0.44) * smoothstep(0.24, 0.44, di));
    col = mix(col, vec3(0.03), fill(di - 0.19));
    col = mix(col, vec3(1.0), 0.8 * fill(length(n - normalize(look + vec3(0.0, 0.26, 0.22))) - 0.075));
    float across = n.z * sd - ${f(EN_Z)};
    float up = ${f(LIDS.upper - 0.03)} - 0.12 * across - 0.5 * across * across - 1.6 * uBlink;
    float lo = ${f(LIDS.lower + 0.03)} + 0.5 * across * across;
    float lid = max(fill(up - n.y), fill(n.y - lo));
    col = mix(col, ${vec3(SKIN)} * 0.85, lid);
    float open = step(lo, up + 0.04);
    col = mix(col, vec3(0.22, 0.13, 0.1), open * fill(abs(n.y - up) - 0.055) * step(0.1, n.x));
    col = mix(col, vec3(0.45, 0.28, 0.22), open * 0.5 * fill(abs(n.y - lo) - 0.025) * step(0.1, n.x));
    return vec4(col, mix(0.35, 0.8, lid));
  }`,
  clearcoat: 0.2,
})

/** grey hair: a combed grain running down, darker between the locks and in streaks */
const GREY_SPEC: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) {
    float g = vnoise(vec3(p.x * 110.0, p.y * 18.0, p.z * 110.0));
    vec3 col = ${vec3(GREY)} * (0.86 + 0.12 * g) * (0.93 + 0.08 * fbm(p * 14.0));
    return vec4(col, 0.8);
  }`,
  bump: `float bump(vec3 p) { return 0.0005 * vnoise(vec3(p.x * 110.0, p.y * 18.0, p.z * 110.0)); }`,
  envIntensity: 0.18,
}

// the helmet's frame: q = HINV · (p − o), p in the modelled coordinates
const hinv = (() => {
  const m = new THREE.Matrix3().setFromMatrix4(helmMatrix()).transpose()
  return `mat3(${m.elements.map(f).join(', ')})`
})()
const dentGLSL = DENTS.map((d) => `dn += ${f(Math.min(1, d.depth / 0.016))} * exp(-dot(q - ${v3(d.dir)}, q - ${v3(d.dir)}) / ${f(d.r * d.r)});`).join('\n    ')

/**
 * The morion: matte silver-grey steel in the family of his tin breastplate, punched in rows (round the skull above the
 * bead, both sides of the comb, round the guards), rivets on the bead and the guards' hinges; weathered in patches,
 * dark and rust-brown in the creases (the bead, the comb's foot, the brim's rolled edge) and in the dents, stains
 * running down.
 */
const HELMET: PaintSpec = {
  paint: /* glsl */ `
  vec3 helmQ(vec3 p) { p.y -= ${f(DY)}; return ${hinv} * (p - ${v3(HELM.o)}); }
  float dentAmt(vec3 q) { float dn = 0.0;
    ${dentGLSL}
    return clamp(dn, 0.0, 1.0); }
  float dotAt(vec2 d, float r) { return smoothstep(r, r * 0.45, length(d)); }
  float row(float u, float v, float period, float r) { float du = (fract(u / period) - 0.5) * period; return dotAt(vec2(du, v), r); }
  float punched(vec3 q) {
    float rho = length(q.xz);
    float a = atan(q.z, q.x) * 0.18;
    float skull = step(0.0, q.y) * step(rho, 0.2);
    // a row round the skull above the bead, one either side of the comb
    float h = skull * row(a, q.y - 0.03, 0.0135, 0.0034);
    float up = step(0.07, q.y);
    h += up * row(q.x, abs(q.z) - 0.017, 0.0125, 0.0032);
    // round the guards, in from their edges (below the rim)
    float g = step(q.y, -0.012) * step(0.19, rho);
    vec2 e = vec2((q.x - 0.004 - 0.1 * max(0.0, -q.y - 0.1)) / (0.062 - 0.1 * max(0.0, -q.y - 0.08)), (q.y + 0.07) / 0.118);
    float el = length(e);
    float ang = atan(e.y, e.x);
    h += g * row(ang * 0.07, (el - 0.8) * 0.07, 0.012, 0.0032);
    return clamp(h, 0.0, 1.0);
  }
  float rivets(vec3 q) {
    float rho = length(q.xz);
    float a = atan(q.z, q.x) * 0.18;
    float r = step(-0.004, q.y) * step(q.y, 0.02) * step(rho, 0.205) * row(a, q.y - 0.007, 0.055, 0.0055);
    // the guards' hinges: two rivets high on each
    vec2 hg = vec2(q.x, q.y + 0.016);
    r += step(0.18, abs(q.z)) * (dotAt(vec2(hg.x - 0.024, hg.y), 0.006) + dotAt(vec2(hg.x + 0.02, hg.y), 0.006));
    return clamp(r, 0.0, 1.0);
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = helmQ(p);
    float rho = length(q.xz);
    vec3 col = vec3(0.7, 0.71, 0.72) * (0.9 + 0.12 * fbm(p * 28.0));
    // patchy wear: dull grey-brown patches
    float wear = smoothstep(0.42, 0.72, fbm(p * 8.0 + 3.0));
    col = mix(col, vec3(0.5, 0.48, 0.44), 0.45 * wear);
    // creases: the bead round the skull's foot, the comb's foot, the brim's rolled edge
    float bead = 1.0 - smoothstep(0.004, 0.016, abs(q.y - 0.004));
    float e = (length(vec3(q.x, q.y - ${f(HELM.cy)}, q.z) / ${v3(HELM.R)}) - 1.0) * 0.17;
    float combFoot = step(0.05, q.y) * (1.0 - smoothstep(0.004, 0.009, e)) * (1.0 - smoothstep(0.005, 0.012, abs(q.z)));
    // (the creases rusted in patches, not all round)
    float crease = max(bead, 0.4 * combFoot) * smoothstep(0.35, 0.6, fbm(p * 18.0 + 2.0));
    float dn = dentAmt(q);
    // stains running down from them
    float streak = smoothstep(0.55, 0.8, vnoise(vec3(q.x * 60.0, q.y * 7.0, q.z * 60.0))) * smoothstep(0.1, 0.0, q.y) * step(-0.25, q.y);
    float rust = clamp(crease * (0.4 + 0.8 * fbm(p * 40.0)) + 0.7 * dn * fbm(p * 30.0 + 5.0) + 0.35 * streak + 0.5 * smoothstep(0.6, 0.85, fbm(p * 14.0 + 11.0)), 0.0, 1.0);
    col = mix(col, vec3(0.5, 0.3, 0.17), 0.75 * rust);
    col = mix(col, vec3(0.3, 0.27, 0.25), 0.45 * dn + 0.25 * crease);
    float d = punched(q);
    float rv = rivets(q);
    col *= 1.0 - 0.3 * d;
    col = mix(col, vec3(0.42, 0.4, 0.38), 0.6 * rv);
    return vec4(col, 0.7 + 0.2 * rust + 0.08 * wear);
  }`,
  bump: /* glsl */ `
  float bump(vec3 p) {
    vec3 q = helmQ(p);
    return -0.0013 * punched(q) + 0.0016 * rivets(q) + 0.0004 * fbm(p * 70.0);
  }`,
  metalness: 0.62,
  envIntensity: 0.42,
}

/** the plume: faded red, fine barbs across it, paler toward the frayed edges */
const PLUME: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) {
    float barb = 0.5 + 0.5 * sin((p.x * 0.8 - p.y) * 520.0 + fbm(p * 60.0) * 4.0);
    vec3 col = vec3(0.64, 0.3, 0.24) * (0.82 + 0.18 * barb) * (0.92 + 0.12 * fbm(p * 30.0));
    return vec4(col, 0.9);
  }`,
  envIntensity: 0.2,
}

export const paint: HeadPaint = (env, eyes) => {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const face = P(FACE)
  const grey = P(GREY_SPEC)
  return {
    dMask: face,
    dLid: face,
    dEye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
    dHair: grey,
    dGrey: grey,
    dHelmet: P(HELMET),
    dPlume: P(PLUME),
  }
}
