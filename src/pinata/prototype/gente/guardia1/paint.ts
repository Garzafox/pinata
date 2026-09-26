// PROTOTYPE — throwaway look test (see ./guardia1.ts): Background medieval guard 1's materials, in Don Quijote's craft and palette. The
// head is carved wood in matte folk paint, as Quijote's (../quijote/headPaint.ts): a warm peach-ochre face over the
// wood's relief (grain lines, ring bands, chisel cuts, gouges, pores, in the bump), round rosy spots on the cheeks,
// the wash settling in the carving's creases and the paint worn pale on its ridges; big painted eyes with a thin black
// outline that glance and blink; a near-black mouth with painted teeth top and bottom (seen when the jaw drops); the
// dark carving (hair, brows, moustache, beard) with a darker wash sunk in its grooves. The kettle hat in Quijote's
// punched tin (satin, dented, worn). His clothes in Quijote's slate and ochre, the leather brown, the linen white.
// The head's pieces are built in a design frame and mapped into the kit's (./d.ts toKit): the paint maps them back.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import { BAG, BELT, BITES, BITE_R, BREAD_AXIS, BREAD_C, BREAD_SIDE, BREAD_UP, BREECH_HEM, CANTEEN, CAP, EYE, H0, HEAD_DROP, HEM, JAW_CUT, LIDS, MOUTH, PANES, ROSY, SIZE, SLING, UNTIL, capMatrix } from './guardia1'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

// Quijote's colours (../../quijote/paint.ts, headPaint.ts), and Sancho's own few
const OCHRE = '#d8955c'
const ROSE = '#d65a4c'
const DARK = '#3b2b22'
const WOOD = '#a4703e'
const RAW = '#c9975f'
const SLATE = '#6a7b92'
const GOLD = '#c19a52'
const LEATHER = '#7b4a28'

/** the design frame (./d.ts toKit, inverted): a head piece's rest position and normal as designed */
const DESIGN = /* glsl */ `
vec3 dsg(vec3 p) { return ${v3(H0)} + (p - ${v3([H0[0], H0[1] - HEAD_DROP, H0[2]])}) * ${v3(SIZE)}; }
vec3 dsgN(vec3 n) { return normalize(n / ${v3(SIZE)}); }`

/** the wood: gouges, curvature, grain lines, ring bands, pores, chisel cuts (after Quijote's CARVE) */
const CARVE = /* glsl */ `
float gouge(vec3 p, float s) { vec2 c = cell(p * s); return c.x * c.x; }
float curv(vec3 p, vec3 n) {
  vec3 dpx = dFdx(p); vec3 dpy = dFdy(p);
  vec3 dnx = dFdx(n); vec3 dny = dFdy(n);
  return 0.5 * (dot(dnx, dpx) / max(dot(dpx, dpx), 1e-12) + dot(dny, dpy) / max(dot(dpy, dpy), 1e-12));
}
float grain(vec3 p) { return 0.5 + 0.5 * sin((p.z * 0.9 + p.x * 0.5) * 260.0 + fbm(p * vec3(24.0, 3.0, 24.0)) * 9.0); }
float near(vec3 p, float freq) { return 1.0 - smoothstep(0.35, 1.1, length(fwidth(p)) * freq); }
float lines(vec3 p) { return vnoise(vec3(p.x * 380.0, p.y * 11.0, p.z * 380.0)); }
float rings(vec3 p) { float r = length(vec2(p.x + 0.25, p.z * 1.1)) * 240.0 + fbm(p * vec3(9.0, 2.5, 9.0)) * 4.0; return pow(0.5 + 0.5 * sin(r), 5.0); }
float pores(vec3 p) { return smoothstep(0.74, 0.9, vnoise(vec3(p.x * 900.0, p.y * 90.0, p.z * 900.0))); }
float chisel(vec3 p) { vec2 c = cell(p * vec3(24.0, 10.0, 24.0)); return c.x * c.x; }
float woodBump(vec3 p) {
  float nl = near(p, 380.0);
  return 0.0016 * gouge(p, 27.0) + 0.0009 * chisel(p) + 0.00016 * rings(p) * near(p, 60.0) + 0.00007 * lines(p) * nl - 0.00005 * pores(p) * near(p, 900.0);
}`

