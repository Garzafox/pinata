// PROTOTYPE — throwaway look test (see ./calavera.ts): the Calavera's materials. Sugar for the skull (a fine
// granular bump, a few glints, satin), piped icing in pink and turquoise, gold foil, a deep purple dress printed with
// papel picado (flags with cut-out flowers and skulls on a string, a scalloped ruffle), a marigold sash, and the
// veladora's glass, printed wrapper and flame. Every pattern is branch-free, measured along the curve.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import type { V3 } from '../../paper/sdf'
import { CANDLE, FACE, NOSE, SKIRT } from './calavera'

const f = (x: number) => x.toFixed(4)
const v3 = (p: V3) => `vec3(${p.map(f).join(', ')})`

/** the dress's colours */
export const PURPLE = 'vec3(0.25, 0.12, 0.38)'
export const PINK = 'vec3(0.96, 0.36, 0.64)'
export const ORANGE = 'vec3(0.99, 0.56, 0.12)'
export const TURQ = 'vec3(0.13, 0.74, 0.74)'

/** GLSL: the skirt's radius (see skirtR in ./calavera.ts) and a flat-cloth base */
const SKIRT_GLSL = /* glsl */ `
float skirtR(float y, float th) {
  float t = clamp((${f(SKIRT.top)} - y) / ${f(SKIRT.top - SKIRT.hem)}, 0.0, 1.0);
  float fr = smoothstep(0.265, 0.18, y);
  return ${f(SKIRT.r0)} + ${f(SKIRT.r1)} * pow(t, 1.3) + fr * (${f(SKIRT.ruffle)} + 0.011 * sin(th * ${f(SKIRT.folds)}));
}
vec3 cloth(vec3 p, vec3 c) { return c * (0.93 + 0.08 * fbm(p * 60.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0)); }
/** 1 on the side v < 0 of a line, plus a row of half discs (period w) past it: a scalloped edge */
float scallop(float u, float v, float w) {
  float du = (fract(u / w) - 0.5) * w;
  return fill(min(v, length(vec2(du, v)) - w * 0.5));
}
vec3 pick3(float k, vec3 a, vec3 b, vec3 c) { return mix(mix(a, b, step(0.5, k)), c, step(1.5, k)); }
/** a five-petal flower, radius r, at q */
float flower5(vec2 q, float r) { float a = atan(q.y, q.x); return length(q) - r * (0.62 + 0.38 * abs(cos(a * 2.5))); }
/** a small skull's silhouette (q in its own units, ~1 across), with its eyes and nose left out */
float skullShape(vec2 q) {
  float head = length(q - vec2(0.0, 0.12)) - 0.42;
  float jaw = sdBox2(q - vec2(0.0, -0.3), vec2(0.22, 0.16)) - 0.04;
  float d = min(head, jaw);
  float eyes = length(vec2(abs(q.x) - 0.17, q.y - 0.05)) - 0.12;
  float nose = length(q - vec2(0.0, -0.13)) - 0.05;
  return max(d, -min(eyes, nose));
}
`

