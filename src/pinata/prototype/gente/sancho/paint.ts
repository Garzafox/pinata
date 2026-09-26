// PROTOTYPE — throwaway look test (see ./sancho.ts): Sancho's materials. As for the other humans (../../humano/paint.ts),
// every pattern is a branch-free GLSL function of the rest-pose position: the mask's warm satin papier-mâché (ruddy
// cheeks and nose, the smile's dark inside, black hair painted flat at the back), eyes that glance, blink and squint
// (uniforms), carved black hair, woven straw with a red band, cream homespun, the jerkin's brown leather with a
// stitched cream-and-red edge, the sash's red wool with gold stripes, olive breeches, leather, the crusty bolillo.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { BAG, BITES, BITE_R, BREAD_AXIS, BREAD_C, BREAD_UP, CHEEK, GRIN, HAT, MASK_DROP, MASK_PIVOT, MASK_SCALE, NOSE, ONION, SASH, SLING, VEST } from './sancho'

const f = (x: number) => x.toFixed(4)
/** an sRGB hex colour as the paint wants it (sRGB; THREE.Color would hand back linear values) */
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const FACE = '#e9a67a'
const ROSE = '#d9604f'
const HAIR = '#2a201b'

/** the mask and all on it are scaled up after they're built (see MASK_SCALE): paint them in the unscaled frame */
function unscaled(spec: PaintSpec): PaintSpec {
  const back = `(${v3(MASK_PIVOT)} + (p - ${v3([MASK_PIVOT[0], MASK_PIVOT[1] - MASK_DROP, MASK_PIVOT[2]])}) / ${f(MASK_SCALE)})`
  return {
    ...spec,
    paint: `${spec.paint.replace('vec4 paint(vec3 p, vec3 n)', 'vec4 paint0(vec3 p, vec3 n)')}\nvec4 paint(vec3 p, vec3 n) { return paint0${'('}${back}, n); }`,
    bump: spec.bump ? `${spec.bump.replace('float bump(vec3 p)', 'float bump0(vec3 p)')}\nfloat bump(vec3 p) { return bump0(${back}); }` : undefined,
  }
}

/** the mask: painted papier-mâché, satin. Features are sculpted; the paint only colours them. */
const MASK: PaintSpec = {
  paint: /* glsl */ `
  float grinD(vec3 p) {
    float z2 = p.z * p.z;
    return max(${f(GRIN.L0)} + ${f(GRIN.L2)} * z2 - p.y, p.y - ${f(GRIN.U0)} - ${f(GRIN.U2)} * z2);
  }
  float fibre(vec3 p) { return vnoise(vec3(p.x * 420.0, p.y * 70.0, p.z * 420.0)) * 0.6 + vnoise(p * 900.0) * 0.4; }
  vec4 paint(vec3 p, vec3 n) {
    // the paint laid on by brush over paper: uneven, streaked a little
    vec3 col = ${vec3(FACE)} * (0.94 + 0.08 * fbm(p * 11.0)) * (0.97 + 0.05 * fibre(p));
    float front = smoothstep(0.04, 0.12, p.x);
    // ruddy round cheeks, soft-edged, and a rosy nose
    float ck = length(vec3(p.x - ${f(CHEEK[0] + 0.04)}, p.y - ${f(CHEEK[1])}, abs(p.z) - ${f(CHEEK[2] + 0.01)}) / vec3(0.05, 0.042, 0.045));
    col = mix(col, ${vec3(ROSE)}, front * 0.78 * (1.0 - smoothstep(0.25, 1.0, ck)));
    float nz = length((p - ${v3(NOSE)} - vec3(0.02, 0.0, 0.0)) / vec3(0.035, 0.034, 0.04));
    col = mix(col, ${vec3(ROSE)}, 0.55 * (1.0 - smoothstep(0.2, 1.0, nz)));
    // the smile: dark inside (the cavity's walls face sideways, so limited by normal), a warm lip round it
    float g = grinD(p) * 0.8;
    float cz = ${f(Math.sqrt((GRIN.U0 - GRIN.L0) / (GRIN.L2 - GRIN.U2)))};
    float inside = max(fill(g + 0.0006), fill(g - 0.004) * (1.0 - smoothstep(0.35, 0.6, n.x))) * step(0.1, p.x) * step(abs(p.z), cz);
    col = mix(col, vec3(0.24, 0.05, 0.05), inside);
    return vec4(col, mix(0.68, 0.9, inside));
  }`,
  // papier-mâché: the paper strips' soft unevenness under the paint, and its fibres
  bump: /* glsl */ `float bump(vec3 p) { return 0.0014 * fbm(p * 30.0) + 0.0004 * fibre(p); }`,
  envIntensity: 0.12,
}

