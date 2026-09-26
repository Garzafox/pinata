// PROTOTYPE — throwaway look test (see ./mariposa.ts): Mariposa's materials. The monarch's wing plan (the garden's
// monarca: orange panes burnt by the root, smooth black veins, a black border with a row of white dots, a black apex
// with two pale spots) is one GLSL pattern of plan coordinates (WING_GLSL, exported for the head options to paint
// with), used on the costume's paper plates. The head's materials are its option's (./heads/<key>.paint.ts). Cloth: a black top and puff sleeves printed with white dots, an orange tutu printed like a
// wing, white socks, patent Mary Janes. Every pattern is branch-free, measured along the curve.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import { joints, upperArmDir } from '../../humano/body'
import type { V3 } from '../../paper/sdf'
import { HEAD_PAINTS } from './heads/paints'
import { HEAD_KEYS, type HeadKey } from './heads/index'
import { FORE, FORE_VEINS, HIND, HIND_VEINS, ROOT, SKIRT, SZ, SLEEVE_UNTIL, TIERS, type Tier, WINGS, spline, wingAxes } from './mariposa'

type P2 = [number, number]
const f = (x: number) => x.toFixed(4)
const v3 = (p: V3) => `vec3(${p.map(f).join(', ')})`
const v2 = (p: P2) => `vec2(${f(p[0])}, ${f(p[1])})`

// the garden monarca's palette (../../monarca/monarca.ts PALETTE)
const ORANGE = 'vec3(0.961, 0.604, 0.122)'
const BURNT = 'vec3(0.878, 0.439, 0.102)'
const INK = 'vec3(0.169, 0.145, 0.133)'
const WHITE = 'vec3(0.965, 0.945, 0.894)'
const APRICOT = 'vec3(0.976, 0.78, 0.494)'

// ── the wing pattern, in the monarca's plan coordinates (x toward the head, s out from the body) ──────────────────
/** a closed polygon's GLSL: (signed distance, the outline's outward normal there, arc length round it) */
function polyGlsl(name: string, pts: P2[]) {
  const n = pts.length
  return /* glsl */ `
const vec2 ${name}[${n}] = vec2[${n}](${pts.map(v2).join(', ')});
vec4 ${name}_info(vec2 p) {
  float d = 1e9; float sg = 1.0; vec2 nq = vec2(0.0); float arc = 0.0; float cum = 0.0;
  for (int i = 0; i < ${n}; i++) {
    vec2 a = ${name}[i];
    vec2 b = ${name}[(i + ${n - 1}) % ${n}];
    vec2 e = b - a;
    vec2 w = p - a;
    float L = length(e);
    float h = clamp(dot(w, e) / (L * L), 0.0, 1.0);
    vec2 q = w - e * h;
    float dd = dot(q, q);
    float better = step(dd, d);
    d = mix(d, dd, better);
    nq = mix(nq, q, better);
    arc = mix(arc, cum + (1.0 - h) * L, better);
    cum += L;
    bvec3 c = bvec3(p.y >= a.y, p.y < b.y, e.x * w.y > e.y * w.x);
    sg *= (all(c) || all(not(c))) ? -1.0 : 1.0;
  }
  float sd = sg * sqrt(d);
  return vec4(sd, normalize(nq + 1e-6) * sign(sd), arc);
}`
}
/** open polylines' GLSL: the distance to the nearest (the veins) */
function linesGlsl(name: string, lines: P2[][]) {
  const segs: [P2, P2][] = []
  for (const l of lines) for (let i = 1; i < l.length; i++) segs.push([l[i - 1]!, l[i]!])
  return /* glsl */ `
const vec4 ${name}[${segs.length}] = vec4[${segs.length}](${segs.map(([a, b]) => `vec4(${f(a[0])}, ${f(a[1])}, ${f(b[0])}, ${f(b[1])})`).join(', ')});
float ${name}_dist(vec2 p) {
  float d = 1e9;
  for (int i = 0; i < ${segs.length}; i++) {
    vec2 a = ${name}[i].xy;
    vec2 e = ${name}[i].zw - a;
    vec2 w = p - a;
    float h = clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, length(w - e * h));
  }
  return d;
}`
}

