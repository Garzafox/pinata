// PROTOTYPE — throwaway look test (see ./sancho.ts): Sancho Panza's materials, the same carver's paint as Don Quijote's
// (../quijote/headPaint.ts): matte folk colours over real wood relief (grain lines, ring bands, chisel cuts, gouges
// and pores in the bump), the colour following the grain, a wash sunk in the grooves, the paint worn thin on crests.
// His face tanned peach with round rosy spots; big painted eyes with a thin black outline, glancing and blinking; a dark
// mouth with a row of painted teeth on each jaw (they show when he chews); black carved hair, moustache and beard, the
// grain showing through; the hat carved and painted as straw with a faded red band; the spoon bare wood. The body in
// matte homespun colours that sit beside Quijote's slate, ochre and tin: cream, brown, faded red, slate, rawhide, and a
// striped woven alforja. Every pattern is branch-free, a function of the rest position; the head's are in its natural
// frame (see HS in ./b.ts), mapped back here.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial } from '../../humano/paint'
import { BAG, BEARD_LOCKS, BITES, BITE_R, CHEESE, DROP, EYE, HAIR_LOCKS, HAT, HP, HS, JERKIN, LIDS, MOUTH, SEAM, SPOT, STRAP, WAIST } from './sancho'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const FACE = '#d98d5a'
const ROSY = '#d4554a'
/** bare wood where the paint wears thin */
const RAW = '#c9975f'
const WOOD = '#a4703e'
const BLACK = '#2e2622'
const STRAW = '#d8b35c'
const BAND = '#a8443a'

/** the head's paint in its natural frame: p and n mapped back from the kit's (see HS, HP in ./b.ts) */
function natural(spec: PaintSpec): PaintSpec {
  const toNat = `(${v3(HP)} + (p - ${v3([HP[0], HP[1] - DROP, HP[2]])}) / ${v3(HS)})`
  return {
    ...spec,
    paint: `${spec.paint.replace('vec4 paint(vec3 p, vec3 n)', 'vec4 paint0(vec3 p, vec3 n)')}\nvec4 paint(vec3 p, vec3 n) { return paint0(${toNat}, normalize(n * ${v3(HS)})); }`,
    bump: spec.bump ? `${spec.bump.replace('float bump(vec3 p)', 'float bump0(vec3 p)')}\nfloat bump(vec3 p) { return bump0(${toNat}); }` : undefined,
  }
}

