// PROTOTYPE — throwaway look test (see ./a.ts): the materials of head A's three variations. Natural, matte skin:
// soft gradients (a lighter forehead, blush on the cheeks, the nose tip and the ears, a cooler shadow under the jaw,
// warmth where the face turns away) and a velvet sheen for the light through the skin's edge; a fuzz of fine hairs at
// the hairline; the upper lash line (two short lashes at the outer corner) and a faint lower one painted on the lids'
// rims, soft feathered brows, lips. The eyeballs: sclera, an iris painted where the eye looks (uLook) with
// catchlights, the lids' blink painted down over the ball (uBlink). The hair: strands along the cap's meridians (as its
// grooves), strands along each lock. Every pattern branch-free; the eyes' surroundings measured in the eye's own
// direction space, the brows and mouth along the head's curve. Her hands, neck and legs take the face's skin.
import * as THREE from 'three'
import { type PaintSpec, paintMaterial } from '../../../humano/paint'
import type { V3 } from '../../../paper/sdf'
import { A_PLACED, A_SKULL, type AKey, type Placed, hangFrame, poleFrame } from './a'
import type { HeadPaint } from './paints'

const f = (x: number) => x.toFixed(4)
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

interface Tones {
  skin: V3
  light: V3
  blush: V3
  shadow: V3
  lip: V3
  iris: [V3, V3]
  hair: [V3, V3]
  brow: V3
}
const TONES: Record<AKey, Tones> = {
  A1: {
    skin: [0.93, 0.75, 0.63],
    light: [0.96, 0.83, 0.72],
    blush: [0.93, 0.56, 0.52],
    shadow: [0.74, 0.55, 0.53],
    lip: [0.8, 0.44, 0.43],
    iris: [
      [0.46, 0.3, 0.14],
      [0.22, 0.12, 0.06],
    ],
    hair: [
      [0.14, 0.08, 0.05],
      [0.36, 0.21, 0.12],
    ],
    brow: [0.22, 0.13, 0.09],
  },
  A2: {
    skin: [0.84, 0.64, 0.52],
    light: [0.89, 0.72, 0.6],
    blush: [0.88, 0.48, 0.44],
    shadow: [0.66, 0.46, 0.44],
    lip: [0.72, 0.36, 0.36],
    iris: [
      [0.36, 0.22, 0.1],
      [0.16, 0.09, 0.05],
    ],
    hair: [
      [0.09, 0.06, 0.05],
      [0.25, 0.16, 0.11],
    ],
    brow: [0.14, 0.09, 0.07],
  },
  A3: {
    skin: [0.9, 0.7, 0.58],
    light: [0.94, 0.79, 0.67],
    blush: [0.92, 0.52, 0.49],
    shadow: [0.71, 0.51, 0.49],
    lip: [0.78, 0.41, 0.41],
    iris: [
      [0.52, 0.36, 0.16],
      [0.26, 0.15, 0.07],
    ],
    hair: [
      [0.17, 0.09, 0.05],
      [0.44, 0.26, 0.13],
    ],
    brow: [0.24, 0.14, 0.08],
  },
}

/** skin's light through its edge: a warm velvet sheen at grazing angles */
function skinSheen<M extends THREE.MeshPhysicalMaterial>(m: M, amount = 0.45) {
  m.sheen = amount
  m.sheenRoughness = 0.55
  m.sheenColor = new THREE.Color('#ff8f73')
  return m
}

/** the eye's opening (as in ./a.ts), and its frame, as GLSL for the right side (paint with the point mirrored) */
function eyeGlsl(P: Placed) {
  const e = P.eye
  return /* glsl */ `
  const vec3 EC = ${v3(e.c)};
  const vec3 EF = ${v3(e.F)};
  const vec3 EU = ${v3(e.U)};
  const vec3 EW = ${v3(e.Wd)};
  const float ER = ${f(e.r)};
  vec2 lidEdges(float w) {
    float b = 1.0 - (w / ${f(e.W)}) * (w / ${f(e.W)});
    float m = ${f(e.off)} + ${f(e.tilt)} * w;
    return vec2(m + ${f(e.hu)} * b * (1.0 - 0.2 * w / ${f(e.W)}), m - ${f(e.hl)} * b);
  }`
}

