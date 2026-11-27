// PROTOTYPE — throwaway look test (see ./frida.ts): Frida's materials. Her face is F3's (painted eyes and mouth, in her
// dark brown and red); her clothes are painted in GLSL from each point's T-pose position in OBJ units (x across, her
// left +; y up; z forward), which the builder carries in the vertex colour — so the embroidery is drawn per pixel,
// crisp at any distance, and stays put on the cloth as she moves. Velvet has a sheen; the holán is matte cotton.
import * as THREE from 'three'
import type { Materials, PaintedEyes } from '../../humano/paint'
import { type PaintedIris, type PaintedLips, paintedEyeMaterial, paintedMouthMaterial } from '../leafos/paint'
import { DRESS, type FridaDress, type FridaVariant, type Rose, roseLayout } from './garments'

const LIB = /* glsl */ `
float fill(float d) { float w = clamp(fwidth(d), 1e-4, 0.25); return smoothstep(w, -w, d); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sdBox2(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
/** a zigzag stroke across a band: u along, v 0…1 across */
float zig(float u, float v, float period, float amp, float thick) {
  float tri = abs(fract(u / period) - 0.5) * 2.0;
  return fill(abs(v - (0.5 + (tri - 0.5) * amp)) - thick);
}
/** a row of solid triangles standing on v = 0 */
float teeth(float u, float v, float period, float height) {
  float tri = 1.0 - abs(fract(u / period) - 0.5) * 2.0;
  return fill(v - tri * height) * step(0.0, v);
}
/** a small flower of n petals, radius r, round q */
float bloom(vec2 q, float r, float n) {
  float a = atan(q.y, q.x);
  return fill(length(q) - r * (0.55 + 0.45 * abs(cos(a * n * 0.5))));
}
`

interface Palette {
  base: string
  thread1: string
  thread2: string
  sheen: string
}
const v3 = (hex: string) => {
  const n = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  return `vec3(${n.map((x) => x.toFixed(3)).join(', ')})`
}

/** the huipil worked in bands: a square yoke round the neckline, a panel of flowers down the front, the hem, the cuffs */
function bandedHuipil(p: Palette) {
  return /* glsl */ `
  vec4 paint(vec3 p) {
    vec3 col = ${v3(p.base)};
    vec3 t1 = ${v3(p.thread1)};
    vec3 t2 = ${v3(p.thread2)};
    float ax = abs(p.x);
    // the yoke: a band round the square neckline
    float dn = sdBox2(vec2(p.x, p.y - 34.0), vec2(1.7, 3.7));
    float yv = (dn - 0.1) / 0.95;
    float yoke = step(0.0, yv) * step(yv, 1.0) * step(p.y, 33.2);
    float yu = p.x + p.y;
    float ym = max(zig(yu, yv, 0.8, 0.6, 0.075), max(fill(abs(yv - 0.07) - 0.045), fill(abs(yv - 0.93) - 0.045)));
    vec2 yq = vec2((fract(yu / 0.8 + 0.5) - 0.5) * 0.8, (yv - 0.5) * 0.95);
    float yb = bloom(yq - vec2(0.0, 0.2), 0.13, 5.0) * (1.0 - ym);
    // the front panel: flowers one above another between two lines
    float fp = step(ax, 0.72) * step(p.y, 29.25) * step(22.5, p.y) * step(0.4, p.z);
    vec2 q = vec2(p.x, mod(p.y - 22.5, 1.25) - 0.62);
    float fb = max(bloom(q, 0.52, 8.0), fill(abs(ax - 0.68) - 0.045));
    float fc = fill(length(q) - 0.13);
    // the hem
    float hv = (p.y - 21.3) / 1.2;
    float hem = step(hv, 1.0);
    float hu = atan(p.x, p.z - 0.4) * 3.6;
    float hm = max(teeth(hu, hv, 0.72, 0.55), fill(abs(hv - 0.84) - 0.055));
    float hd = fill(length(vec2((fract(hu / 0.72) - 0.5) * 0.72, (hv - 0.2) * 1.2)) - 0.09);
    // the cuffs
    float sv = (8.4 - ax) / 1.1;
    float sl = step(sv, 1.0) * step(28.0, p.y);
    float su = atan(p.z + 0.1, p.y - 31.0) * 1.55;
    float sm = max(zig(su, sv, 0.7, 0.6, 0.075), fill(abs(sv - 0.9) - 0.05));
    col = mix(col, t1, yoke * ym);
    col = mix(col, t2, yoke * yb);
    col = mix(col, t1, fp * fb);
    col = mix(col, t2, fp * fc);
    col = mix(col, t1, hem * hm);
    col = mix(col, t2, hem * hd * (1.0 - hm));
    col = mix(col, t1, sl * sm);
    float emb = max(max(yoke * max(ym, yb), fp * max(fb, fc)), max(hem * max(hm, hd), sl * sm));
    return vec4(col, mix(0.9, 0.5, emb));
  }`
}

