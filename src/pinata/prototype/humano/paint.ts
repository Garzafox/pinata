// PROTOTYPE — throwaway look test (see ./humano.ts): the materials. No UVs on meshed SDF bodies, so every pattern
// (wood grain, jaguar spots, zigzag embroidery, punched tin, a painted face) is a GLSL function of the rest-pose
// object position, `vec4 paint(vec3 p, vec3 n)` → sRGB colour + roughness, with an optional `float bump(vec3 p)`
// height (object units) that tilts the normal.
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'
import { sleeveEnd } from './body'

const LIB = /* glsl */ `
varying vec3 vObj;
varying vec3 vObjN;
float h13(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
/** nearest feature point: (distance, that cell's random id) */
vec2 cell(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); float d = 9.0; float id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = vec3(h13(i + g), h13(i + g + 17.1), h13(i + g + 31.7));
    vec3 r = g + o - f; float dd = dot(r, r);
    if (dd < d) { d = dd; id = h13(i + g + 5.3); }
  }
  return vec2(sqrt(d), id);
}
/**
 * 1 where d < 0, antialiased. The width is capped: where d jumps (a fract or atan wrapping) fwidth is huge and would
 * smear a seam. Patterns below are written without branches, so derivatives are defined everywhere (inside a
 * pixel-varying if, they aren't, and that too drew dashed seams).
 */
float fill(float d) { float w = clamp(fwidth(d), 1e-5, 0.03); return smoothstep(w, -w, d); }
float sdBox2(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
/** (angle, distance along) around an axis through c */
vec2 ringUV(vec3 p, vec3 c, vec3 ax) {
  vec3 d = p - c; float along = dot(d, ax); vec3 r = d - ax * along;
  vec3 t1 = normalize(abs(ax.y) < 0.9 ? cross(ax, vec3(0, 1, 0)) : cross(ax, vec3(1, 0, 0)));
  vec3 t2 = cross(ax, t1);
  return vec2(atan(dot(r, t2), dot(r, t1)), along);
}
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
`

export interface PaintSpec {
  /** GLSL: vec4 paint(vec3 p, vec3 n) — sRGB colour, roughness */
  paint: string
  /** GLSL: float bump(vec3 p) — height in object units */
  bump?: string
  /** GLSL: float metalMask(vec3 p) — scales metalness (enamel paint on tin) */
  metalMask?: string
  metalness?: number
  clearcoat?: number
  /** uniforms the paint GLSL declares, updated by the stage (the jar's moving eyes) */
  uniforms?: Record<string, THREE.IUniform>
  envIntensity?: number
}

let serial = 0