/** the face: skin with its gradients, lash lines, brows, lips; everything mirrored to the right side (ap) */
function faceSpec(P: Placed, T: Tones): PaintSpec {
  const L = P.look
  const e = P.eye
  // the brows' place along the head's curve (u = atan(z, x) · R)
  const R = 0.19
  const surf = [e.c[0] + e.F[0] * e.r, e.c[2] + e.F[2] * e.r]
  const eu = Math.atan2(surf[1]!, surf[0]!) * R
  const open = L.key === 'A2'
  const mouth = open
    ? /* glsl */ `
      // an open smile: the inside dark red, the upper teeth, the tongue; thin lips round it
      float top = ${f(L.mouth.y + 0.003)} + 2.6 * u * u;
      float bot = ${f(L.mouth.y - 0.011)} + 13.0 * u * u;
      float inside = face * fill(p.y - top) * fill(bot - p.y) * step(abs(u), ${f(L.mouth.w + 0.004)});
      vec3 mc = mix(vec3(0.42, 0.12, 0.12), vec3(0.86, 0.46, 0.48), smoothstep(bot + 0.006, bot, p.y));
      mc = mix(mc, vec3(0.97, 0.95, 0.9), fill(top - 0.0034 - p.y) * step(abs(u), 0.02));
      float lipU = face * fill(p.y - top - 0.0038 * (1.0 - smoothstep(0.012, ${f(L.mouth.w + 0.004)}, abs(u)))) * fill(top - p.y) * step(abs(u), ${f(L.mouth.w + 0.004)});
      float lipL = face * fill(bot - p.y) * fill(p.y - bot + 0.0055 * (1.0 - smoothstep(0.008, 0.024, abs(u)))) * step(abs(u), ${f(L.mouth.w)});
      col = mix(col, LIP, 0.75 * clamp(lipU + lipL, 0.0, 1.0));
      col = mix(col, mc, inside);
      // the smile's corners, dimpled up
      col = mix(col, LIP * 0.7, face * 0.7 * fill(length(vec2(abs(u) - ${f(L.mouth.w + 0.004)}, p.y - top)) - 0.0016));`
    : /* glsl */ `
      // closed lips: the line smiling up at the corners, the upper lip with a cupid's bow, the lower fuller
      float w = ${f(L.mouth.w)};
      float line = ${f(L.mouth.y)} + 5.0 * u * u;
      float t = clamp(abs(u) / w, 0.0, 1.0);
      float top = line + ${f(0.0075 * L.mouth.full + 0.002)} * sqrt(max(0.0, 1.0 - t * t)) - 0.0018 * exp(-u * u / 0.00002);
      float bot = line - ${f(0.0085 * L.mouth.full + 0.002)} * pow(max(0.0, 1.0 - pow(abs(u) / (w * 0.88), 2.0)), 0.6);
      float lipU = face * fill(p.y - top) * fill(line - p.y) * step(abs(u), w);
      float lipL = face * fill(bot - p.y) * fill(p.y - line) * step(abs(u), w);
      col = mix(col, LIP, 0.8 * lipU);
      col = mix(col, LIP * 1.07 + 0.03, 0.72 * lipL);
      // a soft light on the lower lip
      col = mix(col, vec3(0.95, 0.72, 0.68), 0.25 * lipL * smoothstep(0.004, 0.0, abs(p.y - (line + bot) * 0.5 + 0.001)) * smoothstep(w * 0.6, 0.0, abs(u)));
      col = mix(col, vec3(0.5, 0.25, 0.24), face * 0.8 * fill(abs(p.y - line) - 0.0008 * (1.0 - 0.5 * t)) * fill(abs(u) - w));`
  return {
    paint: /* glsl */ `
    ${eyeGlsl(P)}
    const vec3 SKIN = ${v3(T.skin)};
    const vec3 LIP = ${v3(T.lip)};
    vec4 paint(vec3 p, vec3 n) {
      vec3 ap = vec3(p.x, p.y, abs(p.z));
      vec3 an = vec3(n.x, n.y, n.z * sign(p.z + 1e-6));
      vec3 col = SKIN * (0.975 + 0.05 * fbm(p * 16.0));
      // a lighter forehead and nose bridge
      col = mix(col, ${v3(T.light)}, 0.4 * smoothstep(1.54, 1.66, p.y) * smoothstep(-0.05, 0.1, p.x));
      col = mix(col, ${v3(T.light)}, 0.3 * smoothstep(0.02, 0.0, ap.z) * smoothstep(1.46, 1.55, p.y) * smoothstep(1.6, 1.55, p.y) * step(0.15, p.x));
      // blush: the cheeks, the nose tip, the chin a little, the ears
      col = mix(col, ${v3(T.blush)}, 0.4 * smoothstep(0.068, 0.0, length((ap - ${v3(L.cheek)}) * vec3(1.0, 1.3, 1.0))));
      col = mix(col, ${v3(T.blush)}, 0.3 * smoothstep(0.03, 0.0, length(ap - ${v3(P.tip)})));
      col = mix(col, ${v3(T.blush)}, 0.14 * smoothstep(0.04, 0.0, length(ap - vec3(${f(P.mouthAt[0] - 0.01)}, 1.37, 0.0))));
      float ear = length(ap - ${v3(P.earC)});
      col = mix(col, ${v3(T.blush)}, 0.45 * smoothstep(0.065, 0.02, ear) * smoothstep(0.1, 0.13, ap.z));
      // the ear's bowl, deeper
      col = mix(col, ${v3(T.shadow)} * 0.95, 0.4 * smoothstep(0.03, 0.01, ear) * smoothstep(0.3, 0.8, dot(an, ${v3(P.earN)})));
      // under the jaw and chin: cooler, in shadow
      col = mix(col, ${v3(T.shadow)}, 0.5 * smoothstep(-0.2, -0.8, n.y) * smoothstep(1.48, 1.4, p.y));
      // warmth where the face turns away (the light through its edge)
      col = mix(col, ${v3(T.blush)} * 0.95, 0.1 * smoothstep(0.55, 0.95, abs(n.z)) * smoothstep(1.35, 1.45, p.y));
      // the nostrils
      col = mix(col, ${v3(T.shadow)} * 0.7, 0.5 * smoothstep(-0.3, -0.75, n.y) * smoothstep(${f(L.nose.r * 1.4)}, ${f(L.nose.r * 0.7)}, length(ap - ${v3(P.tip)})));

      // the hairline, soft: a fuzz of fine hairs over the skin just under the hair's edge
      float dxh = p.x - ${f(A_SKULL.c[0])};
      float fh = dxh / (length(vec2(dxh, p.z)) + 1e-6);
      float H = ${f(L.hair.nape)} + ${f(L.hair.side - L.hair.nape)} * smoothstep(-0.5, -0.2, fh) + ${f(L.hair.temple - L.hair.side)} * smoothstep(0.36, 0.56, fh) + ${f(L.hair.front - L.hair.temple)} * smoothstep(0.5, 0.97, fh);
      float fuzz = smoothstep(H - 0.016, H + 0.002, p.y) * (0.45 + 0.55 * vnoise(vec3(p.x * 420.0, p.y * 30.0, p.z * 420.0)));
      col = mix(col, ${v3(T.hair[0])} * 1.6, 0.6 * fuzz);

      // ── the eyes: the lids round the balls, in the ball's direction space ──
      vec3 q = ap - EC;
      float Lq = length(q);
      vec3 d = q / Lq;
      float dw = dot(d, EW);
      float du = dot(d, EU);
      vec2 lid = lidEdges(dw);
      float near = smoothstep(ER + 0.03, ER + 0.018, Lq) * step(0.0, dot(d, EF));
      float e = du - lid.x;
      float e2 = lid.y - du;
      float inW = smoothstep(${f(e.W + 0.12)}, ${f(e.W)}, abs(dw));
      // the upper lid a touch deeper toned, its crease
      col = mix(col, ${v3(T.shadow)}, near * 0.07 * smoothstep(0.5, 0.1, e) * step(0.0, e) * inW);
      col = mix(col, ${v3(T.shadow)}, near * 0.2 * fill(abs(e - 0.42) - 0.03) * inW * smoothstep(-0.5, -0.1, dw));
      // the upper lash line, thin, a little thicker toward the outer corner, and two short lashes flicking out there
      float th = 0.02 + 0.06 * smoothstep(-0.5, ${f(e.W)}, dw);
      float lash = fill(e - th) * fill(-e - 0.08) * inW;
      for (int i = 0; i < 2; i++) {
        float w0 = ${f(e.W)} * (0.62 + 0.22 * float(i));
        vec2 qq = vec2(dw, du) - vec2(w0, lidEdges(w0).x);
        float ang = 0.55 + 0.4 * float(i);
        vec2 dir = vec2(cos(ang), sin(ang));
        float al = dot(qq, dir);
        float ac = abs(dot(qq, vec2(-dir.y, dir.x)) + 1.5 * al * al);
        lash += step(0.0, al) * step(al, 0.15) * fill(ac - 0.02 * (1.0 - al / 0.16));
      }
      col = mix(col, vec3(0.13, 0.08, 0.07), near * clamp(lash, 0.0, 1.0));
      // the lower lash line, faint, fading toward the inner corner
      col = mix(col, ${v3(T.brow)}, near * 0.45 * fill(e2 - 0.045) * fill(-e2 - 0.08) * smoothstep(-0.5, 0.4, dw) * inW);

      // ── brows: feathered arcs over the eyes, measured along the head's curve ──
      float u = atan(p.z, p.x) * ${f(R)};
      float face = smoothstep(0.08, 0.12, p.x);
      float bx = (abs(u) - ${f(eu + 0.004)}) / 0.031;
      float by = ${f(e.y + 0.056)} + 0.007 * (1.0 - bx * bx) + 0.003 * bx;
      float bth = 0.0048 * (1.0 - 0.55 * smoothstep(-0.6, 1.0, bx));
      float brow = fill(abs(p.y - by) - bth) * fill(abs(bx) - 1.0) * face;
      brow *= 0.55 + 0.45 * vnoise(vec3(p.x * 300.0, p.y * 60.0 + bx * 3.0, abs(p.z) * 300.0));
      col = mix(col, ${v3(T.brow)}, 0.85 * brow);

      // ── the mouth ──
      ${mouth}
      return vec4(col, 0.6);
    }`,
    bump: /* glsl */ `float bump(vec3 p) { return 0.00012 * fbm(p * 90.0); }`,
    envIntensity: 0.25,
  }
}

