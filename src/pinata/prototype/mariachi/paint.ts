// PROTOTYPE — throwaway look test (see ./mariachi.ts): the mariachi's materials. As for the other humans
// (../humano/paint.ts), every pattern is a branch-free GLSL function of the rest-pose position: the suit's silver
// embroidery (metallic where the thread is, see metalMask), the conchos down the trousers, the sombrero's embroidered
// brim, the turquoise mosaic; the eyes glance and blink through uniforms.
import * as THREE from 'three'
import { type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../humano/paint'
import { EYE_Y, EYE_Z, HAT, JACKET_HEM, JAW_SEAM, SLEEVE_UNTIL } from './mariachi'

const f = (x: number) => x.toFixed(4)
const vec3 = (hex: string) => {
  const c = new THREE.Color(hex)
  // sRGB components: paint() returns sRGB
  return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`
}

interface Suit {
  cloth: string
  thread: string
  bow: string
  boot: string
  strap: string
}

/** black with silver, a red moño */
const SUIT: Suit = { cloth: '#18171b', thread: '#d8dade', bow: '#c3212c', boot: '#141214', strap: '#6d1b24' }

/** GLSL: the jacket's opening half-width (OPEN_W in ./mariachi.ts) */
const OPEN = `(0.03 + 0.3 * max(0.0, 1.22 - y))`

/** the suit's three garments: jacket, sleeves, trousers — one material each, the thread metallic */
function suitSpecs(s: Suit): { jacket: PaintSpec; sleeve: PaintSpec; pants: PaintSpec } {
  const cloth = /* glsl */ `
  vec3 cloth(vec3 p) { return ${vec3(s.cloth)} * (0.93 + 0.08 * fbm(p * 80.0)) * (0.98 + 0.02 * sin((p.x + p.y) * 1100.0)); }
  float line(float d, float w) { return fill(abs(d) - w); }`
  const finish = /* glsl */ `
  vec4 paint(vec3 p, vec3 n) { float t = thread(p); return vec4(mix(cloth(p), ${vec3(s.thread)}, t), mix(0.9, 0.32, t)); }`
  const jacket = /* glsl */ `
  ${cloth}
  float thread(vec3 p) {
    float y = p.y;
    float front = step(0.03, p.x);
    // along the opening's edge: a line, and a scroll beside it, rising to the collar
    float e = abs(p.z) - ${OPEN};
    float edge = front * step(p.y, 1.25) * (line(e - 0.008, 0.0028) + line(e - 0.022 - 0.007 * sin(p.y * 150.0), 0.0024) * step(e, 0.034));
    // the hem: a line, a scroll above it
    float v = p.y - ${f(JACKET_HEM)};
    float a = atan(p.z, p.x);
    float hem = line(v - 0.008, 0.0028) + line(v - 0.024 - 0.007 * sin(a * 36.0), 0.0024) * step(v, 0.036);
    // a spiral on each front panel
    vec2 q = vec2(abs(p.z) - 0.105, p.y - 1.07);
    float r = length(q);
    float spiral = step(0.07, p.x) * step(r, 0.048) * line((fract(r / 0.013 - atan(q.y, q.x) / 6.2832) - 0.5) * 0.013, 0.0016);
    // a flower on the back: eight petals round a spiral
    vec2 b = vec2(p.z, p.y - 1.07);
    float rb = length(b);
    float ab = atan(b.y, b.x);
    float petal = rb - (0.06 + 0.024 * cos(ab * 8.0));
    float back = step(p.x, -0.06) * (line(petal, 0.0026) + step(rb, 0.032) * line((fract(rb / 0.011 - ab / 6.2832) - 0.5) * 0.011, 0.0015));
    return clamp(edge + hem + spiral + back, 0.0, 1.0);
  }`
  const sleeve = /* glsl */ `
  ${cloth}
  ${sleeveBand(SLEEVE_UNTIL, 0.06)}
  float thread(vec3 p) {
    vec3 sb = sleeveBand(p);
    // the cuff: two lines and a scroll between
    float c = line(sb.z - 0.12, 0.028) + line(sb.z - 0.9, 0.028) + line(sb.z - 0.5 - 0.22 * sin(sb.y * 150.0), 0.05);
    return clamp(sb.x * c, 0.0, 1.0);
  }`
  const pants = /* glsl */ `
  ${cloth}
  // (angle round the leg from its outer side, along the curve; offset to the nearest concho) for a point on a leg
  vec2 seam(vec3 p) {
    float cz = mix(0.1, 0.088, smoothstep(0.1, 0.75, p.y));
    float a = atan(p.x, abs(p.z) - cz);
    float vy = (fract((p.y - 0.13) / 0.08) - 0.5) * 0.08;
    return vec2(a * 0.068, vy);
  }
  float concho(vec3 p) {
    vec2 s = seam(p);
    return step(0.13, p.y) * step(p.y, 0.77) * step(0.03, abs(p.z)) * fill(length(s) - 0.013);
  }
  float thread(vec3 p) {
    vec2 s = seam(p);
    float legs = step(0.13, p.y) * step(p.y, 0.77) * step(0.03, abs(p.z));
    // a vine between the conchos, and a line either side of it
    float vine = line(s.x - 0.007 * sin(p.y * 110.0), 0.0024) + line(abs(s.x) - 0.021, 0.002);
    return clamp(legs * vine + concho(p), 0.0, 1.0);
  }`
  const metal = `float metalMask(vec3 p) { return thread(p); }`
  return {
    jacket: { paint: jacket + finish, metalMask: metal, metalness: 0.9, envIntensity: 0.8 },
    sleeve: { paint: sleeve + finish, metalMask: metal, metalness: 0.9, envIntensity: 0.8 },
    pants: { paint: pants + finish, bump: `float bump(vec3 p) { return 0.0016 * concho(p); }`, metalMask: metal, metalness: 0.9, envIntensity: 0.8 },
  }
}

const SHIRT: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.97, 0.96, 0.93) * (0.95 + 0.05 * fbm(p * 90.0)) * (0.97 + 0.03 * sin(p.z * 420.0)), 0.88); }`,
}

const BELT: PaintSpec = {
  // tooled leather with a piteado band of pale ixtle diamonds
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.5, 0.3, 0.15) * (0.88 + 0.16 * fbm(p * 60.0));
    float u = atan(p.z, p.x) * 0.17;
    vec2 q = vec2((fract(u / 0.024) - 0.5) * 0.024, p.y - 0.8765);
    float d = abs(q.x) + abs(q.y) - 0.009;
    float band = step(0.855, p.y) * step(p.y, 0.898);
    col = mix(col, vec3(0.93, 0.87, 0.72), band * (fill(abs(d) - 0.0016) + fill(abs(abs(p.y - 0.8765) - 0.016) - 0.0012)));
    return vec4(col, 0.55);
  }`,
  clearcoat: 0.3,
}

// ── masks ────────────────────────────────────────────────────────────────────────────────────────────────────────
const MOSAIC: PaintSpec = {
  // turquoise tesserae in dark grout, each stone its own shade, polished
  paint: /* glsl */ `
  vec3 cell2(vec3 p) {
    vec3 i = floor(p); vec3 fr = fract(p); float d1 = 9.0; float d2 = 9.0; float id = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 g = vec3(float(x), float(y), float(z));
      vec3 o = vec3(h13(i + g), h13(i + g + 17.1), h13(i + g + 31.7));
      vec3 r = g + o - fr; float dd = dot(r, r);
      float nearer = step(dd, d1);
      d2 = mix(min(d2, dd), d1, nearer);
      id = mix(id, h13(i + g + 5.3), nearer);
      d1 = min(d1, dd);
    }
    return vec3(sqrt(d1), sqrt(d2), id);
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 c = cell2(p * 40.0);
    float grout = fill(c.y - c.x - 0.08);
    float id = c.z;
    vec3 t = mix(vec3(0.07, 0.56, 0.56), vec3(0.32, 0.8, 0.74), id);
    t = mix(t, vec3(0.1, 0.4, 0.5), step(0.84, id));
    t = mix(t, vec3(0.55, 0.88, 0.8), step(id, 0.07));
    t *= 0.9 + 0.14 * vnoise(p * 300.0);
    vec3 col = mix(t, vec3(0.1, 0.08, 0.07), grout * 0.92);
    // black inside the mouth: the carved opening's walls (behind the face's rim) and the faces the jaw's hinge cut
    // (they show as the jaw opens); the hinge line itself a grout line round the mask
    float mouth = step(0.14, p.x) * step(p.x, 0.186) * step(abs(p.z), 0.088) * step(1.368, p.y) * step(p.y, 1.442);
    float hinge = step(abs(p.y - ${f(JAW_SEAM)}), 0.006) * step(0.85, abs(n.y));
    float inside = max(mouth, hinge);
    col = mix(col, vec3(0.1, 0.08, 0.07), fill(abs(p.y - ${f(JAW_SEAM)}) - 0.0022));
    float socket = step(length(vec2(p.y - ${f(EYE_Y)}, abs(p.z) - ${f(EYE_Z)})), 0.05) * step(n.x, 0.8) * step(0.12, p.x);
    col = mix(col, vec3(0.012), inside);
    col = mix(col, vec3(0.05), socket);
    return vec4(col, mix(mix(0.3, 0.85, grout), 1.0, inside));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { vec3 c = cell2(p * 40.0); return -0.0011 * smoothstep(0.2, 0.02, c.y - c.x) + 0.0005 * c.z; }`,
  clearcoat: 0.25,
  envIntensity: 0.7,
}

/** the eyeballs: whites, a brown iris following uLook, a lid of the mask's colour for blinks */
function eyeSpec(uniforms: Record<string, THREE.IUniform>, lid: string): PaintSpec {
  return {
    uniforms,
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    vec4 paint(vec3 p, vec3 n) {
      // the sphere's rest normal is its direction from the centre
      vec3 look = normalize(vec3(1.0, 0.32 * uLook.y, 0.42 * uLook.x - 0.08 * sign(p.z)));
      float di = length(n - look);
      vec3 col = vec3(0.97, 0.96, 0.92);
      col = mix(col, vec3(0.36, 0.2, 0.1), fill(di - 0.42));
      col = mix(col, vec3(0.04), fill(di - 0.22));
      col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.25, -0.2))) - 0.09));
      col = mix(col, ${vec3(lid)}, step(0.78 - 1.8 * uBlink, n.y));
      return vec4(col, mix(0.15, 0.6, step(0.78 - 1.8 * uBlink, n.y)));
    }`,
    clearcoat: 0.6,
  }
}