/** the face: peach-ochre, rosy spots, the eyes' sockets washed darker, the mouth's inside dark with painted teeth */
const MASK: PaintSpec = {
  paint: /* glsl */ `
  ${DESIGN}
  ${CARVE}
  vec4 paint(vec3 pk, vec3 nk) {
    vec3 p = dsg(pk);
    vec3 n = dsgN(nk);
    vec3 col = ${vec3(OCHRE)} * (0.95 + 0.07 * fbm(p * 9.0));
    col *= 1.0 - 0.07 * rings(p) * near(p, 60.0) - 0.06 * lines(p) * near(p, 380.0) - 0.08 * pores(p) * near(p, 900.0);
    float front = smoothstep(0.06, 0.1, p.x);
    // round rosy spots on the cheeks, soft-edged like a brush dab
    float ck = 1.0 - smoothstep(${f(ROSY.r - 0.004)}, ${f(ROSY.r + 0.004)}, length(vec2(p.y - ${f(ROSY.y)}, abs(p.z) - ${f(ROSY.z)})));
    col = mix(col, ${vec3(ROSE)}, 0.72 * front * ck);
    // the nose's round tip a touch rosy
    float nz = 1.0 - smoothstep(0.012, 0.03, length(vec2(p.y - 1.494, p.z)));
    col = mix(col, ${vec3(ROSE)}, 0.35 * nz * smoothstep(0.19, 0.215, p.x));
    // the sockets: a soft brown wash under the brow
    vec2 eo = vec2(p.y - ${f(EYE.y)}, abs(p.z) - ${f(EYE.z)});
    float sock = 1.0 - smoothstep(0.5, 1.1, length(eo / vec2(0.03, 0.044)));
    col = mix(col, col * vec3(0.8, 0.7, 0.64), front * 0.5 * sock);
    float k = curv(p, n);
    col *= 1.0 - 0.18 * smoothstep(-8.0, -40.0, k);
    col = mix(col, ${vec3(RAW)}, 0.35 * smoothstep(40.0, 140.0, k) * (0.4 + 0.6 * lines(p)));
    // the mouth: the seam's faces and the cavity behind the lips near-black, teeth painted along the front of both
    float az = abs(p.z);
    float seam = min(${f(JAW_CUT.top)}, ${f(JAW_CUT.y)} + 0.06 * smoothstep(0.3, 1.2, abs(atan(p.z, p.x - 0.02))));
    float cap = (1.0 - smoothstep(0.0055, 0.0075, abs(p.y - seam - ${f(JAW_CUT.over / 2)}))) * smoothstep(0.84, 0.93, abs(n.y)) * step(${f(JAW_CUT.back + 0.003)}, p.x);
    float cav = 1.0 - smoothstep(1.0, 1.2, length((p - ${v3(MOUTH.c)}) / ${v3(MOUTH.r)}));
    col = mix(col, vec3(0.07, 0.035, 0.03), max(cap, cav));
    float teethRow = cap * smoothstep(0.138, 0.148, p.x) * (1.0 - smoothstep(0.036, 0.042, az)) * (1.0 - smoothstep(0.36, 0.45, abs(fract(p.z / 0.012) - 0.5)));
    col = mix(col, vec3(0.9, 0.85, 0.72), teethRow);
    // under the hat, where no one sees, plain dark
    float scalp = smoothstep(0.0, -0.03, p.x) * step(1.42, p.y);
    col = mix(col, ${vec3(DARK)} * 0.9, scalp);
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return woodBump(dsg(p)); }`,
  envIntensity: 0.14,
}

/**
 * The bare skin (hands, neck): the same carved wood as the face, in the kit's own frame. The grain and the chisel cuts
 * run down the limbs and the hanging fingers (along y); the face's peach-ochre, washed darker between the fingers and
 * in the creases, worn pale on the knuckles and the fingers' crests (curvature thresholds higher than the face's: the
 * fingers are thin, so they curve hard everywhere); gouges finer than the face's, so the fingers stay clean
 */
