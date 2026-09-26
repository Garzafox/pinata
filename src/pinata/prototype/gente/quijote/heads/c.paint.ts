// PROTOTYPE — throwaway look test (see ./c.ts): head option C · Doré's materials, all matte. The face in warm peach
// (rosy cheekbones, nose and ears, a cool shade along the jaw, soft shadows in the deep sockets and the dips, faint
// lines across the high forehead), big eyes that glance and blink under the lids, carved grey hair and beard with a
// combed grain, the hat in dusty brown-grey felt with a faded red band, and an off-white plume.
import * as THREE from 'three'
import { type PaintSpec, paintMaterial } from '../../../humano/paint'
import { EYES, EYE_Y, EYE_Z, HAT, LIDS, NOSE_TIP } from './c'
import type { HeadPaint } from './types'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const SKIN = '#d9956a'
const ROSE = '#d07f5c'
const COOL = '#b49690'
const SHADE = '#b97a58'
const GREY = '#c4bfb7'
const FELT = '#6e6056'
const DUST = '#9a8d7c'
const BAND = '#9a4136'
const PLUME = '#ece5d7'

/** how far out to the side the eyes face (their sockets' normal, z) */
const EN_Z = Math.abs(EYES[0]!.n[2] / Math.hypot(...EYES[0]!.n))

const MASK: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(SKIN)} * (0.97 + 0.05 * fbm(p * 7.0));
    float front = smoothstep(0.05, 0.12, p.x);
    // rosy warmth on the cheekbones, the nose, the ears
    float ck = 1.0 - smoothstep(0.2, 1.0, length(vec2(p.y - 1.492, abs(p.z) - 0.1) / vec2(0.055, 0.06)));
    float nz = 1.0 - smoothstep(0.2, 1.0, length(vec3(p.x - ${f(NOSE_TIP[0])}, p.y - ${f(NOSE_TIP[1] + 0.01)}, p.z) / vec3(0.04, 0.05, 0.03)));
    float ear = smoothstep(0.12, 0.14, abs(p.z)) * step(p.x, 0.04) * (1.0 - smoothstep(0.03, 0.07, abs(p.y - 1.5)));
    col = mix(col, ${vec3(ROSE)}, 0.32 * front * ck + 0.35 * nz + 0.45 * ear);
    // the cool shade along the jaw, and in the deep sockets round the eyes
    float jaw = 1.0 - smoothstep(1.39, 1.46, p.y);
    col = mix(col, ${vec3(COOL)}, 0.55 * jaw);
    vec2 eo = vec2(p.y - ${f(EYE_Y)}, abs(p.z) - ${f(EYE_Z)});
    float sock = 1.0 - smoothstep(0.5, 1.1, length(eo / vec2(0.044, 0.06)));
    col = mix(col, ${vec3(COOL)} * 0.92, front * 0.5 * sock);
    // the dips under the cheekbones and the temples, a soft shade
    float dip = 1.0 - smoothstep(0.25, 1.0, length(vec3(p.x - 0.138, p.y - 1.435, abs(p.z) - 0.09) / vec3(0.05, 0.05, 0.04)));
    float tmp = 1.0 - smoothstep(0.3, 1.0, length(vec2(p.y - 1.585, abs(p.z) - 0.118) / vec2(0.04, 0.03)));
    col = mix(col, ${vec3(SHADE)}, 0.16 * dip + 0.1 * tmp * front);
    // a fold from each nose wing down toward the moustache
    vec2 fo = vec2(abs(p.z) - 0.036 - 0.4 * (1.448 - p.y), p.y - 1.425);
    float fold = front * step(abs(fo.y), 0.022) * fill(abs(fo.x) - 0.0025);
    col = mix(col, ${vec3(SHADE)}, 0.35 * fold);
    // faint lines across the high forehead
    float fh = step(0.12, p.x) * (1.0 - smoothstep(0.045, 0.075, abs(p.z)));
    float lines = fill(abs(p.y - 1.628 - 0.12 * p.z * p.z) - 0.0012) + fill(abs(p.y - 1.643 - 0.12 * p.z * p.z) - 0.0012);
    col = mix(col, ${vec3(SHADE)}, 0.35 * fh * lines);
    // the scalp under the hair, grey
    float scalp = max(smoothstep(-0.005, -0.03, p.x) * step(1.38, p.y) * step(abs(p.z), 0.13), smoothstep(1.6, 1.62, p.y) * smoothstep(0.09, 0.06, p.x));
    col = mix(col, ${vec3(GREY)} * 0.88, scalp);
    return vec4(col, 0.78);
  }`,
  envIntensity: 0.15,
}

/** big eyes: plenty of white, a blue-grey iris with a level, calm gaze that glances (uLook) and blinks (uBlink) */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, -0.04 + 0.18 * uLook.y, ${f(EN_Z * 0.5)} * sd + 0.38 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.96, 0.95, 0.91);
    col = mix(col, vec3(0.38, 0.47, 0.55), fill(di - 0.44));
    col = mix(col, vec3(0.22, 0.28, 0.36), fill(di - 0.44) * smoothstep(0.24, 0.44, di));
    col = mix(col, vec3(0.03), fill(di - 0.19));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.3, 0.25))) - 0.08));
    float across = n.z * sd - ${f(EN_Z)};
    float up = ${f(LIDS.upper - 0.03)} - 0.5 * across * across - 1.6 * uBlink;
    float lo = ${f(LIDS.lower + 0.03)} + 0.5 * across * across;
    float lid = max(fill(up - n.y), fill(n.y - lo));
    col = mix(col, ${vec3(SKIN)} * 0.86, lid);
    float open = step(lo, up + 0.04);
    col = mix(col, vec3(0.25, 0.15, 0.12), open * fill(abs(n.y - up) - 0.05) * step(0.1, n.x));
    col = mix(col, vec3(0.45, 0.28, 0.22), open * 0.6 * fill(abs(n.y - lo) - 0.025) * step(0.1, n.x));
    return vec4(col, mix(0.35, 0.78, lid));
  }`,
})

