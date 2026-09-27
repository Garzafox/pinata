// PROTOTYPE — throwaway look test (see ./pinatero.ts): the Piñatero's materials. Every pattern is a branch-free GLSL
// function of the rest position (see ../../humano/paint.ts): gold foil on the olla with a calm painted face (the eyes
// glance and blink through uLook / uBlink), tissue paper on the cones, a striped shirt, canvas with paper scraps
// and paste on it, indigo trousers, a palo wrapped in a spiral of crepe paper.
import * as THREE from 'three'
import { type Materials, type PaintedEyes, type PaintSpec, paintMaterial, plainMaterial } from '../../humano/paint'
import { joints, upperArmDir, sleeveEnd } from '../../humano/body'
import { CONE_R0, CONE_START, CONE_TIP, CONES, MASK_DROP, OLLA, OLLA_R, PALO_AXIS, PALO_BACK, PALO_GRIP } from './pinatero'

const v3 = (p: readonly number[]) => `vec3(${p.map((x) => x.toFixed(4)).join(', ')})`
const rgb = (hex: string) => v3([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255))

// ── the olla: gold foil, a painted face measured along the pot's curve ──────────────────────────────────────────
export const OLLA_SPEC: PaintSpec = {
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  const vec3 C = ${v3(OLLA)};
  const float R = ${OLLA_R.toFixed(4)};
  // the face: 1 on the painted marks (they're matte enamel, not foil)
  float faceMask(vec3 p, out vec3 col) {
    // the face's marks were laid out with the olla ${MASK_DROP.toFixed(4)} higher
    p.y += ${MASK_DROP.toFixed(4)};
    float u = atan(p.z, p.x - C.x) * R;
    float front = step(0.0, p.x - C.x);
    vec2 q = vec2(abs(u), p.y);
    float m = 0.0;
    col = vec3(0.0);
    // rosy cheeks, soft-edged
    float ck = smoothstep(0.034, 0.018, length(q - vec2(0.098, 1.462)));
    col = mix(col, vec3(1.0, 0.45, 0.52), ck * front);
    m = max(m, ck * front * 0.9);
    // eyes: a white oval with a dark outline; a big brown pupil that follows uLook; a lid of foil that comes down
    vec2 e = q - vec2(0.056, 1.528);
    float rr = length(e / vec2(0.026, 0.033));
    float eyeIn = front * fill(rr - 1.0);
    vec2 se = vec2(u - sign(u) * 0.056, p.y - 1.528);
    vec2 look = vec2(-0.003 * sign(u) + uLook.x * 0.011, -0.003 + uLook.y * 0.009);
    float di = length((se - look) / vec2(1.0, 1.12));
    vec3 eye = vec3(0.99, 0.98, 0.95);
    eye = mix(eye, vec3(0.2, 0.11, 0.06), fill(di - 0.0175));
    eye = mix(eye, vec3(0.03, 0.02, 0.02), fill(di - 0.0095));
    eye = mix(eye, vec3(1.0), fill(length(se - look - vec2(0.006, 0.008)) - 0.0042));
    // the lid: foil above its edge while blinking (col keeps the eye; m drops so the foil shows)
    float lid = 0.033 * (1.0 - 2.0 * uBlink);
    float lidUp = step(lid, e.y) * step(0.02, uBlink);
    col = mix(col, eye, eyeIn);
    m = max(m, eyeIn * (1.0 - lidUp));
    // the outline, and the lash line along the lid while it's down
    float ring = front * fill(abs(rr - 1.0) - 0.12);
    float lash = front * fill(abs(e.y - lid) - 0.0028) * step(rr, 1.05) * step(0.02, uBlink);
    col = mix(col, vec3(0.16, 0.07, 0.05), max(ring, lash));
    m = max(m, max(ring, lash));
    // brows: short soft arcs
    vec2 b = q - vec2(0.058, 1.535);
    float brow = front * step(0.0, b.y) * step(abs(b.x), 0.024) * fill(abs(length(b * vec2(1.0, 1.6)) - 0.078) - 0.0048);
    col = mix(col, vec3(0.16, 0.07, 0.05), brow);
    m = max(m, brow);
    // a small closed smile, with little tucks at its ends
    float z = abs(u);
    float sy = 1.438 + 5.5 * z * z;
    float smile = front * step(z, 0.036) * fill(abs(p.y - sy) - 0.0036);
    float tuck = front * fill(length(vec2(z - 0.038, p.y - sy - 0.006) / vec2(1.0, 2.2)) - 0.0035);
    col = mix(col, vec3(0.42, 0.07, 0.09), max(smile, tuck));
    m = max(m, max(smile, tuck));
    // the nose: rosier
    float nose = step(C.x + R - 0.02, p.x) * fill(length(vec2(u, (p.y - 1.478) * 1.1)) - 0.021);
    col = mix(col, vec3(1.0, 0.56, 0.5), nose);
    m = max(m, nose * 0.85);
    return m;
  }
  vec3 gold(vec3 p) {
    // foil crinkled on the pot: facets of slightly different tone
    float t = 0.94 + 0.08 * fbm(p * 14.0) + 0.03 * fbm(p * 70.0);
    return vec3(0.98, 0.76, 0.26) * t;
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 face;
    float m = faceMask(p, face);
    vec3 col = mix(gold(p), face, m);
    return vec4(col, mix(0.28, 0.55, m));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0004 * fbm(p * 30.0) + 0.00015 * fbm(p * 120.0); }`,
  metalMask: /* glsl */ `float metalMask(vec3 p) { vec3 f; return 1.0 - faceMask(p, f); }`,
  metalness: 0.6,
  clearcoat: 0.35,
  envIntensity: 1.1,
}

// ── the cones: tissue wound round in overlapping bands, a band of the fringe colour at the tip ────────────────────
// All seven in one mesh (one draw call): each point takes the colours of the cone whose surface it lies nearest
// (they're well apart outside the pot), then the same paint every cone had on its own.
const CONE_PICK = /* glsl */ `
  // d: the distance along the cone's axis; col, fr: its colour and fringe's; len: its length
  void coneAt(vec3 p, out float d, out vec3 col, out vec3 fr, out float len) {
    vec3 q = p - ${v3(OLLA)};
    float best = 1e9;
    d = 0.0; col = vec3(0.0); fr = vec3(0.0); len = 1.0;
    ${CONES.map(
      (c) => `{
      vec3 ax = ${v3(c.dir)};
      float di = dot(q, ax);
      // the distance to its surface (the axis clamped to the cone's own length, so no cone reaches past its ends)
      float dc = clamp(di, ${CONE_START.toFixed(4)}, ${c.len.toFixed(4)});
      float r = length(q - ax * dc) - (${CONE_R0.toFixed(4)} + ${((CONE_TIP - CONE_R0) / (c.len - CONE_START)).toFixed(5)} * (dc - ${CONE_START.toFixed(4)}));
      float w = step(r, best);
      best = mix(best, r, w);
      d = mix(d, di, w);
      col = mix(col, ${rgb(c.color)}, w);
      fr = mix(fr, ${rgb(c.fringe)}, w);
      len = mix(len, ${c.len.toFixed(4)}, w);
    }`,
    ).join('\n    ')}
  }`
export const CONE: PaintSpec = {
  paint: /* glsl */ `
  ${CONE_PICK}
  vec4 paint(vec3 p, vec3 n) {
    float d, len;
    vec3 col, fr;
    coneAt(p, d, col, fr, len);
    // overlapping bands of tissue: each a touch lighter toward its free edge
    float band = fract(d * 26.0);
    col *= 0.9 + 0.12 * band + 0.06 * fbm(p * 70.0);
    // the tip wrapped in the fringe's colour, under the tassel
    float tip = smoothstep(len - 0.055, len - 0.05, d);
    col = mix(col, fr * (0.95 + 0.05 * fbm(p * 70.0)), tip);
    return vec4(col, 0.72);
  }`,
  // (coneAt comes with the paint, in the same shader)
  bump: /* glsl */ `
  float bump(vec3 p) { float d, len; vec3 col, fr; coneAt(p, d, col, fr, len); return 0.0009 * fract(d * 26.0) + 0.0005 * fbm(p * 110.0); }`,
  envIntensity: 0.35,
}

// ── the shirt: broad red stripes on cream, a navy pinstripe in the cream ────────────────────────────────────────
const STRIPES = /* glsl */ `
vec3 stripes(float u) {
  vec3 cream = vec3(0.96, 0.92, 0.84);
  vec3 red = vec3(0.86, 0.26, 0.2);
  float f = fract(u / 0.05);
  float r = fill(abs(f - 0.5) - 0.24);
  vec3 col = mix(cream, red, r);
  col = mix(col, vec3(0.16, 0.2, 0.42), fill(abs(abs(f - 0.5) - 0.5) - 0.035));
  return col;
}
vec3 cotton(vec3 p) { return vec3(0.94 + 0.06 * fbm(p * 70.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0)); }
`
export const SHIRT: PaintSpec = {
  paint: /* glsl */ `
  ${STRIPES}
  vec4 paint(vec3 p, vec3 n) {
    // measured round the body, so the stripes keep their width toward the sides
    float u = atan(p.z, p.x) * 0.15915;
    vec3 col = stripes(u) * cotton(p);
    // the rolled collar: plain red
    col = mix(col, vec3(0.8, 0.22, 0.17) * cotton(p), step(1.222, p.y));
    return vec4(col, 0.92);
  }`,
}

const endOf = (s: number) => sleeveEnd(s, -0.12)
export const SLEEVE: PaintSpec = {
  paint: /* glsl */ `
  ${STRIPES}
  vec4 paint(vec3 p, vec3 n) {
    // stripes running down the arm, measured round it
    float right = step(0.0, p.z);
    vec3 sh = mix(${v3(joints(-1).shoulder)}, ${v3(joints(1).shoulder)}, right);
    vec3 ax = normalize(mix(${v3(upperArmDir(-1))}, ${v3(upperArmDir(1))}, right));
    vec2 ra = ringUV(p, sh, ax);
    vec3 col = stripes(ra.x * 0.0557) * cotton(p);
    // the roll at the hem: the shirt turned up, plain red, a darker line where it folds
    vec3 at = mix(${v3(endOf(-1).at)}, ${v3(endOf(1).at)}, right);
    float along = dot(p - at, ax);
    float roll = step(-0.033, along);
    col = mix(col, vec3(0.8, 0.22, 0.17) * cotton(p), roll);
    col *= 1.0 - 0.25 * roll * fill(abs(along + 0.014) - 0.0015);
    return vec4(col, 0.92);
  }`,
}

export const PANTS: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.19, 0.24, 0.42) * (0.88 + 0.16 * fbm(p * 45.0));
    col *= 0.94 + 0.06 * sin((p.y + p.x * 0.7 + p.z * 0.7) * 700.0);
    // the roll at the shin shows the lighter inside of the cloth
    col = mix(col, vec3(0.36, 0.44, 0.64) * (0.9 + 0.1 * fbm(p * 45.0)), step(p.y, 0.23));
    return vec4(col, 0.95);
  }`,
}