/** the skirt: purple, a string of papel picado flags, sprigs above, a scalloped ruffle at the hem */
export const SKIRT_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${SKIRT_GLSL}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = cloth(p, ${PURPLE});
    float th = atan(p.z, (p.x - ${f(SKIRT.cx)}) / ${f(SKIRT.sq)});
    float R = skirtR(p.y, th);
    // papel picado: 14 flags hanging from a string, each a colour with a flower or a skull cut out of it
    float NF = 14.0;
    // (offset half a flag, so the back seam, where atan wraps, falls between two flags)
    float fs = th * NF / 6.2832 + 0.5;
    float slot = floor(fs + 0.5);
    float fu = (fs - slot) * 6.2832 * R / NF;
    float top = 0.628;
    float fy = p.y - top;
    float w = 0.034;
    float h = 0.086;
    // the flag with a scalloped bottom edge
    float flag = fill(sdBox2(vec2(fu, fy + h * 0.5 - 0.004), vec2(w, h * 0.5 - 0.004))) + fill(length(vec2((fract((fu + w) / (w * 0.5)) - 0.5) * w * 0.5, fy + h - 0.008)) - w * 0.25) * step(abs(fu), w) * step(fy, -h + 0.02);
    flag = clamp(flag, 0.0, 1.0);
    // cut-outs: a flower or a skull in the middle, little diamonds round the edge
    vec2 q = vec2(fu, fy + h * 0.47);
    float k = mod(slot, 3.0);
    float isSkull = step(1.5, mod(slot, 2.0) + 0.9);
    float cutF = fill(flower5(q, 0.019)) * (1.0 - fill(length(q) - 0.0055));
    float cutS = fill(skullShape(q / 0.038));
    float cutD = fill(abs(q.x) + abs(q.y - 0.034) - 0.006) + fill(abs(abs(q.x) - 0.023) + abs(q.y - 0.034) - 0.005) + fill(abs(abs(q.x) - 0.023) + abs(q.y + 0.022) - 0.005);
    float cut = clamp(mix(cutF, cutS, isSkull) + cutD, 0.0, 1.0);
    vec3 fc = pick3(k, ${PINK}, ${ORANGE}, ${TURQ});
    col = mix(col, fc * (0.95 + 0.06 * fbm(p * 90.0)), flag * (1.0 - cut));
    // the string, sagging a little between flags
    float sag = 0.006 * (1.0 - cos(fract(fs) * 6.2832)) * 0.5;
    col = mix(col, vec3(0.95, 0.9, 0.78), fill(abs(fy - 0.003 + sag * step(w, abs(fu))) - 0.0016));
    // sprigs above: small marigolds on a loose grid
    // (whole numbers of repeats round the skirt, so nothing is cut where atan wraps)
    vec2 g = vec2(th * 20.0 / 6.2832, (p.y - 0.66) / 0.075);
    vec2 gi = floor(g);
    vec2 gf = (fract(g + vec2(0.5 * mod(gi.y, 2.0), 0.0)) - 0.5) * vec2(6.2832 * R / 20.0, 0.075);
    float sprig = step(0.675, p.y) * step(p.y, 0.86);
    col = mix(col, ${ORANGE}, sprig * fill(flower5(gf, 0.012)));
    col = mix(col, ${PINK}, sprig * fill(length(gf) - 0.004));
    // the ruffle: a pink scalloped band over its seam, a turquoise line and dots along the hem
    float u = th * R;
    float ws = 6.2832 * R / 56.0;
    col = mix(col, ${PINK}, scallop(u, 0.25 - p.y, ws) * step(p.y, 0.272));
    col = mix(col, ${PINK}, fill(abs(p.y - 0.271) - 0.004));
    col = mix(col, ${TURQ}, fill(abs(p.y - 0.15 + 0.007 * sin(th * ${f(SKIRT.folds)} + 1.2)) - 0.005));
    vec2 dq = vec2((fract(u / ws) - 0.5) * ws, p.y - 0.205);
    col = mix(col, ${ORANGE}, step(p.y, 0.23) * fill(length(dq) - 0.0048));
    // the inside of the hem, darker
    float inner = step(length(vec2((p.x - ${f(SKIRT.cx)}) / ${f(SKIRT.sq)}, p.z)), R - 0.002);
    col = mix(col, ${PURPLE} * 0.55, inner);
    return vec4(col, 0.9);
  }`,
}

export const BODICE_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${SKIRT_GLSL}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = cloth(p, ${PURPLE});
    // a pink scalloped yoke round the neck, front and back, edged in turquoise, with a row of orange dots
    float u = atan(p.z, p.x) * 0.16;
    float yk = 1.172;
    float wy = 6.2832 * 0.16 / 36.0;
    col = mix(col, ${PINK}, scallop(u, yk - p.y, wy));
    col = mix(col, ${TURQ}, fill(abs(p.y - yk - 0.004) - 0.0035));
    vec2 dq = vec2((fract(u / wy) - 0.5) * wy, p.y - yk - 0.022);
    col = mix(col, ${ORANGE}, step(yk, p.y) * fill(length(dq) - 0.0048));
    // little marigolds scattered below
    float wg = 6.2832 * 0.16 / 17.0;
    vec2 g = vec2(u / wg, (p.y - 0.9) / 0.06);
    vec2 gi = floor(g);
    vec2 gf = (fract(g + vec2(0.5 * mod(gi.y, 2.0), 0.0)) - 0.5) * vec2(wg, 0.06);
    col = mix(col, ${ORANGE}, step(p.y, yk - 0.035) * fill(flower5(gf, 0.01)));
    return vec4(col, 0.9);
  }`,
}

