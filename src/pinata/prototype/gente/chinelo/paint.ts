// PROTOTYPE — throwaway look test (see ./chinelo.ts): the Chinelo's materials. The mask is painted wood, satin: pink-
// white, rosy cheeks, black features, eyes that glance (up, mostly) and blink through uLook / uBlink. The hat is the
// bright part: beaded stripes, sequins and small mirrors (metallic, see metalMask), a star on the front. The robe is
// velvet (a sheen, never gloss) with a big beaded sun on the back, drawn in both the top and the skirt so it runs on
// across the waist, and a beaded band at the hem. Patterns are branch-free (see ../../humano/paint.ts).
import * as THREE from 'three'
import { sleeveEnd } from '../../humano/body'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { SLEEVE_UNTIL } from './chinelo'

const NAVY = 'vec3(0.1, 0.12, 0.3)'

/** velvet: a soft pile with slow light and dark patches, finished with MeshPhysicalMaterial's sheen */
const VELVET = /* glsl */ `
vec3 velvet(vec3 p) { return ${NAVY} * (0.86 + 0.22 * fbm(p * 14.0)) * (0.97 + 0.03 * vnoise(p * 300.0)); }
`

/** the beaded sun on the robe's back, measured along the curve (u across the back, y up); 0 where there's none */
const SUN = /* glsl */ `
vec4 backSun(vec3 p) {
  float back = smoothstep(-0.02, -0.06, p.x);
  vec2 q = vec2(atan(p.z, -p.x) * 0.2, p.y - 0.98);
  float r = length(q);
  float a = atan(q.y, q.x);
  vec3 gold = vec3(0.98, 0.72, 0.16);
  vec3 orange = vec3(0.95, 0.36, 0.12);
  vec3 magenta = vec3(0.86, 0.14, 0.45);
  vec3 turq = vec3(0.12, 0.7, 0.72);
  // sixteen rays, long and short in turn, pointed
  float k = floor(a / (6.2832 / 16.0) + 0.5);
  float ra = a - k * (6.2832 / 16.0);
  float lng = step(0.5, fract(k * 0.5));
  float rayLen = mix(0.19, 0.24, lng);
  float ray = step(0.1, r) * step(r, rayLen) * step(abs(ra) * r, 0.022 * (rayLen - r) / (rayLen - 0.1));
  vec3 col = mix(orange, gold, lng);
  float m = ray;
  // the disc: turquoise ring, gold face, magenta heart, a ring of beads
  float disc = step(r, 0.105);
  col = mix(col, turq, disc);
  col = mix(col, gold, step(r, 0.085));
  float bead = 1.0 - smoothstep(0.004, 0.008, length(vec2(fract(a * 20.0 / 6.2832) - 0.5, 0.0) * r * 6.2832 / 20.0 + vec2(0.0, r - 0.095)));
  col = mix(col, vec3(0.99, 0.96, 0.9), bead * disc);
  col = mix(col, magenta, step(r, 0.045));
  col = mix(col, gold, step(r, 0.02));
  m = max(m, disc);
  return vec4(col, m * back);
}
`