/** the carver's wood, shared with Quijote's (../../quijote/headPaint.ts): gouges, curvature, grain, rings, pores, chisel */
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
}
/** thin paint over wood: darker in the grain lines, ring bands and pores, a wash in the creases, worn on the crests */
vec3 overWood(vec3 col, vec3 p, vec3 n, float wash) {
  col *= 1.0 - 0.07 * rings(p) * near(p, 60.0) - 0.06 * lines(p) * near(p, 380.0) - 0.08 * pores(p) * near(p, 900.0);
  float k = curv(p, n);
  col *= 1.0 - wash * smoothstep(-8.0, -40.0, k);
  return mix(col, ${vec3(RAW)}, 0.35 * smoothstep(40.0, 140.0, k) * (0.4 + 0.6 * lines(p)));
}
`

/** the face: tanned peach, round rosy spots, a rosy nose tip, soft brown sockets; the mouth dark with painted teeth */
const FACE_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(FACE)} * (0.95 + 0.07 * fbm(p * 9.0));
    float front = smoothstep(0.07, 0.11, p.x);
    float ck = 1.0 - smoothstep(${f(SPOT.r - 0.004)}, ${f(SPOT.r + 0.004)}, length(vec2(p.y - ${f(SPOT.y)}, abs(p.z) - ${f(SPOT.z)})));
    col = mix(col, ${vec3(ROSY)}, 0.72 * front * ck);
    float nz = smoothstep(0.2, 0.226, p.x) * (1.0 - smoothstep(0.014, 0.03, abs(p.z))) * (1.0 - smoothstep(1.5, 1.53, p.y)) * step(1.47, p.y);
    col = mix(col, ${vec3(ROSY)}, 0.35 * nz);
    vec2 eo = vec2(p.y - ${f(EYE.y)}, abs(p.z) - ${f(EYE.z)});
    float sock = 1.0 - smoothstep(0.5, 1.1, length(eo / vec2(0.034, 0.048)));
    col = mix(col, col * vec3(0.8, 0.7, 0.64), front * 0.5 * sock);
    col = overWood(col, p, n, 0.18);
    // the mouth: the seam's faces and the cavity behind the lips near-black; a row of painted teeth on each jaw's edge
    float az = abs(p.z);
    float seam = min(${f(SEAM.top)}, ${f(SEAM.y)} + 0.5 * max(0.0, az - 0.058) + 1.2 * max(0.0, az - 0.1) + 0.25 * max(0.0, 0.12 - p.x));
    float cap = (1.0 - smoothstep(0.0055, 0.0075, abs(p.y - seam - ${f(SEAM.over / 2)}))) * smoothstep(0.86, 0.94, abs(n.y)) * step(${f(SEAM.back + 0.003)}, p.x);
    float cav = 1.0 - smoothstep(1.0, 1.2, length((p - ${v3(MOUTH.c)}) / ${v3(MOUTH.r)}));
    col = mix(col, vec3(0.08, 0.035, 0.03), max(cap, cav));
    float teeth = cap * smoothstep(0.135, 0.15, p.x) * (1.0 - smoothstep(0.034, 0.04, az)) * (1.0 - smoothstep(0.36, 0.44, abs(fract(p.z / 0.012) - 0.5)));
    col = mix(col, vec3(0.9, 0.85, 0.72), teeth);
    return vec4(col, 0.82);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return woodBump(p); }`,
  envIntensity: 0.14,
}

/** the black carving: \`crest(p)\` 1 on a lock, 0 in the groove between */
const blackSpec = (crest: string): PaintSpec => ({
  paint: /* glsl */ `
  ${CARVE}
  ${crest}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(BLACK)} * (0.92 + 0.12 * fbm(p * 14.0));
    // the grain shows through the thin black, a little browner
    col = mix(col, col * vec3(1.35, 1.2, 1.05), 0.4 * grain(p));
    col *= 1.0 - 0.06 * lines(p) * near(p, 380.0);
    float gr = 1.0 - crest(p);
    float k = curv(p, n);
    col *= 1.0 - 0.45 * max(smoothstep(0.3, 0.95, gr), smoothstep(-15.0, -70.0, k));
    // the crests catch the light: worn to the brown wood
    float worn = smoothstep(70.0, 180.0, k) * smoothstep(0.4, 0.7, fbm(p * 40.0));
    col = mix(col, ${vec3(WOOD)} * 0.8, 0.5 * worn);
    col = mix(col, col * 1.5, 0.35 * smoothstep(0.7, 1.0, crest(p)) * step(0.5, 1.0 - gr));
    return vec4(col, 0.78);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * gouge(p, 70.0) + 0.00025 * grain(p) + 0.00005 * lines(p) * near(p, 380.0); }`,
  envIntensity: 0.14,
})
const NO_CREST = /* glsl */ `float crest(vec3 p) { return 1.0; }`
const BEARD_CREST = /* glsl */ `
float crest(vec3 p) {
  float u = atan(p.z, p.x - 0.02) * ${f(BEARD_LOCKS)} / 3.14159 + 0.18 * sin(p.y * 70.0);
  return sqrt(abs(cos(3.14159 * u)));
}`
const HAIR_CREST = /* glsl */ `
float crest(vec3 p) {
  float u = atan(p.z, -p.x + 0.02) * ${f(HAIR_LOCKS)} / 3.14159 + 0.12 * sin(p.y * 55.0);
  return sqrt(abs(cos(3.14159 * u)));
}`

