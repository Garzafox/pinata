// PROTOTYPE — throwaway look test (see ./quijote.ts): Don Quijote's materials. As for the other humans
// (../../humano/paint.ts), every pattern is a branch-free GLSL function of the rest-pose position: punched tin (the
// breastplate, the shield), a faded slate doublet, paned breeches, knitted hose, leather boots, the lance. The head's
// own materials (the carved wood, the eyes, the basin) are ./headPaint.ts.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import { SKIN_WOOD, headMaterials } from './headPaint'
import { BREECH_HEM, PANES, PLATE, RUFF, UNTIL, shieldRest } from './quijote'

const f = (x: number) => x.toFixed(4)
/** a hex colour as the paint's sRGB vec3 (the material takes it back to linear) */
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const SLATE = '#6a7b92'
const GOLD = '#c19a52'
const RED = '#c8322c'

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

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const pennant = new THREE.MeshStandardMaterial({ color: RED, roughness: 0.7, side: THREE.DoubleSide })
  return {
    eyes,
    mats: {
      // his bare skin carved and painted like his face
      skin: P(SKIN_WOOD),
      doublet: P(DOUBLET),
      sleeve: P(SLEEVE),
      cuff: P(CUFF),
      lace: doubleSided(P(LACE)),
      cuirass: P(CUIRASS),
      ruff: P(RUFF_SPEC),
      breeches: P(BREECHES),
      hose: P(HOSE),
      boot: P(BOOT),
      lance: P(LANCE),
      grip: P(GRIP),
      tin: plainMaterial('#d9dbde', 0.26, 0.9, env, 1.15),
      pennant,
      shield: P(SHIELD),
      ...headMaterials(env, eyes),
    },
  }
}
