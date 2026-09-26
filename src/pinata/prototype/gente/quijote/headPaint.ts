// PROTOTYPE — throwaway look test (see ./head.ts): the head's materials, a carved figure in matte folk paint. The face
// warm peach-ochre with round rosy spots on the cheeks (no red lip: under the moustache it read as a tongue); the
// wood in the relief (bump): grain lines along the face, ring bands, long chisel cuts, gouges and pores, fading with
// distance, the colour following the grain and the paint worn paler on the ridges; the grey carving (hair, brows, moustache, beard) with a darker wash sinking into
// its grooves, grained faintly; big painted eyes, a thin black outline round each, glancing and blinking; a dark mouth
// with painted teeth behind the jaw; the basin in punched tin, dented and worn.
import * as THREE from 'three'
import { type PaintSpec, paintMaterial } from '../../humano/paint'
import { BEARD_W, B_BASIN, B_BEARD, B_EYE, B_LIDS, HAIR_LOCKS, JAW_CUT, LOCKS, MOUTH, WAVE } from './head'
import type { Materials, PaintedEyes } from '../../humano/paint'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const OCHRE = '#d99c66'
const ROSY = '#d65a4c'
const GREY = '#bdb8ae'
const WOOD = '#a4703e'
/** bare wood where the paint wears thin */
const RAW = '#c9975f'

/** shared: gouge marks (shallow dishes, ridged where two meet), the surface's curvature (to sink a wash into grooves
 * and wear the paint off crests), the wood's grain running up the figure */
const CARVE = /* glsl */ `
float gouge(vec3 p, float s) { vec2 c = cell(p * s); return c.x * c.x; }
/** mean curvature (1/radius): > 0 on crests, < 0 in grooves */
float curv(vec3 p, vec3 n) {
  vec3 dpx = dFdx(p); vec3 dpy = dFdy(p);
  vec3 dnx = dFdx(n); vec3 dny = dFdy(n);
  return 0.5 * (dot(dnx, dpx) / max(dot(dpx, dpx), 1e-12) + dot(dny, dpy) / max(dot(dpy, dpy), 1e-12));
}
float grain(vec3 p) { return 0.5 + 0.5 * sin((p.z * 0.9 + p.x * 0.5) * 260.0 + fbm(p * vec3(24.0, 3.0, 24.0)) * 9.0); }
/** how much of a pattern of \`freq\` cycles per unit survives at this pixel's size (fades the fine wood out from afar) */
float near(vec3 p, float freq) { return 1.0 - smoothstep(0.35, 1.1, length(fwidth(p)) * freq); }
/** fine grain lines running up the figure (stretched noise) */
float lines(vec3 p) { return vnoise(vec3(p.x * 380.0, p.y * 11.0, p.z * 380.0)); }
/** the growth rings of a trunk standing behind the figure: flat-sawn bands across the face */
float rings(vec3 p) { float r = length(vec2(p.x + 0.25, p.z * 1.1)) * 240.0 + fbm(p * vec3(9.0, 2.5, 9.0)) * 4.0; return pow(0.5 + 0.5 * sin(r), 5.0); }
/** the grain's open pores: tiny dashes along it */
float pores(vec3 p) { return smoothstep(0.74, 0.9, vnoise(vec3(p.x * 900.0, p.y * 90.0, p.z * 900.0))); }
/** chisel marks: long shallow cuts running down the grain */
float chisel(vec3 p) { vec2 c = cell(p * vec3(24.0, 10.0, 24.0)); return c.x * c.x; }
/** the whole wood surface: gouges and chisel cuts, the rings, the lines, the pores (height, object units) */
float woodBump(vec3 p) {
  float nl = near(p, 380.0);
  return 0.0016 * gouge(p, 27.0) + 0.0009 * chisel(p) + 0.00016 * rings(p) * near(p, 60.0) + 0.00007 * lines(p) * nl - 0.00005 * pores(p) * near(p, 900.0);
}
`