/** the eyeballs: a big dark iris following uLook with two twinkles, the lids pushed into a smiling squint */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    vec3 look = normalize(vec3(1.0, 0.3 * uLook.y, 0.4 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.97, 0.95, 0.9);
    col = mix(col, vec3(0.28, 0.16, 0.08), fill(di - 0.56));
    col = mix(col, vec3(0.03), fill(di - 0.34));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.32, 0.26))) - 0.13));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, -0.16, -0.22))) - 0.06));
    // the upper lid, down a little (a blink closes it); the lower lid pushed up in an arch by the smile
    float up = 0.62 - 1.8 * uBlink;
    float upper = fill(up - n.y);
    float lower = fill(n.y + 0.36 - 0.22 * (1.0 - 2.0 * n.z * n.z));
    col = mix(col, ${vec3(FACE)}, max(upper, lower));
    col = mix(col, vec3(0.16, 0.08, 0.06), fill(abs(n.y - up) - 0.06) * step(0.2, n.x));
    return vec4(col, mix(0.3, 0.68, max(upper, lower)));
  }`,
  clearcoat: 0.15,
  envIntensity: 0.3,
})

/** the carved black hair (moustache, brows, beard): chiselled grooves running down and round, satin */
const HAIR_GROOVES = /* glsl */ `
float grooves(vec3 p, vec3 n) {
  // grooves running down, wavering: across x where the surface faces sideways, across z where it faces front or back
  float w = fbm(p * 18.0) * 5.0 + sin(p.y * 70.0) * 1.2;
  return mix(sin(p.z * 320.0 + w), sin(p.x * 320.0 + w), smoothstep(0.3, 0.8, abs(n.z)));
}`
const BEARD: PaintSpec = {
  paint: /* glsl */ `
  ${HAIR_GROOVES}
  vec4 paint(vec3 p, vec3 n) {
    float g = grooves(p, n);
    vec3 col = ${vec3(HAIR)} * (0.65 + 0.6 * (0.5 + 0.5 * g) * (0.8 + 0.4 * fbm(p * 40.0)));
    return vec4(col, 0.66);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0009 * sin(p.y * 70.0 + fbm(p * 18.0) * 4.0) * fbm(p * 30.0); }`,
  envIntensity: 0.2,
}

/** woven palm straw: a fine weave, a red woven band round the crown, a darker binding on the brim's rolled edge */
const HAT_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(HAT)};
    float r = length(q.xz);
    float a = atan(q.z, q.x);
    float crown = step(r, 0.17) * step(0.02, q.y);
    float u = mix(r, q.y, crown) * 240.0;
    float v = a * mix(r, 0.16, crown) * 240.0;
    float cell = step(0.5, fract(floor(u) * 0.5 + floor(v) * 0.5));
    float strand = mix(abs(fract(v) - 0.5), abs(fract(u) - 0.5), cell);
    vec3 straw = vec3(0.9, 0.74, 0.44) * (0.88 + 0.14 * fbm(p * 50.0));
    vec3 col = straw * (0.85 + 0.15 * smoothstep(0.5, 0.2, strand));
    // the band round the crown: red, a thin gold line along each edge
    float bandV = (q.y - 0.022) / 0.034;
    float band = crown * step(0.0, bandV) * step(bandV, 1.0);
    col = mix(col, vec3(0.74, 0.14, 0.13), band);
    col = mix(col, vec3(0.95, 0.72, 0.2), band * (fill(abs(bandV - 0.14) - 0.06) + fill(abs(bandV - 0.86) - 0.06)));
    // the rolled edge bound in darker straw
    col = mix(col, straw * 0.66, step(0.268, r));
    return vec4(col, 0.85);
  }`,
  bump: /* glsl */ `
  float bump(vec3 p) {
    vec3 q = p - ${v3(HAT)};
    float r = length(q.xz);
    float a = atan(q.z, q.x);
    float crown = step(r, 0.17) * step(0.02, q.y);
    float u = mix(r, q.y, crown) * 240.0;
    float v = a * mix(r, 0.16, crown) * 240.0;
    return 0.0006 * sin(u * 6.2832) * sin(v * 6.2832);
  }`,
  envIntensity: 0.3,
}