export function paintMaterial(spec: PaintSpec, env: THREE.Texture | null): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    metalness: spec.metalness ?? 0,
    roughness: 0.8,
    clearcoat: spec.clearcoat ?? 0,
    clearcoatRoughness: 0.25,
    envMap: env,
    envMapIntensity: spec.envIntensity ?? 0.6,
  })
  const id = `humano-paint-${serial++}`
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, spec.uniforms ?? {})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;\nvObjN = normal;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIB}\n${spec.paint}\n${spec.bump ?? 'float bump(vec3 p) { return 0.0; }'}\n${spec.metalMask ?? ''}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec4 pnt = paint(vObj, normalize(vObjN));\ndiffuseColor.rgb *= pow(pnt.rgb, vec3(2.2));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = pnt.a;')
      .replace('#include <metalnessmap_fragment>', spec.metalMask ? '#include <metalnessmap_fragment>\nmetalnessFactor *= metalMask(vObj);' : '#include <metalnessmap_fragment>')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // three's perturbNormalArb, with the height from bump()
          float hh = bump(vObj);
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          float dhx = dFdx(hh);
          float dhy = dFdy(hh);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          normal = normalize(abs(det) * normal - grad);
        }`,
      )
  }
  m.customProgramCacheKey = () => id
  return m
}

export function plainMaterial(color: string, roughness: number, metalness = 0, env: THREE.Texture | null = null, envIntensity = 0.6) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: envIntensity })
}

const v3 = (p: V3) => `vec3(${p.map((x) => x.toFixed(4)).join(', ')})`

/** a band just inside a sleeve's cut end: (1 inside, u around the arm, v 0 at the hem … 1), else 0 */
export function sleeveBand(until: number, width: number) {
  const ends = [1, -1].map((s) => sleeveEnd(s, until))
  return /* glsl */ `
  vec3 sleeveBand(vec3 p) {
    vec3 r = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec3 at = i == 0 ? ${v3(ends[0]!.at)} : ${v3(ends[1]!.at)};
      vec3 dir = i == 0 ? ${v3(ends[0]!.dir)} : ${v3(ends[1]!.dir)};
      vec2 ra = ringUV(p, at, dir);
      vec3 d = p - at;
      float radial = length(d - dir * dot(d, dir));
      float v = -ra.y / ${width.toFixed(4)};
      r = mix(r, vec3(1.0, ra.x * 0.066, v), step(0.0, v) * step(v, 1.0) * step(radial, 0.1));
    }
    return r;
  }`
}

// ── A · Tecuani ──────────────────────────────────────────────────────────────────────────────────────────────────
const A = {
  mask: {
    // painted wood, kept calm: a few clean spots round the sides and top, the face itself left plain for its features
    paint: /* glsl */ `
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = vec3(0.97, 0.68, 0.16) * (0.93 + 0.1 * fbm(p * 7.0));
      col *= 0.96 + 0.04 * sin(p.y * 150.0 + fbm(p * 5.0) * 10.0);
      float face = step(0.1, p.x);
      vec2 c = cell(p * 13.0);
      float spot = fill(c.x - 0.21 - 0.03 * vnoise(p * 40.0));
      vec2 eyeq = vec2(p.y - 1.585, abs(p.z) - 0.084);
      float keepOff = max(max(fill(length(eyeq) - 0.075), step(abs(p.z), 0.045) * step(1.44, p.y)), fill(sdBox2(vec2(p.y - 1.42, p.z), vec2(0.07, 0.1))) * step(0.15, p.x));
      spot *= 1.0 - face * keepOff;
      spot *= 1.0 - step(0.72, n.x) * step(1.7, p.y) * step(0.11, abs(p.z));
      col = mix(col, vec3(0.1, 0.06, 0.04), spot);
      // the nose ridge: turquoise, cut in a few black segments
      float ridge = step(abs(p.z), 0.031) * face * step(1.5, p.y);
      col = mix(col, vec3(0.1, 0.62, 0.62), ridge);
      col = mix(col, vec3(0.05), ridge * fill(abs(fract(p.y * 16.0) - 0.5) - 0.06));
      // a black nose: a rounded triangle at the ridge's foot
      float nose = max(p.y - 1.5, (abs(p.z) - 0.778 * (p.y - 1.452)) / 1.27);
      col = mix(col, vec3(0.08, 0.05, 0.04), step(0.2, p.x) * fill(nose - 0.004));
      // black lips round a dark red mouth
      float lips = sdBox2(vec2(p.y - 1.388, p.z), vec2(0.021, 0.082));
      col = mix(col, vec3(0.05), face * step(0.2, p.x) * fill(abs(lips - 0.006) - 0.007));
      col = mix(col, vec3(0.32, 0.03, 0.05), step(0.2, p.x) * fill(lips));
      // pink inside the ears, leaving a yellow rim where the ear turns (seen from the front)
      col = mix(col, vec3(0.93, 0.42, 0.55), step(1.7, p.y) * step(0.11, abs(p.z)) * smoothstep(0.66, 0.78, n.x));
      return vec4(col, 0.62);
    }`,
    bump: `float bump(vec3 p) { return 0.0005 * sin(p.y * 150.0 + fbm(p * 5.0) * 10.0) + 0.0008 * fbm(p * 40.0); }`,
    envIntensity: 0.25,
  },
  cloth: {
    // the tunic: manta (unbleached cotton, a visible weave) with an embroidered hem, red zigzag between green lines
    paint: /* glsl */ `
    vec3 manta(vec3 p) { return vec3(0.93, 0.9, 0.82) * (0.94 + 0.06 * fbm(p * 70.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0)); }
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = manta(p);
      float v = (p.y - 0.662) / 0.042;
      float band = step(0.0, v) * step(v, 1.0);
      float u = atan(p.z, p.x) * 0.17;
      col = mix(col, vec3(0.75, 0.1, 0.12), band * zig(u, v, 0.034, 0.7, 0.11));
      col = mix(col, vec3(0.1, 0.5, 0.25), band * (fill(abs(v - 0.06) - 0.05) + fill(abs(v - 0.94) - 0.05)));
      return vec4(col, 0.95);
    }`,
  },
  sleeve: {
    paint: /* glsl */ `
    ${sleeveBand(0.3, 0.032)}
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = vec3(0.93, 0.9, 0.82) * (0.94 + 0.06 * fbm(p * 70.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0));
      vec3 sb = sleeveBand(p);
      col = mix(col, vec3(0.75, 0.1, 0.12), sb.x * teeth(sb.y, sb.z - 0.15, 0.03, 0.6));
      col = mix(col, vec3(0.1, 0.5, 0.25), sb.x * fill(abs(sb.z - 0.06) - 0.05));
      return vec4(col, 0.95);
    }`,
  },
  pants: {
    paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.93, 0.9, 0.82) * (0.94 + 0.06 * fbm(p * 70.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0)), 0.95); }`,
  },
  cloth2: {
    paint: /* glsl */ `
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = vec3(0.72, 0.13, 0.15) * (0.92 + 0.1 * fbm(p * 50.0));
      float band = step(0.755, p.y);
      float v = (p.y - 0.768) / 0.09;
      float u = atan(p.z, p.x) * 0.18;
      col = mix(col, vec3(0.98, 0.8, 0.2), band * zig(u, v, 0.04, 0.55, 0.09));
      col = mix(col, vec3(0.1, 0.45, 0.3), band * (fill(abs(v - 0.08) - 0.035) + fill(abs(v - 0.92) - 0.035)));
      // the loose tails: stripes across
      col = mix(col, vec3(0.98, 0.8, 0.2), (1.0 - band) * fill(abs(fract(p.y * 30.0) - 0.5) - 0.08));
      return vec4(col, 0.9);
    }`,
  },
  cloth3: {
    paint: /* glsl */ `
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = vec3(0.1, 0.55, 0.62) * (0.92 + 0.1 * fbm(p * 60.0));
      vec2 c = cell(p * 55.0);
      col = mix(col, vec3(0.97), fill(c.x - 0.13));
      return vec4(col, 0.85);
    }`,
  },
  leaf: {
    paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(mix(vec3(0.2, 0.5, 0.18), vec3(0.45, 0.78, 0.3), smoothstep(1.75, 2.0, p.y)) , 0.4); }`,
    clearcoat: 0.3,
  },
}

// ── B · Hojalatero ───────────────────────────────────────────────────────────────────────────────────────────────
const B = {
  mask: {
    // Oaxacan hojalata: bare tin under transparent lacquer — turquoise and magenta, gold brows, coral cheeks
    paint: /* glsl */ `
    vec4 paint(vec3 p, vec3 n) {
      vec3 tin = vec3(0.88, 0.89, 0.9) * (0.93 + 0.08 * fbm(p * 30.0));
      vec3 turq = vec3(0.3, 0.88, 0.86);
      vec3 col = tin;
      float r = length(p.xz - vec2(0.02, 0.0));
      bool wall = r > 0.15 && p.y < 1.74;
      // bare tin, one thin lacquer ring at the bottom
      if (wall && p.y > 1.3 && p.y < 1.33) col = tin * turq;
      // enamel (see metalMask): gold brows along their arches, coral cheeks
      float bz = (abs(p.z) - 0.09) / 0.045;
      float arch = 1.645 + 0.017 * (1.0 - bz * bz);
      col = mix(col, vec3(0.98, 0.74, 0.2), step(0.185, p.x) * step(abs(bz), 1.05) * fill(abs(p.y - arch) - 0.0105));
      vec2 ck = vec2(p.y - 1.482, abs(p.z) - 0.128);
      col = mix(col, vec3(1.0, 0.55, 0.45), step(0.1, p.x) * fill(length(ck) - 0.032));
      // dark inside the grille
      // (only the slots' side walls, which face sideways, not the can's own curve)
      col = mix(col, vec3(0.05), step(p.x, 0.19) * step(0.1, p.x) * step(1.33, p.y) * step(p.y, 1.43) * step(abs(p.z), 0.08) * step(n.x, 0.5));
      return vec4(col, 0.24);
    }`,
    bump: /* glsl */ `
    float dots(float u, float dv, float period, float rad) {
      float du = (fract(u / period) - 0.5) * period;
      return smoothstep(rad, rad * 0.4, length(vec2(du, dv)));
    }
    float bump(vec3 p) {
      float h = 0.0;
      float a = atan(p.z, p.x - 0.02) * 0.186;
      h -= 0.0012 * (dots(a, p.y - 1.66, 0.016, 0.0042) + dots(a, p.y - 1.73, 0.016, 0.0042) + dots(a, p.y - 1.285, 0.016, 0.0042) + dots(a, p.y - 1.353, 0.016, 0.0042));
      // punched rings round the eyes and the cheeks
      vec2 q = vec2(p.y - 1.59, abs(p.z) - 0.088);
      h -= 0.0012 * step(0.1, p.x) * dots(atan(q.y, q.x) * 0.07, length(q) - 0.07, 0.07 * 6.2832 / 18.0, 0.0042);
      vec2 ck = vec2(p.y - 1.482, abs(p.z) - 0.128);
      h -= 0.0012 * step(0.1, p.x) * dots(atan(ck.y, ck.x) * 0.042, length(ck) - 0.042, 0.042 * 6.2832 / 12.0, 0.0038);
      return h;
    }`,
    metalMask: /* glsl */ `
    float metalMask(vec3 p) {
      float bz = (abs(p.z) - 0.09) / 0.045;
      float brow = step(0.185, p.x) * step(abs(bz), 1.05) * fill(abs(p.y - 1.645 - 0.017 * (1.0 - bz * bz)) - 0.0105);
      float cheek = step(0.1, p.x) * fill(length(vec2(p.y - 1.482, abs(p.z) - 0.128)) - 0.032);
      return 1.0 - max(brow, cheek);
    }`,
    metalness: 0.88,
    envIntensity: 1.1,
  },
  cloth: {
    paint: /* glsl */ `
    float stitch(float d, float along) { return fill(abs(d) - 0.0022) * step(0.45, fract(along * 70.0)); }
    vec4 paint(vec3 p, vec3 n) {
      // denim: a diagonal twill
      vec3 col = vec3(0.25, 0.42, 0.72) * (0.88 + 0.16 * fbm(p * 40.0));
      col *= 0.93 + 0.07 * sin((p.y + p.x * 0.7 + p.z * 0.7) * 700.0);
      vec3 thread = vec3(0.98, 0.72, 0.2);
      // the bib pocket and edges
      float front = step(0.05, p.x);
      col = mix(col, thread, front * stitch(p.y - 1.11, p.z) * step(abs(p.z), 0.095));
      col = mix(col, thread, front * stitch(sdBox2(vec2(p.y - 1.0, p.z), vec2(0.04, 0.045)), p.y + p.z));
      // a patch on the right knee
      vec2 kq = vec2(p.y - 0.46, p.z - 0.096);
      float knee = step(0.03, p.x);
      float d = sdBox2(kq, vec2(0.042, 0.04));
      col = mix(col, vec3(0.55, 0.7, 0.88), knee * fill(d));
      col = mix(col, vec3(0.95, 0.3, 0.3), knee * stitch(d + 0.006, kq.x + kq.y));
      // turned-up hems
      col *= p.y < 0.13 ? 0.82 : 1.0;
      return vec4(col, 0.95);
    }`,
  },
  cloth2: {
    paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = vec3(0.93, 0.47, 0.17) * (0.92 + 0.1 * fbm(p * 60.0)); c = mix(c, vec3(0.98, 0.72, 0.25), fill(abs(fract(p.y * 18.0) - 0.5) - 0.06) * 0.35); return vec4(c, 0.92); }`,
  },
  boot: {
    paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = vec3(0.42, 0.25, 0.14) * (0.85 + 0.2 * fbm(p * 20.0)); if (p.y < 0.026) c = vec3(0.14, 0.09, 0.06); if (p.y > 0.17) c *= 0.8; return vec4(c, p.y < 0.026 ? 0.9 : 0.5); }`,
    clearcoat: 0.2,
  },
  glove: {
    paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.95, 0.76, 0.2) * (0.9 + 0.12 * fbm(p * 70.0)), 0.9); }`,
  },
}

