// PROTOTYPE — throwaway look test (see ./alebrijero.ts): the Alebrijero's materials. Every pattern is a branch-free
// GLSL function of the rest position (see ../../humano/paint.ts). The mask is painted copal wood, satin, never
// lacquered: a hot orange ground with Oaxacan fine patterning (rows of dots, thin black lines, little triangles,
// scallops) in turquoise, black, white and yellow, kept to bands along the snout's sides, rims round the eyes, the
// horns, the crest and a band round the back; the face itself stays plain. The painted eyes glance and blink (uLook,
// uBlink, driven by the stage).
import * as THREE from 'three'
import type { V3 } from '../../paper/sdf'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { APRON, EYES, HORN_C, MASK, MASK_XF, blockRest } from './alebrijero'

const f = (x: number) => x.toFixed(4)
const v3 = (p: V3) => `vec3(${p.map(f).join(', ')})`

// the palette, shared by the mask's pieces
export const PALETTE = /* glsl */ `
const vec3 ORANGE = vec3(0.95, 0.4, 0.1);
const vec3 TURQ = vec3(0.07, 0.64, 0.63);
const vec3 BLK = vec3(0.06, 0.045, 0.045);
const vec3 WHT = vec3(0.97, 0.94, 0.86);
const vec3 YEL = vec3(0.99, 0.77, 0.16);
const vec3 MAG = vec3(0.86, 0.14, 0.45);
/** back to the mask's modelled coordinates (it's enlarged about a point near the crown) */
vec3 un(vec3 p) { return (p - ${v3(MASK_XF.o)}) / ${f(MASK_XF.s)} + ${v3(MASK_XF.o)}; }
/** painted copal: the ground colour with a little grain */
vec3 wood(vec3 p, vec3 c) { return c * (0.93 + 0.09 * fbm(p * 9.0)) * (0.97 + 0.03 * sin(p.y * 170.0 + fbm(p * 6.0) * 8.0)); }
/** a row of round dots along u (period, radius), dv across */
float dots(float u, float dv, float period, float rad) { return fill(length(vec2((fract(u / period) - 0.5) * period, dv)) - rad); }
/** ringed segments along a winding (the horns, the topper's curl): ang runs along it; x: segment id, y: 0…1 within */
vec2 seg(float ang, float perTurn) { float s = ang * perTurn / 6.2832; return vec2(floor(s), fract(s)); }
`
export const WOOD = { envIntensity: 0.25 }
export const bumpWood = `float bump(vec3 p) { return 0.0004 * sin(p.y * 170.0 + fbm(p * 6.0) * 8.0) + 0.0006 * fbm(p * 40.0); }`

const eye = EYES[0]!
const [EX, EY, EZ] = eye.c
const EP = eye.p
const EN = eye.n