const SKIN_WOOD: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  float lengthwise(vec3 p) { return vnoise(vec3(p.x * 420.0, p.y * 14.0, p.z * 420.0)); }
  /** long grain streaks down the limb, wavering */
  float streaks(vec3 p) { return pow(0.5 + 0.5 * sin((p.x * 0.7 + p.z) * 330.0 + fbm(p * vec3(22.0, 3.0, 22.0)) * 8.0), 3.0); }
  /** chisel cuts: long shallow facets running down */
  float cuts(vec3 p) { vec2 c = cell(p * vec3(34.0, 11.0, 34.0)); return c.x * c.x; }
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(OCHRE)} * (0.95 + 0.07 * fbm(p * 9.0));
    col *= 1.0 - 0.14 * streaks(p) * near(p, 330.0) - 0.1 * lengthwise(p) * near(p, 420.0) - 0.1 * pores(p) * near(p, 900.0);
    float k = curv(p, n);
    col *= 1.0 - 0.22 * smoothstep(-12.0, -60.0, k);
    col = mix(col, ${vec3(RAW)}, 0.45 * smoothstep(110.0, 260.0, k) * (0.4 + 0.6 * lengthwise(p)));
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `
  float bump(vec3 p) {
    return 0.0011 * gouge(p, 38.0) + 0.0011 * cuts(p) + 0.00012 * streaks(p) * near(p, 330.0) + 0.0001 * lengthwise(p) * near(p, 420.0) - 0.00006 * pores(p) * near(p, 900.0);
  }`,
  envIntensity: 0.14,
}

/** the dark carving: \`crest(p)\` is 1 on a lock and 0 in the groove between (1 where there are no locks) */
const darkSpec = (crest: string): PaintSpec => ({
  paint: /* glsl */ `
  ${DESIGN}
  ${CARVE}
  ${crest}
  vec4 paint(vec3 pk, vec3 nk) {
    vec3 p = dsg(pk);
    vec3 n = dsgN(nk);
    vec3 col = ${vec3(DARK)} * (0.92 + 0.12 * fbm(p * 14.0));
    float g = grain(p);
    col = mix(col, col * vec3(1.18, 1.1, 1.0), 0.35 * g);
    float gr = 1.0 - crest(p);
    float k = curv(p, n);
    float wash = max(smoothstep(0.3, 0.95, gr), smoothstep(-15.0, -70.0, k));
    col = mix(col, vec3(0.1, 0.07, 0.05), 0.65 * wash);
    // the paint worn thin on the crests: a warmer brown showing
    float worn = smoothstep(80.0, 180.0, k) * smoothstep(0.45, 0.7, fbm(p * 40.0));
    col = mix(col, ${vec3(WOOD)} * 0.75, 0.5 * worn);
    return vec4(col, 0.82);
  }`,
  bump: /* glsl */ `float bump(vec3 pk) { vec3 p = dsg(pk); return 0.0005 * gouge(p, 70.0) + 0.00025 * grain(p) + 0.0001 * rings(p) * near(p, 60.0); }`,
  envIntensity: 0.14,
})
const NO_CREST = /* glsl */ `float crest(vec3 p) { return 1.0; }`
const BEARD_CREST = /* glsl */ `
float crest(vec3 p) {
  float th = atan(p.z, p.x - 0.02);
  return sqrt(abs(cos(3.14159 * (th * 9.0 + 0.35 * sin(p.y * 70.0)))));
}`
const HAIR_CREST = /* glsl */ `
float crest(vec3 p) {
  float th = atan(p.z, -p.x + 0.02);
  return sqrt(abs(cos(3.14159 * (th * 2.4 + 0.12 * sin(p.y * 60.0)))));
}`