/**
 * The Istmo dress's roses (GLSL: vec4 roses(vec3 p) → colour, coverage), as laid out on the cloth by the builder's
 * shapes (./garments.ts roseLayout), passed in as uniforms <name>C (centre, radius) and <name>N (normal, colour).
 * Each rose is drawn in its own fixed plane, its size measured straight through space from its centre (so on a curved
 * sleeve cap it neither stretches nor folds), only where the cloth faces the same way as it (not through to the inside
 * of the shell, nor round an edge); one of four colours, the petals' lines spiralling in, a dark heart; no leaves (the
 * user: the flowers alone). The antialiasing comes from the pixel's size, found once outside the loop (derivatives are
 * undefined inside a loop that skips far roses).
 */
const ROSE_COLORS = [v3('#d7263d'), v3('#f28ab2'), v3('#f6c343'), v3('#f08a24')]
function rosesGlsl(name: string, count: number) {
  return /* glsl */ `
  uniform vec4 ${name}C[${count}];
  uniform vec4 ${name}N[${count}];
  vec4 roses(vec3 p) {
    vec3 np = normalize(cross(dFdx(p), dFdy(p)));
    float w = max(length(fwidth(p)), 1e-4);
    vec4 best = vec4(0.0);
    for (int i = 0; i < ${count}; i++) {
      vec4 c = ${name}C[i];
      vec3 d = p - c.xyz;
      float r = length(d);
      if (r > c.w * 1.1 || best.a > 0.5) continue;
      vec3 n = ${name}N[i].xyz;
      vec3 o = abs(n);
      vec3 ref = o.x <= o.y && o.x <= o.z ? vec3(1.0, 0.0, 0.0) : o.y <= o.z ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
      vec3 t1 = normalize(cross(ref, n));
      vec3 t2 = cross(n, t1);
      float a = atan(dot(d, t2), dot(d, t1));
      float R = c.w;
      float k = ${name}N[i].w;
      float seed = fract(k) * 10.0;
      int ci = int(floor(k));
      vec3 col = ci == 0 ? ${ROSE_COLORS[0]} : ci == 1 ? ${ROSE_COLORS[1]} : ci == 2 ? ${ROSE_COLORS[2]} : ${ROSE_COLORS[3]};
      float facing = smoothstep(0.15, 0.35, abs(dot(np, n)));
      float edge = r - R * (0.82 + 0.18 * cos(a * 5.0 + seed));
      float body = smoothstep(w, -w, edge);
      float wl = w * clamp(2.0 / max(r, 0.05) + 7.0 / R, 0.0, 60.0);
      float lines = smoothstep(wl, -wl, abs(sin(a * 2.0 + r / R * 7.0)) - 0.22) * step(r, R * 0.8);
      vec3 rc = mix(col, col * 0.55, lines);
      rc = mix(rc, col * 0.35, smoothstep(w, -w, r - R * 0.16));
      best = vec4(rc, body * facing);
    }
    return best;
  }`
}
/** the roses as uniforms: centres and radii, normals and colours (the colour's index, a seed in its fraction) */
function roseUniforms(name: string, list: Rose[]): Record<string, THREE.IUniform> {
  return {
    [`${name}C`]: { value: list.map((r) => new THREE.Vector4(r.c[0], r.c[1], r.c[2], r.r)) },
    [`${name}N`]: { value: list.map((r, i) => new THREE.Vector4(r.n[0], r.n[1], r.n[2], r.color + ((i * 0.618) % 1) * 0.99)) },
  }
}
/** laid out once, on the first Istmo material */
let layout: ReturnType<typeof roseLayout> | null = null
const roseLayoutOnce = () => (layout ??= roseLayout())