/** the spring onion: a white bulb blushing violet, pale green up the neck, deep green leaves */
const ONION_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float h = dot(p - ${v3(ONION.bulb)}, normalize(vec3(0.0, 1.0, 0.0) + ${v3(ONION.out)} * 0.28));
    vec3 bulb = mix(vec3(0.97, 0.95, 0.9), vec3(0.86, 0.66, 0.82), 0.4 * smoothstep(-0.01, -0.03, h));
    vec3 leaf = mix(vec3(0.62, 0.8, 0.42), vec3(0.2, 0.5, 0.18), smoothstep(0.05, 0.12, h));
    vec3 col = mix(bulb, leaf, smoothstep(0.012, 0.045, h));
    // the roots, dry and tan
    col = mix(col, vec3(0.8, 0.7, 0.5), smoothstep(-0.03, -0.04, h));
    col *= 0.93 + 0.1 * sin(atan(p.z - ${f(ONION.bulb[2])}, p.x - ${f(ONION.bulb[0])}) * 14.0);
    return vec4(col, 0.5);
  }`,
  clearcoat: 0.25,
}

const HOMESPUN = /* glsl */ `
vec3 homespun(vec3 p) { return vec3(0.95, 0.91, 0.8) * (0.93 + 0.06 * fbm(p * 60.0)) * (0.97 + 0.03 * sin(p.y * 800.0) * sin((p.x + p.z) * 800.0)); }`

const SHIRT: PaintSpec = { paint: /* glsl */ `${HOMESPUN}\nvec4 paint(vec3 p, vec3 n) { return vec4(homespun(p), 0.95); }` }
const SLEEVE: PaintSpec = SHIRT

/** the jerkin: brown leather, a stitched edge (a cream band with a red stripe) down the opening and round the armholes */
const VEST_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.45, 0.27, 0.15) * (0.86 + 0.18 * fbm(p * 30.0)) * (0.95 + 0.05 * fbm(p * 140.0));
    // the edge down the opening: distance from it, along the cloth
    float w = ${f(VEST.OPEN0)} + ${f(VEST.OPEN1)} * max(0.0, ${f(VEST.OPEN_Y)} - p.y);
    float e = (abs(p.z) - w) * step(${f(VEST.OPEN_X)}, p.x);
    float trim = step(e, 0.018) * step(0.0, p.x - ${f(VEST.OPEN_X)});
    vec3 tcol = mix(vec3(0.93, 0.86, 0.7), vec3(0.72, 0.13, 0.12), fill(abs(e - 0.009) - 0.0028));
    col = mix(col, tcol, trim);
    // a row of stitches just inside the trim
    col = mix(col, vec3(0.93, 0.86, 0.7), step(0.35, fract(p.y * 110.0)) * fill(abs(e - 0.025) - 0.0012) * step(0.0, p.x - ${f(VEST.OPEN_X)}));
    return vec4(col, 0.7);
  }`,
  envIntensity: 0.4,
}

/** the sash: red wool, two gold stripes and a thin black line along it */
const SASH_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float v = dot(p - ${v3(SASH.c)}, ${v3(SASH.n)}) / ${f(SASH.w)};
    vec3 col = vec3(0.78, 0.13, 0.15) * (0.9 + 0.12 * fbm(p * 80.0));
    float stripes = fill(abs(abs(v) - 0.55) - 0.1);
    col = mix(col, vec3(0.95, 0.7, 0.18), stripes);
    col = mix(col, vec3(0.1, 0.07, 0.06), fill(abs(v) - 0.05));
    // the knot and tails (off the band): the stripes run down them
    float off = step(1.15, abs(v));
    float tv = fract(p.y * 18.0);
    col = mix(col, mix(vec3(0.78, 0.13, 0.15), vec3(0.95, 0.7, 0.18), step(0.82, tv)) * (0.9 + 0.12 * fbm(p * 80.0)), off);
    return vec4(col, 0.95);
  }`,
}

/** the breeches: olive homespun, a darker gathered cuff */
const PANTS: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.45, 0.46, 0.25) * (0.9 + 0.1 * fbm(p * 60.0)) * (0.97 + 0.03 * sin(p.y * 700.0) * sin((p.x + p.z) * 700.0));
    // the gathers: soft folds round the cuff
    float a = atan(p.x, abs(p.z) - 0.1);
    float cuff = 1.0 - smoothstep(0.37, 0.4, p.y);
    col *= 1.0 - cuff * 0.12 * (0.5 + 0.5 * sin(a * 14.0));
    col = mix(col, col * 0.75, cuff * step(p.y, 0.382));
    return vec4(col, 0.95);
  }`,
}