/** the eyeballs: a warm white, a dark brown iris glancing (uLook), the almond opening outlined thin in black; blinks */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  ${DESIGN}
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 pk, vec3 nk) {
    vec3 p = dsg(pk);
    vec3 n = dsgN(nk);
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, -0.02 + 0.16 * uLook.y, 0.12 * sd + 0.34 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.95, 0.93, 0.86);
    col = mix(col, vec3(0.34, 0.2, 0.1), fill(di - 0.48));
    col = mix(col, vec3(0.19, 0.11, 0.06), fill(di - 0.48) * smoothstep(0.32, 0.48, di));
    col = mix(col, vec3(0.03), fill(di - 0.22));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.26, 0.2))) - 0.09));
    float across = n.z * sd - 0.3;
    float up = ${f(LIDS.upper - 0.04)} - 0.5 * across * across - 1.6 * uBlink;
    float lo = ${f(LIDS.lower + 0.04)} + 0.42 * across * across;
    float lid = max(fill(up - n.y), fill(n.y - lo));
    col = mix(col, ${vec3(OCHRE)} * 0.86, lid);
    float open = step(lo, up + 0.05) * step(0.1, n.x);
    col = mix(col, vec3(0.06, 0.04, 0.03), open * max(fill(abs(n.y - up) - 0.05), fill(abs(n.y - lo) - 0.03)));
    return vec4(col, mix(0.45, 0.8, lid));
  }`,
  envIntensity: 0.3,
})

/** Quijote's punched tin: dots in rows and rings (after his PUNCH) */
const PUNCH = /* glsl */ `
float dotAt(vec2 q, float r) { return smoothstep(r, r * 0.45, length(q)); }
float row(float u, float v, float period, float r) { float du = (fract(u / period) - 0.5) * period; return dotAt(vec2(du, v), r); }
float dents(vec3 p) { vec2 c = cell(p * 11.0); return smoothstep(0.42, 0.0, c.x) * step(0.55, c.y); }`

const capInv = (() => {
  const m = new THREE.Matrix3().setFromMatrix4(capMatrix()).transpose()
  return `mat3(${m.elements.map(f).join(', ')})`
})()
/** the kettle hat: satin tin, two rings of dimples round the bowl, one round the crown, a row round the brim */
const CAP_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${DESIGN}
  ${PUNCH}
  vec3 capQ(vec3 p) { vec3 q = ${capInv} * (p - ${v3(CAP.c)}); return vec3(q.x, q.y, q.z / ${f(CAP.sz)}); }
  float capDots(vec3 q) {
    float r = length(q.xz);
    float a = atan(q.z, q.x);
    float wall = step(0.006, q.y) * step(r, ${f(CAP.bowlR + 0.012)});
    float h = row(a * ${f(CAP.bowlR)}, q.y - 0.03, 0.015, 0.0036) + row(a * ${f(CAP.bowlR - 0.02)}, q.y - 0.066, 0.018, 0.0034);
    // a ring of dimples round the crown, and one in the middle
    h += step(0.07, q.y) * row(a * 0.04, r - 0.04, 0.04 * 6.2832 / 12.0, 0.0034) + dotAt(q.xz, 0.007);
    float brim = step(${f(CAP.bowlR + 0.02)}, r) * step(q.y, 0.0);
    return clamp(wall * h + brim * row(a * ${f(CAP.brimR - 0.022)}, r - ${f(CAP.brimR - 0.022)}, 0.014, 0.0034), 0.0, 1.0);
  }
  vec4 paint(vec3 pk, vec3 nk) {
    vec3 p = dsg(pk);
    vec3 q = capQ(p);
    // (a shade duller than the basin: a humbler, older tin)
    vec3 col = vec3(0.74, 0.745, 0.75) * (0.9 + 0.1 * fbm(p * 30.0));
    float wear = smoothstep(0.45, 0.75, fbm(p * 9.0 + 3.0));
    col = mix(col, vec3(0.58, 0.56, 0.52), 0.4 * wear);
    col *= 1.0 - 0.12 * dents(p);
    col *= 1.0 - 0.25 * capDots(q);
    return vec4(col, 0.56 + 0.2 * wear);
  }`,
  bump: /* glsl */ `float bump(vec3 pk) { vec3 p = dsg(pk); return -0.004 * dents(p) - 0.0012 * capDots(capQ(p)) + 0.0003 * fbm(p * 60.0); }`,
  metalness: 0.72,
  envIntensity: 0.6,
}

