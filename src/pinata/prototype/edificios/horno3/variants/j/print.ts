// PROTOTYPE — Horno 3, variant J (Maqueta de cartulina): the printed card. A matte material whose colour is each
// piece's ink with its print drawn over it in the shader (from ./card.ts's attributes), in the spirit of B's print
// (../b/print.ts) but calmer: charcoal riveted plate with a hint of rust only at the seams, painted rust steel, the
// hall's louvre cladding in wide courses of a few greys (no zebra), standing-seam roofs, paving, glazing, grating,
// treads, the sunflower skylight, the muro de riel, banners, solar panels. Every line is box-filtered and fades to its
// mean colour when finer than a pixel (no moiré), and nothing prints light specks. The die-cut openwork comes from a
// small alpha atlas (ATLAS: a Warren lattice, a railing, X-bracing, a ladder), which the shadow pass cuts too; far
// away, where the openwork is finer than a pixel, the panels fill in so the steel keeps its silhouette.
// signTexture draws a big, crisp "horno³" board on canvas.
import * as THREE from 'three'
import { CIELO } from '../../../../cielo/uniforms'
import { ROW, ROWS } from './card'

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
uniform float uJNight;
uniform float uJLook;
// how much of this pixel is printed glazing (set by cardPrint; the night lights it)
float jGlaze = 0.0;
float jh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float jn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(jh(i), jh(i + vec2(1.0, 0.0)), f.x), mix(jh(i + vec2(0.0, 1.0)), jh(i + vec2(1.0, 1.0)), f.x), f.y);
}
// a line of half-width w at distance d, box-filtered over a pixel px wide
float jline(float d, float w, float px) {
  d = abs(d);
  return max(0.0, min(w, d + px * 0.5) - max(-w, d - px * 0.5)) / px;
}
// a band [0, m] inside a cut edge, d from the edge, box-filtered
float jedge(float d, float w, float px) { return max(0.0, min(w, d + px * 0.5) - max(0.0, d - px * 0.5)) / px; }
// lines every period, half-width w, fading to their mean cover when finer than a pixel
float jlines(float x, float period, float w, float px) {
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  return mix(jline(d, w, px), min(1.0, 2.0 * w / period), smoothstep(0.25, 0.6, px / period));
}
// a step that fades to its mean over a pixel
float jstep(float e, float x, float px) { return clamp((x - e) / px + 0.5, 0.0, 1.0); }
float jdot(vec2 p, vec2 cell, float r, float px) {
  vec2 q = (fract(p / cell) - 0.5) * cell;
  float c = 1.0 - smoothstep(r - px * 0.75, r + px * 0.75, length(q));
  return c * (1.0 - smoothstep(0.3, 0.8, px / r * 0.25));
}

const vec3 CARD = vec3(0.9, 0.87, 0.8);
const vec3 RUSTY = vec3(0.36, 0.14, 0.06);