/** the eyeballs: painted big, warm white, a dark brown iris glancing (uLook), a thin black outline round the almond
 * opening, the upper lid closing in a blink */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, -0.02 + 0.16 * uLook.y, 0.12 * sd + 0.34 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.95, 0.93, 0.86);
    col = mix(col, vec3(0.3, 0.18, 0.1), fill(di - 0.46));
    col = mix(col, vec3(0.16, 0.09, 0.05), fill(di - 0.46) * smoothstep(0.32, 0.46, di));
    col = mix(col, vec3(0.03), fill(di - 0.21));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.26, 0.2))) - 0.085));
    float across = n.z * sd - 0.3;
    float up = ${f(LIDS.upper - 0.04)} - 0.5 * across * across - 1.6 * uBlink;
    float lo = ${f(LIDS.lower + 0.04)} + 0.5 * across * across;
    float lid = max(fill(up - n.y), fill(n.y - lo));
    col = mix(col, ${vec3(FACE)} * 0.86, lid);
    float open = step(lo, up + 0.05) * step(0.1, n.x);
    col = mix(col, vec3(0.06, 0.04, 0.03), open * max(fill(abs(n.y - up) - 0.045), fill(abs(n.y - lo) - 0.028)));
    return vec4(col, mix(0.45, 0.82, lid));
  }`,
  envIntensity: 0.3,
})

// the hat's own frame: q = HINV · (p − c)
const hinv = (() => {
  const m = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...HAT.tilt))).transpose()
  return `mat3(${m.elements.map(f).join(', ')})`
})()

/** the hat: carved and painted as woven straw (the plait's rings cut round the brim and up the crown), a faded red
 * band with a black line each side and white folk dots, the rolled edge darker */
const HAT_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec3 hatQ(vec3 p) { return ${hinv} * (p - ${v3(HAT.c)}); }
  float plait(vec3 q) {
    float r = length(q.xz);
    float crown = step(r, ${f(HAT.crownR + 0.006)}) * step(0.018, q.y);
    float u = mix(r, q.y + 0.3, crown) * 150.0;
    float a = atan(q.z, q.x) * 18.0;
    return 0.5 + 0.5 * sin(u * 6.2832 + 0.9 * sin(a + u));
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = hatQ(p);
    float r = length(q.xz);
    vec3 col = ${vec3(STRAW)} * (0.93 + 0.1 * fbm(p * 20.0));
    col *= 0.9 + 0.12 * plait(q);
    // the band round the crown's foot
    float bv = (q.y - 0.02) / 0.036;
    float onBand = step(r, ${f(HAT.crownR + 0.01)}) * step(0.0, bv) * step(bv, 1.0);
    vec3 bc = ${vec3(BAND)} * (0.92 + 0.1 * fbm(p * 30.0));
    bc = mix(bc, vec3(0.1, 0.07, 0.06), fill(abs(bv - 0.1) - 0.07) + fill(abs(bv - 0.9) - 0.07));
    float a = atan(q.z, q.x) * ${f(HAT.crownR)};
    bc = mix(bc, vec3(0.93, 0.88, 0.76), fill(length(vec2((fract(a / 0.024) - 0.5) * 0.024, (bv - 0.5) * 0.036)) - 0.0042));
    col = mix(col, bc, onBand);
    // the rolled edge a shade darker
    col = mix(col, col * 0.78, smoothstep(${f(HAT.brimR - 0.03)}, ${f(HAT.brimR - 0.01)}, r));
    col = overWood(col, p, n, 0.25);
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { vec3 q = hatQ(p); return 0.0012 * plait(q) * step(0.02, abs(q.y - 0.038) - 0.0) + 0.6 * woodBump(p); }`,
  envIntensity: 0.14,
}