/** the face: peach-ochre, folk rosy spots, a grey scalp under the basin; sockets and creases a little darker */
const MASK: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(OCHRE)} * (0.95 + 0.07 * fbm(p * 9.0));
    // the wood under the thin paint: darker in the grain lines and ring bands, a few open pores
    col *= 1.0 - 0.07 * rings(p) * near(p, 60.0) - 0.06 * lines(p) * near(p, 380.0) - 0.08 * pores(p) * near(p, 900.0);
    float front = smoothstep(0.07, 0.11, p.x);
    // round rosy spots on the cheekbones, soft-edged like a brush dab
    float ck = 1.0 - smoothstep(0.019, 0.027, length(vec2(p.y - 1.497, abs(p.z) - 0.072)));
    col = mix(col, ${vec3(ROSY)}, 0.7 * front * ck);
    // the nose's tip a touch rosy
    // (whatever nose it has: the front of anything on the middle line between the eyes and the moustache)
    float nz = smoothstep(0.215, 0.25, p.x) * (1.0 - smoothstep(0.012, 0.028, abs(p.z))) * (1.0 - smoothstep(1.5, 1.53, p.y)) * step(1.4, p.y);
    col = mix(col, ${vec3(ROSY)}, 0.3 * nz);
    // deep-set eyes: a soft brown wash in the sockets under the brow
    vec2 eo = vec2(p.y - ${f(B_EYE.y)}, abs(p.z) - ${f(B_EYE.z)});
    float sock = 1.0 - smoothstep(0.5, 1.1, length(eo / vec2(0.036, 0.05)));
    col = mix(col, col * vec3(0.78, 0.68, 0.62), front * 0.55 * sock);
    // the wash settles in the carved creases
    float k = curv(p, n);
    col *= 1.0 - 0.18 * smoothstep(-8.0, -40.0, k);
    // the paint thinner on the carving's ridges, the pale wood showing through
    col = mix(col, ${vec3(RAW)}, 0.35 * smoothstep(40.0, 140.0, k) * (0.4 + 0.6 * lines(p)));
    // the mouth: the jaw's seam faces and the cavity behind the lips near-black, a row of painted teeth along the
    // upper jaw's front edge
    float az = abs(p.z);
    float seam = min(${f(JAW_CUT.top)}, ${f(JAW_CUT.y)} + 0.5 * max(0.0, az - 0.06) + 1.2 * max(0.0, az - 0.1) + 0.25 * max(0.0, 0.12 - p.x));
    float cap = (1.0 - smoothstep(0.0055, 0.0075, abs(p.y - seam - ${f(JAW_CUT.over / 2)}))) * smoothstep(0.86, 0.94, abs(n.y)) * step(${f(JAW_CUT.back + 0.003)}, p.x);
    float cav = 1.0 - smoothstep(1.0, 1.2, length((p - ${v3(MOUTH.c)}) / ${v3(MOUTH.r)}));
    col = mix(col, vec3(0.07, 0.035, 0.03), max(cap, cav));
    float teeth = cap * step(n.y, -0.6) * smoothstep(0.14, 0.15, p.x) * (1.0 - smoothstep(0.036, 0.042, az)) * (1.0 - smoothstep(0.38, 0.45, abs(fract(p.z / 0.011) - 0.5)));
    col = mix(col, vec3(0.88, 0.83, 0.7), teeth);
    // the scalp under the hair and the basin, painted grey
    float scalp = smoothstep(-0.0, -0.025, p.x) * step(1.38, p.y) * step(abs(p.z), 0.14);
    col = mix(col, ${vec3(GREY)} * 0.88, scalp);
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return woodBump(p); }`,
  envIntensity: 0.14,
}

/** the grey carving: \`crest(p)\` is 1 on a lock and 0 in the groove between (0 where there are no locks) */
const greySpec = (crest: string, rough = 0.8): PaintSpec => ({
  paint: /* glsl */ `
  ${CARVE}
  ${crest}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(GREY)} * (0.93 + 0.08 * fbm(p * 14.0));
    // the grain shows through the thin grey
    float g = grain(p);
    col = mix(col, col * vec3(0.86, 0.82, 0.76), 0.35 * g);
    col *= 1.0 - 0.05 * lines(p) * near(p, 380.0) - 0.05 * rings(p) * near(p, 60.0);
    // a darker wash sunk into the grooves (the locks' and any other hollow of the carving)
    float gr = 1.0 - crest(p);
    float k = curv(p, n);
    float wash = max(smoothstep(0.3, 0.95, gr), smoothstep(-15.0, -70.0, k));
    col = mix(col, vec3(0.42, 0.39, 0.36), 0.55 * wash);
    // bare wood where the paint wore off the crests
    float worn = smoothstep(90.0, 200.0, k) * smoothstep(0.45, 0.7, fbm(p * 40.0));
    col = mix(col, ${vec3(WOOD)}, 0.6 * worn);
    return vec4(col, ${f(rough)});
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * gouge(p, 70.0) + 0.00025 * grain(p) + 0.00005 * lines(p) * near(p, 380.0) + 0.0001 * rings(p) * near(p, 60.0); }`,
  envIntensity: 0.14,
})

const NO_CREST = /* glsl */ `float crest(vec3 p) { return 1.0; }`
const BEARD_CREST = /* glsl */ `
float crest(vec3 p) {
  float t = clamp((${f(B_BEARD.top)} - p.y) / ${f(B_BEARD.top - B_BEARD.bottom)}, 0.0, 1.0);
  float zc = ${f(WAVE.z)} * (sin(t * 3.14159 * 1.7 + 0.4) - sin(0.4));
  float w = ${f(BEARD_W[0])} + ${f(BEARD_W[1])} * (1.0 - pow(t, 1.5));
  float u = ((p.z - zc) / w) * ${f(LOCKS)} + ${f(WAVE.lock)} * sin(p.y * ${f(WAVE.freq)});
  float c = sqrt(abs(cos(3.14159 * u)));
  return mix(1.0, c, smoothstep(0.08, 0.13, p.x));
}`
const HAIR_CREST = /* glsl */ `
float crest(vec3 p) {
  float th = atan(p.z, -p.x + 0.02);
  float u = th * ${f(HAIR_LOCKS)} / 3.14159 + 0.12 * sin(p.y * 55.0);
  return sqrt(abs(cos(3.14159 * u)));
}`

/** the eyeballs: painted big, a warm white, a dark brown iris gazing level and glancing (uLook), a thin black
 * outline round the almond opening; a blink closes the upper lid */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, -0.03 + 0.16 * uLook.y, 0.14 * sd + 0.34 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.95, 0.93, 0.86);
    col = mix(col, vec3(0.36, 0.22, 0.12), fill(di - 0.44));
    col = mix(col, vec3(0.2, 0.12, 0.07), fill(di - 0.44) * smoothstep(0.3, 0.44, di));
    col = mix(col, vec3(0.03), fill(di - 0.2));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.26, 0.2))) - 0.08));
    // the almond opening, narrowing toward both corners
    float across = n.z * sd - 0.3;
    float up = ${f(B_LIDS.upper - 0.04)} - 0.55 * across * across - 1.6 * uBlink;
    float lo = ${f(B_LIDS.lower + 0.04)} + 0.45 * across * across;
    float lid = max(fill(up - n.y), fill(n.y - lo));
    col = mix(col, ${vec3(OCHRE)} * 0.86, lid);
    // the thin black outline, heavier along the upper lid, meeting at the corners
    float open = step(lo, up + 0.05) * step(0.1, n.x);
    col = mix(col, vec3(0.06, 0.04, 0.03), open * max(fill(abs(n.y - up) - 0.045), fill(abs(n.y - lo) - 0.028)));
    return vec4(col, mix(0.45, 0.8, lid));
  }`,
  envIntensity: 0.3,
})

