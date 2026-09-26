// PROTOTYPE — throwaway look test (see ./pirata1.ts): Background pirate 1's materials. The head in Quijote's craft (matte folk paint
// over carved wood: grain lines, rings, chisel cuts, gouges and pores in the relief, a wash sunk into the carved creases,
// the paint worn thin on the crests): warm peach-ochre, big round rosy spots on the apple cheeks, a rosy nose and lower
// lip, a dark mouth with painted teeth behind the jaw's seam; painted eyes with a thin black outline that glance and
// blink; dark hair and brows with a wash in the grooves; the felt hat painted dusty brown with a slate band; the garlic.
// The body in matte homespun (branch-free GLSL functions of the rest position, as for all the humans): a faded ochre
// smock with slate and red stitching, slate breeches, a red sash, leather, the manchego's zigzag rind.
// The head was built true to shape and un-scaled into the kit (see headGeo in ./c.ts): its paint undoes that first.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../../humano/paint'
import { BOTA, CAVITY, CHEEK, CHEESE, CREASE, EYE, GARLIC, HAT, HD, HEAD_DROP, GRIN, HP, MOUTH, SASH, SLING, SMOCK_HEM, UNTIL, WEDGE, hatMatrix } from './pirata1'

const f = (x: number) => x.toFixed(4)
/** a hex colour as the paint's sRGB vec3 */
const vec3 = (hex: string) => `vec3(${[1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

const OCHRE = '#dea171'
const ROSY = '#d65a4c'
const HAIR = '#2e231c'
const RAW = '#c9975f'
const WOOD = '#a4703e'
const SLATE = '#61728a'
const RED = '#b93430'
const CREAM = '#d2b27c'

/** the head's pieces: paint them in the true head's frame (position and normal) */
function trueHead(spec: PaintSpec): PaintSpec {
  const back = `(${v3(HP)} + (p - ${v3([HP[0], HP[1] - HEAD_DROP, HP[2]])}) / ${v3(HD)})`
  return {
    ...spec,
    paint: `${spec.paint.replace('vec4 paint(vec3 p, vec3 n)', 'vec4 paint0(vec3 p, vec3 n)')}\nvec4 paint(vec3 p, vec3 n) { return paint0(${back}, normalize(n * ${v3(HD)})); }`,
    bump: spec.bump ? `${spec.bump.replace('float bump(vec3 p)', 'float bump0(vec3 p)')}\nfloat bump(vec3 p) { return bump0(${back}); }` : undefined,
  }
}

/** the carved wood: gouges, chisel cuts, rings, grain lines, pores (height), and the carving's curvature */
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
  return 0.0016 * gouge(p, 27.0) + 0.0009 * chisel(p) + 0.00016 * rings(p) * near(p, 60.0) + 0.00007 * lines(p) * near(p, 380.0) - 0.00005 * pores(p) * near(p, 900.0);
}
/** the wood under thin paint: darker in the grain lines, ring bands and pores; a wash in creases, worn on crests */
vec3 overWood(vec3 col, vec3 p, vec3 n, float wash, float wear) {
  col *= 1.0 - 0.07 * rings(p) * near(p, 60.0) - 0.06 * lines(p) * near(p, 380.0) - 0.08 * pores(p) * near(p, 900.0);
  float k = curv(p, n);
  col *= 1.0 - wash * smoothstep(-8.0, -40.0, k);
  col = mix(col, ${vec3(RAW)}, wear * smoothstep(40.0, 140.0, k) * (0.4 + 0.6 * lines(p)));
  return col;
}`

