// PROTOTYPE — throwaway look test (see ./b.ts): head option B's materials, a carved girl in matte folk paint. Her face a
// light young peach-ochre over real wood relief (the bump: gouges, chisel cuts, ring bands, grain lines and pores, fading
// with distance; the paint darker in the grain, thinner on the carving's ridges), round rosy spots, a small painted
// smile, thin arched brows; big painted eyes, a thin black outline thickening to a lash line at the outer corner, glancing and
// blinking (the stage's `eyes` uniforms). The hair dark brown, a darker wash sunk in the grooves, the grain showing,
// paler where worn; orange bows; a black band dotted white with a little monarch on it (wings painted like the garden
// monarca's, ../paint.ts WING_GLSL); black antennae with orange balls. Her skin (hands, legs, neck) the same wood.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial } from '../../../humano/paint'
import type { V3 } from '../../../paper/sdf'
import { WING_GLSL } from '../paint'
import { BAND, BANGS, B_EYE, B_LIDS, GROW, HAIR, HWING, SMILE, antenna, bCheek, bEyes, wingFrame } from './b'
import type { HeadPaint } from './paints'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`
/** a right-side vector mirrored to side sd (a GLSL float) */
const mir = (p: V3) => `vec3(${f(p[0])}, ${f(p[1])}, ${f(p[2])} * sd)`

const PEACH = '#ebbb8c'
const ROSY = '#e0685a'
const RAW = '#d8ab78'
const BROWN = '#4a2b1b'
const DARK = '#1e120c'
const ORANGE = '#ee8a1c'
const INK = '#221c1a'
const WHITE = '#f4efe4'

/** the wood: gouges, chisel cuts, ring bands, grain lines up the figure, pores; the surface's curvature (after
 * Quijote's, ../../quijote/headPaint.ts, a touch finer for her size) */
const CARVE = /* glsl */ `
float gouge(vec3 p, float s) { vec2 c = cell(p * s); return c.x * c.x; }
float curv(vec3 p, vec3 n) {
  vec3 dpx = dFdx(p); vec3 dpy = dFdy(p);
  vec3 dnx = dFdx(n); vec3 dny = dFdy(n);
  return 0.5 * (dot(dnx, dpx) / max(dot(dpx, dpx), 1e-12) + dot(dny, dpy) / max(dot(dpy, dpy), 1e-12));
}
float near(vec3 p, float freq) { return 1.0 - smoothstep(0.35, 1.1, length(fwidth(p)) * freq); }
float lines(vec3 p) { return vnoise(vec3(p.x * 420.0, p.y * 12.0, p.z * 420.0)); }
float rings(vec3 p) { float r = length(vec2(p.x + 0.25, p.z * 1.1)) * 260.0 + fbm(p * vec3(9.0, 2.5, 9.0)) * 4.0; return pow(0.5 + 0.5 * sin(r), 5.0); }
float pores(vec3 p) { return smoothstep(0.74, 0.9, vnoise(vec3(p.x * 950.0, p.y * 95.0, p.z * 950.0))); }
float chisel(vec3 p) { vec2 c = cell(p * vec3(30.0, 12.0, 30.0)); return c.x * c.x; }
float woodBump(vec3 p) {
  return 0.0011 * gouge(p, 34.0) + 0.0007 * chisel(p) + 0.00014 * rings(p) * near(p, 60.0) + 0.00006 * lines(p) * near(p, 420.0) - 0.00005 * pores(p) * near(p, 950.0);
}
/** the peach paint over the wood: darker in the grain lines and rings, a few open pores */
vec3 woodPaint(vec3 p, vec3 base) {
  vec3 col = base * (0.96 + 0.06 * fbm(p * 10.0));
  return col * (1.0 - 0.06 * rings(p) * near(p, 60.0) - 0.06 * lines(p) * near(p, 420.0) - 0.08 * pores(p) * near(p, 950.0));
}
/** a wash sunk in the creases, the paint thinner on the ridges */
vec3 weather(vec3 p, vec3 n, vec3 col, float wash, float wear) {
  float k = curv(p, n);
  col *= 1.0 - wash * smoothstep(-10.0, -50.0, k);
  return mix(col, ${vec3(RAW)}, wear * smoothstep(50.0, 160.0, k) * (0.4 + 0.6 * lines(p)));
}
`

/** her face: peach-ochre, round rosy spots, a small smile, thin brows, soft socket shading; brown under the hair */
function faceSpec(): PaintSpec {
  const E = bEyes()[0]!
  const ck = bCheek()
  return {
    paint: /* glsl */ `
    ${CARVE}
    vec4 paint(vec3 p, vec3 n) {
      float sd = sign(p.z);
      vec3 col = woodPaint(p, ${vec3(PEACH)});
      float front = smoothstep(0.06, 0.1, p.x);
      // round rosy spots, soft-edged like a brush dab (a sphere round a point on the cheek: round on the surface)
      float cheek = 1.0 - smoothstep(0.02, 0.027, length(p - ${mir(ck)}));
      col = mix(col, ${vec3(ROSY)}, 0.62 * cheek);
      // the nose's tip a touch rosy
      col = mix(col, ${vec3(ROSY)}, 0.22 * smoothstep(0.185, 0.197, p.x) * (1.0 - smoothstep(0.008, 0.02, abs(p.z))) * step(1.46, p.y) * step(p.y, 1.51));
      // soft shading in the shallow sockets round the eyes
      vec3 eo = p - ${mir(E.p)};
      col *= 1.0 - 0.08 * front * (1.0 - smoothstep(0.025, 0.05, length(eo)));
      // thin arched brows
      float bz = abs(p.z) - ${f(B_EYE.z + 0.004)};
      float by = ${f(B_EYE.y + 0.05)} - 5.0 * bz * bz;
      float brow = fill(abs(p.y - by) - 0.0022 * (1.0 - smoothstep(0.012, 0.026, abs(bz)))) * step(abs(bz), 0.026) * front;
      col = mix(col, ${vec3(BROWN)}, brow);
      // the small smile, curving up, thinning to its corners
      float mz = p.z;
      float my = ${f(SMILE.y)} + ${f(SMILE.curve)} * mz * mz;
      float mw = 0.003 * (1.0 - smoothstep(${f(SMILE.w * 0.55)}, ${f(SMILE.w)}, abs(mz)));
      float smile = fill(abs(p.y - my) - mw) * step(abs(mz), ${f(SMILE.w)}) * smoothstep(0.12, 0.14, p.x);
      col = mix(col, vec3(0.64, 0.2, 0.16), smile);
      col = weather(p, n, col, 0.16, 0.3);
      // the scalp under the hair, brown (where any of it shows between the locks)
      float th = abs(atan(p.z, p.x - ${f(HAIR.ax)}));
      float edge = ${f(BANGS.y)} + ${f(BANGS.back - BANGS.y)} * smoothstep(${f(BANGS.from)}, ${f(BANGS.to)}, th);
      col = mix(col, ${vec3(DARK)}, smoothstep(edge + 0.01, edge + 0.03, p.y));
      return vec4(col, 0.84);
    }`,
    bump: /* glsl */ `
    float bump(vec3 p) {
      float my = ${f(SMILE.y)} + ${f(SMILE.curve)} * p.z * p.z;
      float smile = (1.0 - smoothstep(0.0, 0.004, abs(p.y - my))) * (1.0 - smoothstep(${f(SMILE.w * 0.7)}, ${f(SMILE.w)}, abs(p.z))) * smoothstep(0.12, 0.14, p.x);
      return woodBump(p) - 0.0008 * smile;
    }`,
    envIntensity: 0.12,
  }
}

/** the eyeballs: a warm white, a big dark-brown iris glancing (uLook), two highlights, the round opening outlined thin
 * black, heavier toward the outer corner; a blink brings the painted upper lid down */
function eyeSpec(uniforms: Record<string, THREE.IUniform>): PaintSpec {
  const E = bEyes()[0]!
  const ax = E.n
  const up = (() => {
    const d = ax[1]
    const u: V3 = [-ax[0] * d, 1 - ax[1] * d, -ax[2] * d]
    const l = Math.hypot(...u)
    return [u[0] / l, u[1] / l, u[2] / l] as V3
  })()
  const side: V3 = [ax[1] * up[2] - ax[2] * up[1], ax[2] * up[0] - ax[0] * up[2], ax[0] * up[1] - ax[1] * up[0]]
  // (side points out toward the figure's right for the right eye: flip it if not)
  const sd0 = side[2] >= 0 ? 1 : -1
  const out: V3 = [side[0] * sd0, side[1] * sd0, side[2] * sd0]
  return {
    uniforms,
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    vec4 paint(vec3 p, vec3 n) {
      float sd = sign(p.z);
      // the right eye's frame: the left eye is its mirror
      vec3 m = vec3(n.x, n.y, n.z * sd);
      float u = dot(m, ${v3(up)});
      float a = dot(m, ${v3(out)});
      vec3 look = normalize(mix(${v3(ax)}, vec3(1.0, 0.0, 0.0), 0.55) + ${v3(up)} * (0.14 * uLook.y) + ${v3(out)} * (0.34 * uLook.x * sd));
      float di = length(m - look);
      vec3 col = vec3(0.96, 0.94, 0.88);
      col = mix(col, vec3(0.3, 0.17, 0.09), fill(di - 0.6));
      col = mix(col, vec3(0.16, 0.09, 0.05), fill(di - 0.6) * smoothstep(0.4, 0.6, di));
      col = mix(col, vec3(0.03), fill(di - 0.3));
      col = mix(col, vec3(1.0), fill(length(m - normalize(look + ${v3(up)} * 0.3 + ${v3(out)} * 0.2)) - 0.12));
      col = mix(col, vec3(1.0), fill(length(m - normalize(look - ${v3(up)} * 0.28 - ${v3(out)} * 0.18)) - 0.05));
      // the opening: round, the upper edge dropping toward the corners a little
      float upE = ${f(B_LIDS.upper - 0.05)} - 0.3 * a * a - 1.8 * uBlink;
      float loE = ${f(B_LIDS.lower)} + 0.3 * a * a;
      float lid = max(fill(upE - u), fill(u - loE));
      col = mix(col, ${vec3(PEACH)} * 0.92, lid);
      // the thin black outline, heavier on top and thickening toward the outer corner (a lash line)
      float open = step(loE, upE + 0.05) * step(0.1, dot(m, ${v3(ax)}));
      float line = max(fill(abs(u - upE) - 0.055 - 0.04 * smoothstep(0.1, 0.6, a)), fill(abs(u - loE) - 0.022));
      col = mix(col, vec3(0.06, 0.04, 0.03), open * line);
      return vec4(col, mix(0.5, 0.85, lid));
    }`,
    envIntensity: 0.25,
  }
}

