// PROTOTYPE — throwaway look test (see ./quijote.ts): Don Quijote's materials. As for the other humans
// (../../humano/paint.ts), every pattern is a branch-free GLSL function of the rest-pose position: the mask's warm
// peach, matte, in soft painted gradients, the big almond eyes that glance and blink (uniforms), grey carved hair, Mambrino's hammered brass basin, punched tin (the breastplate, the
// shield, Mambrino's basin), a faded slate doublet, paned breeches, knitted hose, leather boots, the lance.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import type { HeadKey } from './heads'
import { HEAD_PAINTS } from './heads/paints'
import { BASIN, BREECH_HEM, EYES, EYE_Y, EYE_Z, LIDS, MASK_DY, PANES, PLATE, RUFF, UNTIL, shieldRest } from './quijote'

const f = (x: number) => x.toFixed(4)
/** a hex colour as the paint's sRGB vec3 (the material takes it back to linear) */
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

/** how far out to the side the eyes face (their sockets' normal, z): the almond lids centre on it */
const EN_Z = Math.abs(EYES[0]!.n[2] / Math.hypot(...EYES[0]!.n))

const SKIN = '#d9956a'
const ROSE = '#d07f5c'
const COOL = '#b49690'
const SHADE = '#b97a58'
const SLATE = '#6a7b92'
const GOLD = '#c19a52'
const RED = '#c8322c'
const GREY = '#c2beb6'

/**
 * The mask: warm peach, matte, painted in soft gradients like an animation head's skin: rosy on the cheeks, the nose
 * tip and the ears, a cool grey-violet shade along the jaw under the beard, soft shadows in the sockets and hollows, a
 * faint fold from the nose's wings.
 */
const MASK: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    // back to the modelled coordinates (see MASK_DY)
    p.y -= ${f(MASK_DY)};
    vec3 col = ${vec3(SKIN)} * (0.97 + 0.05 * fbm(p * 7.0));
    float front = smoothstep(0.05, 0.12, p.x);
    // rosy warmth: the cheeks, the nose tip, the ears
    float ck = 1.0 - smoothstep(0.2, 1.0, length(vec2(p.y - 1.515, abs(p.z) - 0.1) / vec2(0.045, 0.045)));
    float nz = 1.0 - smoothstep(0.3, 1.0, length(vec3(p.x - 0.235, p.y - 1.49, p.z) / vec3(0.035, 0.035, 0.03)));
    float ear = smoothstep(0.13, 0.15, abs(p.z)) * step(p.x, 0.04) * (1.0 - smoothstep(0.03, 0.07, abs(p.y - 1.54)));
    col = mix(col, ${vec3(ROSE)}, 0.45 * front * ck + 0.25 * nz + 0.45 * ear);
    // the cool shade along the jaw and under the beard, and under the brow ridge round the eyes
    float jaw = 1.0 - smoothstep(1.42, 1.5, p.y);
    col = mix(col, ${vec3(COOL)}, 0.5 * jaw);
    vec2 eo = vec2(p.y - ${f(EYE_Y)}, abs(p.z) - ${f(EYE_Z)});
    float sock = 1.0 - smoothstep(0.55, 1.1, length(eo / vec2(0.042, 0.058)));
    col = mix(col, ${vec3(COOL)} * 0.95, front * 0.4 * sock);
    // the hollows under the cheekbones, a soft shade
    float hol = 1.0 - smoothstep(0.25, 1.0, length(vec3(p.x - 0.14, p.y - 1.462, abs(p.z) - 0.094) / vec3(0.05, 0.055, 0.04)));
    col = mix(col, ${vec3(SHADE)}, 0.12 * hol);
    // a faint fold from each nose wing down toward the moustache
    vec2 fo = vec2(abs(p.z) - 0.036 - 0.35 * (1.475 - p.y), p.y - 1.455);
    float fold = front * step(abs(fo.y), 0.022) * fill(abs(fo.x) - 0.0025);
    col = mix(col, ${vec3(SHADE)}, 0.35 * fold);
    // the scalp under the hair, grey too (a tilting basin lifts off it)
    float scalp = smoothstep(-0.005, -0.03, p.x) * step(1.4, p.y) * step(abs(p.z), 0.135);
    col = mix(col, ${vec3(GREY)} * 0.9, scalp);
    return vec4(col, 0.72);
  }`,
  envIntensity: 0.18,
}

/** the eyeballs: big almond eyes, plenty of white, a blue-grey iris gazing a little up and glancing (uLook); the lids
 * drawn as clear lines, meeting at the corners; a blink closes the upper one */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, -0.05 + 0.2 * uLook.y, ${f(EN_Z * 0.55)} * sd + 0.38 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.97, 0.96, 0.93);
    col = mix(col, vec3(0.36, 0.5, 0.62), fill(di - 0.46));
    col = mix(col, vec3(0.2, 0.3, 0.42), fill(di - 0.46) * smoothstep(0.25, 0.46, di));
    col = mix(col, vec3(0.03), fill(di - 0.2));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.3, 0.25))) - 0.09));
    // almond lids: the opening narrows toward both corners (measured across the eye, from its middle)
    float across = n.z * sd - ${f(EN_Z)};
    // (just under the carved lids, so a blink shows beneath them)
    float up = ${f(LIDS.upper - 0.03)} - 0.5 * across * across - 1.6 * uBlink;
    float lo = ${f(LIDS.lower + 0.03)} + 0.5 * across * across;
    float upper = fill(up - n.y);
    float lower = fill(n.y - lo);
    col = mix(col, ${vec3(SKIN)} * 0.9, max(upper, lower));
    // the lid lines, the upper one heavier
    // (only across the opening: past the corners the curves run on over the lids)
    float open = step(lo, up + 0.04);
    col = mix(col, vec3(0.25, 0.15, 0.12), open * fill(abs(n.y - up) - 0.05) * step(0.1, n.x));
    col = mix(col, vec3(0.45, 0.28, 0.22), open * 0.6 * fill(abs(n.y - lo) - 0.025) * step(0.1, n.x));
    return vec4(col, mix(0.25, 0.72, max(upper, lower)));
  }`,
  clearcoat: 0.4,
})