/** bare carved wood, oiled: the spoon */
const SPOON: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3('#b8834e')} * (0.9 + 0.1 * fbm(p * 30.0));
    col = mix(col, col * 0.75, 0.5 * grain(p * 1.4));
    return vec4(overWood(col, p, n, 0.25), 0.7);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.00025 * grain(p * 1.4) + 0.0006 * gouge(p, 60.0); }`,
  envIntensity: 0.2,
}

/**
 * His bare skin (hands, forearms, neck, shins and feet) is the same carved and painted wood as his face: the face's
 * peach-ochre over the wood's relief, the grain running along the limbs and fingers, fine chisel cuts and pores, a wash
 * in the creases (between the fingers, round the toes), the paint worn paler on the ridges (knuckles, ankle bones). The
 * relief is gentler than the face's, so the hands stay readable. And the abarcas' cords wound criss-cross up each shin.
 */
const SKIN: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(FACE)} * (0.95 + 0.07 * fbm(p * 12.0));
    // the grain along the limbs: long darker lines, a few pores
    col *= 1.0 - 0.09 * lines(p) * near(p, 380.0) - 0.08 * pores(p) * near(p, 900.0);
    col = mix(col, col * vec3(0.9, 0.84, 0.78), 0.25 * grain(p * vec3(1.0, 0.25, 1.0)) * near(p, 260.0));
    float k = curv(p, n);
    col *= 1.0 - 0.2 * smoothstep(-10.0, -60.0, k);
    col = mix(col, ${vec3(RAW)}, 0.4 * smoothstep(50.0, 180.0, k) * (0.4 + 0.6 * lines(p)));
    float a = atan(abs(p.z) - 0.1, p.x) / 6.2832;
    float c1 = abs(fract(a + p.y * 7.0) - 0.5);
    float c2 = abs(fract(-a + p.y * 7.0) - 0.5);
    float cord = max(fill(c1 - 0.03), fill(c2 - 0.03)) * step(0.13, p.y) * step(p.y, 0.33);
    col = mix(col, ${vec3('#cdb487')} * (0.9 + 0.1 * sin(p.y * 900.0)), cord);
    col = mix(col, col * 0.8, fill(abs(p.y - 0.33) - 0.006) * step(p.y, 0.4));
    return vec4(col, mix(0.82, 0.8, cord));
  }`,
  // the wood's relief, gentler than the face's: shallow gouges and chisel cuts, the grain lines, the pores
  bump: /* glsl */ `float bump(vec3 p) {
    return 0.0008 * gouge(p, 34.0) + 0.0006 * chisel(p) + 0.00008 * lines(p) * near(p, 380.0) + 0.00012 * grain(p * vec3(1.0, 0.25, 1.0)) * near(p, 260.0) - 0.00005 * pores(p) * near(p, 900.0);
  }`,
  envIntensity: 0.14,
}

const HOMESPUN = /* glsl */ `vec3 homespun(vec3 p) { return ${vec3('#e9ddc0')} * (0.93 + 0.06 * fbm(p * 60.0)) * (0.97 + 0.03 * sin(p.y * 800.0) * sin((p.x + p.z) * 800.0)); }`
/** the shirt, and the jerkin's lacing drawn across the V where the shirt shows */
const SHIRT: PaintSpec = {
  paint: /* glsl */ `
  ${HOMESPUN}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = homespun(p);
    float w = ${f(JERKIN.open0)} + ${f(JERKIN.open1)} * max(0.0, ${f(JERKIN.openY)} - p.y);
    float tri = abs(fract(p.y * 22.0) - 0.5) * 2.0;
    float zc = (tri * 2.0 - 1.0) * w * 0.92;
    float lace = max(fill(abs(p.z - zc) - 0.0035), fill(abs(p.z + zc) - 0.0035)) * step(0.02, p.x) * step(0.86, p.y) * step(p.y, 1.2);
    col = mix(col, ${vec3('#5a3a22')}, lace);
    return vec4(col, 0.95);
  }`,
}
const SLEEVE: PaintSpec = { paint: /* glsl */ `${HOMESPUN}\nvec4 paint(vec3 p, vec3 n) { return vec4(homespun(p), 0.95); }` }

