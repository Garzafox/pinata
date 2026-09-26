// PROTOTYPE — throwaway look test (see ./mariposa.ts): Mariposa's materials. The monarch's wing plan (the garden's
// monarca: orange panes burnt by the root, smooth black veins, a black border with a row of white dots, a black apex
// with two pale spots) is one GLSL pattern of plan coordinates, used on the costume's paper plates and, turned and
// shrunk, painted across the mask's upper face; the mask is satin papier-mâché (a dotted black hood, a peach face, rosy
// cheeks, a small smile). Cloth: a black top and puff sleeves printed with white dots, an orange tutu printed like a
// wing, white socks, patent Mary Janes. Every pattern is branch-free, measured along the curve.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import { joints, upperArmDir } from '../../humano/body'
import type { V3 } from '../../paper/sdf'
import { FACE, FORE, PIGTAIL_DIR, FORE_VEINS, HIND, HIND_VEINS, MASK_C, ROOT, SKIRT, SZ, SLEEVE_UNTIL, TIERS, type Tier, WINGS, spline, wingAxes } from './mariposa'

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
const PEACH = 'vec3(0.98, 0.8, 0.66)'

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

const WING_GLSL = /* glsl */ `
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

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** the monarch painted on the face: plan coordinates from (u along the curve from the middle, y), at this size */
export const FACE_WING = { k: 0.245, phi: 0.62, u0: 0.004, v0: 1.503, R: 0.215 }
/** the face's oval (the rest is the black hood): half-width in yaw, height range */
export const FACE_OVAL = { yaw: 1.18, y0: 1.285, y1: 1.775 }
/** the hood's white dots: a Fibonacci sphere of directions from the mask's centre, kept where the hood is */
const HOOD_DOTS: [V3, number][] = (() => {
  const out: [V3, number][] = []
  const N = 70
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const a = i * 2.39996
    const d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r]
    const yaw = Math.atan2(d[2], d[0])
    const py = MASK_C[1] + d[1] * 0.232
    const e = (yaw / FACE_OVAL.yaw) ** 2 + ((py - (FACE_OVAL.y0 + FACE_OVAL.y1) / 2) / ((FACE_OVAL.y1 - FACE_OVAL.y0) / 2)) ** 2
    // on the hood, clear of the face's edge, not under the chin or on the antennae's roots
    if (e < 1.5 || d[1] < -0.55 || (d[1] > 0.8 && Math.abs(d[2]) < 0.35)) continue
    out.push([d, i % 3 === 0 ? 0.021 : 0.015])
  }
  return out
})()

const MASK_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${WING_GLSL}
  const vec3 HD[${HOOD_DOTS.length}] = vec3[${HOOD_DOTS.length}](${HOOD_DOTS.map(([d]) => v3(d)).join(', ')});
  const float HR[${HOOD_DOTS.length}] = float[${HOOD_DOTS.length}](${HOOD_DOTS.map(([, r]) => f(r)).join(', ')});
  vec4 paint(vec3 p, vec3 n) {
    vec3 c = ${v3(MASK_C)};
    float yaw = atan(p.z, p.x - c.x);
    float u = yaw * ${f(FACE_WING.R)};
    // the face: warm peach papier-mâché
    vec3 col = ${PEACH} * (0.95 + 0.06 * fbm(p * 70.0));
    // rosy cheeks
    float ch = length(vec2(abs(u) - 0.13, (p.y - 1.383) * 1.1));
    col = mix(col, vec3(0.97, 0.56, 0.52), 0.75 * smoothstep(0.042, 0.012, ch));
    // a small smile, the corners lifting
    float su = clamp(u, -0.036, 0.036);
    float smile = length(vec2(u - su, p.y - (1.36 + 9.0 * su * su)));
    col = mix(col, vec3(0.55, 0.2, 0.18), fill(smile - 0.0042));
    // the hood: the monarch's black head, dotted white, all round the face's oval
    float e = pow(yaw / ${f(FACE_OVAL.yaw)}, 2.0) + pow((p.y - ${f((FACE_OVAL.y0 + FACE_OVAL.y1) / 2)}) / ${f((FACE_OVAL.y1 - FACE_OVAL.y0) / 2)}, 2.0);
    float hood = fill(1.0 - e);
    vec3 hd = normalize(p - c);
    float dots = 0.0;
    for (int i = 0; i < ${HOOD_DOTS.length}; i++) dots = max(dots, fill(length(hd - HD[i]) * 0.232 - HR[i]));
    col = mix(col, mix(${INK}, ${WHITE}, dots), hood);
    // the monarch across the upper face: hindwings, then forewings over them
    vec2 q = planOf(abs(u) - ${f(FACE_WING.u0)}, p.y - ${f(FACE_WING.v0)}, ${f(FACE_WING.k)}, ${f(FACE_WING.phi)});
    vec4 hw = hindWing(q, 0.03, 0.03);
    vec4 fw = foreWing(q, 0.03, 0.03);
    col = mix(col, hw.rgb, hw.a);
    col = mix(col, fw.rgb, fw.a);
    // its body down the middle of the forehead: a black thorax and abdomen dotted white, a round head on top
    float by = clamp(p.y, 1.462, 1.6);
    float bw = mix(0.009, 0.017, smoothstep(1.47, 1.56, p.y));
    float body = length(vec2(u, p.y - by)) - bw;
    body = min(body, length(vec2(u, p.y - 1.622)) - 0.018);
    col = mix(col, ${INK}, fill(body));
    float bd = min(length(vec2(u, p.y - 1.572)), length(vec2(u, p.y - 1.527)));
    col = mix(col, ${WHITE}, fill(bd - 0.0055) * fill(body));
    // the sockets' walls round the eyes, dark
    vec3 e0 = ${v3(FACE.eyes[0]!.p)};
    vec3 e1 = ${v3(FACE.eyes[1]!.p)};
    float s0 = step(length(p - e0), 0.066) * step(dot(p - e0, ${v3(FACE.eyes[0]!.n)}), -0.001);
    float s1 = step(length(p - e1), 0.066) * step(dot(p - e1, ${v3(FACE.eyes[1]!.n)}), -0.001);
    col = mix(col, ${INK} * 0.6, clamp(s0 + s1, 0.0, 1.0));
    return vec4(col, 0.72 + 0.06 * vnoise(p * 300.0));
  }`,
  // papier-mâché: a matte, chalky gesso with the paper's fibres and soft brush strokes under the paint
  bump: /* glsl */ `float bump(vec3 p) {
    float fibre = fbm(p * 420.0);
    float brush = vnoise(vec3(p.x * 90.0, p.y * 260.0, p.z * 90.0));
    return 0.00009 * fibre + 0.00022 * brush + 0.0005 * fbm(p * 40.0);
  }`,
  envIntensity: 0.18,
}

