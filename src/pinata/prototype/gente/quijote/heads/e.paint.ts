// PROTOTYPE — throwaway look test (see ./e.ts): head option E's materials, a painted papier-mâché dance mask. A few
// matte colours laid on by brush over paper: a warm peach face, round rosy cheeks with a crisp red dot on each (the
// accent, echoing the plume), a rosy nose tip and ears; the grey (hair, brows, moustache, beard) painted with darker
// brush strokes along the locks; big painted almond eyes that glance and blink (the stage's uniforms). Papier-mâché:
// roughness ~0.7, no clearcoat, the paper strips' soft unevenness and a faint fibre in the bump. The basin: painted
// brass, satin, a ring of punched dots and a dark line round the brim; the plume a matte red.
import * as THREE from 'three'
import { type PaintSpec, paintMaterial, plainMaterial } from '../../../humano/paint'
import { E_BASIN, E_BIG, E_CHEEK, E_EYES, E_EYE, E_LIDS, E_NOSE } from './e'
import type { HeadPaint } from './types'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const PEACH = '#eaa57a'
const ROSE = '#dc6a55'
const DOT = '#c42c2a'
const SHADE = '#c0805e'
const GREY = '#c4bfb6'
const RED = '#c8322c'
const BRASS = '#c9a255'

/** the mask and all on it are scaled up after they're built (see E_BIG): paint them in the modelled frame */
function unscaled(spec: PaintSpec): PaintSpec {
  const back = `(${v3(E_BIG.c)} + (p - ${v3(E_BIG.c)}) / ${v3(E_BIG.s)})`
  const nBack = `normalize(n * ${v3(E_BIG.s)})`
  return {
    ...spec,
    paint: `${spec.paint.replace('vec4 paint(vec3 p, vec3 n)', 'vec4 paint0(vec3 p, vec3 n)')}\nvec4 paint(vec3 p, vec3 n) { return paint0(${back}, ${nBack}); }`,
    bump: spec.bump ? `${spec.bump.replace('float bump(vec3 p)', 'float bump0(vec3 p)')}\nfloat bump(vec3 p) { return bump0(${back}); }` : undefined,
  }
}

/** how far out to the side the eyes face (their sockets' normal, z): the almond lids centre on it */
const EN_Z = Math.abs(E_EYES[0]!.n[2] / Math.hypot(...E_EYES[0]!.n))

/** papier-mâché under the paint: the strips' soft unevenness and the paper's fibre */
const PAPER = /* glsl */ `
float fibre(vec3 p) { return vnoise(vec3(p.x * 420.0, p.y * 70.0, p.z * 420.0)) * 0.6 + vnoise(p * 900.0) * 0.4; }
float strips(vec3 p) { return fbm(p * 26.0); }
`
const PAPER_BUMP = /* glsl */ `float bump(vec3 p) { return 0.0012 * strips(p) + 0.00035 * fibre(p); }`