// ── the apron: canvas, a stitched pocket, scraps of tissue stuck on it, smears of paste ──────────────────────────
export const APRON: PaintSpec = {
  paint: /* glsl */ `
  float stitch(float d, float along) { return fill(abs(d) - 0.0018) * step(0.45, fract(along * 80.0)); }
  vec4 paint(vec3 p, vec3 n) {
    vec3 canvas = vec3(0.86, 0.8, 0.66);
    vec3 col = canvas * (0.9 + 0.12 * fbm(p * 50.0)) * (0.96 + 0.04 * sin(p.y * 1100.0) * sin(p.z * 1100.0));
    float front = step(0.06, p.x);
    // the pocket's edge and its stitching
    float pk = sdBox2(vec2(p.y - 1.0, p.z + 0.035), vec2(0.037, 0.035));
    col = mix(col, vec3(0.62, 0.2, 0.16), front * step(0.12, p.x) * stitch(pk + 0.006, p.y + p.z));
    // hems: a stitched line along the skirt's foot and the bib's top
    col = mix(col, vec3(0.62, 0.2, 0.16), front * (stitch(p.y - 0.543, p.z) + stitch(p.y - 1.124, p.z)));
    // scraps of tissue stuck on, each a small turned square (on the front, from the side cells)
    vec2 g = floor(p.yz * 8.0);
    vec2 f = fract(p.yz * 8.0) - 0.5;
    float id = h13(vec3(g, 3.7));
    float a = id * 17.0;
    vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * (f - (vec2(h13(vec3(g, 1.1)), h13(vec3(g, 2.3))) - 0.5) * 0.35);
    float scrap = front * step(id, 0.3) * fill(sdBox2(r, vec2(0.17, 0.12)) + 0.025 * vnoise(p * 300.0));
    float k = fract(id * 23.0);
    vec3 sc = mix(vec3(1.0, 0.25, 0.56), vec3(1.0, 0.82, 0.12), step(0.33, k));
    sc = mix(sc, vec3(0.1, 0.75, 0.78), step(0.66, k));
    col = mix(col, sc, scrap * (1.0 - fill(pk)));
    // paste: pale glossy smears
    float paste = fill(0.7 - fbm(p * 16.0 + 3.0));
    col = mix(col, vec3(0.95, 0.93, 0.86), paste * 0.35);
    return vec4(col, mix(0.95, 0.45, paste));
  }`,
}