/** the eyes: white, a big dark-brown iris with two highlights following uLook; a peach lid for blinks */
function eyeSpec(uniforms: Record<string, THREE.IUniform>): PaintSpec {
  return {
    uniforms,
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    vec4 paint(vec3 p, vec3 n) {
      vec3 look = normalize(vec3(1.0, 0.3 * uLook.y + 0.04, 0.42 * uLook.x + 0.1 * sign(p.z)));
      float di = length(n - look);
      vec3 col = vec3(0.98, 0.97, 0.95);
      col = mix(col, vec3(0.2, 0.11, 0.07), fill(di - 0.76));
      col = mix(col, vec3(0.45, 0.26, 0.13), fill(di - 0.6) * (1.0 - fill(di - 0.34)));
      col = mix(col, vec3(0.03), fill(di - 0.33));
      col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.3, -0.22))) - 0.13));
      col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, -0.22, 0.2))) - 0.055));
      // the upper lid: resting over the top of the eye, sweeping down to close; a dark lash line along its edge
      float edge = 0.7 - 1.6 * uBlink;
      float lid = fill(edge - n.y);
      col = mix(col, ${PEACH} * 0.82, lid);
      col = mix(col, vec3(0.16, 0.09, 0.07), fill(abs(n.y - edge) - 0.04) * step(-0.9, edge));
      return vec4(col, mix(0.1, 0.55, lid));
    }`,
    clearcoat: 0.9,
    envIntensity: 0.8,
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

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const two = (m: THREE.Material) => Object.assign(m, { side: THREE.DoubleSide })
  return {
    eyes,
    mats: {
      skin: plainMaterial('#c98b62', 0.62),
      mask: P(MASK_SPEC),
      eye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
      antenna: plainMaterial('#221d1c', 0.45),
      pom: P({
        paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.13, 0.11, 0.11) * (0.8 + 0.4 * vnoise(p * 900.0)), 0.95); }`,
        bump: /* glsl */ `float bump(vec3 p) { return 0.0012 * vnoise(p * 700.0); }`,
      }),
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
      pigtail: P({
        // strands: noise stretched along each pigtail's direction (mirrored), fine across it
        paint: /* glsl */ `
        float strands(vec3 p) {
          vec3 q = vec3(p.x, p.y, abs(p.z));
          vec3 D = ${v3(PIGTAIL_DIR(1))};
          float al = dot(q, D);
          vec3 ac = q - D * al;
          return 0.6 * vnoise(ac * 700.0 + D * al * 40.0) + 0.4 * vnoise(ac * 1500.0 + D * al * 90.0);
        }
        vec4 paint(vec3 p, vec3 n) { float s = strands(p); return vec4(vec3(0.17, 0.1, 0.065) * (0.6 + 0.8 * s), 0.5 - 0.15 * s); }`,
        bump: /* glsl */ `float bump(vec3 p) { vec3 q = vec3(p.x, p.y, abs(p.z)); vec3 D = ${v3(PIGTAIL_DIR(1))}; float al = dot(q, D); vec3 ac = q - D * al; return 0.0007 * vnoise(ac * 700.0 + D * al * 40.0); }`,
        clearcoat: 0.2,
      }),
      hair: P({
        paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float s = vnoise(vec3(p.x * 420.0, p.y * 40.0, p.z * 420.0)); return vec4(vec3(0.17, 0.1, 0.065) * (0.6 + 0.8 * s), 0.5); }`,
        bump: /* glsl */ `float bump(vec3 p) { return 0.0008 * vnoise(vec3(p.x * 420.0, p.y * 40.0, p.z * 420.0)); }`,
        clearcoat: 0.2,
      }),
      bow: plainMaterial('#f28a1c', 0.5),
    },
  }
}