/** the mask: warm peach, round rosy cheeks with a crisp red dot, the nose tip and ears rosy, soft shade in the sockets */
const MASK: PaintSpec = {
  paint: /* glsl */ `
  ${PAPER}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(PEACH)} * (0.95 + 0.07 * fbm(p * 10.0)) * (0.97 + 0.05 * fibre(p));
    float front = smoothstep(0.06, 0.13, p.x);
    // round rosy cheeks, soft-edged like a brush dab, and a crisp red dot in the middle of each
    vec3 cq = vec3(p.x - ${f(E_CHEEK[0])}, p.y - ${f(E_CHEEK[1])}, abs(p.z) - ${f(Math.abs(E_CHEEK[2]))});
    float ck = length(cq / vec3(0.06, 0.05, 0.052));
    col = mix(col, ${vec3(ROSE)}, front * 0.72 * (1.0 - smoothstep(0.3, 1.0, ck)));
    col = mix(col, ${vec3(DOT)}, front * fill(length(cq) - 0.015));
    // the nose tip and the ears rosy
    float nz = 1.0 - smoothstep(0.25, 1.0, length((p - ${v3(E_NOSE.tip)}) / vec3(0.05, 0.04, 0.04)));
    col = mix(col, ${vec3(ROSE)}, 0.45 * nz);
    float ear = smoothstep(0.16, 0.18, abs(p.z)) * step(p.x, 0.05) * (1.0 - smoothstep(0.035, 0.075, abs(p.y - 1.56)));
    col = mix(col, ${vec3(ROSE)}, 0.4 * ear);
    // a soft shade in the sockets under the brow
    vec2 eo = vec2(p.y - ${f(E_EYE.y)}, abs(p.z) - ${f(E_EYE.z)});
    float sock = 1.0 - smoothstep(0.55, 1.15, length(eo / vec2(0.05, 0.068)));
    col = mix(col, ${vec3(SHADE)}, front * 0.35 * sock);
    // the dips under the cheekbones a touch darker
    float dip = 1.0 - smoothstep(0.2, 1.0, length(vec3(p.x - 0.17, p.y - 1.482, abs(p.z) - 0.1) / vec3(0.05, 0.05, 0.04)));
    col = mix(col, ${vec3(SHADE)}, 0.18 * dip);
    // the bald crown under the basin a little paler, the scalp behind the hairline grey
    float scalp = smoothstep(0.0, -0.03, p.x) * step(1.42, p.y) * step(abs(p.z), 0.15);
    col = mix(col, ${vec3(GREY)} * 0.88, scalp);
    return vec4(col, 0.72);
  }`,
  bump: PAPER_BUMP,
  envIntensity: 0.12,
}

/** the eyeballs: big almond eyes, plenty of white, a warm dark iris gazing a little up and glancing (uLook); lid lines
 * clear and calm; a blink closes the upper one */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, 0.02 + 0.2 * uLook.y, ${f(EN_Z * 0.5)} * sd + 0.38 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.97, 0.95, 0.9);
    col = mix(col, vec3(0.42, 0.3, 0.18), fill(di - 0.5));
    col = mix(col, vec3(0.26, 0.17, 0.1), fill(di - 0.5) * smoothstep(0.28, 0.5, di));
    col = mix(col, vec3(0.04, 0.03, 0.03), fill(di - 0.22));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.3, 0.25))) - 0.1));
    // almond lids: the opening narrows toward both corners
    float across = n.z * sd - ${f(EN_Z)};
    float up = ${f(E_LIDS.upper - 0.03)} - 0.55 * across * across - 1.6 * uBlink;
    float lo = ${f(E_LIDS.lower + 0.03)} + 0.5 * across * across;
    float upper = fill(up - n.y);
    float lower = fill(n.y - lo);
    col = mix(col, ${vec3(PEACH)} * 0.9, max(upper, lower));
    float open = step(lo, up + 0.04);
    col = mix(col, vec3(0.22, 0.13, 0.1), open * fill(abs(n.y - up) - 0.055) * step(0.1, n.x));
    col = mix(col, vec3(0.45, 0.28, 0.22), open * 0.55 * fill(abs(n.y - lo) - 0.025) * step(0.1, n.x));
    return vec4(col, mix(0.4, 0.72, max(upper, lower)));
  }`,
  envIntensity: 0.3,
})

/** the grey: painted over the carved locks, fine darker brush strokes running down them, the paper's fibre */
const greyPaint = (grooves: string) => /* glsl */ `
  ${PAPER}
  /** 1 on a carved lock's crest, 0 deep in the groove between two */
  float groove(vec3 p) { return ${grooves}; }
  vec4 paint(vec3 p, vec3 n) {
    float stroke = vnoise(vec3(p.x * 150.0, p.y * 22.0, p.z * 150.0));
    vec3 col = ${vec3(GREY)} * (0.95 + 0.05 * fbm(p * 12.0)) * (0.97 + 0.04 * fibre(p));
    col *= 0.93 + 0.1 * stroke;
    // a darker wash sunk in the grooves between the carved locks
    col = mix(col, vec3(0.52, 0.5, 0.47), 0.45 * (1.0 - groove(p)));
    return vec4(col, 0.74);
  }`
/** the hair on the head: the carved locks run round it (see the grooves in ./e.ts) */
const HAIR_SPEC: PaintSpec = {
  paint: greyPaint('1.0 - smoothstep(0.35, 1.0, 0.5 + 0.5 * cos(atan(p.z, -p.x) * 11.0 + 1.8 * sin(p.y * 28.0)))'),
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * vnoise(vec3(p.x * 150.0, p.y * 22.0, p.z * 150.0)) + 0.0003 * fibre(p); }`,
  envIntensity: 0.14,
}
/** the brows, moustache and beard: strokes only */
const GREY_SPEC: PaintSpec = {
  paint: greyPaint('1.0'),
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * vnoise(vec3(p.x * 150.0, p.y * 22.0, p.z * 150.0)) + 0.0003 * fibre(p); }`,
  envIntensity: 0.14,
}

/** the plume: matte red, fine barbs across it, paler toward the curling tip */
const PLUME: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float barb = 0.5 + 0.5 * sin((p.x * 0.8 - p.y) * 700.0 + fbm(p * 60.0) * 4.0);
    vec3 col = ${vec3(RED)} * (0.9 + 0.1 * barb) * (0.95 + 0.08 * fbm(p * 30.0));
    return vec4(col, 0.82);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0004 * sin((p.x * 0.8 - p.y) * 700.0 + fbm(p * 60.0) * 4.0); }`,
  envIntensity: 0.2,
}