/** the face (and lids): peach-ochre, round rosy spots, the mouth's dark inside and painted teeth */
const FACE: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  float mouthY(float z) { return ${f(MOUTH.y)} + ${f(MOUTH.curve)} * z * z; }
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(OCHRE)} * (0.95 + 0.07 * fbm(p * 9.0));
    float front = smoothstep(0.06, 0.1, p.x);
    float az = abs(p.z);
    // big round rosy spots on the apple cheeks, soft-edged like a brush dab (measured round the face)
    float u = atan(az, p.x + 0.02) - atan(${f(CHEEK[2])}, ${f(CHEEK[0] + 0.02)});
    float ck = 1.0 - smoothstep(0.024, 0.033, length(vec2((p.y - ${f(CHEEK[1])}) , u * 0.17)));
    col = mix(col, ${vec3(ROSY)}, 0.72 * front * ck);
    // the snub nose's tip rosy
    float nz = smoothstep(0.18, 0.205, p.x) * (1.0 - smoothstep(0.018, 0.03, az)) * step(1.47, p.y) * (1.0 - step(1.54, p.y));
    col = mix(col, ${vec3(ROSY)}, 0.4 * nz);
    // the lips: the lower one rosy, the upper a touch
    float my = mouthY(p.z);
    float lipZ = 1.0 - smoothstep(0.05, 0.066, az);
    float lower = lipZ * smoothstep(0.135, 0.15, p.x) * (1.0 - smoothstep(0.02, 0.026, my - p.y)) * step(p.y, my + 0.002);
    float upper = lipZ * smoothstep(0.135, 0.15, p.x) * step(my, p.y) * (1.0 - smoothstep(0.012, 0.017, p.y - my));
    col = mix(col, mix(${vec3(ROSY)}, vec3(0.62, 0.22, 0.2), 0.3), 0.55 * lower + 0.22 * upper);
    // the eyes deep in soft sockets: a brown wash round them
    vec2 eo = vec2(p.y - ${f(EYE.y)}, az - ${f(EYE.z)});
    col = mix(col, col * vec3(0.8, 0.7, 0.64), front * 0.45 * (1.0 - smoothstep(0.5, 1.1, length(eo / vec2(0.032, 0.044)))));
    col = overWood(col, p, n, 0.2, 0.32);
    // the marionette's cuts from the corners of the mouth down the chin: a thin dark line
    float bound = ${f(CREASE.y)} + ${f(CREASE.slope)} * (p.x - ${f(CREASE.x)});
    float cutL = (1.0 - smoothstep(0.0008, 0.0022, abs(az - ${f(MOUTH.slot)}))) * step(p.y, my) * step(bound, p.y) * step(0.1, p.x);
    col = mix(col, col * 0.8, 0.5 * cutL);
    // the seam's faces: the upper jaw's underside (teeth painted along its front), the jaw's top (dark gums), the cavity
    float slot = step(az, ${f(MOUTH.slot)}) * step(0.08, p.x);
    float capU = (1.0 - smoothstep(0.0015, 0.003, abs(p.y - my))) * step(n.y, -0.5) * slot;
    float capL = (1.0 - smoothstep(0.0015, 0.003, abs(p.y - my - 0.003))) * step(0.5, n.y) * slot;
    float cav = (1.0 - smoothstep(1.0, 1.25, length((p - ${v3(CAVITY.c)}) / ${v3(CAVITY.r)}))) * step(0.06, p.x);
    col = mix(col, vec3(0.08, 0.035, 0.03), max(max(capU, cav), capL));
    col = mix(col, vec3(0.36, 0.1, 0.09), capL * smoothstep(0.13, 0.15, p.x));
    // the grin's carved walls: dark red inside the lips
    float gd = abs(p.y - my - ${f(GRIN.dy)}) - ${f(GRIN.h)} * max(0.0, 1.0 - pow(p.z / ${f(GRIN.z)}, 2.0));
    float walls = (1.0 - smoothstep(0.0005, 0.002, gd)) * smoothstep(0.35, 0.55, abs(n.y)) * step(0.12, p.x);
    col = mix(col, vec3(0.3, 0.08, 0.07), walls);
    float teeth = capU * smoothstep(0.145, 0.152, p.x) * (1.0 - smoothstep(0.04, 0.048, az)) * (1.0 - smoothstep(0.38, 0.46, abs(fract(p.z / 0.0125 + 0.5) - 0.5)));
    col = mix(col, vec3(0.9, 0.85, 0.72), teeth);
    return vec4(col, 0.8);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return woodBump(p); }`,
  envIntensity: 0.14,
}

/** the dark carved hair and brows: grooved locks with a darker wash in them, the grain showing, worn to wood on crests */
/** the bare hands, neck, shins and feet: the same carved and painted wood as the face (peach-ochre over the grain,
 * chisel cuts and pores; paler where the paint wears on the ridges), its grain running down the limbs */
const SKIN_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(OCHRE)} * (0.95 + 0.07 * fbm(p * 9.0));
    col = overWood(col, p, n, 0.2, 0.35);
    return vec4(col, 0.8);
  }`,
  // (finer, shallower gouges than the face's, so the fingers stay clean)
  bump: /* glsl */ `float bump(vec3 p) { return 0.0007 * gouge(p, 48.0) + 0.0006 * chisel(p * 1.6) + 0.00016 * rings(p) * near(p, 60.0) + 0.00008 * lines(p) * near(p, 380.0) - 0.00005 * pores(p) * near(p, 900.0); }`,
  envIntensity: 0.14,
}

