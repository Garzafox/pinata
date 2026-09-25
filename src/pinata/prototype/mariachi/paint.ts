// PROTOTYPE — throwaway look test (see ./mariachi.ts): the mariachi's materials. As for the other humans
// (../humano/paint.ts), every pattern is a branch-free GLSL function of the rest-pose position: the suit's silver or
// gold embroidery (metallic where the thread is, see metalMask), the conchos down the trousers, the sombrero's
// embroidered brim, the turquoise mosaic, the painted wood, the jar's clay; the eyes glance and blink through uniforms.
import * as THREE from 'three'
import { type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial, sleeveBand } from '../humano/paint'
import { EYE_Y, EYE_Z, HAT, JACKET_HEM, JAR, type MariachiVariant, SLEEVE_UNTIL } from './mariachi'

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

const SUITS: Record<MariachiVariant, Suit> = {
  A: { cloth: '#18171b', thread: '#d8dade', bow: '#c3212c', boot: '#141214', strap: '#6d1b24' },
  B: { cloth: '#eee6d6', thread: '#c9973a', bow: '#1f6fae', boot: '#6e3d1d', strap: '#2a5d8f' },
  C: { cloth: '#7c1a32', thread: '#d8dade', bow: '#141214', boot: '#141214', strap: '#1d1a1a' },
}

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
    // the mouth's inside and the sockets' walls dark (only walls facing away from the front, not the face)
    float mouth = step(0.15, p.x) * step(abs(p.z), 0.09) * step(1.37, p.y) * step(p.y, 1.44) * step(n.x, 0.6);
    float socket = step(length(vec2(p.y - ${f(EYE_Y)}, abs(p.z) - ${f(EYE_Z)})), 0.05) * step(n.x, 0.8) * step(0.12, p.x);
    col = mix(col, vec3(0.2, 0.04, 0.04), mouth);
    col = mix(col, vec3(0.05), socket);
    return vec4(col, mix(0.3, 0.85, grout));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { vec3 c = cell2(p * 40.0); return -0.0011 * smoothstep(0.2, 0.02, c.y - c.x) + 0.0005 * c.z; }`,
  clearcoat: 0.25,
  envIntensity: 0.7,
}

const WOOD: PaintSpec = {
  // painted wood, matte: cobalt, a faint grain, rows of white raindrops round the sides and back
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.13, 0.3, 0.66) * (0.92 + 0.1 * fbm(p * 7.0));
    col *= 0.96 + 0.04 * sin(p.y * 150.0 + fbm(p * 5.0) * 10.0);
    float u = atan(p.z, p.x - 0.04) * 0.17;
    float row = floor(p.y / 0.045);
    vec2 g = vec2((fract(u / 0.04 + 0.5 * mod(row, 2.0)) - 0.5) * 0.04, (fract(p.y / 0.045) - 0.5) * 0.045);
    // a drop: round below, pinched above
    float sides = step(p.x, 0.06) * step(1.4, p.y);
    col = mix(col, vec3(0.95, 0.96, 0.98), sides * fill(length(vec2(g.x * (1.0 + g.y * 40.0), g.y)) - 0.007));
    float mouth = step(0.15, p.x) * step(abs(p.z), 0.08) * step(1.38, p.y) * step(p.y, 1.44) * step(n.x, 0.6);
    float socket = step(length(vec2(p.y - ${f(EYE_Y)}, abs(p.z) - ${f(EYE_Z)})), 0.05) * step(n.x, 0.8) * step(0.12, p.x);
    col = mix(col, vec3(0.2, 0.04, 0.04), mouth);
    col = mix(col, vec3(0.04), socket);
    return vec4(col, 0.62);
  }`,
  bump: `float bump(vec3 p) { return 0.0005 * sin(p.y * 150.0 + fbm(p * 5.0) * 10.0) + 0.0007 * fbm(p * 40.0); }`,
  envIntensity: 0.25,
}