export const mask: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  vec4 paint(vec3 p0, vec3 n) {
    vec3 p = un(p0);
    vec3 col = wood(p, ORANGE);
    float sz = sign(p.z);
    float az = abs(p.z);
    // ── the snout's sides: a turquoise band, black-edged, with a row of white dots, eye to nostril
    float onSide = smoothstep(0.35, 0.55, abs(n.z)) * step(0.17, p.x) * step(p.x, 0.315);
    float v = (p.y - 1.458 + 0.1 * (p.x - 0.2)) / 0.03;
    float band = onSide * step(0.0, v) * step(v, 1.0);
    col = mix(col, TURQ, band);
    col = mix(col, BLK, onSide * (fill(abs(v) - 0.1) + fill(abs(v - 1.0) - 0.1)) * step(-0.3, v) * step(v, 1.3));
    col = mix(col, WHT, band * dots(p.x, (v - 0.5) * 0.03, 0.017, 0.0042));
    // ── round the eyes: a ring of black dots just outside the carved rims, measured in each eye's own plane
    vec3 en = normalize(vec3(${f(EN[0])}, ${f(EN[1])}, sz * ${f(EN[2])}));
    vec3 eq = p - vec3(${f(EP[0])}, ${f(EP[1])}, sz * ${f(EP[2])});
    float along = dot(eq, en);
    vec3 ein = eq - en * along;
    vec3 eup = normalize(vec3(0.0, 1.0, 0.0) - en * en.y);
    float er = length(ein);
    float ea = atan(dot(ein, cross(en, eup)), dot(ein, eup));
    col = mix(col, BLK, step(abs(along), 0.03) * step(cos(ea), 0.2) * dots(ea * 0.068, er - 0.068, 6.2832 * 0.068 / 20.0, 0.0036));
    // ── cheeks: a small yellow-and-turquoise flower each side, below and out from the eye
    vec2 ck = vec2(p.y - 1.478, az - 0.128);
    float ckr = length(ck);
    float petal = ckr - (0.014 + 0.006 * cos(atan(ck.y, ck.x) * 6.0));
    float cheek = step(0.07, p.x) * step(0.3, n.x);
    col = mix(col, TURQ, cheek * fill(petal));
    col = mix(col, YEL, cheek * fill(ckr - 0.0065));
    // ── the grin: dark inside the carved slot, black lips along its edges
    float ga = atan(p.z, p.x - ${f(MASK.grin.cx)});
    float gy = p.y - (${f(MASK.grin.y)} + ${f(MASK.grin.curl)} * ga * ga);
    float gr = 0.0125 - 0.004 * abs(ga / ${f(MASK.grin.halfAngle)});
    float onGrin = step(abs(ga), ${f(MASK.grin.halfAngle + 0.06)}) * step(0.16, p.x);
    col = mix(col, vec3(0.3, 0.03, 0.05), onGrin * fill(abs(gy) - gr * 0.85));
    col = mix(col, BLK, onGrin * fill(abs(abs(gy) - gr * 1.05) - 0.0035));
    // ── the nostrils: black pits in a turquoise ring
    vec3 nq = p - vec3(${f(MASK.nostril.c[0])}, ${f(MASK.nostril.c[1])}, sz * ${f(MASK.nostril.c[2])});
    float nd = length(nq * vec3(0.75, 1.0, 1.0));
    col = mix(col, TURQ, fill(abs(nd - 0.019) - 0.004));
    col = mix(col, BLK, fill(nd - 0.0145));
    // ── round the back: a black band of white triangles, turquoise scallops above with yellow dots
    float bk = step(p.x, -0.005);
    float u = atan(p.z, -(p.x - 0.02)) * 0.165;
    float vb = (p.y - 1.425) / 0.028;
    float onB = bk * step(0.0, vb) * step(vb, 1.0);
    col = mix(col, BLK, onB);
    col = mix(col, WHT, onB * teeth(u, vb - 0.12, 0.022, 0.7));
    float sc = length(vec2((fract(u / 0.03) - 0.5) * 0.03, p.y - 1.453)) - 0.015;
    float onS = bk * step(1.453, p.y) * step(p.y, 1.475);
    col = mix(col, TURQ, onS * fill(sc));
    col = mix(col, YEL, onS * fill(length(vec2((fract(u / 0.03) - 0.5) * 0.03, p.y - 1.46)) - 0.0035));
    col = mix(col, BLK, bk * fill(abs(p.y - 1.479) - 0.0018) * step(p.y, 1.49));
    // a thin black line round the mask's lower edge
    col = mix(col, BLK, fill(p.y - 1.372) * step(p.x, 0.12));
    return vec4(col, 0.6);
  }`,
  bump: bumpWood,
}

// the horns and the topper's curl: ringed segments, turquoise and yellow between thin black rings, dots on the yellow
export const hornLike = (ground: string, alt: string, dotCol: string, perTurn: number, centre: string, uAxis: string) => /* glsl */ `
  vec3 winding(vec3 p, float ang) {
    vec2 s = seg(ang, ${perTurn.toFixed(1)});
    float odd = mod(s.x, 2.0);
    vec3 col = wood(p, mix(${ground}, ${alt}, odd));
    vec2 c = cell(p * 110.0);
    col = mix(col, ${dotCol}, odd * fill(c.x - 0.2));
    col = mix(col, BLK, fill((0.5 - abs(s.y - 0.5)) - 0.07));
    return col;
  }
  vec2 windAng(vec3 p) { vec3 q = p - ${centre}; return vec2(atan(q.y, dot(q, ${uAxis})), length(vec2(q.y, dot(q, ${uAxis})))); }