/** the jerkin: brown wool-felt, a darker stitched edge down the V with eyelets for the lacing */
const JERKIN_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3('#7a4b2c')} * (0.88 + 0.14 * fbm(p * 30.0)) * (0.96 + 0.04 * fbm(p * 150.0));
    float w = ${f(JERKIN.open0)} + ${f(JERKIN.open1)} * max(0.0, ${f(JERKIN.openY)} - p.y);
    float e = (abs(p.z) - w) * step(0.02, p.x);
    float fr = step(0.02, p.x);
    col = mix(col, col * 0.66, fr * step(e, 0.012));
    col = mix(col, ${vec3('#d9c79c')}, fr * step(0.4, fract(p.y * 120.0)) * fill(abs(e - 0.018) - 0.0012));
    // the eyelets, where the lacing turns
    float ey = (fract(p.y * 22.0 + 0.5) - 0.5) / 22.0;
    col = mix(col, vec3(0.1, 0.07, 0.05), fr * fill(length(vec2(ey, e - 0.006)) - 0.0035) * step(0.86, p.y) * step(p.y, 1.2));
    return vec4(col, 0.9);
  }`,
  envIntensity: 0.3,
}

/** the breeches: slate homespun (Quijote's own colour, faded), darker gathers at the cuff */
const BREECHES: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3('#63707c')} * (0.9 + 0.1 * fbm(p * 60.0)) * (0.97 + 0.03 * sin(p.y * 700.0) * sin((p.x + p.z) * 700.0));
    float a = atan(p.x, abs(p.z) - 0.1);
    float cuff = 1.0 - smoothstep(0.37, 0.41, p.y);
    col *= 1.0 - cuff * 0.14 * (0.5 + 0.5 * sin(a * 14.0));
    col = mix(col, col * 0.72, cuff * step(p.y, 0.382));
    return vec4(col, 0.95);
  }`,
}

/** the sash: faded red wool, two thin ochre stripes; stripes running down the tails */
const SASH: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float v = dot(p - ${v3(WAIST.c)}, ${v3(WAIST.n)}) / ${f(WAIST.w)};
    vec3 red = ${vec3('#b0463a')} * (0.9 + 0.12 * fbm(p * 80.0));
    vec3 col = mix(red, ${vec3('#d0a24c')}, fill(abs(abs(v) - 0.6) - 0.08));
    float off = step(1.2, abs(v));
    col = mix(col, mix(red, ${vec3('#d0a24c')}, step(0.84, fract(p.y * 16.0))), off);
    return vec4(col, 0.95);
  }`,
}

/** the strap: leather, stitched along both edges */
const STRAP_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float v = dot(p - ${v3(STRAP.c)}, ${v3(STRAP.n)}) / ${f(STRAP.w)};
    vec3 col = ${vec3('#5c3a22')} * (0.88 + 0.16 * fbm(p * 50.0));
    col = mix(col, ${vec3('#d9c79c')}, fill(abs(abs(v) - 0.68) - 0.07) * step(0.4, fract((p.x + p.y) * 90.0)));
    return vec4(col, 0.7);
  }`,
  envIntensity: 0.35,
}

/** the alforja: woven wool in bands (red, ochre, cream, black, slate), a row of lozenges on the flap */
const BAG_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(BAG.c)};
    float t = q.y / ${f(BAG.half[1])};
    float b = fract(t * 2.6 + 0.2);
    vec3 col = ${vec3('#a8443a')};
    col = mix(col, ${vec3('#d0a24c')}, step(0.3, b) * step(b, 0.5));
    col = mix(col, ${vec3('#e6d8b8')}, step(0.5, b) * step(b, 0.62));
    col = mix(col, ${vec3('#2e2622')}, step(0.62, b) * step(b, 0.7));
    col = mix(col, ${vec3('#63707c')}, step(0.7, b) * step(b, 0.86));
    // lozenges along the flap's middle band
    float u = q.x / 0.03;
    vec2 d = vec2(abs(fract(u) - 0.5) * 0.03, q.y - 0.03);
    float loz = fill(d.x + abs(d.y) * 0.8 - 0.011) * step(0.02, -n.z);
    col = mix(col, ${vec3('#e6d8b8')}, loz);
    col = mix(col, ${vec3('#a8443a')}, fill(d.x + abs(d.y) * 0.8 - 0.005) * step(0.02, -n.z));
    // the weave
    col *= 0.9 + 0.1 * step(0.5, fract(q.x * 260.0 + step(0.5, fract(q.y * 260.0)) * 0.5));
    col *= 0.94 + 0.08 * fbm(p * 60.0);
    return vec4(col, 0.95);
  }`,
}
const TASSEL: PaintSpec = {
  // the pompoms red, gold and slate by turns along the bag; their wool tufted
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) {
    float i = floor((p.x - ${f(BAG.c[0] - 0.075)}) / 0.037);
    vec3 c = mix(${vec3('#b0463a')}, ${vec3('#d0a24c')}, step(0.5, fract(i * 0.5)));
    c = mix(c, ${vec3('#5c3a22')}, step(${f(BAG.c[1] - BAG.half[1] - 0.012)}, p.y));
    return vec4(c * (0.8 + 0.25 * vnoise(p * 700.0)), 0.95);
  }`,
}