const HAIR_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  float crest(vec3 p) {
    float th = atan(p.z, -p.x + 0.02);
    float u = th * 8.0 / 3.14159 + 0.15 * sin(p.y * 60.0);
    // (only on the hair round the back; the brows have no locks)
    return mix(1.0, sqrt(abs(cos(3.14159 * u))), step(p.x, 0.07));
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(HAIR)} * (0.9 + 0.15 * fbm(p * 14.0));
    col = mix(col, col * 1.45, 0.3 * grain(p));
    float k = curv(p, n);
    float gr = 1.0 - crest(p);
    col *= 1.0 - 0.35 * max(smoothstep(0.3, 0.95, gr), smoothstep(-15.0, -70.0, k));
    col = mix(col, ${vec3(WOOD)} * 0.8, 0.45 * smoothstep(90.0, 200.0, k) * smoothstep(0.45, 0.7, fbm(p * 40.0)));
    return vec4(col, 0.82);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * gouge(p, 70.0) + 0.00025 * grain(p) + 0.00006 * lines(p) * near(p, 380.0); }`,
  envIntensity: 0.14,
}

/** the eyeballs: painted, a warm white, a big dark-brown iris glancing (uLook) with a twinkle, the smiling almond
 * opening (the lower lid arched up) outlined in thin black; a blink closes the upper lid */
const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    float sd = sign(p.z);
    vec3 look = normalize(vec3(1.0, -0.02 + 0.16 * uLook.y, 0.12 * sd + 0.34 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.96, 0.93, 0.86);
    col = mix(col, vec3(0.34, 0.2, 0.1), fill(di - 0.5));
    col = mix(col, vec3(0.18, 0.1, 0.06), fill(di - 0.5) * smoothstep(0.32, 0.5, di));
    col = mix(col, vec3(0.03), fill(di - 0.24));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.26, 0.2))) - 0.1));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, -0.18, -0.2))) - 0.05));
    float across = n.z * sd - 0.25;
    float up = 0.32 - 0.5 * across * across - 1.7 * uBlink;
    float lo = -0.34 + 0.16 * (1.0 - 3.0 * across * across);
    float lid = max(fill(up - n.y), fill(n.y - lo));
    col = mix(col, ${vec3(OCHRE)} * 0.9, lid);
    float open = step(lo, up + 0.05) * step(0.1, n.x);
    col = mix(col, vec3(0.06, 0.04, 0.03), open * max(fill(abs(n.y - up) - 0.05), fill(abs(n.y - lo) - 0.03)));
    return vec4(col, mix(0.45, 0.8, lid));
  }`,
  envIntensity: 0.3,
})

/** the hat's own frame (its base at the origin, y up its crown's axis) */
const hatInv = (() => {
  const m = new THREE.Matrix3().setFromMatrix4(hatMatrix()).transpose()
  return `mat3(${m.elements.map(f).join(', ')})`
})()