/** grey hair, carved wood painted grey: smooth lobes, a faint combed grain, a little darker deep between the locks */
const GREY_SPEC: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float g = vnoise(vec3(p.x * 90.0, p.y * 22.0, p.z * 90.0)); return vec4(${vec3(GREY)} * (0.9 + 0.08 * g) * (0.95 + 0.06 * fbm(p * 12.0)), 0.66); }`,
  bump: `float bump(vec3 p) { return 0.0004 * vnoise(vec3(p.x * 90.0, p.y * 22.0, p.z * 90.0)); }`,
  envIntensity: 0.22,
}

// the basin's own frame (to paint its rings): q = BINV · (p − c)
const binv = (() => {
  const m = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...BASIN.tilt))).transpose()
  return `mat3(${m.elements.map(f).join(', ')})`
})()

/** Mambrino's helmet: punched tin like the breastplate, dented and weathered: a ring of dimples round the bowl, an
 * engraved line round the brim, a few broad dents (in the bump) and dull, darker patches of wear */
const HELMET: PaintSpec = {
  paint: /* glsl */ `
  float dents(vec3 p) {
    vec2 c = cell(p * 11.0);
    return smoothstep(0.42, 0.0, c.x) * step(0.55, c.y);
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = ${binv} * (p - ${v3(BASIN.c)});
    float r = length(q.xz);
    vec3 col = vec3(0.84, 0.85, 0.87) * (0.9 + 0.1 * fbm(p * 30.0));
    // weathering: dull grey-brown patches, darker in the dents
    float wear = smoothstep(0.45, 0.75, fbm(p * 9.0 + 3.0));
    col = mix(col, vec3(0.6, 0.58, 0.54), 0.35 * wear);
    col *= 1.0 - 0.12 * dents(p);
    float brim = step(q.y, 0.001);
    col = mix(col, col * 0.62, brim * fill(abs(r - ${f(BASIN.brimR - 0.03)}) - 0.0018));
    float a = atan(q.z, q.x) * ${f(BASIN.bowlR)};
    float du = (fract(a / 0.016) - 0.5) * 0.016;
    float dotRing = (1.0 - brim) * (smoothstep(0.0042, 0.002, length(vec2(du, q.y - 0.045))) + smoothstep(0.0038, 0.0018, length(vec2((fract(a / 0.02) - 0.5) * 0.02, q.y - 0.085))));
    col *= 1.0 - 0.25 * dotRing;
    return vec4(col, 0.34 + 0.22 * wear);
  }`,
  bump: /* glsl */ `
  float bump(vec3 p) {
    vec3 q = ${binv} * (p - ${v3(BASIN.c)});
    float a = atan(q.z, q.x) * ${f(BASIN.bowlR)};
    float du = (fract(a / 0.016) - 0.5) * 0.016;
    float dotRing = step(0.001, q.y) * (smoothstep(0.0042, 0.002, length(vec2(du, q.y - 0.045))) + smoothstep(0.0038, 0.0018, length(vec2((fract(a / 0.02) - 0.5) * 0.02, q.y - 0.085))));
    return -0.004 * dents(p) - 0.0012 * dotRing + 0.0003 * fbm(p * 60.0);
  }`,
  metalness: 0.88,
  envIntensity: 0.95,
}

/** punched tin: rows of dimples along the plate's edges and ridge, suns on the breasts, a ring on the back */
const PUNCH = /* glsl */ `
float dotAt(vec2 q, float r) { return smoothstep(r, r * 0.45, length(q)); }
float row(float u, float v, float period, float r) { float du = (fract(u / period) - 0.5) * period; return dotAt(vec2(du, v), r); }
float plateTop(float z) { return ${f(PLATE.top)} - ${f(PLATE.drop)} * smoothstep(${f(PLATE.z0)}, ${f(PLATE.z1)}, abs(z)); }
/** the height above the top edge, measured across it (see plateTop in ./quijote.ts) */
float aboveTop(vec3 p) {
  float t = clamp((abs(p.z) - ${f(PLATE.z0)}) / ${f(PLATE.z1 - PLATE.z0)}, 0.0, 1.0);
  float slope = ${f(PLATE.drop)} * 6.0 * t * (1.0 - t) / ${f(PLATE.z1 - PLATE.z0)};
  return (p.y - plateTop(p.z)) / sqrt(1.0 + slope * slope);
}
float punch(vec3 p) {
  float a = atan(p.z, p.x) * 0.17;
  float h = row(a, p.y - plateTop(p.z) + 0.03, 0.0135, 0.0036);
  h += row(a, p.y - ${f(PLATE.bottom + 0.036)}, 0.0135, 0.0036);
  float fr = step(0.05, p.x);
  h += fr * step(0.87, p.y) * step(p.y, 1.13) * row(p.y, abs(p.z) - 0.03, 0.0125, 0.0032);
  vec2 b = vec2(p.y - 1.05, abs(p.z) - 0.098);
  float rr = length(b);
  float ang = atan(b.y, b.x);
  // a sun on each breast: a boss, two rings and eight rays of dots
  float a8 = (fract(ang / 6.2832 * 8.0 + 0.5) - 0.5) * 6.2832 / 8.0;
  float rays = step(0.062, rr) * step(rr, 0.092) * row(rr, rr * a8, 0.013, 0.0036);
  h += fr * (row(ang * 0.026, rr - 0.026, 0.026 * 6.2832 / 9.0, 0.0038) + row(ang * 0.048, rr - 0.048, 0.048 * 6.2832 / 16.0, 0.0036) + dotAt(b, 0.01) + rays);
  float bk = step(p.x, -0.05);
  vec2 c = vec2(p.y - 1.02, p.z);
  h += bk * (row(atan(c.y, c.x) * 0.07, length(c) - 0.07, 0.07 * 6.2832 / 24.0, 0.0036) + row(atan(c.y, c.x) * 0.045, length(c) - 0.045, 0.045 * 6.2832 / 14.0, 0.0034) + dotAt(c, 0.01));
  return clamp(h, 0.0, 1.0);
}`

const CUIRASS: PaintSpec = {
  paint: /* glsl */ `
  ${PUNCH}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.86, 0.87, 0.89) * (0.92 + 0.1 * fbm(p * 30.0));
    float d = punch(p);
    // the rolled top edge a little duller and darker (it caught the room's lights as white slivers round the armholes)
    float edge = 1.0 - smoothstep(0.008, 0.022, abs(aboveTop(p)));
    return vec4(col * (1.0 - 0.22 * d) * (1.0 - 0.2 * edge), 0.38 + 0.12 * d + 0.3 * edge);
  }`,
  // (bump comes after paint in the shader, so it can use punch())
  bump: /* glsl */ `float bump(vec3 p) { return -0.0014 * punch(p); }`,
  metalness: 0.88,
  envIntensity: 0.95,
}

/** the rodela: punched tin, rings of dimples round the boss and rays between them, no emblem */
const SH = shieldRest()
const SHIELD: PaintSpec = {
  paint: /* glsl */ `
  ${PUNCH}
  float rings(vec3 p) {
    vec3 q = p - ${v3(SH.c)};
    vec2 s = vec2(dot(q, ${v3(SH.u)}), dot(q, ${v3(SH.v)}));
    float r = length(s);
    float a = atan(s.y, s.x);
    float face = step(0.012, dot(q, ${v3(SH.n)}));
    float h = row(a * 0.058, r - 0.058, 0.058 * 6.2832 / 16.0, 0.0042);
    h += row(a * 0.105, r - 0.105, 0.105 * 6.2832 / 30.0, 0.0038);
    h += row(a * 0.172, r - 0.172, 0.172 * 6.2832 / 52.0, 0.0038);
    h += row(a * 0.2, r - 0.2, 0.2 * 6.2832 / 72.0, 0.0032);
    // twelve rays of dots between the inner rings and the outer ones
    float a12 = (fract(a / 6.2832 * 12.0 + 0.5) - 0.5) * 6.2832 / 12.0;
    h += step(0.118, r) * step(r, 0.16) * row(r, r * a12, 0.014, 0.0036);
    return face * clamp(h, 0.0, 1.0);
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(SH.c)};
    float back = step(dot(q, ${v3(SH.n)}), 0.004);
    vec3 col = vec3(0.86, 0.87, 0.89) * (0.92 + 0.1 * fbm(p * 30.0)) * (1.0 - 0.25 * back);
    float d = rings(p);
    return vec4(col * (1.0 - 0.22 * d), 0.34 + 0.12 * d);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return -0.0013 * rings(p); }`,
  metalness: 0.88,
  envIntensity: 0.95,
}

/** the doublet's faded slate cloth, quilted in a diamond grid */
const QUILT = /* glsl */ `
vec3 quilt(vec3 p) {
  vec3 col = ${vec3(SLATE)} * (0.9 + 0.12 * fbm(p * 50.0));
  float u = (p.y + p.z * 0.8 + p.x * 0.5) * 42.0;
  float v = (p.y - p.z * 0.8 - p.x * 0.5) * 42.0;
  float line = max(fill(abs(fract(u) - 0.5) * 0.024 - 0.0105), fill(abs(fract(v) - 0.5) * 0.024 - 0.0105));
  return col * (1.0 - 0.18 * line);
}`

const DOUBLET: PaintSpec = { paint: /* glsl */ `${QUILT}\nvec4 paint(vec3 p, vec3 n) { return vec4(quilt(p), 0.9); }` }

/** the sleeves: quilted slate, a gold piping round the cuff */
const SLEEVE: PaintSpec = {
  paint: /* glsl */ `
  ${QUILT}
  ${sleeveBand(UNTIL, 0.03)}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = quilt(p);
    // a gold piping just above the cuff
    vec3 b = sleeveBand(p);
    col = mix(col, ${vec3(GOLD)}, b.x * step(0.3, b.z) * step(b.z, 0.72));
    return vec4(col, 0.9);
  }`,
}

const WHITE = /* glsl */ `vec3 linen(vec3 p) { return vec3(0.96, 0.94, 0.9) * (0.94 + 0.06 * fbm(p * 80.0)); }`
/** the ruff: starched white linen, the folds' hollows faintly grey */
const RUFF_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${WHITE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(RUFF.c)};
    float th = atan(q.z, q.x);
    float fold = 0.5 + 0.5 * cos(th * ${f(RUFF.pleats)});
    float rim = smoothstep(${f(RUFF.R + 0.02)}, ${f(RUFF.R + 0.045)}, length(q.xz));
    return vec4(linen(p) * (0.86 + 0.14 * fold) * (1.0 - 0.04 * rim), 0.85);
  }`,
}
const CUFF: PaintSpec = { paint: /* glsl */ `${WHITE}\nvec4 paint(vec3 p, vec3 n) { return vec4(linen(p), 0.85); }` }
/** the lace frill: starched white linen, shaded only by its folds; drawn from both sides (it's an open sheet) */
const LACE: PaintSpec = { paint: /* glsl */ `${WHITE}\nvec4 paint(vec3 p, vec3 n) { return vec4(linen(p), 0.8); }` }
const doubleSided = <M extends THREE.Material>(m: M) => {
  m.side = THREE.DoubleSide
  return m
}