/** the canteen: the same tin, a sun of dimples on each face, a row round the rim */
const CANTEEN_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${PUNCH}
  float flaskDots(vec3 p) {
    vec3 q = p - ${v3(CANTEEN.c)};
    float r = length(q.xy);
    float a = atan(q.y, q.x);
    float face = step(${f(CANTEEN.t * 0.5)}, abs(q.z)) * step(r, ${f(CANTEEN.r * 0.9)});
    float h = row(a * 0.02, r - 0.02, 0.02 * 6.2832 / 9.0, 0.0036) + row(a * 0.042, r - 0.042, 0.042 * 6.2832 / 18.0, 0.0034) + dotAt(q.xy, 0.008);
    float a8 = (fract(a / 6.2832 * 8.0 + 0.5) - 0.5) * 6.2832 / 8.0;
    h += step(0.026, r) * step(r, 0.038) * row(r, r * a8, 0.012, 0.0032);
    float rim = step(abs(q.z), ${f(CANTEEN.t * 0.4)}) * row(a * ${f(CANTEEN.r)}, q.z, 0.014, 0.0034);
    return clamp(face * h + rim, 0.0, 1.0);
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.8, 0.81, 0.82) * (0.9 + 0.1 * fbm(p * 30.0));
    float wear = smoothstep(0.45, 0.75, fbm(p * 9.0 + 7.0));
    col = mix(col, vec3(0.58, 0.56, 0.52), 0.4 * wear);
    col *= 1.0 - 0.25 * flaskDots(p);
    return vec4(col, 0.48 + 0.2 * wear);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return -0.003 * dents(p * 1.4) - 0.0012 * flaskDots(p); }`,
  metalness: 0.72,
  envIntensity: 0.6,
}

/** the jerkin: brown leather, quilted in puffed diamonds, a front lacing of cord, stitched edges */
const JERKIN: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(LEATHER)} * (0.86 + 0.18 * fbm(p * 30.0)) * (0.95 + 0.05 * fbm(p * 140.0));
    float u = (p.y + p.z * 0.8 + p.x * 0.5) * 30.0;
    float v = (p.y - p.z * 0.8 - p.x * 0.5) * 30.0;
    float seam = max(fill(abs(fract(u) - 0.5) * 0.033 - 0.0155), fill(abs(fract(v) - 0.5) * 0.033 - 0.0155));
    float quilted = smoothstep(0.745, 0.77, p.y) * (1.0 - smoothstep(1.2, 1.24, p.y));
    col *= 1.0 - 0.3 * seam * quilted;
    // the pillows lighter on top, as leather wears
    float pil = sqrt(abs(sin(3.14159 * u) * sin(3.14159 * v)));
    col *= 1.0 + 0.08 * pil * quilted;
    // the front closing: a dark placket down the middle, laced across with pale cord
    float front = step(0.05, p.x);
    float pl = fill(abs(p.z) - 0.012) * front;
    col = mix(col, col * 0.62, pl);
    float lace = fill(abs(abs(p.z) - 1.3 * abs(fract(p.y * 22.0) - 0.5) * 0.024) - 0.0022) * fill(abs(p.z) - 0.014) * front * step(0.8, p.y) * step(p.y, 1.2);
    col = mix(col, vec3(0.86, 0.78, 0.6), lace);
    // the hem stitched in a pale line
    float hem = (p.x - ${f(HEM.c[0])}) * ${f(HEM.n[0])} + (p.y - ${f(HEM.c[1])}) * ${f(HEM.n[1])};
    col = mix(col, vec3(0.86, 0.78, 0.6), fill(abs(hem - 0.009) - 0.0012) * step(0.4, fract((p.x + p.z) * 90.0)));
    col = mix(col, col * 0.7, fill(hem - 0.004));
    return vec4(col, 0.72);
  }`,
  // the padding's pillows, in the relief
  bump: /* glsl */ `
  float bump(vec3 p) {
    float u = (p.y + p.z * 0.8 + p.x * 0.5) * 30.0;
    float v = (p.y - p.z * 0.8 - p.x * 0.5) * 30.0;
    float quilted = smoothstep(0.745, 0.77, p.y) * (1.0 - smoothstep(1.2, 1.24, p.y));
    return 0.0028 * sqrt(abs(sin(3.14159 * u) * sin(3.14159 * v))) * quilted + 0.0003 * fbm(p * 90.0);
  }`,
  envIntensity: 0.35,
}