vec3 cardPrint(vec3 ink) {
  vec3 c = ink;
  float pat = floor(vCard.x + 0.5);
  vec2 uv = vCuv;
  float px = max(max(length(dFdx(uv)), length(dFdy(uv))), 1e-4);
  float near = 1.0 - smoothstep(0.04, 0.16, px);

  if (pat == 1.0) {
    // riveted charcoal plate: courses 2.4 m, staggered joints, dark seams with a hint of rust just under each
    float ph = 2.4;
    float pw = 3.4;
    float row = floor(uv.y / ph);
    float fy = uv.y - row * ph;
    c *= 0.94 + 0.1 * jn(vec2(uv.x * 0.25, row * 1.7));
    float under = exp(-fy * 3.0) * near;
    c = mix(c, RUSTY, 0.28 * under);
    float seam = max(jlines(uv.y, ph, 0.04, px), jlines(uv.x + mod(row, 2.0) * pw * 0.5, pw, 0.03, px) * 0.8);
    c = mix(c, c * 0.5, seam);
    float rv = jdot(vec2(uv.x, fy - 0.2), vec2(0.45, 100.0), 0.055, px) * jline(fy - 0.2, 0.06, px);
    c = mix(c, c * 0.55, rv);
  } else if (pat == 2.0) {
    // painted rust steel: a gentle, low mottle and a darker rust along the member
    c *= 0.93 + 0.12 * jn(uv * vec2(0.35, 0.8));
  } else if (pat == 3.0) {
    // louvre cladding: wide courses (3.4 m) in three greys, faint slat lines, panel joints every 4.5 m, a glazed foot
    float course = floor(uv.y / 3.4);
    float k = mod(course, 3.0);
    c *= k < 0.5 ? 1.0 : (k < 1.5 ? 0.86 : 1.1);
    float slat = jlines(uv.y, 0.85, 0.04, px);
    c = mix(c, c * 0.78, slat * 0.7);
    c = mix(c, c * 0.72, jlines(uv.y, 3.4, 0.05, px));
    c = mix(c, c * 1.18, jlines(uv.x, 4.5, 0.06, px) * 0.8);
    // the glazed foot along the bottom 2.6 m (walls whose v starts at the ground)
    float foot = 1.0 - jstep(2.6, uv.y, px);
    vec3 g = vec3(0.16, 0.2, 0.24) * (1.0 + 0.4 * smoothstep(0.6, 0.7, fract((uv.x + uv.y) / 7.0)) * (1.0 - smoothstep(0.75, 0.85, fract((uv.x + uv.y) / 7.0))));
    float mull = jlines(uv.x, 2.25, 0.05, px);
    g = mix(g, vec3(0.08), mull);
    float glazed = foot * step(-0.01, uv.y) * step(vCard.y, 0.5);
    c = mix(c, g, glazed);
    jGlaze = glazed * (1.0 - mull) * (1.0 - jline(uv.y - 2.6, 0.08, px));
  } else if (pat == 4.0) {
    // standing-seam roof: seams every 0.9 m, soft, a joint every 6 m down the slope
    c *= 0.96 + 0.06 * jn(uv * vec2(0.08, 0.05));
    c = mix(c, c * 1.1, jlines(uv.x, 0.9, 0.035, px) * 0.8);
    c = mix(c, c * 0.8, jlines(uv.x - 0.08, 0.9, 0.025, px) * 0.8);
    c = mix(c, c * 0.85, jlines(uv.y, 6.0, 0.04, px));
  } else if (pat == 5.0) {
    // pipe: riveted ring seams every 3 m, rust just below each seam
    float ring = jlines(uv.y, 3.0, 0.06, px);
    float fy = fract(uv.y / 3.0) * 3.0;
    c *= 0.95 + 0.08 * jn(vec2(uv.x * 0.6, uv.y * 0.15));
    c = mix(c, RUSTY, 0.25 * exp(-fy * 3.0) * near);
    c = mix(c, c * 0.45, ring);
  } else if (pat == 6.0) {
    // paving: 2.5 m flags, a darker band every five, very gentle per-flag shade
    vec2 id = floor(uv / 2.5);
    c *= mix(1.0, 0.96 + 0.06 * jh(id), near);
    c = mix(c, c * 0.72, max(jlines(uv.x, 2.5, 0.04, px), jlines(uv.y, 2.5, 0.04, px)));
    c = mix(c, c * 0.95, max(jlines(uv.x, 12.5, 0.5, px), jlines(uv.y, 12.5, 0.5, px)));
  } else if (pat == 7.0) {
    // glazing: dark frames, panes with one printed reflection band
    float r = fract((uv.x + uv.y * 0.7) / 6.0);
    c *= 0.9 + 0.35 * smoothstep(0.55, 0.62, r) * (1.0 - smoothstep(0.7, 0.8, r));
    float frame = max(jlines(uv.x, 1.6, 0.05, px), jlines(uv.y, 2.4, 0.05, px));
    c = mix(c, vec3(0.06, 0.07, 0.08), frame);
    jGlaze = 1.0 - frame;
  } else if (pat == 8.0) {
    // grating: a fine grid, fading to a slightly darker mean
    c *= 0.95 + 0.08 * jn(uv * 0.5);
    c = mix(c, c * 0.62, max(jlines(uv.x, 0.4, 0.04, px), jlines(uv.y, 0.4, 0.04, px)));
  } else if (pat == 9.0) {
    // bare white card
  } else if (pat == 10.0) {
    // stair treads: a nosing line every 0.3 m up the strip
    c = mix(c, c * 0.55, jlines(uv.y, 0.3, 0.035, px));
  } else if (pat == 11.0) {
    // the sunflower skylight, in card coords centred on the disc (metres): glass between white radial ribs, the hub
    float r = length(uv);
    float a = atan(uv.y, uv.x);
    float n = 24.0;
    float arc = abs(fract(a * n / 6.2831853 + 0.5) - 0.5) * r * 6.2831853 / n;
    float rib = jline(arc, 0.3, px);
    // the ribs branch in a Y halfway out (like the photo's petals)
    float arc2 = abs(fract(a * n / 6.2831853) - 0.5) * r * 6.2831853 / n;
    rib = max(rib, jline(arc2 - (r - 9.5) * 0.35, 0.22, px) * step(9.5, r));
    vec3 glass = vec3(0.5, 0.64, 0.66) * (0.9 + 0.2 * smoothstep(0.4, 0.8, jn(uv * 0.12)));
    c = mix(glass, vec3(0.95, 0.94, 0.9), rib);
    float hubIn = 1.0 - jstep(6.2, r, px);
    c = mix(c, vec3(0.95, 0.94, 0.9), hubIn);
    jGlaze = (1.0 - min(rib, 1.0)) * (1.0 - hubIn);
    c = mix(c, vec3(0.7, 0.7, 0.68), jline(r - 6.2, 0.12, px));
    c = mix(c, vec3(0.82, 0.8, 0.76), jline(r - 3.5, 0.08, px));
  } else if (pat == 12.0) {
    // the muro de riel: vertical rails (0.18 m) with dark gaps, rust running darker at the foot
    float s = abs(fract(uv.x / 0.18 + 0.5) - 0.5) * 0.18;
    float gap = mix(1.0 - jstep(0.012, s, px), 0.15, smoothstep(0.25, 0.6, px / 0.18));
    c *= 0.9 + 0.15 * jn(vec2(uv.x * 5.5, uv.y * 0.6));
    c = mix(c, c * 0.3, gap);
    c = mix(c, c * 0.75, 1.0 - smoothstep(0.0, 0.8, uv.y));
  } else if (pat == 13.0) {
    // a banner: its colour, a white border, a printed sun in the middle
    float bw = 0.09;
    vec2 q = uv - vec2(0.55, 2.4);
    float sun = jline(length(q) - 0.3, 0.07, px) + (1.0 - jstep(0.16, length(q), px));
    float rays = jline(abs(fract(atan(q.y, q.x) * 8.0 / 6.2831853 + 0.5) - 0.5) * length(q), 0.035, px) * step(0.42, length(q)) * step(length(q), 0.52);
    c = mix(c, vec3(0.97, 0.95, 0.9), min(1.0, sun + rays) * 0.95);
    c = mix(c, vec3(0.97, 0.95, 0.9), jline(uv.x - bw, 0.03, px) + jline(uv.x - (1.1 - bw), 0.03, px));
  } else if (pat == 14.0) {
    // solar panels: dark blue cells in rows, thin light frames
    c = mix(c, c * 1.8, max(jlines(uv.x, 1.05, 0.03, px), jlines(uv.y, 1.7, 0.035, px)));
    c = mix(c, c * 0.8, jlines(uv.x, 0.35, 0.01, px) * 0.6);
  } else if (pat == 15.0) {
    // the office: blue-grey panels, one long window band and a lower one, joints
    float band = jstep(9.0, uv.y, px) * (1.0 - jstep(12.2, uv.y, px));
    float band2 = jstep(3.2, uv.y, px) * (1.0 - jstep(5.6, uv.y, px));
    c = mix(c, c * 0.88, jlines(uv.x, 3.0, 0.04, px));
    vec3 g = vec3(0.14, 0.19, 0.24) * (1.0 + 0.5 * smoothstep(0.55, 0.62, fract((uv.x + uv.y) / 6.0)) * (1.0 - smoothstep(0.7, 0.8, fract((uv.x + uv.y) / 6.0))));
    float glazedO = max(band, band2);
    float mullO = jlines(uv.x, 1.5, 0.05, px);
    g = mix(g, vec3(0.85, 0.87, 0.88), mullO);
    c = mix(c, g, glazedO);
    jGlaze = glazedO * (1.0 - mullO);
    c = mix(c, c * 0.8, jline(uv.y - 8.7, 0.12, px));
  } else if (pat == 16.0) {
    // a red steel door: a frame line and two panels
    c = mix(c, c * 0.6, jlines(uv.x, 1.6, 0.04, px));
    c = mix(c, c * 0.72, jline(uv.y - 1.9, 0.04, px));
  } else if (pat == 17.0) {
    // the planted roof: soft clumps, faint planting rows
    c *= 0.9 + 0.16 * jn(uv * 0.18);
  } else if (pat == 18.0) {
    // corrugated sheet: vertical ribs
    c = mix(c, c * 0.8, jlines(uv.x, 0.3, 0.06, px));
  } else if (pat == 19.0) {
    // the skip track, on a plate along the bridge's top: sleepers across, two rails
    c = mix(c, c * 0.62, jlines(uv.x, 0.9, 0.12, px));
    c = mix(c, vec3(0.2, 0.19, 0.19), jline(uv.y - 0.45, 0.07, px) + jline(uv.y - 1.45, 0.07, px));
  } else if (pat == 20.0) {
    // the entrance: dark louvre panels 3 m wide over a glazed foot, black frames
    c = mix(c, c * 0.86, jlines(uv.y, 0.6, 0.03, px) * 0.6);
    float foot = 1.0 - jstep(3.4, uv.y, px);
    vec3 g = vec3(0.14, 0.17, 0.2) * (1.0 + 0.5 * smoothstep(0.55, 0.62, fract((uv.x + uv.y) / 6.0)) * (1.0 - smoothstep(0.7, 0.8, fract((uv.x + uv.y) / 6.0))));
    c = mix(c, g, foot);
    float frameE = max(jlines(uv.x, 3.0, 0.07, px), jline(uv.y - 3.4, 0.1, px));
    c = mix(c, vec3(0.07), frameE);
    jGlaze = foot * (1.0 - frameE);
  } else if (pat == 21.0) {
    // the sail: a few seams
    c = mix(c, c * 0.88, jlines(uv.x, 3.5, 0.03, px));
  } else if (pat == 22.0) {
    // a boulder: a gentle mottle
    c *= 0.92 + 0.14 * jn(uv * 1.3);
  }

  // paper grain: very fine and faint, near only
  c *= 1.0 + (jn(uv * 29.0) - 0.5) * 0.05 * near;

  // the cut edge: a printed dark keyline, then the thin white card edge
  float m = vCard.w;
  if (m > 0.0) {
    float d = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
    c = mix(c, c * 0.55, jline(d - m * 2.0, m * 0.5, px) * 0.7);
    float cut = jedge(d, m, px);
    c = mix(c, CARD, cut);
    jGlaze *= 1.0 - cut;
  }
  return c;
}
`

/**
 * The night on the printed card, after the landmark fx's emissive (../../fx/night.ts, added by patchFx): the fx's
 * glass glow and window grid are kept only where glazing is printed (so the frames, the skylight's ribs and hub, the
 * louvres and the panels between window bands stay dark card), the office's and entrance's printed glazing gets a
 * warm floor under the fx's lit windows, the hall's glazed foot (lit by nothing in the fx) glows warm, pane by pane,
 * and the skip bridge's rust lattice is lit white rather than salmon.
 */
const NIGHT = /* glsl */ `
{
  float jPat = floor(vCard.x + 0.5);
  float jOn = smoothstep(0.3, 0.6, uJNight);
  vec3 jWarm = mix(vec3(1.0, 0.72, 0.38), vec3(1.0, 0.76, 0.44), uJLook);
  float jPane = 0.35 + 0.65 * step(0.3, jh(floor(vCuv / vec2(2.25, 50.0)) + vCard.x * 3.1));
  if (jPat == 7.0 || jPat == 11.0) totalEmissiveRadiance *= jGlaze;
  else if (jPat == 15.0 || jPat == 20.0) totalEmissiveRadiance = totalEmissiveRadiance * jGlaze + jWarm * jGlaze * 0.35 * jOn;
  else if (jPat == 3.0) totalEmissiveRadiance += jWarm * jGlaze * jPane * 0.8 * jOn;
  // the skip bridge (RUST printed with param 2): its rust would tint the fx's white-and-cyan bridge light salmon, so
  // it's lit white with a cool edge, as in the photos (the storybook keeps the fx's own soft light)
  else if (jPat == 2.0 && vCard.y > 1.5) {
    float jL = max(max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), totalEmissiveRadiance.b);
    totalEmissiveRadiance = mix(totalEmissiveRadiance, jL * vec3(0.86, 0.94, 1.0), 0.75 * (1.0 - uJLook));
  }
}
`

/** the die-cut atlas: 256 × (8 rows × 128), G = the cut (1 card, 0 hole), R = the keyline inside each bar's edge */
function atlas() {
  const W = 256
  const RH = 128
  const H = RH * ROWS
  const data = new Uint8Array(W * H * 4)
  type Seg = [number, number, number, number, number]
  // bars per row, in (u 0…1 across one repeat, v 0…1 up the row), with a half-width in v-units (≈ metres-ish)
  const bars: Record<number, { segs: Seg[]; aspect: number }> = {
    // a Warren lattice: chords, a post at the repeat, a V of diagonals
    [ROW.WARREN]: {
      aspect: 1,
      segs: [[0, 0.055, 1, 0.055, 0.055], [0, 0.945, 1, 0.945, 0.055], [0, 0, 0, 1, 0.045], [1, 0, 1, 1, 0.045], [0, 0.06, 0.5, 0.94, 0.04], [0.5, 0.94, 1, 0.06, 0.04]],
    },
    // a railing: top rail, mid rail, toe board, posts
    [ROW.RAIL]: {
      aspect: 1.6,
      segs: [[0, 0.95, 1, 0.95, 0.05], [0, 0.52, 1, 0.52, 0.03], [0, 0.06, 1, 0.06, 0.065], [0, 0, 0, 1, 0.035], [1, 0, 1, 1, 0.035]],
    },
    // X-bracing: frame and both diagonals
    [ROW.XBRACE]: {
      aspect: 1,
      segs: [[0, 0.05, 1, 0.05, 0.05], [0, 0.95, 1, 0.95, 0.05], [0, 0, 0, 1, 0.06], [1, 0, 1, 1, 0.06], [0, 0.05, 1, 0.95, 0.04], [0, 0.95, 1, 0.05, 0.04]],
    },
    // a ladder (u along it): two stiles along the row's edges, one rung per repeat
    [ROW.LADDER]: {
      aspect: 0.5,
      segs: [[0, 0.06, 1, 0.06, 0.06], [0, 0.94, 1, 0.94, 0.06], [0.5, 0, 0.5, 1, 0.08]],
    },
  }
  const segDist = (x: number, y: number, s: Seg, aspect: number) => {
    const [ax, ay, bx, by] = s
    // measure in a space where u is stretched by the repeat's aspect (length / height)
    const px = x * aspect
    const pax = ax * aspect
    const pbx = bx * aspect
    const dx = pbx - pax
    const dy = by - ay
    const l2 = dx * dx + dy * dy
    const t = l2 ? Math.max(0, Math.min(1, ((px - pax) * dx + (y - ay) * dy) / l2)) : 0
    return Math.hypot(px - pax - dx * t, y - ay - dy * t) - s[4]
  }
  for (let row = 0; row < ROWS; row++) {
    const spec = bars[row]
    for (let j = 0; j < RH; j++) {
      const v = (j + 0.5) / RH
      for (let i = 0; i < W; i++) {
        const u = (i + 0.5) / W
        const o = ((row * RH + j) * W + i) * 4
        if (!spec) {
          data[o + 1] = 255
          data[o + 3] = 255
          continue
        }
        let d = Infinity
        for (const s of spec.segs) {
          d = Math.min(d, segDist(u, v, s, spec.aspect))
          // wrap in u so the repeat's seam joins
          d = Math.min(d, segDist(u + 1, v, s, spec.aspect), segDist(u - 1, v, s, spec.aspect))
        }
        const aa = 1.5 / RH
        const a = Math.max(0, Math.min(1, 0.5 - d / aa))
        const kl = a * Math.max(0, Math.min(1, (d + 0.022) / aa + 0.5))
        data[o] = Math.round(kl * 255)
        data[o + 1] = Math.round(a * 255)
        data[o + 3] = 255
      }
    }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

let ATLAS: THREE.DataTexture | null = null

/** the kit's printed card: matte, both faces, vertex colours as the ink, the die-cut atlas as its alpha */
export function cardMaterial() {
  ATLAS ??= atlas()
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.88, metalness: 0, alphaMap: ATLAS, alphaTest: 0.5 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = VERT + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCuv = cuv; vEdge = edge; vCard = card;')
    shader.fragmentShader = (FRAG + shader.fragmentShader)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = cardPrint(diffuseColor.rgb);')
      .replace(
        '#include <alphamap_fragment>',
        `vec4 cutT = texture2D(alphaMap, vAlphaMapUv);