/** the felt hat, carved and painted: dusty brown, a slate band with an ochre line round the crown, the brim's underside darker */
const HAT_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = ${hatInv} * (p - ${v3(HAT.c)});
    float r = length(q.xz);
    vec3 col = vec3(0.56, 0.42, 0.3) * (0.92 + 0.12 * fbm(p * 12.0));
    // the band round the crown
    float crown = step(r, ${f(HAT.crownR + 0.008)});
    float bv = (q.y - 0.02) / 0.034;
    float bandM = crown * step(0.0, bv) * step(bv, 1.0);
    col = mix(col, ${vec3(SLATE)} * (0.92 + 0.1 * fbm(p * 60.0)), bandM);
    col = mix(col, vec3(0.86, 0.66, 0.3), bandM * fill(abs(bv - 0.5) - 0.07));
    // the underside of the brim in shadow paint
    col *= mix(1.0, 0.72, step(n.y, -0.3) * step(${f(HAT.crownR + 0.01)}, r) * step(q.y, 0.03));
    col = overWood(col, p, n, 0.22, 0.4);
    return vec4(col, 0.84);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return woodBump(p); }`,
  envIntensity: 0.14,
}

/** the garlic: cream-white cloves streaked violet, a straw stalk, tan roots */
const GARLIC_SPEC: PaintSpec = {
  paint: /* glsl */ `
  ${CARVE}
  vec4 paint(vec3 p, vec3 n) {
    vec3 up = ${v3(GARLIC.up)};
    vec3 q = p - ${v3(GARLIC.c)};
    float h = dot(q, up);
    vec3 t1 = normalize(cross(up, vec3(0.0, 0.0, 1.0)));
    vec3 t2 = cross(up, t1);
    float a = atan(dot(q, t2), dot(q, t1));
    float valley = 0.5 + 0.5 * cos(a * 8.0);
    vec3 col = vec3(0.95, 0.91, 0.84) * (0.94 + 0.06 * fbm(p * 60.0));
    col = mix(col, vec3(0.66, 0.44, 0.6), (0.2 + 0.5 * valley * valley) * smoothstep(-0.025, 0.012, h) * (1.0 - smoothstep(0.018, 0.03, h)));
    col = mix(col, vec3(0.8, 0.7, 0.48) * (0.9 + 0.1 * fbm(p * 90.0)), smoothstep(0.024, 0.036, h));
    col = mix(col, vec3(0.72, 0.6, 0.42), smoothstep(-0.026, -0.034, h));
    col = overWood(col, p, n, 0.25, 0.0);
    return vec4(col, 0.72);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.5 * woodBump(p); }`,
  envIntensity: 0.2,
}

/** faded ochre homespun, a visible weave */
const HOMESPUN = /* glsl */ `
vec3 homespun(vec3 p) { return ${vec3(CREAM)} * (0.92 + 0.08 * fbm(p * 50.0)) * (0.97 + 0.03 * sin(p.y * 800.0) * sin((p.x + p.z) * 800.0)); }
/** a running stitch along a line: v across it (0 on it), u along it */
float stitch(float u, float v, float period) { return fill(abs(v) - 0.0022) * step(0.42, fract(u / period)); }`

/** the smock: homespun, a red running stitch round the collar and a slate band with red cross-stitch at the hem */
const SMOCK: PaintSpec = {
  paint: /* glsl */ `
  ${HOMESPUN}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = homespun(p);
    float a = atan(p.z, p.x);
    // the collar: a red stitch just under the neck's roll
    float cr = length(vec2((p.x - 0.018) / 0.95, p.z));
    col = mix(col, vec3(0.72, 0.18, 0.16), stitch(a * 0.1, cr - 0.093, 0.01) * step(1.2, p.y));
    // the hem band: slate, red crosses on it
    float hv = (p.y - ${f(SMOCK_HEM)}) / 0.036;
    float hem = step(0.0, hv) * step(hv, 1.0);
    col = mix(col, ${vec3(SLATE)} * (0.92 + 0.08 * fbm(p * 60.0)), hem);
    float u = a * 0.2 / 0.02;
    vec2 cc = vec2((fract(u) - 0.5) * 0.02, p.y - ${f(SMOCK_HEM + 0.018)});
    float x = min(abs(cc.x - cc.y), abs(cc.x + cc.y));
    col = mix(col, vec3(0.78, 0.2, 0.16), hem * fill(x - 0.0016) * step(abs(cc.y), 0.008));
    return vec4(col, 0.94);
  }`,
}

/** the sleeves: homespun, a slate band at the turned-back cuff */
const SLEEVE: PaintSpec = {
  paint: /* glsl */ `
  ${HOMESPUN}
  ${sleeveBand(UNTIL, 0.034)}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = homespun(p);
    vec3 b = sleeveBand(p);
    col = mix(col, ${vec3(SLATE)} * (0.92 + 0.08 * fbm(p * 60.0)), b.x);
    col = mix(col, vec3(0.78, 0.2, 0.16), b.x * fill(abs(b.z - 0.5) - 0.07) * step(0.45, fract(b.y * 60.0)));
    return vec4(col, 0.94);
  }`,
}

/** slate breeches, coarse wool, a darker gathered band at the hem */
const BREECHES: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(SLATE)} * (0.88 + 0.12 * fbm(p * 45.0)) * (0.97 + 0.03 * sin(p.y * 700.0) * sin((p.x + p.z) * 700.0));
    float s = sign(p.z + 1e-4);
    float a = atan(p.z - s * 0.1, p.x);
    float cuff = 1.0 - smoothstep(0.4, 0.43, p.y);
    col *= 1.0 - cuff * 0.12 * (0.5 + 0.5 * sin(a * 12.0));
    col = mix(col, col * 0.72, step(p.y, 0.392));
    return vec4(col, 0.95);
  }`,
}