// the basin's own frame (to paint its rings): q = BINV · (p − brim centre)
const basinM = new THREE.Matrix4()
  .makeTranslation(...E_BASIN.c)
  .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...E_BASIN.tilt)))
  .multiply(new THREE.Matrix4().makeTranslation(0, E_BASIN.lift, 0))
const brimC = new THREE.Vector3().applyMatrix4(basinM)
const binv = `mat3(${new THREE.Matrix3().setFromMatrix4(basinM).transpose().elements.map(f).join(', ')})`

/** the basin: painted brass, satin, a ring of punched dots round the bowl, a dark line round the brim */
const BASIN: PaintSpec = {
  paint: /* glsl */ `
  float dotRing(vec3 q) {
    float a = atan(q.z, q.x) * ${f(E_BASIN.bowlR)};
    float du = (fract(a / 0.016) - 0.5) * 0.016;
    return step(0.001, q.y) * smoothstep(0.0042, 0.002, length(vec2(du, q.y - 0.034)));
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = ${binv} * (p - ${v3([brimC.x, brimC.y, brimC.z])});
    float r = length(q.xz);
    vec3 col = ${vec3(BRASS)} * (0.9 + 0.12 * fbm(p * 22.0));
    float wear = smoothstep(0.5, 0.8, fbm(p * 8.0 + 3.0));
    col = mix(col, col * vec3(0.8, 0.74, 0.62), 0.35 * wear);
    float brim = step(q.y, 0.001);
    col = mix(col, col * 0.55, brim * fill(abs(r - ${f(E_BASIN.brimR - 0.022)}) - 0.0018));
    col *= 1.0 - 0.3 * dotRing(q);
    return vec4(col, 0.46 + 0.12 * wear);
  }`,
  bump: /* glsl */ `
  float bump(vec3 p) {
    vec3 q = ${binv} * (p - ${v3([brimC.x, brimC.y, brimC.z])});
    return -0.0012 * dotRing(q) + 0.0004 * fbm(p * 40.0);
  }`,
  metalness: 0.6,
  envIntensity: 0.7,
}

export const paint: HeadPaint = (env, eyes) => {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const mask = P(unscaled(MASK))
  const grey = P(unscaled(GREY_SPEC))
  return {
    eMask: mask,
    eLid: mask,
    eEye: P(unscaled(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink }))),
    eGrey: grey,
    eHair: P(unscaled(HAIR_SPEC)),
    eBasin: P(BASIN),
    eStalk: plainMaterial(BRASS, 0.42, 0.6, env, 0.7),
    ePlume: P(PLUME),
  }
}