/** the hair: dark brown, the wash sunk into the locks' grooves and any hollow, the grain through the thin paint */
const HAIR_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  float crest(vec3 p) {
    float th = atan(p.z, p.x - ${f(HAIR.ax)});
    float u = th * ${f(HAIR.locks)} / 3.14159 + 0.1 * sin(p.y * 40.0);
    return sqrt(abs(cos(3.14159 * u)));
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(BROWN)} * (0.92 + 0.12 * fbm(p * 14.0));
    col *= 1.0 - 0.1 * lines(p) * near(p, 420.0) - 0.08 * rings(p) * near(p, 60.0);
    // the bob's grooves (by the angle round the head) and the bunches' (by curvature)
    float rr = length(vec2(p.z, p.x - ${f(HAIR.ax)}));
    float bob = step(abs(p.z), 0.19);
    float gr = (1.0 - crest(p)) * smoothstep(0.03, 0.08, rr) * bob;
    float k = curv(p, n);
    float wash = max(smoothstep(0.35, 0.95, gr), smoothstep(-15.0, -70.0, k));
    col = mix(col, ${vec3(DARK)}, 0.6 * wash);
    // paler where the paint wore thin on the crests
    col = mix(col, vec3(0.5, 0.33, 0.22), 0.45 * smoothstep(60.0, 180.0, k) * smoothstep(0.4, 0.7, fbm(p * 40.0)));
    return vec4(col, 0.86);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0004 * gouge(p, 70.0) + 0.00006 * lines(p) * near(p, 420.0) + 0.0001 * rings(p) * near(p, 60.0); }`,
  envIntensity: 0.12,
}

/** the bows: monarch orange, burnt in the creases, the grain showing */
const BOW_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = woodPaint(p, ${vec3(ORANGE)});
    float k = curv(p, n);
    col = mix(col, vec3(0.62, 0.26, 0.06), 0.55 * smoothstep(-20.0, -90.0, k));
    col = mix(col, vec3(0.98, 0.72, 0.4), 0.3 * smoothstep(80.0, 220.0, k));
    return vec4(col, 0.84);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.5 * woodBump(p); }`,
  envIntensity: 0.12,
}