`

export const horn: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  ${hornLike('TURQ', 'YEL', 'BLK', 16, v3(HORN_C), 'vec3(1.0, 0.0, 0.0)')}
  vec4 paint(vec3 p0, vec3 n) {
    vec3 p = un(p0);
    return vec4(winding(p, windAng(p).x), 0.6);
  }`,
  bump: bumpWood,
}

const T = MASK.topper
const spiralC: V3 = [T.c[0] + T.u[0] * T.R0, T.c[1], T.c[2] + T.u[2] * T.R0]
export const topper: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  ${hornLike('ORANGE', 'TURQ', 'WHT', 14, v3(spiralC), v3(T.u))}
  vec4 paint(vec3 p0, vec3 n) {
    vec3 p = un(p0);
    vec2 w = windAng(p);
    vec3 col = winding(p, w.x);
    // the stalk (below the curl, behind it): yellow with black rings
    vec3 q = p - ${v3(spiralC)};
    float stalk = step(q.y, -0.012) * step(dot(q, ${v3(T.u)}), -0.058);
    vec3 st = wood(p, YEL);
    st = mix(st, BLK, fill(abs(fract(p.y * 28.0) - 0.5) - 0.07));
    col = mix(col, st, stalk);
    return vec4(col, 0.6);
  }`,
  bump: bumpWood,
}

export const fin: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  vec4 paint(vec3 p0, vec3 n) {
    vec3 p = un(p0);
    float q = length((p - ${v3(MASK.head.c)}) / ${v3(MASK.head.r)}) - 1.0;
    vec3 col = wood(p, mix(TURQ, YEL, step(0.2, q)));
    col = mix(col, BLK, fill(abs(q - 0.2) - 0.02));
    col = mix(col, WHT, step(q, 0.18) * fill(cell(p * 120.0).x - 0.19));
    // a black edge round each flame
    col = mix(col, BLK, smoothstep(0.45, 0.25, abs(n.z)));
    return vec4(col, 0.6);
  }`,
  bump: bumpWood,
}

export const rim: PaintSpec = {
  ...WOOD,
  paint: /* glsl */ `
  ${PALETTE}
  vec4 paint(vec3 p0, vec3 n) {
    vec3 p = un(p0);
    vec2 e = vec2(p.y - ${f(EP[1])}, abs(p.z) - ${f(EP[2])});
    float a = atan(e.y, e.x);
    vec3 col = wood(p, YEL);
    col = mix(col, BLK, fill(abs(fract(a * 20.0 / 6.2832) - 0.5) - 0.1) * 0.9);
    return vec4(col, 0.6);
  }`,
}

const eyeN = eye.n
export const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  ...WOOD,
  uniforms,
  paint: /* glsl */ `
  ${PALETTE}
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p0, vec3 n) {
    vec3 p = un(p0);
    float sz = sign(p.z);
    vec3 c = vec3(${f(EX)}, ${f(EY)}, sz * ${f(EZ)});
    vec3 n0 = normalize(vec3(${f(eyeN[0])}, ${f(eyeN[1])}, sz * ${f(eyeN[2])}));
    vec3 fw = normalize(mix(n0, vec3(1.0, -0.05, 0.0), 0.65));
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) - fw * fw.y);
    vec3 sd = cross(fw, up);
    vec3 d = normalize(p - c);
    vec3 L = normalize(fw + sd * uLook.x * 0.45 + up * uLook.y * 0.3);
    float k = dot(d, L);
    vec3 col = vec3(0.98, 0.96, 0.9);
    col = mix(col, BLK, fill(0.855 - k));
    col = mix(col, TURQ, fill(0.87 - k));
    col = mix(col, BLK, fill(0.95 - k));
    col = mix(col, vec3(1.0), fill(0.992 - dot(d, normalize(L + up * 0.22 - sd * 0.12))));
    // the lid: wood above its edge, a black line along it
    float ly = dot(d, normalize(vec3(0.0, 1.0, 0.0) - n0 * n0.y));
    float edge = mix(0.66, -1.05, uBlink);
    col = mix(col, wood(p, ORANGE), fill(edge - ly));
    col = mix(col, BLK, fill(abs(ly - edge) - 0.05));
    return vec4(col, 0.45);
  }`,
})