/** the sash: red wool, two thin ochre stripes along it; the stripes run down the tails */
const SASH_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float v = dot(p - ${v3(SASH.c)}, ${v3(SASH.n)}) / ${f(SASH.w)};
    vec3 red = ${vec3(RED)} * (0.9 + 0.12 * fbm(p * 70.0)) * (0.97 + 0.03 * sin(p.x * 900.0 + p.z * 900.0));
    vec3 col = mix(red, vec3(0.88, 0.66, 0.28), fill(abs(abs(v) - 0.62) - 0.07));
    float off = step(1.15, abs(v));
    col = mix(col, mix(red, vec3(0.88, 0.66, 0.28), fill(abs(fract(p.y * 16.0) - 0.5) - 0.06)), off);
    return vec4(col, 0.95);
  }`,
}

/** leather: the bota's strap, stitched along both edges */
const SLING_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float v = dot(p - ${v3(SLING.c)}, ${v3(SLING.n)}) / ${f(SLING.w)};
    vec3 col = vec3(0.36, 0.21, 0.12) * (0.88 + 0.16 * fbm(p * 50.0));
    col = mix(col, vec3(0.86, 0.74, 0.52), fill(abs(abs(v) - 0.66) - 0.08) * step(0.45, fract((p.x + p.y) * 110.0)));
    return vec4(col, 0.66);
  }`,
  envIntensity: 0.35,
}