/** the band and the little monarch's body: black, a row of white dots along the band */
const BAND_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = woodPaint(p, ${vec3(INK)});
    // along the band: the angle round an axis across the head (the band's normal) through its middle
    vec3 q = p - vec3(0.02, 1.55, 0.0);
    float along = atan(q.z, q.y) * 0.22;
    float onBand = smoothstep(0.004, 0.0, abs(dot(p - ${v3(BAND.p)}, ${v3(BAND.n)})) - ${f(BAND.half)} + 0.004);
    float du = (fract(along / 0.03) - 0.5) * 0.03;
    col = mix(col, ${vec3(WHITE)}, fill(length(vec2(du, dot(p - ${v3(BAND.p)}, ${v3(BAND.n)}))) - 0.0042) * step(abs(p.z), 0.19) * onBand);
    col = weather(p, n, col, 0.0, 0.12);
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.5 * woodBump(p); }`,
  envIntensity: 0.12,
}

/** the little monarch's wing plates: the costume's pattern on both faces */
function wingSpec(fore: boolean): PaintSpec {
  const F = wingFrame(1)
  return {
    paint: /* glsl */ `
    ${WING_GLSL}
    ${CARVE}
    vec4 paint(vec3 p, vec3 n) {
      float sd = sign(p.z);
      vec3 d = p - ${mir(F.root)};
      vec2 q = planOf(dot(d, ${mir(F.out)}), dot(d, ${mir(F.up)}), ${f(HWING.lay.k)}, ${f(HWING.lay.phi)});
      vec4 w = ${fore ? 'foreWing' : 'hindWing'}(q, 0.03, 0.03);
      vec3 col = mix(${vec3(INK)}, w.rgb, w.a);
      col *= 0.95 + 0.07 * fbm(p * 60.0);
      return vec4(col, 0.8);
    }`,
    bump: /* glsl */ `float bump(vec3 p) { return 0.4 * woodBump(p); }`,
    envIntensity: 0.12,
  }
}

/** the antennae: black stalks, orange balls */
const antSpec = (): PaintSpec => ({
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    float ball = 1.0 - smoothstep(0.0125, 0.0145, length(p - ${mir(antenna(1).ball)}));
    vec3 col = woodPaint(p, mix(${vec3(INK)}, ${vec3(ORANGE)}, ball));
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.4 * woodBump(p); }`,
  envIntensity: 0.12,
})