const SERPENT: PaintSpec = {
  // yellow, banded red across the body (by the angle round the eye; along the nose, by height)
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec2 q = vec2(p.y - ${f(EYE_Y)}, abs(p.z) - ${f(EYE_Z)});
    float a = atan(q.x, q.y);
    float nose = step(abs(p.z), 0.04) * step(p.y, 1.56);
    float band = mix(fill(abs(fract(a * 7.0 / 6.2832) - 0.5) - 0.11), fill(abs(fract(p.y / 0.03) - 0.5) - 0.13), nose);
    vec3 col = mix(vec3(0.98, 0.78, 0.18), vec3(0.8, 0.16, 0.12), band);
    return vec4(col * (0.94 + 0.08 * fbm(p * 30.0)), 0.6);
  }`,
  envIntensity: 0.25,
}

/** the jar: pale blue clay on the body, cream with blue flames on the neck, red-brown bands; painted eyes */
function jarSpec(uniforms: Record<string, THREE.IUniform>): PaintSpec {
  return {
    uniforms,
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    vec4 paint(vec3 p, vec3 n) {
      vec3 blue = vec3(0.47, 0.68, 0.74);
      vec3 cream = vec3(0.9, 0.86, 0.77);
      vec3 red = vec3(0.58, 0.25, 0.17);
      vec3 deep = vec3(0.16, 0.3, 0.42);
      float neck = step(1.66, p.y);
      vec3 col = mix(blue, cream, neck) * (0.93 + 0.09 * fbm(p * 16.0));
      // bands: the rim, the neck's foot, the foot ring
      col = mix(col, red, max(max(step(${f(JAR.rim - 0.018)}, p.y), step(1.652, p.y) * step(p.y, 1.672)), step(p.y, 1.352)));
      // blue flames rising round the neck
      float a = atan(p.z, p.x - 0.02);
      float u = fract(a * 12.0 / 6.2832) - 0.5;
      float v = (p.y - 1.672) / 0.1;
      float flame = step(0.0, v) * step(v, 1.0) * fill(abs(u + 0.12 * sin(v * 5.0)) - 0.38 * (1.0 - v));
      col = mix(col, blue * 0.8, flame * step(p.y, ${f(JAR.rim - 0.018)}));
      // the dark inside of the mouth
      col = mix(col, vec3(0.22, 0.16, 0.12), step(length(p.xz - vec2(0.02, 0.0)), 0.11) * step(1.7, p.y) * step(n.y, 0.9));
      // the mouth under the lip bar
      col = mix(col, vec3(0.2, 0.05, 0.04), step(0.15, p.x) * step(abs(p.z), 0.08) * step(1.38, p.y) * step(p.y, 1.43) * step(n.x, 0.7));
      // the eyes inside the goggles, measured along the jar's curve: cream whites, irises that follow uLook
      float face = step(0.05, p.x);
      float ue = atan(p.z, p.x - ${f(JAR.c[0])}) * 0.176;
      float s = sign(ue);
      vec2 e = vec2(ue - s * ${f(EYE_Z * 1.03)}, p.y - ${f(EYE_Y)});
      float white = face * fill(length(e) - 0.036);
      vec2 look = vec2(-0.004 * s + uLook.x * 0.012, uLook.y * 0.008);
      float di = length(e - look);
      vec3 eye = vec3(0.97, 0.95, 0.9);
      eye = mix(eye, vec3(0.1, 0.07, 0.06), fill(di - 0.014));
      eye = mix(eye, vec3(1.0), fill(length(e - look - vec2(0.005, 0.006)) - 0.0035));
      float lid = 0.036 * (0.8 - 1.8 * uBlink);
      eye = mix(eye, blue, step(lid, e.y));
      col = mix(col, eye, white);
      // a deep blue ring round each eye, under the relief goggle
      col = mix(col, deep, face * fill(abs(length(e) - 0.04) - 0.004));
      return vec4(col, 0.8);
    }`,
    envIntensity: 0.3,
  }
}

/** the eyeballs of the carved masks: whites, a brown iris following uLook, a lid of the mask's colour for blinks */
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