// the basin's own frame: q = BINV · (p − c)
const binv = (() => {
  const m = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...B_BASIN.tilt))).transpose()
  return `mat3(${m.elements.map(f).join(', ')})`
})()

/** Mambrino's helmet: punched tin like the breastplate (after head A's), satin rather than chrome: a ring of dimples
 * round the bowl, an engraved line round the brim, broad dents (in the bump), dull patches of wear */
const HELMET: PaintSpec = {
  paint: /* glsl */ `
  float dents(vec3 p) {
    vec2 c = cell(p * 11.0);
    return smoothstep(0.42, 0.0, c.x) * step(0.55, c.y);
  }
  /** the basin's frame, its bowl made round again (it's narrower side to side) */
  vec3 basinQ(vec3 p) { vec3 q = ${binv} * (p - ${v3(B_BASIN.c)}); return vec3(q.x, q.y, q.z / ${f(B_BASIN.sz)}); }
  float dotRings(vec3 q) {
    float a = atan(q.z, q.x) * ${f(B_BASIN.bowlR)};
    float du = (fract(a / 0.016) - 0.5) * 0.016;
    float up = step(0.003, q.y) * step(length(q.xz), ${f(B_BASIN.bowlR + 0.012)});
    return up * (smoothstep(0.0042, 0.002, length(vec2(du, q.y - 0.035))) + smoothstep(0.0038, 0.0018, length(vec2((fract(a / 0.02) - 0.5) * 0.02, q.y - 0.064))));
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = basinQ(p);
    float r = length(q.xz);
    vec3 col = vec3(0.8, 0.81, 0.82) * (0.9 + 0.1 * fbm(p * 30.0));
    float wear = smoothstep(0.45, 0.75, fbm(p * 9.0 + 3.0));
    col = mix(col, vec3(0.58, 0.56, 0.52), 0.35 * wear);
    col *= 1.0 - 0.12 * dents(p);
    float brim = max(step(q.y, -0.001), step(${f(B_BASIN.bowlR + 0.014)}, r));
    col = mix(col, col * 0.62, brim * fill(abs(r - ${f(B_BASIN.brimR - 0.028)}) - 0.0018));
    col *= 1.0 - 0.25 * dotRings(q);
    return vec4(col, 0.5 + 0.2 * wear);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return -0.004 * dents(p) - 0.0012 * dotRings(basinQ(p)) + 0.0003 * fbm(p * 60.0); }`,
  metalness: 0.72,
  envIntensity: 0.6,
}