/** the sleeves: slate linen, a fine weave, a gold piping above the cuff */
const SLEEVE: PaintSpec = {
  paint: /* glsl */ `
  ${sleeveBand(UNTIL, 0.03)}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(SLATE)} * (0.9 + 0.12 * fbm(p * 50.0)) * (0.97 + 0.03 * sin(p.y * 700.0) * sin((p.x + p.z) * 700.0));
    vec3 b = sleeveBand(p);
    col = mix(col, ${vec3(GOLD)}, b.x * step(0.45, b.z) * step(b.z, 0.8));
    return vec4(col, 0.9);
  }`,
}

const LINEN = /* glsl */ `vec3 linen(vec3 p) { return vec3(0.96, 0.94, 0.9) * (0.94 + 0.06 * fbm(p * 80.0)); }`
const CUFF: PaintSpec = { paint: /* glsl */ `${LINEN}\nvec4 paint(vec3 p, vec3 n) { return vec4(linen(p), 0.85); }` }
/** the collar: white linen, a line of stitches round its edge */
const COLLAR: PaintSpec = {
  paint: /* glsl */ `
  ${LINEN}
  vec4 paint(vec3 p, vec3 n) {
    float a = atan(p.z, p.x - 0.02);
    float R = 0.098 - 0.012 * cos(a) * cos(a);
    float e = length(vec2((p.x - 0.022) * 1.05, p.z)) - R;
    vec3 col = linen(p);
    col *= 1.0 - 0.12 * fill(abs(e + 0.009) - 0.0011) * step(0.4, fract(a * 40.0));
    return vec4(col, 0.85);
  }`,
}

/** the belt and the strap: dark leather, stitched along both edges */
const beltSpec = (b: { c: readonly number[]; n: readonly number[]; w: number }): PaintSpec => ({
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float v = dot(p - ${v3(b.c)}, ${v3(b.n)}) / ${f(b.w)};
    vec3 col = vec3(0.3, 0.18, 0.1) * (0.88 + 0.16 * fbm(p * 50.0));
    col = mix(col, vec3(0.86, 0.76, 0.56), fill(abs(abs(v) - 0.68) - 0.07) * step(0.4, fract((p.x + p.y + p.z) * 90.0)));
    return vec4(col, 0.66);
  }`,
  envIntensity: 0.4,
})

/** the alforja: tan leather, the flap's edge darker and stitched, woven stripes (slate and ochre) across it */
const BAG_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(BAG.c)};
    vec3 col = vec3(0.56, 0.35, 0.18) * (0.86 + 0.18 * fbm(p * 40.0));
    float flapEdge = q.y + 0.018 - 0.025 * abs(q.x) / ${f(BAG.half[0])};
    float outer = step(0.6, -n.z);
    float onFlap = outer * step(0.0, flapEdge);
    // two woven bands across the flap, slate and ochre
    float bandV = abs(q.y - 0.03);
    col = mix(col, ${vec3(SLATE)} * 0.95, onFlap * fill(bandV - 0.009));
    col = mix(col, ${vec3(GOLD)}, onFlap * fill(abs(bandV - 0.015) - 0.003));
    col = mix(col, col * 0.75, outer * fill(abs(flapEdge) - 0.004));
    col = mix(col, vec3(0.9, 0.8, 0.6), outer * step(0.45, fract(q.x * 110.0)) * fill(abs(flapEdge - 0.008) - 0.0012));
    return vec4(col, 0.66);
  }`,
  envIntensity: 0.4,
}

/** paned breeches: wide slate and ochre panes (fewer than Quijote's), stitched edges, a dark band below the knee */
const BREECHES: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float s = sign(p.z + 1e-4);
    float a = atan(p.z - s * 0.1, p.x);
    float k = floor(a * ${f(PANES)} / 6.2832 + 0.5);
    float pane = mod(k + 20.0, 2.0);
    vec3 col = mix(${vec3(SLATE)} * 0.9, ${vec3(GOLD)}, pane) * (0.9 + 0.12 * fbm(p * 60.0));
    float e = abs(fract(a * ${f(PANES)} / 6.2832 + 0.5) - 0.5);
    col *= 1.0 - 0.25 * smoothstep(0.44, 0.49, e);
    float bands = max(step(0.8, p.y), step(p.y, ${f(BREECH_HEM + 0.03)}));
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