export const SLEEVE_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${SKIRT_GLSL}
  ${sleeveBand(0.82, 0.05)}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = cloth(p, ${PURPLE});
    vec3 sb = sleeveBand(p);
    // a pink scalloped cuff, turquoise line above it
    col = mix(col, ${PINK}, sb.x * scallop(sb.y, (sb.z - 0.35) * 0.05, 6.2832 * 0.066 / 21.0));
    col = mix(col, ${TURQ}, sb.x * fill(abs(sb.z - 0.78) * 0.05 - 0.0022));
    return vec4(col, 0.9);
  }`,
}

export const COLLAR_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${PINK} * (0.93 + 0.08 * fbm(p * 80.0));
    // a turquoise edge along the top of the frill
    col = mix(col, ${TURQ}, smoothstep(1.296, 1.3, p.y));
    // darker on the inside of the frill
    col *= mix(0.55, 1.0, step(0.0, dot(n.xz, p.xz - vec2(0.022, 0.0))));
    return vec4(col, 0.85);
  }`,
}

export const SASH_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${ORANGE} * (0.92 + 0.1 * fbm(p * 70.0));
    // woven stripes: pink edges, a fine yellow line in the middle
    float band = step(0.838, p.y) * step(p.y, 0.918);
    col = mix(col, ${PINK}, band * (fill(abs(p.y - 0.848) - 0.004) + fill(abs(p.y - 0.908) - 0.004)));
    col = mix(col, vec3(1.0, 0.82, 0.25), band * fill(abs(p.y - 0.878) - 0.0025));
    // the tails: pink stripes across near the ends
    col = mix(col, ${PINK}, (1.0 - band) * step(p.y, 0.62) * fill(abs(fract(p.y * 50.0) - 0.5) - 0.18));
    return vec4(col, 0.85);
  }`,
}

/** sugar: white with a warm cast, a fine granular bump and a few glints; the carved nose and socket walls plum */
export const SUGAR_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float g = vnoise(p * 900.0);
    vec3 col = vec3(0.985, 0.965, 0.935) * (0.95 + 0.05 * g);
    float glint = step(0.965, h13(floor(p * 1400.0)));
    col = mix(col, vec3(1.0), glint * 0.6);
    // the carved nose: plum inside the spade, where the surface turns away from the face
    // (the lobes' outline where they cut the surface: two tilted ellipses)
    vec3 np = ${v3(FACE.nose.p)};
    vec2 nq = vec2(abs(p.z) - ${f(NOSE.dz)}, p.y - np.y - ${f(NOSE.dy)});
    vec2 ax = normalize(vec2(-${f(NOSE.tilt)}, 1.0));
    vec2 lq = vec2(dot(nq, vec2(ax.y, -ax.x)) / ${f(NOSE.across * 0.93)}, dot(nq, ax) / ${f(NOSE.along * 0.93)});
    float inNose = fill(length(lq) - 1.0) * step(0.12, p.x);
    // the sockets' walls, round the eyeballs
    vec3 e0 = ${v3(FACE.eyes[0]!.p)};
    vec3 e1 = ${v3(FACE.eyes[1]!.p)};
    float s0 = step(length(p - e0), 0.05) * step(dot(p - e0, ${v3(FACE.eyes[0]!.n)}), -0.002);
    float s1 = step(length(p - e1), 0.05) * step(dot(p - e1, ${v3(FACE.eyes[1]!.n)}), -0.002);
    float plum = clamp(inNose + s0 + s1, 0.0, 1.0);
    col = mix(col, vec3(0.42, 0.14, 0.3), plum);
    return vec4(col, mix(mix(0.5, 0.22, glint), 0.8, plum));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.00035 * vnoise(p * 700.0) + 0.00025 * vnoise(p * 1900.0); }`,
  clearcoat: 0.15,
  envIntensity: 0.45,
}

/** royal icing: the same granular bump, a soft sheen */
export const icing = (c: string): PaintSpec => ({
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(${c} * (0.95 + 0.07 * vnoise(p * 700.0)), 0.42); }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0002 * vnoise(p * 1500.0); }`,
  envIntensity: 0.4,
})

/** the eyeballs: white, a big dark-brown iris with two highlights following uLook; a sugar lid for blinks */
export function eyeSpec(uniforms: Record<string, THREE.IUniform>): PaintSpec {
  return {
    uniforms,
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    vec4 paint(vec3 p, vec3 n) {
      vec3 look = normalize(vec3(1.0, 0.3 * uLook.y + 0.02, 0.42 * uLook.x - 0.12 * sign(p.z)));
      float di = length(n - look);
      vec3 col = vec3(0.98, 0.97, 0.95);
      col = mix(col, vec3(0.28, 0.14, 0.1), fill(di - 0.5));
      col = mix(col, vec3(0.42, 0.22, 0.14), fill(di - 0.36) * (1.0 - fill(di - 0.25)));
      col = mix(col, vec3(0.03), fill(di - 0.24));
      col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.26, -0.18))) - 0.1));
      col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, -0.2, 0.18))) - 0.045));
      float lid = step(0.8 - 1.9 * uBlink, n.y);
      col = mix(col, vec3(0.985, 0.965, 0.935), lid);
      return vec4(col, mix(0.12, 0.5, lid));
    }`,
    clearcoat: 0.8,
    envIntensity: 0.7,
  }
}