// repeats per pixel: when the openwork is finer than a few pixels, fill it in (the steel keeps its silhouette)
float cutPx = length(fwidth(vAlphaMapUv * vec2(1.0, ${ROWS.toFixed(1)})));
float cutFill = smoothstep(0.12, 0.4, cutPx);
diffuseColor.a *= mix(cutT.g, 1.0, cutFill);
diffuseColor.rgb *= 1.0 - 0.5 * cutT.r * (1.0 - cutFill);`,
      )
      .replace('#include <lights_fragment_begin>', `${NIGHT}\n#include <lights_fragment_begin>`)
    // the sky's night and look, by reference (declared as uJNight / uJLook, so the fx patch's own uNight can't clash)
    shader.uniforms.uJNight = CIELO.uniforms.uNight
    shader.uniforms.uJLook = CIELO.uniforms.uLook
  }
  m.customProgramCacheKey = () => 'edificios-horno3-j-card'
  return m
}

/** the "horno³" board: orange card, big white lowercase letters with a dark keyline border, crisp at the base view */
export function signMaterial() {
  const W = 1024
  const H = 296
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  g.fillStyle = '#f07a1f'
  g.fillRect(0, 0, W, H)
  // the white card edge and a dark printed keyline inside it
  g.strokeStyle = '#f4efe4'
  g.lineWidth = 14
  g.strokeRect(7, 7, W - 14, H - 14)
  g.strokeStyle = '#3a1d0e'
  g.lineWidth = 5
  g.strokeRect(24, 24, W - 48, H - 48)
  // the logo: a stack of five bars (the furnace's courses), dark
  g.fillStyle = '#2a1a12'
  for (let i = 0; i < 5; i++) g.fillRect(70 + i * 26, 206 - (40 + i * 22), 16, 40 + i * 22)
  // horno, and the small raised ³
  g.fillStyle = '#ffffff'
  g.textBaseline = 'alphabetic'
  g.font = '800 196px "Helvetica Neue", Helvetica, Arial, sans-serif'
  g.fillText('horno', 232, 208)
  const w = g.measureText('horno').width
  g.font = '800 104px "Helvetica Neue", Helvetica, Arial, sans-serif'
  g.fillText('3', 232 + w + 14, 124)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0 })
}