/** leather: the strap, stitched along both edges */
const SLING_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float v = dot(p - ${v3(SLING.c)}, ${v3(SLING.n)}) / ${f(SLING.w)};
    vec3 col = vec3(0.36, 0.2, 0.1) * (0.88 + 0.16 * fbm(p * 50.0));
    col = mix(col, vec3(0.9, 0.8, 0.6), fill(abs(abs(v) - 0.7) - 0.07) * step(0.4, fract((p.x + p.y) * 90.0)));
    return vec4(col, 0.65);
  }`,
  envIntensity: 0.45,
}

/** the alforja: tan leather, a stitched edge round the flap and a tooled flower on it */
const BAG_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(BAG.c)};
    vec3 col = vec3(0.58, 0.36, 0.18) * (0.86 + 0.18 * fbm(p * 40.0));
    // the flap: the outer face above the flap's edge; a darker, stitched rim
    float flapEdge = q.y + 0.02 - 0.03 * abs(q.x) / ${f(BAG.half[0])};
    float outer = step(0.6, -n.z);
    col = mix(col, col * 0.8, outer * fill(abs(flapEdge) - 0.004));
    col = mix(col, vec3(0.93, 0.84, 0.64), outer * step(0.45, fract(q.x * 110.0)) * fill(abs(flapEdge - 0.008) - 0.0012));
    // a tooled flower on the flap
    vec2 fc = vec2(q.x, q.y - 0.03);
    float fa = atan(fc.y, fc.x);
    float petal = fill(length(fc) - (0.012 + 0.006 * cos(fa * 6.0)));
    col = mix(col, col * 0.72, outer * petal * (1.0 - fill(length(fc) - 0.006)));
    col = mix(col, vec3(0.78, 0.18, 0.14), outer * fill(length(fc) - 0.005));
    return vec4(col, 0.62);
  }`,
  envIntensity: 0.45,
}

/** the bolillo: a golden crust browning toward the top, pale where the split opens, crumb where he's bitten it */
const BREAD_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(BREAD_C)};
    float up = dot(q, ${v3(BREAD_UP)});
    float along = dot(q, ${v3(BREAD_AXIS)});
    vec3 crust = mix(vec3(0.86, 0.6, 0.3), vec3(0.66, 0.36, 0.14), smoothstep(-0.01, 0.045, up));
    crust *= 0.9 + 0.14 * fbm(p * 90.0);
    // the split: a pale cream line down the top between the lips
    vec3 sd = normalize(cross(${v3(BREAD_AXIS)}, ${v3(BREAD_UP)}));
    float split = fill(abs(dot(q, sd)) - 0.006) * smoothstep(0.035, 0.05, up) * step(abs(along), 0.09);
    vec3 col = mix(crust, vec3(0.96, 0.84, 0.6), split);
    // the bite: soft crumb inside the scallops
    float bite = 1e3;
    ${BITES.map((b) => `bite = min(bite, length(p - ${v3(b)}) - ${f(BITE_R + 0.004)});`).join('\n    ')}
    float crumb = fill(bite);
    col = mix(col, vec3(0.97, 0.9, 0.72) * (0.9 + 0.15 * vnoise(p * 900.0)), crumb);
    return vec4(col, mix(0.6, 0.9, crumb));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0007 * fbm(p * 120.0); }`,
  clearcoat: 0.15,
}

const SOLE: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = vec3(0.5, 0.32, 0.17) * (0.92 + 0.08 * sin(p.z * 520.0 + fbm(p * 30.0) * 6.0)); c *= mix(0.78, 1.0, step(0.011, p.y)); return vec4(c, 0.7); }`,
}
const STRAP: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float w = step(0.5, fract((p.x + p.z) * 120.0)); vec3 c = vec3(0.4, 0.23, 0.12) * (0.88 + 0.14 * w); return vec4(c, 0.6); }`,
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  return {
    eyes,
    mats: {
      skin: plainMaterial('#c4865a', 0.62),
      shirt: P(SHIRT),
      sleeve: P(SLEEVE),
      vest: P(VEST_SPEC),
      pants: P(PANTS),
      sash: P(SASH_SPEC),
      sling: P(SLING_SPEC),
      bag: P(BAG_SPEC),
      buckle: plainMaterial('#b89448', 0.4, 0.8, env, 1),
      sole: P(SOLE),
      strap: P(STRAP),
      mask: P(unscaled(MASK)),
      eye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
      tooth: plainMaterial('#f6f0e2', 0.62, 0, env, 0.2),
      tongue: plainMaterial('#c95a58', 0.66, 0, env, 0.2),
      morsel: plainMaterial('#ecc98c', 0.85, 0, env, 0.2),
      beard: P(unscaled(BEARD)),
      hat: P(unscaled(HAT_SPEC)),
      onion: P(unscaled(ONION_SPEC)),
      bread: P(BREAD_SPEC),
    },
  }
}