/** her bare skin (hands, legs, neck) as the same wood, painted the face's peach, the grain running up the figure */
const SKIN_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = woodPaint(p, ${vec3(PEACH)});
    col = weather(p, n, col, 0.12, 0.25);
    return vec4(col, 0.84);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0004 * gouge(p, 60.0) + 0.0003 * chisel(p * 1.8) + 0.0001 * rings(p) * near(p, 60.0) + 0.00006 * lines(p) * near(p, 420.0) - 0.00004 * pores(p) * near(p, 950.0); }`,
  envIntensity: 0.12,
}

/** a head piece's paint, written in the head's design frame: the kit's position mapped back (see GROW in ./b.ts) */
function designed(spec: PaintSpec): PaintSpec {
  const G = f(GROW.G)
  const O = v3(GROW.O)
  const bump = spec.bump ? spec.bump.replace('float bump(vec3 p)', 'float bumpD(vec3 p)') : 'float bumpD(vec3 p) { return 0.0; }'
  return {
    ...spec,
    paint: `${spec.paint.replace('vec4 paint(vec3 p, vec3 n)', 'vec4 paintD(vec3 p, vec3 n)')}
    vec3 toD(vec3 p) { return ${O} + (p - ${O}) / ${G}; }
    vec4 paint(vec3 p, vec3 n) { return paintD(toD(p), n); }`,
    bump: `${bump}
    float bump(vec3 p) { return bumpD(toD(p)) * ${G}; }`,
  }
}

export const paint: HeadPaint = (env: THREE.Texture | null, eyes: PaintedEyes): Materials => {
  const P = (s: PaintSpec) => paintMaterial(designed(s), env)
  const face = P(faceSpec())
  return {
    skin: paintMaterial(SKIN_SPEC, env),
    bFace: face,
    bLid: face,
    bEye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
    bHair: P(HAIR_SPEC),
    bBow: P(BOW_SPEC),
    bBand: P(BAND_SPEC),
    bFore: P(wingSpec(true)),
    bHind: P(wingSpec(false)),
    bAnt: P(antSpec()),
  }
}