export const WING_GLSL = /* glsl */ `
${polyGlsl('FOREP', spline(FORE, 5, true))}
${polyGlsl('HINDP', spline(HIND, 5, true))}
${linesGlsl('FOREV', FORE_VEINS.map((v) => spline(v, 4, false)))}
${linesGlsl('HINDV', HIND_VEINS.map((v, i) => spline(v, 4, false).slice(0, i === 0 ? -1 : undefined)))}
const vec2 ROOT2 = ${v2(ROOT)};
const float EDGE_B = 0.036;
const float OUTER_B = 0.118;
const float DOT_INSET = 0.062;
const float DOT_GAP = 0.105;
/**
 * The forewing's colour at plan point q, and how much of it is there (1 inside its outline). vw: the veins' half-width
 * (wider where it's seen small), dr: the dots' radius.
 */
vec4 foreWing(vec2 q, float vw, float dr) {
  vec4 o = FOREP_info(q);
  float inset = -o.x;
  float rd = length(q - ROOT2);
  float border = EDGE_B + (OUTER_B - EDGE_B) * smoothstep(0.55, 0.85, rd) * (1.0 - smoothstep(0.2, 0.6, o.y));
  float apex = step(length(q - vec2(0.3, 1.13)), 0.3);
  vec3 col = mix(${BURNT}, ${ORANGE}, smoothstep(0.2, 0.42, rd));
  float black = max(fill(inset - border), apex * fill(inset - 0.17));
  black = max(black, fill(rd - 0.075));
  black = max(black, fill(FOREV_dist(q) - vw));
  col = mix(col, ${INK}, black);
  // the border's row of white dots, spaced round the outline, where the border is wide
  float da = (fract(o.w / DOT_GAP) - 0.5) * DOT_GAP;
  float dots = fill(length(vec2(da, inset - DOT_INSET)) - dr) * step(0.09, border) * (1.0 - apex);
  col = mix(col, ${WHITE}, dots);
  // two pale spots across the apex
  col = mix(col, ${APRICOT}, fill(length(q - vec2(0.25, 0.925)) - dr * 1.25));
  col = mix(col, ${WHITE}, fill(length(q - vec2(0.13, 1.045)) - dr * 1.25));
  return vec4(col, fill(o.x));
}
vec4 hindWing(vec2 q, float vw, float dr) {
  vec4 o = HINDP_info(q);
  float inset = -o.x;
  float rd = length(q - ROOT2);
  float border = EDGE_B + (OUTER_B - EDGE_B) * smoothstep(-0.6, -0.2, o.z);
  vec3 col = mix(${BURNT}, ${ORANGE}, smoothstep(0.15, 0.35, rd));
  float black = fill(inset - border);
  black = max(black, fill(rd - 0.075));
  black = max(black, step(q.y, 0.13) * 1.0);
  black = max(black, fill(HINDV_dist(q) - vw));
  col = mix(col, ${INK}, black);
  float da = (fract(o.w / DOT_GAP) - 0.5) * DOT_GAP;
  col = mix(col, ${WHITE}, fill(length(vec2(da, inset - DOT_INSET)) - dr) * step(0.09, border));
  return vec4(col, fill(o.x));
}
/** plan coordinates from a flat plane's (a out, b up), laid at size k turned up by phi (see toPlane) */
vec2 planOf(float a, float b, float k, float phi) {
  a /= k; b /= k;
  float c = cos(phi); float s = sin(phi);
  return vec2(-a * s + b * c, a * c + b * s) + ROOT2;
}
vec3 paperFibre(vec3 p) { return vec3(0.94 + 0.07 * fbm(p * 90.0)); }
`

/** the costume's paper plates: the pattern on both faces, the rim black (it's the wire's edge) */
function plateSpec(fore: boolean): PaintSpec {
  const { out } = wingAxes(1)
  return {
    paint: /* glsl */ `
    ${WING_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      vec3 d = vec3(p.x, p.y, abs(p.z)) - ${v3(WINGS.root)};
      vec2 q = planOf(dot(d, ${v3(out)}), d.y, ${f(WINGS.lay.k)}, ${f(WINGS.lay.phi)});
      vec4 w = ${fore ? 'foreWing' : 'hindWing'}(q, 0.021, 0.024);
      return vec4(w.rgb * paperFibre(p), 0.72);
    }`,
    bump: /* glsl */ `float bump(vec3 p) { return 0.00025 * fbm(p * 160.0); }`,
    envIntensity: 0.35,
  }
}

// ── cloth ────────────────────────────────────────────────────────────────────────────────────────────────────────
const CLOTH_GLSL = /* glsl */ `
vec3 cloth(vec3 p, vec3 c) { return c * (0.93 + 0.08 * fbm(p * 60.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0)); }
`
const BLACK_CLOTH = 'vec3(0.2, 0.18, 0.19)'