/** carved grey hair and beard: a combed grain running down, darker deep between the locks, matte */
const GREY_SPEC: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) {
    float g = vnoise(vec3(p.x * 110.0, p.y * 18.0, p.z * 110.0));
    vec3 col = ${vec3(GREY)} * (0.88 + 0.1 * g) * (0.94 + 0.08 * fbm(p * 14.0));
    return vec4(col, 0.8);
  }`,
  bump: `float bump(vec3 p) { return 0.0005 * vnoise(vec3(p.x * 110.0, p.y * 18.0, p.z * 110.0)); }`,
  envIntensity: 0.15,
}

// the hat's own frame: q = HINV · (p − o)
const hinv = (() => {
  const m = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...HAT.tilt))).transpose()
  return `mat3(${m.elements.map(f).join(', ')})`
})()

/** dusty felt: brown-grey, fuzzy, paler dust on what faces up, darker under the brim; the faded red band */
const HAT_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = ${hinv} * (p - ${v3(HAT.o)});
    vec3 qn = ${hinv} * n;
    float rn = length(vec2(q.x / ${f(HAT.sx)}, q.z / ${f(HAT.sz)}));
    vec3 col = ${vec3(FELT)} * (0.9 + 0.12 * fbm(p * 40.0)) * (0.95 + 0.08 * fbm(p * 7.0 + 2.0));
    float dust = smoothstep(0.2, 0.9, qn.y) * smoothstep(0.35, 0.8, fbm(p * 6.0));
    col = mix(col, ${vec3(DUST)}, 0.28 * dust);
    col *= 1.0 - 0.14 * smoothstep(0.0, -0.6, qn.y);
    // the band: a faded red ribbon round the crown's foot, a little weave
    float band = step(0.006, q.y) * step(q.y, 0.043) * step(rn, ${f(HAT.rc + 0.012)});
    float weave = 0.93 + 0.07 * step(0.5, fract(atan(q.z, q.x) * 90.0));
    vec3 red = ${vec3(BAND)} * weave * (0.88 + 0.16 * fbm(p * 30.0));
    col = mix(col, red, band);
    return vec4(col, 0.95);
  }`,
  envIntensity: 0.1,
}

/** the ostrich plume: off-white, fine barbs across it, a little cream toward the quill */
const PLUME_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float b = fbm(p * 260.0);
    vec3 col = ${vec3(PLUME)} * (0.9 + 0.12 * b) * (0.95 + 0.06 * fbm(p * 20.0));
    return vec4(col, 0.95);
  }`,
  bump: `float bump(vec3 p) { return 0.0006 * fbm(p * 260.0); }`,
  envIntensity: 0.15,
}

export const paint: HeadPaint = (env, eyes) => {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const mask = P(MASK)
  const grey = P(GREY_SPEC)
  return {
    cMask: mask,
    cLid: mask,
    cEye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
    cHair: grey,
    cGrey: grey,
    cHat: P(HAT_SPEC),
    cFeather: P(PLUME_SPEC),
  }
}