/** the boots: brown leather, a darker sole, the turned cuff paler, its lining tan */
const BOOT: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float s = sign(p.z + 1e-4);
    vec3 col = vec3(0.42, 0.26, 0.15) * (0.9 + 0.14 * fbm(p * 30.0));
    col *= 0.94 + 0.06 * sin(p.y * 120.0 + fbm(p * 12.0) * 6.0) * step(0.08, p.y) * step(p.y, 0.15);
    col = mix(col, vec3(0.2, 0.13, 0.08), step(p.y, 0.026));
    vec2 r = vec2(p.x, p.z - s * 0.1);
    float inward = step(dot(normalize(r), n.xz), -0.2) * step(0.15, p.y);
    col = mix(col, vec3(0.72, 0.55, 0.36), inward);
    col = mix(col, col * 1.28, step(0.168, p.y) * (1.0 - inward));
    return vec4(col, 0.6);
  }`,
  envIntensity: 0.45,
}

/** the bread: a golden-brown crust, darker on the dome, pale crumb where it's torn and bitten, the score lighter */
const BREAD: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(BREAD_C)};
    float up = dot(q, ${v3(BREAD_UP)});
    vec3 crust = mix(vec3(0.84, 0.58, 0.3), vec3(0.6, 0.34, 0.14), smoothstep(-0.01, 0.05, up));
    crust *= 0.88 + 0.16 * fbm(p * 90.0);
    // flour dusted over the dome
    crust = mix(crust, vec3(0.93, 0.88, 0.78), 0.3 * smoothstep(0.55, 0.8, fbm(p * 70.0)) * smoothstep(0.03, 0.055, up));
    vec3 crumb = vec3(0.96, 0.88, 0.7) * (0.88 + 0.16 * vnoise(p * 700.0));
    float bite = 1e3;
    ${BITES.map((b) => `bite = min(bite, length(p - ${v3(b)}) - ${f(BITE_R + 0.003)});`).join('\n    ')}
    float c = fill(bite);
    // the scored cross, where the crust opened pale
    vec3 ax = ${v3(BREAD_AXIS)};
    vec3 sd = ${v3(BREAD_SIDE)};
    float sc = fill(min(abs(dot(q, normalize(ax + sd))), abs(dot(q, normalize(ax - sd)))) - 0.006) * smoothstep(0.045, 0.056, up);
    vec3 col = mix(crust, crumb, c);
    col = mix(col, vec3(0.92, 0.76, 0.5), sc * (1.0 - c));
    return vec4(col, mix(0.62, 0.9, c));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0008 * fbm(p * 120.0); }`,
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const mask = P(MASK)
  const dark = P(darkSpec(NO_CREST))
  const cap = P(CAP_SPEC)
  cap.side = THREE.DoubleSide
  return {
    eyes,
    mats: {
      skin: P(SKIN_WOOD),
      sleeve: P(SLEEVE),
      cuff: P(CUFF),
      jerkin: P(JERKIN),
      collar: P(COLLAR),
      belt: P(beltSpec(BELT)),
      strap: P(beltSpec(SLING)),
      tin: plainMaterial('#cfd1d4', 0.34, 0.85, env, 1.0),
      bag: P(BAG_SPEC),
      canteen: P(CANTEEN_SPEC),
      cork: plainMaterial('#a47a4e', 0.9),
      cordage: plainMaterial('#8a6a44', 0.85),
      breeches: P(BREECHES),
      hose: P(HOSE),
      boot: P(BOOT),
      bread: P(BREAD),
      dMask: mask,
      dLid: mask,
      dEye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
      dBrow: dark,
      dStache: dark,
      dBeard: P(darkSpec(BEARD_CREST)),
      dHair: P(darkSpec(HAIR_CREST)),
      dCap: cap,
    },
  }
}