/** the top: black, white dots in staggered rows (a whole number round, so the back closes) */
const TOP_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CLOTH_GLSL}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = cloth(p, ${BLACK_CLOTH});
    float R = 0.165;
    float N = 28.0;
    float th = atan(p.z, p.x);
    float row = floor((p.y - 0.8) / 0.036);
    float g = th * N / 6.2832 + 0.5 * mod(row, 2.0);
    vec2 d = vec2((fract(g) - 0.5) * 6.2832 * R / N, (fract((p.y - 0.8) / 0.036) - 0.5) * 0.036);
    col = mix(col, ${WHITE}, fill(length(d) - 0.0068));
    return vec4(col, 0.85);
  }`,
}

/** the puff sleeves: the same dots measured round the arm, an orange band at the hem */
const SLEEVE_SPEC: PaintSpec = (() => {
  const axes = [1, -1].map((s) => ({ c: joints(s).shoulder, d: upperArmDir(s) }))
  return {
    paint: /* glsl */ `
    ${CLOTH_GLSL}
    ${sleeveBand(SLEEVE_UNTIL, 0.028)}
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = cloth(p, ${BLACK_CLOTH});
      float r = step(0.0, p.z);
      vec3 c = mix(${v3(axes[1]!.c)}, ${v3(axes[0]!.c)}, r);
      vec3 ax = mix(${v3(axes[1]!.d)}, ${v3(axes[0]!.d)}, r);
      vec2 ra = ringUV(p, c, ax);
      float row = floor(ra.y / 0.034);
      float g = ra.x * 12.0 / 6.2832 + 0.5 * mod(row, 2.0);
      vec2 d = vec2((fract(g) - 0.5) * 6.2832 * 0.07 / 12.0, (fract(ra.y / 0.034) - 0.5) * 0.034);
      col = mix(col, ${WHITE}, fill(length(d) - 0.0066));
      vec3 sb = sleeveBand(p);
      col = mix(col, ${ORANGE}, sb.x * step(sb.z, 0.62));
      return vec4(col, 0.85);
    }`,
  }
})()

/** a tutu tier printed like a wing: burnt orange at the waist to orange, black veins down to the notches between the
 * hem's scallops, a black border following the scallops with a white dot in each */
function tierSpec(T: Tier): PaintSpec {
  return {
    paint: /* glsl */ `
    ${CLOTH_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      float dx = (p.x - ${f(SKIRT.cx)}) / ${f(SKIRT.sq)};
      float t = clamp((${f(T.top)} - p.y) / ${f(T.top - T.hem)}, 0.0, 1.0);
      float zz = p.z / (1.0 - ${f(SZ)} * t);
      float th = atan(zz, dx);
      float rho = length(vec2(dx, zz));
      float L = ${f(T.lobes)};
      float R = ${f(T.r0)} + ${f(T.r1)} * pow(t, ${f(T.pow)});
      float hem = ${f(T.hem)} + ${f(T.lobe)} * pow(1.0 - abs(cos(th * L * 0.5)), 0.6);
      vec3 col = mix(${BURNT}, ${ORANGE}, smoothstep(0.1, 0.6, t));
      // across each lobe: 0 at its middle, ±0.5 at the notches (arc length: ×2πR/L)
      float k = fract(th * L / 6.2832 + 0.5) - 0.5;
      float arc = 6.2832 * R / L;
      float vein = fill(abs(abs(k) - 0.5) * arc - 0.0045) * step(0.08, t);
      float up = p.y - hem;
      float border = fill(up - 0.042);
      col = mix(col, ${INK}, max(vein, border));
      col = mix(col, ${WHITE}, fill(length(vec2(k * arc, up - 0.024)) - 0.0085));
      col = cloth(p, col);
      // the inside, shaded
      col *= mix(0.62, 1.0, step(R - 0.001, rho));
      return vec4(col, 0.82);
    }`,
  }
}

/** the costume's padded body: black dotted white */
const BODY_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${INK} * 1.1;
    vec3 g = fract(p / 0.03 + vec3(0.5, 0.3, 0.5)) - 0.5;
    col = mix(col, ${WHITE}, fill(length(g) * 0.03 - 0.0065));
    return vec4(col, 0.6);
  }`,
}

/** `head`: the head option; its own materials join the body's */
export function materials(env: THREE.Texture | null, head: HeadKey = HEAD_KEYS[0]!): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const two = (m: THREE.Material) => Object.assign(m, { side: THREE.DoubleSide })
  return {
    eyes,
    mats: {
      skin: plainMaterial('#c98b62', 0.62),
      top: P(TOP_SPEC),
      sleeve: P(SLEEVE_SPEC),
      strap: plainMaterial('#1e1a1b', 0.7),
      tutu: two(P(tierSpec(TIERS[0]!))),
      skirt: two(P(tierSpec(TIERS[1]!))),
      band: two(plainMaterial('#221d1c', 0.6)),
      forewing: two(P(plateSpec(true))),
      hindwing: two(P(plateSpec(false))),
      wire: plainMaterial('#1c1818', 0.5),
      wingbody: P(BODY_SPEC),
      sock: P({
        paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float rib = 0.5 + 0.5 * sin(atan(p.z - sign(p.z) * 0.1, p.x) * 36.0); return vec4(vec3(0.97, 0.96, 0.93) * (0.93 + 0.05 * rib), 0.9); }`,
        bump: /* glsl */ `float bump(vec3 p) { return 0.0004 * sin(atan(p.z - sign(p.z) * 0.1, p.x) * 36.0); }`,
      }),
      shoe: new THREE.MeshPhysicalMaterial({ color: '#191416', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15, envMap: env, envMapIntensity: 0.9 }),
      button: plainMaterial('#f2ede2', 0.35),
      ...HEAD_PAINTS[head](env, eyes),
    },
  }
}