// ── C · Cartonera ────────────────────────────────────────────────────────────────────────────────────────────────
const C = {
  mask: {
    // a Puebla talavera jar: cream glaze, cobalt line-work, yellow and orange accents; the face painted in the same hand.
    // The painted eyes move: uLook (−1…1, toward the figure's right and up) slides the irises, uBlink (0…1) lowers the lids.
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    vec4 paint(vec3 p, vec3 n) {
      vec3 cream = vec3(0.97, 0.94, 0.86);
      vec3 cobalt = vec3(0.1, 0.22, 0.62);
      vec3 yellow = vec3(0.98, 0.76, 0.2);
      vec3 orange = vec3(0.93, 0.45, 0.12);
      vec3 col = cream * (0.97 + 0.04 * fbm(p * 20.0));
      float ang = atan(p.z, p.x);
      // rim, shoulder bead and foot ring in cobalt
      col = mix(col, cobalt, max(max(step(1.842, p.y), step(p.y, 1.343)), step(1.612, p.y) * step(p.y, 1.645)));
      // the neck: a cobalt band of yellow dots between fine lines
      float neck = step(1.645, p.y) * step(p.y, 1.842);
      float v = (p.y - 1.645) / 0.197;
      col = mix(col, cobalt, neck * fill(abs(v - 0.5) - 0.16));
      col = mix(col, yellow, neck * fill(length(vec2((fract(ang * 10.0 / 6.2832) - 0.5) * 0.3, (v - 0.5) * 0.9)) - 0.06));
      col = mix(col, cobalt, neck * (fill(abs(v - 0.12) - 0.025) + fill(abs(v - 0.88) - 0.025)));
      // gallones: whole cobalt petals hanging from the shoulder, round the back half (none cut by the face)
      float slot = floor(ang * 10.0 / 6.2832 + 0.5);
      float petals = step(1.52, p.y) * step(p.y, 1.612) * step(3.0, abs(slot));
      float pu = ang * 10.0 / 6.2832 - slot;
      float petal = length(vec2(pu * 2.2, (1.612 - p.y) / 0.085)) - 1.0;
      col = mix(col, cobalt, petals * fill(abs(petal) - 0.09));
      col = mix(col, yellow, petals * fill(petal + 0.35));
      // a big flower on the back, drawn along the jar's curve so it closes all round
      float back = step(p.x, 0.03) * step(p.y, 1.545);
      vec2 fb = vec2(atan(p.z, -(p.x - 0.03)) * 0.176, p.y - 1.44);
      float rb = length(fb);
      float pet = rb - (0.06 + 0.028 * cos(atan(fb.y, fb.x) * 6.0));
      col = mix(col, cobalt, back * fill(pet));
      col = mix(col, cream, back * fill(abs(pet + 0.018) - 0.004));
      col = mix(col, yellow, back * fill(rb - 0.028));
      col = mix(col, orange, back * fill(rb - 0.014));
      // the face, measured along the jar's curve so round marks stay round toward the sides
      float face = step(0.04, p.x) * step(p.y, 1.612);
      float u = atan(p.z, p.x - 0.03) * 0.176;
      vec2 q = vec2(abs(u), p.y);
      // cheeks: pastel yellow suns ringed with orange dots
      vec2 cq = q - vec2(0.126, 1.448);
      col = mix(col, vec3(1.0, 0.9, 0.55), face * fill(length(cq) - 0.03));
      float k = floor(atan(cq.y, cq.x) / (6.2832 / 9.0) + 0.5) * (6.2832 / 9.0);
      col = mix(col, orange, face * fill(length(cq - 0.039 * vec2(cos(k), sin(k))) - 0.0055));
      // almond eyes outlined in cobalt, cobalt lashes; the irises follow uLook, the lids come down with uBlink
      vec2 e = q - vec2(0.074, 1.535);
      float rr = length(e / vec2(0.05, 0.031));
      float ea = atan(e.y, e.x);
      col = mix(col, cobalt, face * step(0.0, e.y) * step(1.0, rr) * step(rr, 1.42) * fill(abs(fract(ea * 5.0 / 3.1416) - 0.5) - 0.1));
      col = mix(col, cobalt, face * fill(abs(rr - 1.0) - 0.13));
      float white = face * step(rr, 0.94);
      // signed across the face (+ toward the figure's right), so both irises look the same way
      vec2 se = vec2(u - sign(u) * 0.074, p.y - 1.535);
      vec2 look = vec2(-0.005 * sign(u) + uLook.x * 0.016, -0.002 + uLook.y * 0.008);
      float di = length(se - look);
      vec3 eye = vec3(0.99, 0.98, 0.95);
      eye = mix(eye, vec3(0.16, 0.48, 0.78), fill(di - 0.022));
      eye = mix(eye, vec3(0.04, 0.07, 0.22), fill(di - 0.011));
      eye = mix(eye, vec3(1.0), fill(length(se - look - vec2(0.006, 0.009)) - 0.0045));
      // the lid: glaze above its edge, a cobalt line along it while it's down
      float lid = 0.031 * (1.0 - 2.0 * uBlink);
      eye = mix(eye, cream, step(lid, e.y));
      eye = mix(eye, cobalt, fill(abs(e.y - lid) - 0.0035) * step(0.02, uBlink));
      col = mix(col, eye, white);
      // cobalt brows
      vec2 b = q - vec2(0.07, 1.52);
      col = mix(col, cobalt, face * step(0.045, b.y) * step(abs(b.x), 0.058) * fill(abs(length(b * vec2(1.0, 1.25)) - 0.086) - 0.006));
      // an open smile: orange-red lips, white teeth
      float z = abs(u);
      float yu = 1.408 + 1.8 * z * z;
      float yl = 1.372 + 7.0 * z * z;
      float inside = face * step(z, 0.072) * step(yl, p.y) * step(p.y, yu);
      col = mix(col, vec3(0.5, 0.06, 0.1), inside);
      col = mix(col, vec3(0.99), inside * step(yu - 0.01, p.y));
      col = mix(col, vec3(0.88, 0.28, 0.16), face * step(z, 0.078) * (fill(abs(p.y - yu) - 0.005) + fill(abs(p.y - yl) - 0.005)) * step(yl - 0.007, p.y) * step(p.y, yu + 0.007));
      // an orange nose tip, a flower on the forehead
      col = mix(col, orange, step(0.19, p.x) * fill(length(vec2(u, p.y - 1.478)) - 0.02));
      vec2 f = vec2(u, p.y - 1.585);
      col = mix(col, cobalt, face * fill(length(f) - (0.017 + 0.007 * cos(atan(f.y, f.x) * 5.0))));
      col = mix(col, yellow, face * fill(length(f) - 0.007));
      return vec4(col, 0.16);
    }`,
    clearcoat: 1.0,
    envIntensity: 0.8,
  },
  cloth: {
    paint: /* glsl */ `
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = vec3(0.96, 0.94, 0.89) * (0.95 + 0.05 * fbm(p * 70.0));
      vec3 cols[5] = vec3[5](vec3(0.85, 0.1, 0.2), vec3(0.85, 0.15, 0.55), vec3(0.15, 0.55, 0.3), vec3(0.98, 0.72, 0.15), vec3(0.2, 0.45, 0.8));
      // an embroidered yoke of little flowers round the neck, front and back
      vec2 y = vec2(p.z, p.y - 1.165);
      float yoke = sdBox2(y, vec2(0.1, 0.075));
      float onYoke = step(0.06, abs(p.x)) * step(yoke, 0.0) * step(-0.03, yoke);
      vec2 g = floor(y / 0.022);
      vec2 f = fract(y / 0.022) - 0.5;
      vec3 fc = cols[int(mod(g.x + g.y * 3.0, 5.0))];
      float fa = atan(f.y, f.x);
      col = mix(col, fc, onYoke * fill(length(f) - (0.26 + 0.12 * cos(fa * 5.0))));
      col = mix(col, vec3(0.98, 0.8, 0.2), onYoke * fill(length(f) - 0.1));
      // bands of triangles round the chest and the hem
      float u = atan(p.z, p.x) * 0.2;
      float v1 = (p.y - 0.955) / 0.03;
      col = mix(col, cols[int(mod(floor(u / 0.025), 5.0))], step(0.0, v1) * step(v1, 1.0) * teeth(u, v1, 0.025, 0.9));
      float v2 = (p.y - 0.86) / 0.028;
      col = mix(col, vec3(0.85, 0.1, 0.2), step(0.0, v2) * step(v2, 1.0) * zig(u, v2, 0.03, 0.7, 0.12));
      return vec4(col, 0.95);
    }`,
  },
  cloth2: {
    paint: /* glsl */ `
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = vec3(0.84, 0.14, 0.5);
      if (p.y < 0.725) col = vec3(0.95, 0.5, 0.71);
      if (p.y < 0.595) col = vec3(0.48, 0.25, 0.7);
      if (p.y < 0.465) col = vec3(0.18, 0.7, 0.78);
      if (p.y < 0.335) col = vec3(0.96, 0.77, 0.27);
      return vec4(col, 0.95);
    }`,
  },
  flower: {
    paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.96, 0.49, 0.0), 0.7); }`,
  },
  hair: {
    // strands combed back to the knot: noise stretched along x
    paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float s = vnoise(vec3(p.x * 30.0, p.y * 420.0, p.z * 420.0)); return vec4(vec3(0.11, 0.08, 0.07) * (0.75 + 0.6 * s), 0.42); }`,
    bump: `float bump(vec3 p) { return 0.0009 * vnoise(vec3(p.x * 30.0, p.y * 420.0, p.z * 420.0)); }`,
    clearcoat: 0.25,
  },
  leaf: {
    paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.25, 0.55, 0.2), 0.5); }`,
  },
}