/** paned breeches: slate and faded gold panes between the ribs, a dark waistband and hem bands */
const BREECHES: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float s = sign(p.z + 1e-4);
    float a = atan(p.z - s * 0.1, p.x);
    float k = floor(a * ${f(PANES)} / 6.2832 + 0.5);
    float pane = mod(k + 20.0, 2.0);
    vec3 col = mix(${vec3(SLATE)} * 0.9, ${vec3(GOLD)}, pane) * (0.9 + 0.12 * fbm(p * 60.0));
    // the pane's edges, stitched darker
    float e = abs(fract(a * ${f(PANES)} / 6.2832 + 0.5) - 0.5);
    col *= 1.0 - 0.25 * smoothstep(0.43, 0.49, e);
    // the waistband and the hem bands
    float bands = max(step(0.855, p.y), step(p.y, ${f(BREECH_HEM + 0.03)}));
    col = mix(col, ${vec3(SLATE)} * 0.62, bands);
    return vec4(col, 0.88);
  }`,
}

/** the hose: an oatmeal knit, ribbed */
const HOSE: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float s = sign(p.z + 1e-4);
    float a = atan(p.z - s * 0.1, p.x);
    vec3 col = vec3(0.86, 0.81, 0.7) * (0.93 + 0.07 * sin(a * 36.0)) * (0.95 + 0.06 * fbm(p * 90.0));
    return vec4(col, 0.92);
  }`,
}