const MASK: PaintSpec = {
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    vec3 base = vec3(0.98, 0.9, 0.87) * (0.97 + 0.04 * fbm(p * 18.0));
    vec3 col = base;
    vec3 black = vec3(0.06, 0.05, 0.06);
    vec3 rose = vec3(0.93, 0.5, 0.55);
    float face = step(0.04, p.x);
    // measured along the face's curve, so round marks stay round toward the sides
    float u = atan(p.z, p.x - 0.03) * 0.16;
    vec2 q = vec2(abs(u), p.y);
    // rosy cheeks, soft-edged, and a blush on the nose tip
    float ck = length((q - vec2(0.078, 1.462)) / vec2(1.0, 1.1));
    col = mix(col, rose, face * (1.0 - smoothstep(0.018, 0.06, ck)) * 0.85);
    col = mix(col, rose, step(0.2, p.x) * (1.0 - smoothstep(0.012, 0.04, length(vec2(u, p.y - 1.478)))) * 0.5);
    // almond eyes under a heavy black lid line; the irises sit high (they look up) and follow uLook
    vec2 e = q - vec2(0.066, 1.566);
    float rr = length(e / vec2(0.04, 0.026));
    float white = face * step(rr, 1.0);
    vec2 se = vec2(u - sign(u) * 0.066, p.y - 1.566);
    vec2 look = vec2(-0.003 * sign(u) + uLook.x * 0.011, 0.008 + uLook.y * 0.004);
    float di = length(se - look);
    vec3 eye = vec3(0.99, 0.98, 0.95);
    eye = mix(eye, vec3(0.3, 0.2, 0.12), fill(di - 0.016));
    eye = mix(eye, vec3(0.03), fill(di - 0.0085));
    eye = mix(eye, vec3(1.0), fill(length(se - look - vec2(0.004, 0.005)) - 0.003));
    // the lid comes down with uBlink: skin above its edge, its black line with it
    float lid = 0.026 * (1.0 - 2.0 * uBlink);
    eye = mix(eye, base, step(lid, e.y));
    col = mix(col, eye, white);
    // the lid line, thick at the top and swept out at the corner; a thin line below
    float upper = face * step(0.0, e.y + 0.004) * fill(abs(rr - 1.0) - 0.16) * step(-0.01, e.y);
    float lower = face * step(e.y, 0.0) * fill(abs(rr - 1.0) - 0.06);
    col = mix(col, black, max(upper, lower));
    col = mix(col, black, white * fill(abs(e.y - lid) - 0.003) * step(0.02, uBlink));
    // a small red mouth between the moustache and the beard
    float lips = length((vec2(u, p.y - 1.411)) / vec2(1.0, 0.45)) - 0.024;
    col = mix(col, vec3(0.78, 0.12, 0.16), step(0.15, p.x) * fill(lips));
    col = mix(col, vec3(0.35, 0.03, 0.06), step(0.15, p.x) * fill(abs(p.y - 1.411) - 0.0015) * fill(abs(u) - 0.018));
    return vec4(col, 0.55);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0006 * fbm(p * 30.0); }`,
  envIntensity: 0.3,
}

/** black lacquer-free paint on carved wood: the brows and the moustache, with a few carved strokes */
const BLACK: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.07, 0.06, 0.07) * (0.9 + 0.2 * fbm(p * 60.0)), 0.5); }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0007 * sin(p.y * 520.0 + p.z * 90.0 + fbm(p * 30.0) * 4.0); }`,
  envIntensity: 0.35,
}