// ── the clothes ──────────────────────────────────────────────────────────────────────────────────────────────────
export const PLAID = /* glsl */ `
  float stripe(float x, float period, float w) { return fill(abs((fract(x / period) - 0.5) * period) - w); }
  vec3 plaid(vec3 p, float u, float v) {
    vec3 col = vec3(0.23, 0.44, 0.72) * (0.93 + 0.08 * fbm(p * 60.0));
    vec3 navy = vec3(0.08, 0.13, 0.3);
    col = mix(col, navy, 0.55 * stripe(u, 0.064, 0.013));
    col = mix(col, navy, 0.55 * stripe(v, 0.064, 0.013));
    col = mix(col, vec3(0.97, 0.88, 0.5), 0.85 * max(stripe(u + 0.032, 0.064, 0.0016), stripe(v + 0.032, 0.064, 0.0016)));
    col = mix(col, vec3(0.9, 0.25, 0.2), 0.8 * max(stripe(u + 0.016, 0.064, 0.001), stripe(v + 0.016, 0.064, 0.001)));
    return col;
  }`

export const shirt: PaintSpec = {
  paint: /* glsl */ `
  ${PLAID}
  vec4 paint(vec3 p, vec3 n) { return vec4(plaid(p, atan(p.z, p.x) * 0.16, p.y), 0.92); }`,
}

export const sleeve: PaintSpec = {
  paint: /* glsl */ `
  ${PLAID}
  vec4 paint(vec3 p, vec3 n) {
    float s = sign(p.z);
    vec3 sh = vec3(-0.012, 1.2, 0.18 * s);
    vec3 dir = normalize(vec3(-0.028, -0.22, 0.112 * s));
    vec2 ra = ringUV(p, sh, dir);
    vec3 col = plaid(p, ra.x * 0.058 * s, ra.y);
    // the rolled cuff shows the cloth's paler back
    col = mix(col, col * 0.55 + 0.42, step(0.228, ra.y));
    return vec4(col, 0.92);
  }`,
}

export const pants: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.37, 0.26, 0.18) * (0.88 + 0.16 * fbm(p * 45.0));
    col *= 0.94 + 0.06 * sin((p.y + p.x * 0.7 + p.z * 0.7) * 650.0);
    col = mix(col, col * 0.78, step(p.y, 0.17));
    return vec4(col, 0.93);
  }`,
}

const boot: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.66, 0.38, 0.17) * (0.86 + 0.18 * fbm(p * 22.0));
    float zc = abs(p.z) - 0.1;
    // laces across the front of the shaft
    float front = step(0.03, p.x) * step(0.07, p.y) * step(p.y, 0.185);
    col = mix(col, vec3(0.25, 0.14, 0.08), front * fill(abs(zc) - 0.024) * 0.35);
    col = mix(col, vec3(0.93, 0.86, 0.7), front * fill(abs(zc) - 0.018) * fill(abs(fract(p.y * 55.0) - 0.5) - 0.13));
    col = mix(col, col * 0.6, step(0.182, p.y));
    col = mix(col, vec3(0.16, 0.1, 0.07), step(p.y, 0.029));
    return vec4(col, 0.55);
  }`,
}