/** the Istmo huipil: black velvet worked all over in big roses (front and back, the sides, the sleeves), a gold hem */
function istmoHuipil(count: number) {
  return /* glsl */ `
  ${rosesGlsl('uHuipilRose', count)}
  vec4 paint(vec3 p) {
    vec3 col = ${v3('#141015')};
    float ax = abs(p.x);
    vec4 r = roses(p);
    col = mix(col, r.rgb, r.a);
    // a gold line at the hem, round the neckline and the cuffs
    float dn = sdBox2(vec2(p.x, p.y - 34.0), vec2(1.7, 3.7));
    float lines = max(max(fill(abs(p.y - 21.65) - 0.07), fill(abs(dn - 0.2) - 0.07) * step(p.y, 33.2)), fill(abs(ax - 8.1) - 0.07) * step(28.0, p.y));
    col = mix(col, ${v3('#e8b84a')}, lines);
    return vec4(col, mix(0.92, 0.5, max(r.a, lines)));
  }`
}

/** a plain velvet skirt with ribbon bands above the hem (y: bottom, top of each band; its colour) */
function bandedSkirt(base: string, bands: [number, number, string][]) {
  return /* glsl */ `
  vec4 paint(vec3 p) {
    vec3 col = ${v3(base)};
    float e = 0.0;
    ${bands.map(([a, b, c]) => `{ float m = fill(abs(p.y - ${((a + b) / 2).toFixed(2)}) - ${((b - a) / 2).toFixed(2)}); col = mix(col, ${v3(c)}, m); e = max(e, m); }`).join('\n    ')}
    return vec4(col, mix(0.9, 0.55, e));
  }`
}
/** the Istmo skirt: black velvet, big roses thick at the hem thinning out up to the knee */
function istmoSkirt(count: number) {
  return /* glsl */ `
  ${rosesGlsl('uSkirtRose', count)}
  vec4 paint(vec3 p) {
    vec3 col = ${v3('#141015')};
    vec4 r = roses(p);
    col = mix(col, r.rgb, r.a);
    col = mix(col, ${v3('#e8b84a')}, fill(abs(p.y - 7.35) - 0.08));
    return vec4(col, mix(0.92, 0.5, r.a));
  }`
}
/** the holán: white cotton, pleated (the pleats are the shape's), a band of lace above the hem with a scalloped top */
const holan = /* glsl */ `
  vec4 paint(vec3 p) {
    vec3 col = ${v3('#f7f3ea')};
    float th = atan(p.x, p.z - 0.4);
    float u = th * 6.2;
    float lace = step(p.y, 3.55 + 0.12 * abs(sin(u * 3.49)));
    float holes = fill(length(vec2((fract(u / 0.45) - 0.5) * 0.45, (fract((p.y - 2.2) / 0.42) - 0.5) * 0.42)) - 0.085);
    col = mix(col, ${v3('#d9d3c6')}, lace * holes);
    col = mix(col, ${v3('#e6dfd0')}, fill(abs(p.y - 3.55 - 0.12 * abs(sin(u * 3.49))) - 0.04));
    // a thin tuck line at the top of the flare
    col = mix(col, ${v3('#e6dfd0')}, fill(abs(p.y - 6.2) - 0.035));
    return vec4(col, 0.85);
  }`