const HAT_SPEC = (thread: string): PaintSpec => {
  const t = /* glsl */ `
  float thread(vec3 p) {
    vec3 q = p - vec3(${f(HAT[0])}, ${f(HAT[1])}, ${f(HAT[2])});
    float r = length(q.xz);
    float a = atan(q.z, q.x);
    float top = step(0.15, normalize(vObjN).y);
    // the brim: two rings and a scroll between them, looping at each crest
    float brim = top * step(0.22, r) * (fill(abs(r - 0.245) - 0.0022) + fill(abs(r - 0.405) - 0.0022) + fill(abs(r - 0.325 - 0.04 * sin(a * 14.0)) - 0.0024));
    // the toquilla round the crown: a braided cord
    float cord = step(0.012, q.y) * step(q.y, 0.05) * step(r, 0.185) * fill(abs(fract(a * 36.0 / 6.2832 + q.y * 30.0) - 0.5) - 0.22);
    // the rolled edge
    float edge = step(0.428, r);
    return clamp(brim + cord + edge, 0.0, 1.0);
  }`
  return {
    paint: /* glsl */ `
    ${t}
    vec4 paint(vec3 p, vec3 n) {
      float t = thread(p);
      vec3 felt = vec3(0.075, 0.07, 0.075) * (0.88 + 0.18 * fbm(p * 90.0));
      return vec4(mix(felt, ${vec3(thread)}, t), mix(0.92, 0.3, t));
    }`,
    metalMask: `float metalMask(vec3 p) { return thread(p); }`,
    metalness: 0.9,
    envIntensity: 0.8,
  }
}