/** the bota: dark oiled leather, a stitched seam round its edge */
const BOTA_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.34, 0.2, 0.12) * (0.84 + 0.2 * fbm(p * 26.0));
    // worn paler on the belly of the bag
    col = mix(col, vec3(0.5, 0.32, 0.18), 0.35 * smoothstep(0.55, 0.9, abs(n.z)) * fbm(p * 10.0));
    float seam = fill(abs(p.z - ${f(BOTA.c[2])}) - 0.003) * step(0.001, 1.0 - abs(n.z));
    col = mix(col, vec3(0.16, 0.09, 0.05), seam);
    col = mix(col, vec3(0.85, 0.72, 0.5), fill(abs(p.z - ${f(BOTA.c[2])}) - 0.0014) * step(0.5, fract((p.x + p.y) * 120.0)) * step(0.001, 1.0 - abs(n.z)));
    return vec4(col, 0.6);
  }`,
  envIntensity: 0.4,
}

const SOLE: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = vec3(0.46, 0.3, 0.17) * (0.9 + 0.1 * fbm(p * 40.0)); c *= mix(0.72, 1.0, step(0.012, p.y)); return vec4(c, 0.72); }`,
}
const ABARCA: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = vec3(0.4, 0.24, 0.13) * (0.88 + 0.14 * fbm(p * 50.0)); return vec4(c, 0.66); }`,
}

/** the manchego wedge: pale cream inside with small eyes, the waxed rind with its woven zigzag (the pleita), the bite */
const CHEESE_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(WEDGE.O)};
    float t = dot(q, ${v3(WEDGE.T)});
    float v = dot(q, ${v3(WEDGE.V)});
    float w = dot(q, ${v3(WEDGE.U)});
    // distance from the wedge's point (its round cheese's centre)
    float d = length(vec2(${f(CHEESE.R)} - t, v));
    float rind = smoothstep(${f(CHEESE.R - 0.01)}, ${f(CHEESE.R - 0.006)}, d);
    vec3 inside = vec3(0.96, 0.88, 0.62) * (0.94 + 0.06 * fbm(p * 80.0));
    vec2 e = cell(p * 170.0);
    inside = mix(inside, inside * 0.78, fill(e.x - 0.16) * step(0.55, e.y));
    // the rind: ochre-brown, the woven zigzag pressed into it; its flat faces show the flower (a few rings)
    float ang = atan(v, ${f(CHEESE.R)} - t) * ${f(CHEESE.R)};
    float zig = abs(fract(ang * 70.0) - 0.5);
    float rows = fract(w * 50.0 + zig * 0.8);
    vec3 rc = vec3(0.64, 0.46, 0.24) * (0.85 + 0.2 * fbm(p * 50.0));
    rc *= 1.0 - 0.3 * fill(abs(rows - 0.5) - 0.12);
    vec3 col = mix(inside, rc, rind);
    // the bitten tip: crumbly, paler
    float bite = 1.0 - smoothstep(${f(CHEESE.bite + 0.004)}, ${f(CHEESE.bite + 0.012)}, d);
    col = mix(col, vec3(0.98, 0.92, 0.72) * (0.88 + 0.16 * vnoise(p * 600.0)), bite);
    return vec4(col, mix(0.7, 0.55, rind));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { vec2 e = cell(p * 170.0); return -0.0008 * fill(e.x - 0.16) * step(0.55, e.y); }`,
  envIntensity: 0.25,
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const face = P(trueHead(FACE))
  const hat = P(trueHead(HAT_SPEC))
  hat.side = THREE.DoubleSide
  return {
    eyes,
    mats: {
      skin: P(SKIN_SPEC),
      smock: P(SMOCK),
      sleeve: P(SLEEVE),
      breeches: P(BREECHES),
      sash: P(SASH_SPEC),
      sling: P(SLING_SPEC),
      bota: P(BOTA_SPEC),
      spout: plainMaterial('#c9cbce', 0.35, 0.85, env, 1),
      cord: plainMaterial(RED, 0.8),
      sole: P(SOLE),
      abarca: P(ABARCA),
      face,
      lid: face,
      eye: P(trueHead(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink }))),
      hair: P(trueHead(HAIR_SPEC)),
      hat,
      garlic: P(trueHead(GARLIC_SPEC)),
      morsel: plainMaterial('#f2dfa0', 0.8),
      tooth: plainMaterial('#efe6d0', 0.7, 0, env, 0.2),
      cheese: P(CHEESE_SPEC),
    },
  }
}
