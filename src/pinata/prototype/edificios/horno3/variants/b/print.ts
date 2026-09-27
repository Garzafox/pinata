// PROTOTYPE — Horno 3, variant B (card model kit): the printed card. A matte standard material whose colour is the
// piece's ink with its print drawn over it in the shader, from the kit's attributes (./card.ts): the pattern (riveted
// plate with rust streaks, rusty steel, louvres, standing-seam roof, pipe rings, paving, glazing, glue tab, the white
// card core, grating, a die-cut sheave, the horno³ sign, banners), the scored folds as fine white creases, a printed
// dark keyline inside each piece's cut edge and the thin white card edge itself. Every line is antialiased and fades
// to its average colour when it gets smaller than a pixel, so the far view reads as clean colour.
import * as THREE from 'three'

const DECL = /* glsl */ `
varying vec2 vCuv;
varying vec4 vEdge;
varying vec4 vCard;
`

const VERT = /* glsl */ `
attribute vec2 cuv;
attribute vec4 edge;
attribute vec4 card;
${DECL}
`

const FRAG = /* glsl */ `
${DECL}
float kh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float kn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(kh(i), kh(i + vec2(1.0, 0.0)), f.x), mix(kh(i + vec2(0.0, 1.0)), kh(i + vec2(1.0, 1.0)), f.x), f.y);
}
// a line of half-width w at distance d, box-filtered over a pixel px metres wide (keeps its true cover far away)
float kline(float d, float w, float px) {
  d = abs(d);
  return max(0.0, min(w, d + px * 0.5) - max(-w, d - px * 0.5)) / px;
}
// a band [0, w] inside a cut edge, d the distance from the edge, box-filtered
float kedge(float d, float w, float px) { return max(0.0, min(w, d + px * 0.5) - max(0.0, d - px * 0.5)) / px; }
// lines every 'period' along x, half-width w, fading to their average cover when finer than a pixel
float klines(float x, float period, float w, float px) {
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  return mix(kline(d, w, px), min(1.0, 2.0 * w / period), smoothstep(0.2, 0.6, px / period));
}
// a stripe band: 0 → 1 across a fraction of each period (for slats), fading to its mean
float kband(float x, float period, float px) {
  float s = fract(x / period);
  return mix(s, 0.5, smoothstep(0.15, 0.5, px / period));
}
float kdot(vec2 p, vec2 cell, float r, float px) {
  vec2 q = (fract(p / cell) - 0.5) * cell;
  float c = 1.0 - smoothstep(r - px * 0.75, r + px * 0.75, length(q));
  return c * (1.0 - smoothstep(0.3, 0.8, px / r * 0.25));
}
float kbox(vec2 p, vec2 a, vec2 b) { return step(a.x, p.x) * step(p.x, b.x) * step(a.y, p.y) * step(p.y, b.y); }
float kring(vec2 p, vec2 c, float r, float t) { return step(abs(length(p - c) - r), t * 0.5); }
float karch(vec2 p, vec2 c, float r, float t) { return kring(p, c, r, t) * step(c.y, p.y); }

const vec3 CARD = vec3(0.88, 0.84, 0.76);
const vec3 RUSTY = vec3(0.46, 0.12, 0.03);

vec3 cardPrint(vec3 ink) {
  vec3 c = ink;
  float pat = floor(vCard.x + 0.5);
  vec2 uv = vCuv;
  float px = max(max(length(dFdx(uv)), length(dFdy(uv))), 1e-4);
  float near = 1.0 - smoothstep(0.03, 0.12, px);

  if (pat == 1.0) {
    // riveted plate: courses of plates, staggered joints, rivets along the seams, rust running down from each seam
    float ph = 2.3;
    float pw = 3.2;
    float row = floor(uv.y / ph);
    float fy = uv.y - row * ph;
    c *= 0.82 + 0.34 * kn(uv * vec2(0.3, 0.45) + row);
    c *= mix(1.0, mix(1.1, 0.88, fy / ph), near);
    float streak = smoothstep(0.52, 0.85, kn(vec2(uv.x * 1.6, row * 3.7))) * exp(-(ph - fy) * 0.8);
    streak += 0.5 * smoothstep(0.62, 0.9, kn(vec2(uv.x * 4.1, row * 1.3 + 5.0))) * exp(-(ph - fy) * 1.6);
    c = mix(c, RUSTY, min(0.65, streak) * mix(0.6, 1.0, near));
    float seam = max(klines(uv.y, ph, 0.035, px), klines(uv.x + mod(row, 2.0) * pw * 0.5, pw, 0.035, px));
    c = mix(c, c * 0.42, seam);
    vec2 rq = vec2(uv.x, min(abs(fy - 0.17), abs(fy - (ph - 0.17))));
    float rv = kdot(vec2(rq.x, 0.0), vec2(0.42, 1.0), 0.05, px) * kline(rq.y, 0.05, px);
    c = mix(c, c * 1.7 + 0.02, rv);
  } else if (pat == 2.0) {
    // rusty structural steel: mottled, with darker flecks
    c *= 0.84 + 0.3 * kn(uv * 0.9);
    float fl = smoothstep(0.7, 0.8, kn(uv * 6.0 + 3.0)) * near;
    c = mix(c, c * 0.6, fl);
  } else if (pat == 3.0) {
    // louvres: slats lit on top, in shadow underneath, with white mullions
    float s = kband(uv.y, 0.46, px);
    c *= mix(1.3, 0.55, smoothstep(0.45, 0.95, s));
    c *= 0.94 + 0.12 * kn(uv * vec2(0.2, 0.05));
    c = mix(c, vec3(0.62, 0.62, 0.6), klines(uv.x, 4.4, 0.1, px));
  } else if (pat == 4.0) {
    // standing-seam roof sheet
    c *= 0.92 + 0.14 * kn(uv * vec2(0.15, 0.08));
    c = mix(c, c * 1.5, klines(uv.x, 0.8, 0.03, px));
    c = mix(c, c * 0.6, klines(uv.x - 0.07, 0.8, 0.03, px));
    c = mix(c, c * 0.7, klines(uv.y, 3.2, 0.03, px));
  } else if (pat == 5.0) {
    // pipe: riveted ring seams every few metres, smudged
    c *= 0.86 + 0.28 * kn(vec2(uv.x * 1.3, uv.y * 0.18));
    float ring = klines(uv.y, 3.0, 0.05, px);
    c = mix(c, c * 0.45, ring);
    float rv = kdot(vec2(uv.x, 0.0), vec2(0.4, 1.0), 0.05, px) * kline(abs(fract(uv.y / 3.0 + 0.5) - 0.5) * 3.0, 0.22, px)
      * (1.0 - kline(abs(fract(uv.y / 3.0 + 0.5) - 0.5) * 3.0, 0.1, px));
    c = mix(c, c * 2.0 + 0.03, rv);
    c = mix(c, RUSTY * 0.8, 0.25 * smoothstep(0.6, 0.9, kn(vec2(uv.x * 2.0, uv.y * 0.35))));
  } else if (pat == 6.0) {
    // paving: square flags, each its own shade, a darker band every five
    vec2 id = floor(uv / 2.5);
    c *= mix(1.0, 0.9 + 0.2 * kh(id), near);
    c = mix(c, c * 0.62, max(klines(uv.x, 2.5, 0.04, px), klines(uv.y, 2.5, 0.04, px)));
    c = mix(c, c * 0.84, max(klines(uv.x, 12.5, 0.6, px), klines(uv.y, 12.5, 0.6, px)));
  } else if (pat == 7.0) {
    // glazing: dark frames, panes with a printed reflection
    float r = fract((uv.x + uv.y * 0.7) / 6.0);
    c *= 0.85 + 0.5 * smoothstep(0.55, 0.62, r) * (1.0 - smoothstep(0.7, 0.8, r));
    c *= 0.9 + 0.25 * uv.y / 5.0;
    c = mix(c, vec3(0.03), max(klines(uv.x, 1.6, 0.06, px), klines(uv.y, 2.3, 0.06, px)));
  } else if (pat == 8.0) {
    // glue tab: bare card with a grey hatch, its fold scored as a dashed line
    c *= 0.95 + 0.08 * kn(uv * 20.0);
    c = mix(c, c * 0.8, klines(uv.x + uv.y, 0.3, 0.025, px) * 0.8);
    float dash = step(0.5, fract(uv.x / 0.22));
    c = mix(c, vec3(0.25, 0.23, 0.22), dash * kline(uv.y, 0.025, px) * near);
  } else if (pat == 9.0) {
    // the card's cut edge: bare white core
    c *= 0.95 + 0.06 * kn(uv * 9.0);
  } else if (pat == 10.0) {
    // grating: a fine grid, mottled
    c *= 0.84 + 0.3 * kn(uv * 0.8);
    c = mix(c, c * 0.5, max(klines(uv.x, 0.34, 0.035, px), klines(uv.y, 0.34, 0.035, px)));
  } else if (pat == 11.0) {
    // die-cut sheave: rim, hub, six spokes; the rest cut away
    float r = length(uv);
    float a = atan(uv.y, uv.x);
    float spoke = abs(fract(a * 6.0 / 6.2831853 + 0.5) - 0.5) * r * 6.2831853 / 6.0;
    float solid = step(0.78, r) + step(r, 0.2) + step(spoke, 0.07);
    if (solid < 0.5) discard;
    c = mix(c, c * 0.45, kline(abs(r - 0.78), 0.035, px) + kline(abs(r - 0.9), 0.03, px));
    c = mix(c, CARD, kline(abs(r - 0.985), 0.02, px));
  } else if (pat == 12.0) {
    // the horno³ sign: black board, an orange band, white letters (h o r n o) and a small orange ³
    vec2 p = uv - vec2(1.5, 0.95);
    float s = 0.0;
    float t = 0.14;
    // h
    s += kbox(p, vec2(0.0, 0.0), vec2(t, 1.25));
    s += karch(p, vec2(0.33, 0.45), 0.26, t);
    s += kbox(p, vec2(0.52, 0.0), vec2(0.52 + t, 0.45));
    // o
    s += kring(p, vec2(1.2, 0.42), 0.34, t);
    // r
    s += kbox(p, vec2(1.72, 0.0), vec2(1.72 + t, 0.78));
    s += karch(p, vec2(1.97, 0.45), 0.26, t) * step(p.x, 2.08);
    // n
    s += kbox(p, vec2(2.36, 0.0), vec2(2.36 + t, 0.78));
    s += karch(p, vec2(2.69, 0.45), 0.26, t);
    s += kbox(p, vec2(2.88, 0.0), vec2(2.88 + t, 0.45));
    // o
    s += kring(p, vec2(3.55, 0.42), 0.34, t);
    // ³
    float three = kring(p, vec2(4.15, 1.05), 0.14, 0.07) * step(4.1, p.x);
    c = vec3(0.012, 0.012, 0.014);
    c = mix(c, vec3(0.95, 0.33, 0.04), kbox(uv, vec2(0.0, 0.0), vec2(100.0, 0.45)));
    c = mix(c, vec3(0.95, 0.33, 0.04), kbox(uv, vec2(0.35, 0.95), vec2(1.1, 1.9)) * step(0.5, fract(uv.x * 4.0)));
    c = mix(c, vec3(0.86), min(1.0, s));
    c = mix(c, vec3(0.95, 0.33, 0.04), three);
  } else if (pat == 13.0) {
    // banner: its colour and two columns of white 'text'
    float col = max(kline(abs(uv.x - 0.6), 0.09, px), kline(abs(uv.x - 1.05), 0.07, px));
    float word = step(0.35, kn(vec2(uv.x * 3.0, uv.y * 2.2))) * step(0.9, uv.y) * step(uv.y, 4.3);
    c = mix(c, vec3(0.9), col * word * near);
  }

  // paper grain
  c *= 1.0 + (kn(uv * 23.0) + kn(uv * 57.0) - 1.0) * 0.07 * near;

  // scored folds: a fine white crease with a hairline of shadow beside it
  if (vCard.z > 0.0) {
    float fd = min(vCard.y, vCard.z - vCard.y);
    c = mix(c, c * 0.72, kline(fd - 0.04, 0.015, px) * near);
    c = mix(c, CARD * 0.9, 0.7 * kline(fd, 0.016, px));
  }

  // the cut edge: a printed dark keyline, then the thin white card edge
  float m = vCard.w;
  if (m > 0.0) {
    float d = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
    float kl = kline(d - m * 2.0, m * 0.55, px);
    c = mix(c, c * 0.5, kl * 0.75);
    c = mix(c, CARD, kedge(d, m, px));
  }
  return c;
}
`

/** the kit's printed card: matte, both faces, vertex colours as the ink */
export function cardMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = VERT + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCuv = cuv; vEdge = edge; vCard = card;')
    shader.fragmentShader = FRAG + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = cardPrint(diffuseColor.rgb);')
  }
  m.customProgramCacheKey = () => 'edificios-horno3-b-card'
  return m
}