export type Materials = Record<string, THREE.Material>

const physical = (color: string, roughness: number, clearcoat: number, env: THREE.Texture | null, metalness = 0) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.2, metalness, envMap: env, envMapIntensity: 0.8 })

export function materialsFor(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const uniforms = { uLook: { value: eyes.look }, uBlink: eyes.blink }
  const suit = suitSpecs(SUIT)
  const mats: Materials = {
    skin: plainMaterial('#a86b45', 0.62),
    shirt: P(SHIRT),
    jacket: P(suit.jacket),
    sleeve: P(suit.sleeve),
    pants: P(suit.pants),
    belt: P(BELT),
    buckle: plainMaterial(SUIT.thread, 0.28, 0.95, env, 1.1),
    bow: physical(SUIT.bow, 0.38, 0.4, env),
    boot: physical(SUIT.boot, 0.32, 0.5, env),
    tooth: plainMaterial('#f3ecd8', 0.35),
    mask: P(MOSAIC),
    eye: P(eyeSpec(uniforms, '#2a9d97')),
    goggle: plainMaterial('#e3782b', 0.45),
    lip: plainMaterial('#b8262c', 0.45),
    spool: plainMaterial('#e59a2f', 0.4),
    hat: P(HAT_SPEC(SUIT.thread)),
    // the guitar
    instWood: physical('#4a2414', 0.35, 0.8, env),
    instTop: physical('#e6c088', 0.4, 0.8, env),
    instHole: plainMaterial('#140c08', 0.9),
    instInlay: physical('#efe8d8', 0.25, 1, env),
    instBoard: plainMaterial('#1c1310', 0.5),
    instString: plainMaterial('#d9dde2', 0.25, 1, env, 1),
    instStrap: plainMaterial(SUIT.strap, 0.75),
    instStrapBack: plainMaterial(SUIT.strap, 0.75),
  }
  return { mats, eyes }
}