export const STRINGS: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = vec3(0.74, 0.3, 0.2) * (0.9 + 0.12 * fbm(p * 60.0)); c *= 0.94 + 0.06 * sin(p.y * 1300.0); return vec4(c, 0.9); }`,
}

// ── the palo: wood under a spiral of crepe paper in three colours; the handle bare ─────────────────────────────
const PALO: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 ax = ${v3(PALO_AXIS)};
    vec3 g0 = ${v3(PALO_GRIP)};
    vec2 ra = ringUV(p, g0, ax);
    float along = ra.y;
    vec3 wood = vec3(0.62, 0.42, 0.24) * (0.88 + 0.16 * fbm(vec3(along * 40.0, ra.x * 2.0, 0.0)));
    float s = fract(along / 0.075 + ra.x / 6.2832);
    vec3 paper = mix(vec3(1.0, 0.2, 0.52), vec3(1.0, 0.8, 0.12), step(0.34, s));
    paper = mix(paper, vec3(0.1, 0.72, 0.78), step(0.67, s));
    paper *= 0.9 + 0.1 * fract(s * 3.0) + 0.05 * fbm(p * 90.0);
    float wrapped = step(0.075, along);
    vec3 col = mix(wood, paper, wrapped);
    // the knob at the end: pink
    col = mix(col, vec3(1.0, 0.2, 0.52), step(${(0.78 - PALO_BACK - 0.012).toFixed(4)}, along));
    return vec4(col, mix(0.6, 0.8, wrapped));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { vec2 ra = ringUV(p, ${v3(PALO_GRIP)}, ${v3(PALO_AXIS)}); float s = fract(ra.y / 0.075 + ra.x / 6.2832); return 0.0008 * s * step(0.075, ra.y); }`,
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const streamer = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide })
  const mats: Materials = {
    skin: plainMaterial('#b27a50', 0.62),
    shirt: P(SHIRT),
    sleeve: P(SLEEVE),
    pants: P(PANTS),
    apron: P(APRON),
    strings: P(STRINGS),
    sole: plainMaterial('#7a4a26', 0.7),
    olla: P({ ...OLLA_SPEC, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }),
    streamer,
    palo: P(PALO),
    wood: plainMaterial('#9a6a3c', 0.6),
    ferrule: plainMaterial('#c9c9c4', 0.3, 0.9, env, 1),
    bristle: plainMaterial('#efe6cf', 0.8),
    scissors: plainMaterial('#ff7a14', 0.4),
    cone: P(CONE),
  }
  return { mats, eyes }
}