const SOLE: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = ${vec3('#9c6e45')} * (0.92 + 0.08 * fbm(p * 60.0)); c *= mix(0.75, 1.0, step(0.011, p.y)); return vec4(c, 0.8); }`,
}
const SANDAL: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = ${vec3('#c9ad7c')} * (0.9 + 0.1 * sin((p.x + p.z + p.y) * 700.0)); return vec4(c, 0.75); }`,
}

/** the Manchego: the rind's plaited zigzag (pleita) in ochre-brown, the cut faces cream with a few small eyes */
const CHEESE_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(CHEESE.apex)};
    float al = dot(q, ${v3(CHEESE.a)});
    float v = dot(q, ${v3(CHEESE.s)});
    float w = dot(q, ${v3(CHEESE.u)});
    float r = length(vec2(al, v));
    float rindSide = smoothstep(${f(CHEESE.R - 0.006)}, ${f(CHEESE.R - 0.002)}, r);
    float rindTop = smoothstep(${f(CHEESE.h - 0.004)}, ${f(CHEESE.h - 0.0015)}, abs(w));
    vec3 cut = ${vec3('#f0dca0')} * (0.94 + 0.06 * fbm(p * 200.0));
    cut = mix(cut, cut * 0.8, smoothstep(0.35, 0.0, cell(p * 160.0).x) * 0.6);
    // the zigzag plait round the rind, and the flower-press on the flat top and bottom
    float zz = abs(fract(atan(v, -al) * 30.0) - 0.5);
    float plait = fill(abs(fract(w * 60.0 + zz * 0.8) - 0.5) - 0.18);
    vec3 rind = ${vec3('#b98a44')} * (0.85 + 0.15 * plait) * (0.92 + 0.1 * fbm(p * 90.0));
    float press = 0.5 + 0.5 * sin(r * 500.0) * sin(atan(v, -al) * 60.0);
    vec3 top = ${vec3('#c89a52')} * (0.9 + 0.12 * press);
    vec3 col = mix(cut, rind, rindSide);
    col = mix(col, top, rindTop * (1.0 - rindSide));
    float bite = 1e3;
    ${BITES.map((b) => `bite = min(bite, length(p - ${v3(b)}) - ${f(BITE_R + 0.003)});`).join('\n    ')}
    col = mix(col, ${vec3('#f3e2ae')}, fill(bite));
    return vec4(col, mix(0.7, 0.85, rindSide));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * fbm(p * 150.0); }`,
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const face = P(natural(FACE_SPEC))
  const black = P(natural(blackSpec(NO_CREST)))
  // (seen from below, the crown's inside shows through its open foot)
  const hat = P(natural(HAT_SPEC))
  hat.side = THREE.DoubleSide
  return {
    eyes,
    mats: {
      skin: P(SKIN),
      shirt: P(SHIRT),
      sleeve: P(SLEEVE),
      jerkin: P(JERKIN_SPEC),
      breeches: P(BREECHES),
      sash: P(SASH),
      strap: P(STRAP_SPEC),
      bag: P(BAG_SPEC),
      tassel: P(TASSEL),
      sole: P(SOLE),
      sandal: P(SANDAL),
      face,
      lid: face,
      eye: P(natural(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink }))),
      brow: black,
      stache: black,
      beard: P(natural(blackSpec(BEARD_CREST))),
      hair: P(natural(blackSpec(HAIR_CREST))),
      hat,
      spoon: P(natural(SPOON)),
      cheese: P(CHEESE_SPEC),
    },
  }
}