const apron: PaintSpec = {
  paint: /* glsl */ `
  float stitch(float d, float along) { return fill(abs(d) - 0.0018) * step(0.45, fract(along * 80.0)); }
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.89, 0.8, 0.62) * (0.92 + 0.1 * fbm(p * 50.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0));
    vec3 brown = vec3(0.47, 0.29, 0.16);
    vec3 thread = vec3(0.62, 0.36, 0.18);
    float skirt = step(p.y, ${f(APRON.top)});
    // the skirt: a binding round its edge, two stitched pockets and a loop
    float bottom = fill(p.y - ${f(APRON.bottom + 0.012)});
    float sideEdge = fill(p.x - ${f(APRON.cutX + 0.012)});
    col = mix(col, brown, skirt * max(bottom, sideEdge));
    vec2 pk = vec2(abs(p.z) - 0.085, p.y - 0.64);
    float pd = sdBox2(pk, vec2(0.058, 0.06));
    col = mix(col, thread, skirt * step(0.05, p.x) * stitch(pd, pk.x + pk.y));
    col = mix(col, thread, skirt * step(0.05, p.x) * stitch(p.y - 0.692, p.z) * step(pd, 0.0));
    // the bib: straps in brown, a stitched pocket
    float strap = fill(abs(abs(p.z) - 0.108) - 0.019) * (step(1.148, p.y) + step(p.x, 0.035));
    col = mix(col, brown, (1.0 - skirt) * min(strap, 1.0));
    vec2 bq = vec2(p.y - 1.02, p.z - 0.028);
    float bd = sdBox2(bq, vec2(0.042, 0.056));
    col = mix(col, thread, (1.0 - skirt) * step(0.1, p.x) * stitch(bd, bq.x + bq.y));
    col = mix(col, brown, (1.0 - skirt) * step(0.1, p.x) * fill(abs(p.y - 1.064) - 0.004) * step(abs(p.z - 0.028), 0.062));
    return vec4(col, 0.95);
  }`,
}

const scarf: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.74, 0.08, 0.1) * (0.93 + 0.08 * fbm(p * 60.0));
    vec2 c = cell(p * 70.0);
    col = mix(col, vec3(0.98, 0.95, 0.9), fill(c.x - 0.16) * step(0.35, c.y));
    return vec4(col, 0.85);
  }`,
}

const B = blockRest()
const block: PaintSpec = {
  paint: /* glsl */ `
  ${PALETTE}
  vec4 paint(vec3 p, vec3 n) {
    float u = dot(p - ${v3(B.c)}, ${v3(B.x)});
    vec3 raw = vec3(0.9, 0.78, 0.58) * (0.9 + 0.12 * fbm(p * 90.0));
    raw *= 0.96 + 0.04 * sin(u * 700.0);
    vec3 painted = MAG * (0.93 + 0.08 * fbm(p * 60.0));
    painted = mix(painted, YEL, fill(cell(p * 260.0).x - 0.2));
    float t = smoothstep(0.004, 0.012, u);
    return vec4(mix(raw, painted, t), 0.65);
  }`,
}

const handle: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = vec3(0.55, 0.32, 0.16) * (0.85 + 0.2 * fbm(vec3(p.x * 400.0, p.y * 60.0, p.z * 60.0))); return vec4(c, 0.5); }`,
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.32, metalness: 0.9, envMap: env, envMapIntensity: 1, side: THREE.DoubleSide })
  return {
    eyes,
    mats: {
      skin: plainMaterial('#a86b45', 0.62),
      shirt: P(shirt),
      sleeve: P(sleeve),
      pants: P(pants),
      boot: P(boot),
      apron: P(apron),
      strap: plainMaterial('#7a4a28', 0.85),
      pencil: plainMaterial('#e8b21e', 0.45),
      lead: plainMaterial('#e3c49a', 0.6),
      shaving: plainMaterial('#f0d6a2', 0.7),
      scarf: P(scarf),
      mask: P(mask),
      eye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
      rim: P(rim),
      fang: plainMaterial('#f5efe0', 0.5),
      horn: P(horn),
      fin: P(fin),
      topper: P(topper),
      handle: P(handle),
      steel,
      block: P(block),
    },
  }
}