const BEARD: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.07, 0.06, 0.07) * (0.9 + 0.2 * fbm(p * 60.0)), 0.5); }`,
  // carved grooves running along the horn
  bump: /* glsl */ `float bump(vec3 p) { return 0.0009 * sin(p.z * 380.0 + (p.y - 1.3) * 60.0 + fbm(p * 25.0) * 3.0); }`,
  envIntensity: 0.35,
}

const HAT: PaintSpec = {
  // (r, y) of the hat's wall: r grows with y; u measured round it so beads and sequins stay round
  paint: /* glsl */ `
  float hatR(float y) { return 0.166 + 0.098 * clamp((y - 1.705) / 0.345, 0.0, 1.0); }
  vec4 hatPaint(vec3 p) {
    vec3 navy = ${NAVY};
    vec3 gold = vec3(0.98, 0.74, 0.2);
    vec3 magenta = vec3(0.88, 0.16, 0.5);
    vec3 turq = vec3(0.14, 0.72, 0.74);
    vec3 white = vec3(0.97, 0.95, 0.9);
    float a = atan(p.z, p.x);
    float u = a * hatR(p.y);
    vec3 col = navy * (0.85 + 0.2 * fbm(p * 30.0));
    float shine = 0.0;
    // the base band: gold beads
    float y = p.y;
    float baseBand = step(y, 1.705);
    vec2 bq = vec2((fract(u / 0.012) - 0.5) * 0.012, (fract(y / 0.012) - 0.5) * 0.012);
    float beads = fill(length(bq) - 0.0045);
    col = mix(col, gold * (0.75 + 0.35 * beads), baseBand);
    // stripes of sequins, rows in three colours between rows of white beads
    float rowH = 0.034;
    float row = floor((y - 1.72) / rowH);
    float inRow = step(1.72, y) * step(y, 2.04);
    float v = fract((y - 1.72) / rowH);
    float stripe = step(0.18, v) * step(v, 0.82);
    vec3 rc = mix(mix(magenta, turq, step(0.5, fract(row / 3.0 + 0.01))), gold, step(0.8, fract(row / 3.0 + 0.01)));
    vec2 sq = vec2((fract(u / 0.022 + 0.5 * row) - 0.5) * 0.022, (v - 0.5) * rowH);
    float seq = fill(length(sq) - 0.0095);
    col = mix(col, rc * (0.8 + 0.3 * seq), inRow * stripe);
    shine = max(shine, inRow * stripe * seq);
    float wb = fill(length(vec2((fract(u / 0.009) - 0.5) * 0.009, (v - 0.04) * rowH)) - 0.0032) + fill(length(vec2((fract(u / 0.009) - 0.5) * 0.009, (v - 0.96) * rowH)) - 0.0032);
    col = mix(col, white, inRow * wb);
    // a band of little round mirrors ringed in gold, a third of the way up
    float mirY = 1.72 + rowH * 3.5;
    vec2 mq = vec2((fract(u / 0.05) - 0.5) * 0.05, y - mirY);
    float mband = step(abs(y - mirY), 0.017) * inRow;
    col = mix(col, navy, mband);
    col = mix(col, gold, mband * fill(length(mq) - 0.015));
    float mir = mband * fill(length(mq) - 0.011);
    col = mix(col, vec3(0.9, 0.93, 0.96), mir);
    shine = max(shine, mir);
    // on the front, a star on a navy panel with a mirror at its heart
    float front = step(0.0, p.x);
    vec2 f = vec2(u, y - 1.86);
    float panel = front * fill(max(abs(f.x) - 0.075, abs(f.y) - 0.12));
    col = mix(col, navy * 0.9, panel);
    col = mix(col, gold, front * fill(abs(max(abs(f.x) - 0.075, abs(f.y) - 0.12) + 0.006) - 0.003));
    float fa = atan(f.y, f.x);
    float fr = length(f);
    float star = fr - (0.034 + 0.03 * pow(abs(cos(fa * 4.0)), 3.0));
    col = mix(col, gold, panel * fill(star));
    col = mix(col, magenta, panel * fill(fr - 0.024));
    float fm = panel * fill(fr - 0.015);
    col = mix(col, vec3(0.9, 0.93, 0.96), fm);
    shine = max(shine, fm);
    // the rim at the top gold, the top itself navy
    col = mix(col, gold, step(2.05, y) * step(0.255, length(p.xz)));
    col = mix(col, navy, step(2.06, y) * step(length(p.xz), 0.255));
    return vec4(col, shine);
  }
  vec4 paint(vec3 p, vec3 n) { vec4 h = hatPaint(p); return vec4(h.rgb, mix(0.8, 0.22, h.a)); }`,
  metalMask: /* glsl */ `float metalMask(vec3 p) { return hatPaint(p).a; }`,
  metalness: 0.85,
  envIntensity: 0.9,
}

/** ostrich plumes: the colour is in the vertices (white to the tip's colour); here, fine barbs streaking out */
const PLUME: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float a = atan(p.z, p.x);
    float r = length(p.xz);
    float barbs = vnoise(vec3(a * 90.0, r * 14.0 + p.y * 14.0, 0.5));
    return vec4(vec3(0.86 + 0.18 * barbs), 0.85);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0015 * vnoise(vec3(atan(p.z, p.x) * 140.0, (length(p.xz) + p.y) * 20.0, 0.5)); }`,
  envIntensity: 0.3,
}