/** the boots: brown leather, a darker sole and heel, the bucket top's lining tan, creases at the ankle */
const BOOT: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float s = sign(p.z + 1e-4);
    vec3 col = vec3(0.45, 0.28, 0.16) * (0.9 + 0.14 * fbm(p * 30.0));
    col *= 0.94 + 0.06 * sin(p.y * 120.0 + fbm(p * 12.0) * 6.0) * step(0.1, p.y) * step(p.y, 0.2);
    // sole and heel block
    col = mix(col, vec3(0.2, 0.13, 0.08), step(p.y, 0.026));
    // inside the bucket top: the lining (faces point in toward the leg)
    vec2 r = vec2(p.x, p.z - s * 0.1);
    float inward = step(dot(normalize(r), n.xz), -0.2) * step(0.33, p.y);
    col = mix(col, vec3(0.72, 0.55, 0.36), inward);
    // a paler turned-down edge at the top
    col = mix(col, col * 1.25, step(${f(0.39)}, p.y) * (1.0 - inward));
    return vec4(col, 0.55);
  }`,
  envIntensity: 0.5,
}

/** the lance: an ash shaft, its grain running along it */
const LANCE: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float g = sin((p.x * 0.5 + p.y) * 50.0 + fbm(p * vec3(30.0, 5.0, 30.0)) * 10.0);
    return vec4(vec3(0.6, 0.4, 0.22) * (0.88 + 0.1 * g) * (0.93 + 0.1 * fbm(p * 90.0)), 0.55);
  }`,
  envIntensity: 0.4,
}
const GRIP: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float w = step(0.5, fract((p.x + p.y * 1.3 + p.z) * 70.0)); return vec4(vec3(0.34, 0.2, 0.11) * (0.86 + 0.16 * w), 0.6); }`,
}

/** `head`: the head option (./heads); its own materials are added to the figure's */
export function materials(env: THREE.Texture | null, head: HeadKey = 'A'): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const grey = P(GREY_SPEC)
  const pennant = new THREE.MeshStandardMaterial({ color: RED, roughness: 0.7, side: THREE.DoubleSide })
  const plume = plainMaterial(RED, 0.75)
  return {
    eyes,
    mats: {
      skin: plainMaterial(SKIN, 0.7),
      doublet: P(DOUBLET),
      sleeve: P(SLEEVE),
      cuff: P(CUFF),
      lace: doubleSided(P(LACE)),
      cuirass: P(CUIRASS),
      ruff: P(RUFF_SPEC),
      breeches: P(BREECHES),
      hose: P(HOSE),
      boot: P(BOOT),
      mask: P(MASK),
      lid: P(MASK),
      eye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
      hair: grey,
      grey,
      helmet: P(HELMET),
      plume,
      lance: P(LANCE),
      grip: P(GRIP),
      tin: plainMaterial('#d9dbde', 0.26, 0.9, env, 1.15),
      pennant,
      shield: P(SHIELD),
      ...(head === 'A' ? {} : HEAD_PAINTS[head](env, eyes)),
    },
  }
}