/** every piece key ./head.ts makes; `eyes` are the stage-driven glance/blink uniforms */
/**
 * His bare skin (the hands, the neck under the ruff) as the same carved and painted wood as his face: the face's
 * peach-ochre in matte folk paint, darker in the grain, paler on the ridges; a finer relief than the face's (small
 * gouges and chisel cuts, the rings, grain lines running up the figure, so along the hanging forearms and fingers,
 * pores), so the fingers and the fist stay clean
 */
export const SKIN_WOOD: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(OCHRE)} * (0.95 + 0.07 * fbm(p * 12.0));
    col *= 1.0 - 0.07 * rings(p) * near(p, 60.0) - 0.07 * lines(p) * near(p, 380.0) - 0.08 * pores(p) * near(p, 900.0);
    float k = curv(p, n);
    col *= 1.0 - 0.14 * smoothstep(-15.0, -60.0, k);
    col = mix(col, ${vec3(RAW)}, 0.3 * smoothstep(60.0, 200.0, k) * (0.4 + 0.6 * lines(p)));
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { float nl = near(p, 380.0); return 0.0005 * gouge(p, 55.0) + 0.0004 * chisel(p * 1.8) + 0.00012 * rings(p) * near(p, 60.0) + 0.00007 * lines(p) * nl - 0.00005 * pores(p) * near(p, 900.0); }`,
  envIntensity: 0.14,
}

export function headMaterials(env: THREE.Texture | null, eyes: PaintedEyes): Materials {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const mask = P(MASK)
  const grey = P(greySpec(NO_CREST))
  return {
    bMask: mask,
    bLid: mask,
    bEye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
    bBrow: grey,
    bStache: grey,
    bBeard: P(greySpec(BEARD_CREST)),
    bHair: P(greySpec(HAIR_CREST)),
    bHelmet: P(HELMET),
  }
}
