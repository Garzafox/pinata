// PROTOTYPE — throwaway look test (see ./quijote.ts): Don Quijote's materials. As for the other humans
// (../../humano/paint.ts), every pattern is a branch-free GLSL function of the rest-pose position: the mask's pale
// ochre carved wood in a matte satin (hollow cheeks and sockets shaded, the furrows darkened), the eyes that gaze up
// and glance and blink (uniforms), grey carved hair, Mambrino's hammered brass basin, punched tin (the breastplate, the
// shield, Mambrino's basin), a faded slate doublet, paned breeches, knitted hose, leather boots, the lance.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import { BASIN, BREECH_HEM, EYE_Y, EYE_Z, PANES, PLATE, RUFF, UNTIL, shieldRest } from './quijote'

const f = (x: number) => x.toFixed(4)
/** a hex colour as the paint's sRGB vec3 (the material takes it back to linear) */
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const OCHRE = '#ecd09e'
const SHADE = '#b98d57'
const ROSE = '#e39a7a'
const SLATE = '#6a7b92'
const GOLD = '#c19a52'
const RED = '#c8322c'
const GREY = '#c2beb6'

/** the mask: pale ochre carved wood, satin. Features are carved; the paint only colours and shades them. */
const MASK: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(OCHRE)} * (0.95 + 0.07 * fbm(p * 9.0));
    // the grain, faint under the paint
    col *= 0.975 + 0.025 * sin(p.y * 160.0 + fbm(p * 6.0) * 9.0);
    float front = smoothstep(0.05, 0.12, p.x);
    // the hollows under the cheekbones, shaded
    float hol = 1.0 - smoothstep(0.25, 1.0, length(vec3(p.x - 0.14, p.y - 1.462, abs(p.z) - 0.09) / vec3(0.05, 0.06, 0.045)));
    col = mix(col, ${vec3(SHADE)}, 0.5 * hol);
    // a soft shadow round the sockets, deeper toward the outer corners (tired, dreamy)
    vec2 eo = vec2(p.y - ${f(EYE_Y)}, abs(p.z) - ${f(EYE_Z)} - 0.006);
    float ring = 1.0 - smoothstep(0.6, 1.15, length(eo / vec2(0.042, 0.055)));
    col = mix(col, ${vec3(SHADE)} * 0.9, front * 0.55 * ring * (0.7 + 0.3 * smoothstep(-0.02, 0.03, eo.y * -1.0 + abs(p.z) - 0.05)));
    // a warm nose tip and a touch on the cheekbones
    float nz = length(vec3(p.x - 0.236, p.y - 1.486, p.z) / vec3(0.03, 0.028, 0.028));
    col = mix(col, ${vec3(ROSE)}, 0.4 * (1.0 - smoothstep(0.3, 1.0, nz)));
    float cb = length(vec2(p.y - 1.528, abs(p.z) - 0.1) / vec2(0.026, 0.032));
    col = mix(col, ${vec3(ROSE)}, front * 0.25 * (1.0 - smoothstep(0.2, 1.0, cb)));
    // the furrows across the forehead, darkened in their grooves
    float w1 = 1.0 - pow(p.z / 0.075, 2.0);
    float w2 = 1.0 - pow(p.z / 0.06, 2.0);
    float f1 = step(0.0, w1) * fill(abs(p.y - 1.695 - 0.014 * w1) - 0.0028);
    float f2 = step(0.0, w2) * fill(abs(p.y - 1.72 - 0.014 * w2) - 0.0028);
    col = mix(col, ${vec3(SHADE)} * 0.85, 0.55 * front * max(f1, f2));
    // the ears' cups, a little darker where they face forward
    float cup = step(0.1, abs(p.z) - 0.02) * smoothstep(0.66, 0.8, abs(n.z)) * step(p.x, 0.06);
    col = mix(col, ${vec3(SHADE)}, 0.35 * cup);
    return vec4(col, 0.64);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0004 * sin(p.y * 160.0 + fbm(p * 6.0) * 9.0) + 0.0005 * fbm(p * 45.0); }`,
  envIntensity: 0.22,
}

/** the eyeballs: a big hazel iris gazing up (dreamy) and glancing (uLook); heavy lids drooping at the outer corners */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, 0.36 + 0.22 * uLook.y, 0.1 * sd + 0.38 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.97, 0.95, 0.9);
    col = mix(col, vec3(0.42, 0.33, 0.16), fill(di - 0.56));
    col = mix(col, vec3(0.3, 0.22, 0.1), fill(di - 0.56) * smoothstep(0.2, 0.5, di));
    col = mix(col, vec3(0.04), fill(di - 0.25));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.3, 0.25))) - 0.1));
    // the upper lid over the top of the iris, lower toward the outer corner (melancholy); a blink closes it
    float outer = clamp(n.z * sd, 0.0, 1.0);
    float up = 0.52 - 0.3 * outer - 1.7 * uBlink;
    float upper = fill(up - n.y);
    float lower = fill(n.y + 0.6 - 0.12 * outer);
    col = mix(col, ${vec3(OCHRE)} * 0.93, max(upper, lower));
    col = mix(col, vec3(0.22, 0.14, 0.09), fill(abs(n.y - up) - 0.05) * step(0.1, n.x));
    return vec4(col, mix(0.2, 0.64, max(upper, lower)));
  }`,
  clearcoat: 0.5,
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
  const grey = P(GREY_SPEC)
  const pennant = new THREE.MeshStandardMaterial({ color: RED, roughness: 0.7, side: THREE.DoubleSide })
  const plume = plainMaterial(RED, 0.75)
  return {
    eyes,
    mats: {
      skin: plainMaterial('#e3bd93', 0.62),
      doublet: P(DOUBLET),
      sleeve: P(SLEEVE),
      cuff: P(CUFF),
      cuirass: P(CUIRASS),
      ruff: P(RUFF_SPEC),
      breeches: P(BREECHES),
      hose: P(HOSE),
      boot: P(BOOT),
      mask: P(MASK),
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
    },
  }
}