/** the eyeballs: sclera, the iris where the eye looks, catchlights; the lids' blink painted down over the ball */
function eyeSpec(P: Placed, T: Tones): PaintSpec {
  return {
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    ${eyeGlsl(P)}
    vec4 paint(vec3 p, vec3 n) {
      float s = sign(p.z + 1e-6);
      vec3 ap = vec3(p.x, p.y, abs(p.z));
      vec3 d = normalize(ap - EC);
      float dw = dot(d, EW);
      float du = dot(d, EU);
      vec2 lid = lidEdges(dw);
      // where it looks (uLook.x toward the figure's right on both eyes: mirrored for the left)
      vec3 g = normalize(EF + vec3(0.0, 0.0, 1.0) * uLook.x * 0.3 * s + EU * (uLook.y * 0.2 - 0.03));
      float a = acos(clamp(dot(d, g), -1.0, 1.0));
      float t = a / 0.43;
      vec3 side = normalize(cross(g, EU));
      float ang = atan(dot(d, side), dot(d, EU));
      vec3 iris = mix(${v3(T.iris[0])}, ${v3(T.iris[1])}, smoothstep(0.35, 1.0, t));
      iris *= 0.85 + 0.3 * vnoise(vec3(cos(ang) * 9.0, sin(ang) * 9.0, t * 4.0));
      iris = mix(iris, ${v3(T.iris[0])} * 1.25, 0.35 * smoothstep(0.2, -0.6, dot(d - g, EU) * 8.0));
      iris *= 1.0 - 0.55 * smoothstep(0.78, 1.0, t);
      vec3 col = vec3(0.95, 0.93, 0.9);
      // the sclera shaded under the upper lid
      col *= 1.0 - 0.3 * smoothstep(lid.x - 0.4, lid.x, du);
      col = mix(col, iris, fill(t - 1.0));
      col = mix(col, vec3(0.04, 0.03, 0.03), fill(t - 0.44));
      // the catchlights (fixed to the head: up and toward her left)
      vec3 h1 = normalize(EF + EU * 0.42 - vec3(0.0, 0.0, 0.24) * s);
      col = mix(col, vec3(1.0), fill(acos(clamp(dot(d, h1), -1.0, 1.0)) - 0.11));
      vec3 h2 = normalize(EF - EU * 0.2 + vec3(0.0, 0.0, 0.2) * s);
      col = mix(col, vec3(1.0), 0.7 * fill(acos(clamp(dot(d, h2), -1.0, 1.0)) - 0.05));
      // the blink: the upper lid painted down over the ball, its lash line on the edge
      float edge = lid.x - uBlink * (lid.x - lid.y + 0.3);
      float on = step(0.02, uBlink);
      col = mix(col, ${v3(T.skin)} * 0.92, on * fill(edge - du));
      col = mix(col, vec3(0.12, 0.07, 0.06), on * fill(abs(du - edge) - 0.06));
      return vec4(col, 0.38);
    }`,
    envIntensity: 0.35,
  }
}

/** strands: bundles, strands, fine hairs (c: across, across, along) */
const STRAND_GLSL = /* glsl */ `
float strand(vec3 c) {
  // ever finer across, all long along
  return 0.3 * vnoise(c * vec3(0.5, 0.5, 0.6)) + 0.4 * vnoise(c * vec3(2.6, 2.6, 1.0) + 5.0) + 0.3 * vnoise(c * vec3(7.0, 7.0, 1.6) + 11.0);
}`

/** the cap: strands along the meridians from the parting to where the hair gathers (as the grooves in ./a.ts) */
function capSpec(P: Placed, T: Tones): PaintSpec {
  const h = P.look.hair
  const { A, e1, e2 } = poleFrame(h.pole)
  const Am = poleFrame([h.pole[0], h.pole[1], -h.pole[2]])
  const part = h.part
  // the side of the parting: 1 on the right, 0 on the left (no parting: always the right frame, on the middle plane)
  const sideExpr = part === null ? '1.0' : `step(${f(part)}, p.z)`
  // the long hair down the back (A1): straight down, grooved round the head (as hangPart in ./a.ts)
  const g = h.hang
  const hf = g ? hangFrame(h, g) : null
  const hang =
    g && hf
      ? /* glsl */ `
    float angH = atan(p.z, -(p.x - ${f(hf.cx)}));
    float wH = clamp(smoothstep(${f(g.from - 0.05)}, ${f(g.from + 0.01)}, p.y) + smoothstep(${f(g.wedge + 0.05)}, ${f(g.wedge + 0.3)}, abs(angH)), 0.0, 1.0);
    vec3 c2 = vec3(cos(angH) * 44.0, sin(angH) * 44.0, p.y * 16.0);
    s = mix(strand(c2), s, wH);
    crest = mix(sqrt(abs(cos(angH * ${f(g.locks / 2)}))), crest, wH);`
      : ''
  const body = /* glsl */ `
    float sd = ${sideExpr};
    vec3 A = mix(${v3(Am.A)}, ${v3(A)}, sd);
    vec3 e1 = mix(${v3(Am.e1)}, ${v3(e1)}, sd);
    vec3 e2 = mix(${v3(Am.e2)}, ${v3(e2)}, sd);
    vec3 q = p - ${v3(A_SKULL.c)};
    float phi = atan(dot(q, e2), dot(q, e1));
    float along = acos(clamp(dot(normalize(q), A), -1.0, 1.0));
    float crest = sqrt(abs(cos(phi * ${f(h.locks / 2)})));
    float rr = 0.17 * sin(along);
    vec3 c = vec3(cos(phi) * rr * 260.0, sin(phi) * rr * 260.0, along * 3.0);
    float s = strand(c);${hang}`
  const partLine = part === null ? '0.0' : `0.7 * fill(abs(p.z - ${f(part)}) - 0.0012) * smoothstep(-0.06, 0.0, p.x) * smoothstep(1.62, 1.68, p.y)`
  return {
    paint: /* glsl */ `
    ${STRAND_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      ${body}
      vec3 col = mix(${v3(T.hair[0])}, ${v3(T.hair[1])}, 0.15 + 0.7 * s);
      col *= 0.7 + 0.3 * crest;
      // a soft sheen where the hair faces up
      col *= 1.0 + 0.22 * smoothstep(0.3, 0.85, n.y) * smoothstep(0.4, 0.8, s) * crest;
      col = mix(col, ${v3(T.light)} * 0.85, ${partLine});
      return vec4(col, 0.58);
    }`,
    bump: /* glsl */ `
    float bump(vec3 p) { ${body} return 0.0006 * s; }`,
    envIntensity: 0.3,
  }
}

/** hanging locks, braids, pigtails, a ponytail: strands along the lock (down, or out from where it's tied) */
function lockSpec(T: Tones, from: V3 | null): PaintSpec {
  const dir = from ? `normalize(p - ${v3(from)})` : 'vec3(0.0, 1.0, 0.0)'
  const body = /* glsl */ `
    vec3 D = ${dir};
    vec3 t1 = normalize(cross(D, vec3(0.31, 0.12, 0.94)));
    vec3 t2 = cross(D, t1);
    vec3 c = vec3(dot(p, t1) * 260.0, dot(p, t2) * 260.0, dot(p, D) * 16.0);
    float s = strand(c);`
  return {
    paint: /* glsl */ `
    ${STRAND_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      ${body}
      vec3 col = mix(${v3(T.hair[0])}, ${v3(T.hair[1])}, 0.15 + 0.7 * s);
      col *= 1.0 + 0.2 * smoothstep(0.2, 0.8, n.y) * smoothstep(0.4, 0.8, s);
      return vec4(col, 0.58);
    }`,
    bump: /* glsl */ `
    float bump(vec3 p) { ${body} return 0.0006 * s; }`,
    envIntensity: 0.3,
  }
}

/** the body's skin (hands, neck, legs) in the face's tone */
function skinSpec(T: Tones): PaintSpec {
  return {
    paint: /* glsl */ `
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = ${v3(T.skin)} * (0.975 + 0.05 * fbm(p * 16.0));
      // cooler where it faces down, the neck in the jaw's shadow
      col = mix(col, ${v3(T.shadow)}, 0.35 * smoothstep(-0.2, -0.8, n.y));
      col = mix(col, ${v3(T.shadow)}, 0.3 * smoothstep(1.2, 1.3, p.y) * smoothstep(1.46, 1.38, p.y));
      // rosier knees and knuckles
      col = mix(col, ${v3(T.blush)}, 0.18 * smoothstep(0.05, 0.0, abs(p.y - 0.42)) * step(0.02, p.x));
      col = mix(col, ${v3(T.blush)}, 0.12 * smoothstep(0.7, 0.62, p.y) * smoothstep(0.5, 0.56, p.y) * step(0.24, abs(p.z)));
      return vec4(col, 0.62);
    }`,
    envIntensity: 0.25,
  }
}

const RIBBON: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.95, 0.5, 0.1) * (0.93 + 0.08 * fbm(p * 120.0)) * (0.97 + 0.03 * sin((p.x + p.y) * 1400.0)), 0.72); }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.00015 * sin((p.x + p.y) * 1400.0); }`,
  envIntensity: 0.25,
}

function paintFor(key: AKey): HeadPaint {
  return (env, eyes) => {
    const P = A_PLACED[key]
    const T = TONES[key]
    const M = (s: PaintSpec) => paintMaterial(s, env)
    // the strands' way on the gathered hair: A1's locks and A2's pigtails hang, A3's ponytail runs out from its tie
    const from: V3 | null = key === 'A3' ? P.look.hair.pole : null
    return {
      skin: skinSheen(M(skinSpec(T)), 0.35),
      aFace: skinSheen(M(faceSpec(P, T))),
      aEye: M({ ...eyeSpec(P, T), uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }),
      aHair: M(capSpec(P, T)),
      aLock: M(lockSpec(T, from)),
      aBraid: M(lockSpec(T, null)),
      aRibbon: M(RIBBON),
    }
  }
}

/** each variation's materials */
export const A_PAINTS: Record<AKey, HeadPaint> = { A1: paintFor('A1'), A2: paintFor('A2'), A3: paintFor('A3') }