export type Materials = Record<string, THREE.Material>

/** every piece key of a variant → its material */
/** the painted eyes' controls (the jar's), when the variant has them */
export interface PaintedEyes {
  look: THREE.Vector2
  blink: { value: number }
}

export function materialsFor(variant: 'A' | 'B' | 'C', env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const common = {
    pupil: plainMaterial('#141414', 0.3),
  }
  if (variant === 'A')
    return {
      eyes: null,
      mats: {
      ...common,
      skin: plainMaterial('#a86b45', 0.62),
      cloth: P(A.cloth),
      sleeve: P(A.sleeve),
      pants: P(A.pants),
      cloth2: P(A.cloth2),
      cloth3: P(A.cloth3),
      mask: P(A.mask),
      leaf: P(A.leaf),
      mirror: plainMaterial('#dbe6ee', 0.05, 1, env, 1.4),
      ring: plainMaterial('#c8202b', 0.35),
      tongue: new THREE.MeshPhysicalMaterial({ color: '#e45a7a', roughness: 0.35, clearcoat: 0.5 }),
      tooth: plainMaterial('#f6f1e4', 0.3),
      whisker: plainMaterial('#f1ead8', 0.6),
      },
    }
  if (variant === 'B')
    return {
      eyes: null,
      mats: {
      ...common,
      skin: plainMaterial('#c58a5e', 0.62),
      cloth: P(B.cloth),
      cloth2: P(B.cloth2),
      mask: P(B.mask),
      boot: P(B.boot),
      glove: P(B.glove),
      brass: plainMaterial('#d4a73a', 0.35, 0.85, env, 1),
      eyeWhite: plainMaterial('#fbfaf2', 0.3),
      lidTin: plainMaterial('#e3dccb', 0.22, 0.9, env, 1.1),
      },
    }
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  return {
    eyes,
    mats: {
    ...common,
    skin: plainMaterial('#8d5a3b', 0.62),
    cloth: P(C.cloth),
    cloth2: P(C.cloth2),
    mask: P({ ...C.mask, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }),
    hair: P(C.hair),
    ribbon: plainMaterial('#ff4f9a', 0.5),
    sole: plainMaterial('#7a4a26', 0.7),
    flower: P(C.flower),
    leaf: P(C.leaf),
    },
  }
}
