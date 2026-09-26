// PROTOTYPE — throwaway look test (see ./b.ts): head option B's materials, a carved figure in matte folk paint. The
// face warm peach-ochre with round rosy spots on the cheeks and a red lip, shallow gouge marks all over (bump); the
// grey carving (hair, brows, moustache, beard) with a darker wash sinking into its grooves, the wood's grain showing
// through the grey and a little bare wood where the paint wore off the crests; big painted eyes, a thin black outline
// round each; the basin painted silver-grey over its facets, painted rivets, a dark painted line round the brim.
import * as THREE from 'three'
import { type PaintSpec, paintMaterial } from '../../../humano/paint'
import { BEARD_W, B_BASIN, B_BEARD, B_EYE, B_LIDS, HAIR_LOCKS, LOCKS, WAVE } from './b'
import type { HeadPaint } from './types'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const OCHRE = '#d99c66'
const ROSY = '#d65a4c'
const LIP = '#b0413a'
const GREY = '#bdb8ae'
const WOOD = '#a4703e'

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
`

/** the face: peach-ochre, folk rosy spots, a red lip, a grey scalp under the basin; sockets and creases a little darker */
const MASK: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(OCHRE)} * (0.95 + 0.07 * fbm(p * 9.0));
    col *= 0.97 + 0.04 * grain(p);
    float front = smoothstep(0.07, 0.11, p.x);
    // round rosy spots on the cheekbones, soft-edged like a brush dab
    float ck = 1.0 - smoothstep(0.019, 0.027, length(vec2(p.y - 1.497, abs(p.z) - 0.072)));
    col = mix(col, ${vec3(ROSY)}, 0.7 * front * ck);
    // the nose tip a touch rosy, the lower lip red
    float nz = 1.0 - smoothstep(0.3, 1.0, length(vec3(p.x - 0.248, p.y - 1.46, p.z) / vec3(0.03, 0.028, 0.026)));
    col = mix(col, ${vec3(ROSY)}, 0.3 * nz);
    float lip = 1.0 - smoothstep(0.7, 1.0, length(vec3(p.x - 0.18, p.y - 1.392, p.z) / vec3(0.03, 0.016, 0.03)));
    col = mix(col, ${vec3(LIP)}, lip * step(0.162, p.x));
    // deep-set eyes: a soft brown wash in the sockets under the brow
    vec2 eo = vec2(p.y - ${f(B_EYE.y)}, abs(p.z) - ${f(B_EYE.z)});
    float sock = 1.0 - smoothstep(0.5, 1.1, length(eo / vec2(0.036, 0.05)));
    col = mix(col, col * vec3(0.78, 0.68, 0.62), front * 0.55 * sock);
    // the wash settles in the carved creases
    float k = curv(p, n);
    col *= 1.0 - 0.18 * smoothstep(-8.0, -40.0, k);
    // the scalp under the hair and the basin, painted grey
    float scalp = smoothstep(-0.0, -0.025, p.x) * step(1.38, p.y) * step(abs(p.z), 0.14);
    col = mix(col, ${vec3(GREY)} * 0.88, scalp);
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0026 * gouge(p, 27.0); }`,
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
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * gouge(p, 70.0) + 0.00025 * grain(p); }`,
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

/** the basin: silver-grey paint over carved facets, painted rivets round the foot and the brim, a dark line at the
 * brim's edge and round the foot ring */
const HELMET: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  float rivets(float a, float r, float v, float n, float rad) {
    float du = (fract(a * n / 6.28318) - 0.5) * 6.28318 * r / n;
    return fill(length(vec2(du, v)) - rad);
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = ${binv} * (p - ${v3(B_BASIN.c)});
    float r = length(q.xz);
    float a = atan(q.z, q.x);
    vec3 col = vec3(0.74, 0.75, 0.76) * (0.92 + 0.1 * fbm(p * 20.0));
    col *= 0.96 + 0.05 * grain(p.zyx);
    float brim = max(step(q.y, -0.001), step(${f(B_BASIN.bowlR + 0.014)}, r));
    // a dark painted line round the brim's edge and along the foot ring
    col = mix(col, vec3(0.3, 0.31, 0.33), brim * fill(${f(B_BASIN.brimR - 0.006)} - r));
    col = mix(col, vec3(0.3, 0.31, 0.33), (1.0 - brim) * fill(abs(q.y - 0.006) - 0.007));
    // painted rivets: a dark dot with a pale glint
    float top = step(0.5, (${binv} * n).y);
    float rb = brim * top * rivets(a, ${f(B_BASIN.brimR - 0.036)}, r - ${f(B_BASIN.brimR - 0.036)}, 30.0, 0.0065);
    float rw = (1.0 - brim) * rivets(a, ${f(B_BASIN.bowlR)}, q.y - 0.026, 20.0, 0.006);
    float riv = max(rb, rw);
    col = mix(col, vec3(0.28, 0.29, 0.31), riv);
    float glint = brim * top * rivets(a + 0.004, ${f(B_BASIN.brimR - 0.036)}, r - ${f(B_BASIN.brimR - 0.036)} - 0.002, 30.0, 0.0022) + (1.0 - brim) * rivets(a + 0.005, ${f(B_BASIN.bowlR)}, q.y - 0.028, 20.0, 0.002);
    col = mix(col, vec3(0.95), glint);
    // a thin dark wash round the bowl's crown
    col *= 1.0 - 0.1 * smoothstep(0.1, 0.125, q.y);
    return vec4(col, 0.62);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0008 * gouge(p, 40.0); }`,
  metalness: 0.25,
  envIntensity: 0.45,
}

export const paint: HeadPaint = (env, eyes) => {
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