export function materialsFor(variant: MariachiVariant, env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const uniforms = { uLook: { value: eyes.look }, uBlink: eyes.blink }
  const s = SUITS[variant]
  const suit = suitSpecs(s)
  const common: Materials = {
    skin: plainMaterial('#a86b45', 0.62),
    shirt: P(SHIRT),
    jacket: P(suit.jacket),
    sleeve: P(suit.sleeve),
    pants: P(suit.pants),
    belt: P(BELT),
    buckle: plainMaterial(s.thread, 0.28, 0.95, env, 1.1),
    bow: physical(s.bow, 0.38, 0.4, env),
    boot: physical(s.boot, 0.32, 0.5, env),
    tooth: plainMaterial('#f3ecd8', 0.35),
    // instruments
    instWood: physical(variant === 'C' ? '#7a3e1c' : '#4a2414', 0.35, 0.8, env),
    instTop: physical('#e6c088', 0.4, 0.8, env),
    instHole: plainMaterial('#140c08', 0.9),
    instInlay: physical('#efe8d8', 0.25, 1, env),
    instBoard: plainMaterial('#1c1310', 0.5),
    instString: plainMaterial('#d9dde2', 0.25, 1, env, 1),
    instStrap: plainMaterial(s.strap, 0.75),
    instStrapBack: plainMaterial(s.strap, 0.75),
    instBrass: plainMaterial('#d8a943', 0.22, 1, env, 1.2),
    instPearl: plainMaterial('#f3efe6', 0.3),
  }
  if (variant === 'A')
    return {
      eyes,
      mats: {
        ...common,
        mask: P(MOSAIC),
        eye: P(eyeSpec(uniforms, '#2a9d97')),
        goggle: plainMaterial('#e3782b', 0.45),
        lip: plainMaterial('#b8262c', 0.45),
        spool: plainMaterial('#e59a2f', 0.4),
        hat: P(HAT_SPEC(s.thread)),
      },
    }
  if (variant === 'B')
    return {
      eyes,
      mats: {
        ...common,
        mask: P(WOOD),
        eye: P(eyeSpec(uniforms, '#2a4ea8')),
        serpent: P(SERPENT),
        goggle: plainMaterial('#f2c230', 0.6),
        lip: plainMaterial('#c0302a', 0.6),
        spool: plainMaterial('#c0302a', 0.6),
        stalk: plainMaterial('#4d8a3a', 0.6),
        cloud: P({ paint: `vec4 paint(vec3 p, vec3 n) { return vec4(mix(vec3(0.66, 0.74, 0.86), vec3(0.98, 0.98, 0.97), smoothstep(-0.6, 0.5, n.y)) * (0.95 + 0.06 * fbm(p * 20.0)), 0.7); }`, envIntensity: 0.3 }),
        thread: plainMaterial('#dfe6ee', 0.5),
        drop: physical('#3f91db', 0.12, 1, env),
      },
    }
  return {
    eyes,
    mats: {
      ...common,
      mask: P(jarSpec(uniforms)),
      goggle: plainMaterial('#2c5068', 0.8),
      lip: plainMaterial('#9a3a24', 0.8),
      leaf: P({ paint: `vec4 paint(vec3 p, vec3 n) { return vec4(mix(vec3(0.22, 0.48, 0.18), vec3(0.5, 0.74, 0.3), smoothstep(1.8, 2.05, p.y)) * (0.92 + 0.1 * fbm(p * 40.0)), 0.55); }` }),
      cob: P({
        paint: `vec4 paint(vec3 p, vec3 n) { vec2 c = cell(p * 160.0); return vec4(mix(vec3(0.95, 0.72, 0.16), vec3(0.6, 0.4, 0.08), smoothstep(0.35, 0.6, c.x)) * (0.9 + 0.15 * c.y), 0.4); }`,
        clearcoat: 0.4,
      }),
      tassel: plainMaterial('#d9b97a', 0.7),
    },
  }
}