/** a material painted by T-pose position (vertex colour), `sheen` for velvet */
function tposeMaterial(glsl: string, sheen: string | null, key: string, uniforms: Record<string, THREE.IUniform> = {}) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })
  if (sheen) {
    m.sheen = 1
    m.sheenRoughness = 0.45
    m.sheenColor = new THREE.Color(sheen)
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIB}\n${glsl}`)
      .replace('#include <color_fragment>', 'vec4 pnt = paint(vColor.rgb);\ndiffuseColor.rgb = pow(pnt.rgb, vec3(2.2));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = pnt.a;')
  }
  m.customProgramCacheKey = () => `frida-${key}`
  return m
}

const LOOKS: Record<FridaDress, { huipil: string | null; skirt: string | null; sheen: [string, string] }> = {
  A: {
    huipil: bandedHuipil({ base: '#8e1426', thread1: '#f2c14e', thread2: '#3f9a5f', sheen: '#e0566a' }),
    skirt: bandedSkirt('#1d5238', [
      [7.15, 7.75, '#f2c14e'],
      [8.1, 8.28, '#f2c14e'],
      [8.55, 8.7, '#8e1426'],
    ]),
    sheen: ['#e0566a', '#4f9a74'],
  },
  B: {
    huipil: bandedHuipil({ base: '#2446a0', thread1: '#d62839', thread2: '#f4c542', sheen: '#6f8fe0' }),
    skirt: bandedSkirt('#b8165f', [
      [7.15, 7.7, '#f4c542'],
      [8.0, 8.4, '#f08a24'],
      [8.7, 8.85, '#f4c542'],
    ]),
    sheen: ['#6f8fe0', '#e862a0'],
  },
  // (built with the roses' layout: see materials)
  C: { huipil: null, skirt: null, sheen: ['#5a5060', '#5a5060'] },
}

/** her eyes, a warm dark brown */
const BROWN_IRIS: PaintedIris = { dark: [0.12, 0.055, 0.03], light: [0.5, 0.28, 0.13], rim: [0.06, 0.03, 0.02] }
/** her red lipstick */
const RED_LIPS: PaintedLips = { upper: [0.66, 0.1, 0.14], lowerLight: [0.84, 0.22, 0.23], lower: [0.7, 0.12, 0.15], shine: [1.0, 0.7, 0.68], line: [0.33, 0.05, 0.07] }

export function materials(variant: FridaVariant) {
  return (env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } => {
    const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
    const L = LOOKS[DRESS[variant]]
    const jewel = (metalness: number) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness, envMap: env, envMapIntensity: 0.8 })
    return {
      mats: {
        bare: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }),
        bareBrows: new THREE.MeshStandardMaterial({ color: '#2b1c17', roughness: 0.85, metalness: 0 }),
        bareHair: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0 }),
        bareEyePaint: paintedEyeMaterial(eyes, BROWN_IRIS),
        bareMouthPaint: paintedMouthMaterial(RED_LIPS),
        clothHuipil: L.huipil ? tposeMaterial(L.huipil, L.sheen[0], `${DRESS[variant]}-huipil`) : tposeMaterial(istmoHuipil(roseLayoutOnce().huipil.length), L.sheen[0], 'C-huipil', roseUniforms('uHuipilRose', roseLayoutOnce().huipil)),
        clothSkirt: L.skirt ? tposeMaterial(L.skirt, L.sheen[1], `${DRESS[variant]}-skirt`) : tposeMaterial(istmoSkirt(roseLayoutOnce().skirt.length), L.sheen[1], 'C-skirt', roseUniforms('uSkirtRose', roseLayoutOnce().skirt)),
        clothHolan: tposeMaterial(holan, null, 'holan'),
        clothNecklace: jewel(0.25),
        fridaEarrings: jewel(0.45),
        fridaDeco: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }),
      },
      eyes,
    }
  }
}