/** the black cloth under the hat, a gold braid round the mask's edge */
const HOOD: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.06, 0.06, 0.08) * (0.85 + 0.3 * fbm(p * 20.0));
    float rim = smoothstep(0.004, 0.009, p.x) * step(1.33, p.y);
    vec3 gold = vec3(0.98, 0.74, 0.2) * (0.8 + 0.25 * sin(p.y * 520.0 + p.z * 300.0));
    col = mix(col, gold, rim);
    return vec4(col, mix(0.9, 0.45, rim));
  }`,
}

const ROBE: PaintSpec = {
  paint: /* glsl */ `
  ${VELVET}
  ${SUN}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = velvet(p);
    // gold beads round the collar
    float collar = step(1.215, p.y) * step(length(p.xz - vec2(0.014, 0.0)), 0.1);
    col = mix(col, vec3(0.98, 0.74, 0.2) * (0.8 + 0.25 * sin(atan(p.z, p.x - 0.014) * 40.0)), collar);
    vec4 s = backSun(p);
    col = mix(col, s.rgb, s.a);
    // a beaded trim round the flared hem at the waist: gold, and a row of white beads on it
    float trim = step(p.y, 0.822);
    float bd = fill(length(vec2((fract(atan(p.z, p.x) * 0.18 / 0.012) - 0.5) * 0.012, p.y - 0.807)) - 0.0038);
    col = mix(col, mix(vec3(0.98, 0.74, 0.2), vec3(0.97, 0.95, 0.9), bd), trim * (1.0 - s.a));
    return vec4(col, mix(0.9, 0.6, max(s.a, trim)));
  }`,
  envIntensity: 0.4,
}

const SKIRT: PaintSpec = {
  paint: /* glsl */ `
  ${VELVET}
  ${SUN}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = velvet(p);
    vec4 s = backSun(p);
    col = mix(col, s.rgb, s.a);
    // the beaded hem: a gold band, a row of triangles in magenta and turquoise, white beads, a gold edge
    float u = atan(p.z, p.x) * 0.25;
    float v = (p.y - 0.1) / 0.1;
    float band = step(0.0, v) * step(v, 1.0);
    col = mix(col, vec3(0.98, 0.74, 0.2), band * step(v, 0.14));
    float tri = teeth(u, v - 0.18, 0.045, 0.55);
    vec3 tc = mix(vec3(0.88, 0.16, 0.5), vec3(0.14, 0.72, 0.74), step(0.5, fract(u / 0.09)));
    col = mix(col, tc, band * tri);
    float beads = fill(length(vec2((fract(u / 0.014) - 0.5) * 0.014, (v - 0.84) * 0.1)) - 0.004);
    col = mix(col, vec3(0.97, 0.95, 0.9), band * beads);
    col = mix(col, vec3(0.98, 0.74, 0.2), band * step(0.93, v));
    // the inside of the bell: darker
    return vec4(col, mix(0.9, 0.6, s.a));
  }`,
  envIntensity: 0.4,
}

const v3 = (p: readonly number[]) => `vec3(${p.map((x) => x.toFixed(4)).join(', ')})`
const hems = [1, -1].map((s) => sleeveEnd(s, SLEEVE_UNTIL))

const SLEEVE: PaintSpec = {
  // the bell sleeves are open at the cuff: dark inside (faces looking toward the arm), a beaded band round the outside
  paint: /* glsl */ `
  ${VELVET}
  vec4 paint(vec3 p, vec3 n) {
    float r = step(0.0, p.z);
    vec3 at = mix(${v3(hems[1]!.at)}, ${v3(hems[0]!.at)}, r);
    vec3 dir = mix(${v3(hems[1]!.dir)}, ${v3(hems[0]!.dir)}, r);
    vec3 rel = p - at;
    float along = dot(rel, dir);
    vec3 radial = rel - dir * along;
    float inside = smoothstep(0.1, -0.3, dot(n, normalize(radial)));
    vec3 col = velvet(p);
    // the band: from the hem up the outside, 0…1
    float v = -along / 0.055;
    float band = step(-0.15, v) * step(v, 1.0) * (1.0 - inside);
    float u = ringUV(p, at, dir).x * 0.1;
    col = mix(col, vec3(0.98, 0.74, 0.2), band * step(v, 0.24));
    vec3 tc = mix(vec3(0.88, 0.16, 0.5), vec3(0.14, 0.72, 0.74), step(0.5, fract(u / 0.06)));
    col = mix(col, tc, band * teeth(u, v - 0.3, 0.03, 0.55));
    col = mix(col, vec3(0.97, 0.95, 0.9), band * fill(length(vec2((fract(u / 0.012) - 0.5) * 0.012, (v - 0.93) * 0.055)) - 0.0035));
    col = mix(col, ${NAVY} * 0.35, inside);
    return vec4(col, 0.9);
  }`,
}

/** velvet: MeshPhysicalMaterial's sheen, a soft bright rim that comes up at grazing angles */
function velvetMat(spec: PaintSpec, env: THREE.Texture | null) {
  const m = paintMaterial(spec, env)
  m.sheen = 1
  m.sheenColor = new THREE.Color('#8f9ad8')
  m.sheenRoughness = 0.45
  return m
}

/** the plumes are thin ribbons: both sides drawn, coloured by their vertices */
function plumeMat(env: THREE.Texture | null) {
  const m = paintMaterial(PLUME, env)
  m.vertexColors = true
  m.side = THREE.DoubleSide
  return m
}

export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  return {
    eyes,
    mats: {
      skin: plainMaterial('#c89478', 0.62),
      mask: P({ ...MASK, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }),
      black: P(BLACK),
      beard: P(BEARD),
      hat: P(HAT),
      hatGold: plainMaterial('#e0a92c', 0.35, 0.8, env, 1),
      plume: plumeMat(env),
      robe: velvetMat(ROBE, env),
      skirt: velvetMat(SKIRT, env),
      sleeve: velvetMat(SLEEVE, env),
      pants: plainMaterial('#15151c', 0.85),
      hood: velvetMat(HOOD, env),
      shoe: plainMaterial('#101012', 0.4),
      glove: plainMaterial('#f5f3ee', 0.85),
    },
  }
}