/** black hair, combed in fine strands */
export const HAIR_SPEC: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float s = vnoise(vec3(p.x * 420.0, p.y * 30.0, p.z * 420.0)); return vec4(vec3(0.1, 0.075, 0.07) * (0.75 + 0.6 * s), 0.42); }`,
  bump: `float bump(vec3 p) { return 0.0009 * vnoise(vec3(p.x * 420.0, p.y * 30.0, p.z * 420.0)); }`,
  clearcoat: 0.25,
}

/** the veladora's printed wrapper: turquoise bands, a cream panel with a marigold and a little pink heart, three times round */
const LABEL_SPEC: PaintSpec = (() => {
  const { bottom, up, across } = CANDLE
  const side = [up[1] * across[2] - up[2] * across[1], up[2] * across[0] - up[0] * across[2], up[0] * across[1] - up[1] * across[0]] as V3
  return {
    paint: /* glsl */ `
    ${SKIRT_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      vec3 d = p - ${v3(bottom)};
      float h = dot(d, ${v3(up)});
      float a = atan(dot(d, ${v3(side)}), dot(d, ${v3(across)}));
      float u = a * 0.034;
      float v = h - 0.052;
      vec3 col = ${TURQ};
      float panel = step(abs(v), 0.028);
      col = mix(col, vec3(0.99, 0.95, 0.85), panel);
      float slot = floor(a * 3.0 / 6.2832 + 0.5);
      vec2 q = vec2((a * 3.0 / 6.2832 - slot) * 0.034 * 6.2832 / 3.0, v);
      col = mix(col, ${ORANGE}, panel * fill(flower5(q, 0.017)));
      col = mix(col, vec3(0.98, 0.78, 0.2), panel * fill(length(q) - 0.006));
      col = mix(col, ${PINK}, fill(abs(abs(v) - 0.031) - 0.0022));
      return vec4(col, 0.35);
    }`,
    clearcoat: 0.6,
  }
})()

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const glass = new THREE.MeshPhysicalMaterial({ color: '#fff1d6', roughness: 0.08, transparent: true, opacity: 0.32, envMap: env, envMapIntensity: 1.2, side: THREE.DoubleSide, depthWrite: false })
  const label = P(LABEL_SPEC)
  label.side = THREE.DoubleSide
  const skirt = P(SKIRT_SPEC)
  skirt.side = THREE.DoubleSide
  return {
    eyes,
    mats: {
      skin: plainMaterial('#9a6444', 0.62),
      tights: plainMaterial('#2a1a30', 0.7),
      shoe: new THREE.MeshPhysicalMaterial({ color: '#1a1216', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15, envMap: env, envMapIntensity: 0.9 }),
      bodice: P(BODICE_SPEC),
      sleeve: P(SLEEVE_SPEC),
      skirt,
      sash: P(SASH_SPEC),
      collar: Object.assign(P(COLLAR_SPEC), { side: THREE.DoubleSide }),
      hair: P(HAIR_SPEC),
      ribbon: plainMaterial('#f25c9c', 0.5),
      mask: P(SUGAR_SPEC),
      eye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
      icingPink: P(icing('vec3(0.95, 0.33, 0.6)')),
      icingTurq: P(icing('vec3(0.12, 0.7, 0.72)')),
      foil: new THREE.MeshPhysicalMaterial({ color: '#e8b53a', metalness: 1, roughness: 0.28, envMap: env, envMapIntensity: 1.3 }),
      flower: plainMaterial('#f57c00', 0.7),
      leaf: plainMaterial('#3f8a36', 0.5),
      glass,
      label,
      wax: plainMaterial('#f6ead0', 0.55),
      wire: plainMaterial('#6d6a66', 0.35, 0.9, env, 1),
      flame: new THREE.MeshBasicMaterial({ color: '#ffb23a' }),
      flameCore: new THREE.MeshBasicMaterial({ color: '#fff4c8' }),
      glow: new THREE.MeshBasicMaterial({ color: '#ff9a2a', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
    },
  }
}
