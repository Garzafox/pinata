// PROTOTYPE — throwaway look test (see ./d.ts): head option D's materials (browser side). Matte everywhere: a doll's
// painted face (warm skin, big brown eyes with two highlights that glance and blink through uLook / uBlink, a lash
// line that comes down with the lid, happy brows peeking over the mask, rosy cheeks, an open smile with a tongue), the
// antifaz painted with the garden monarca's forewing (WING_GLSL) on paper, its eye holes and little body black; dark
// hair with strands running from the parting to the braids; black ribbon and headband, orange bows and poms. The
// skin is overridden so her hands match her face.
import { type PaintSpec, paintMaterial, plainMaterial } from '../../../humano/paint'
import { WING_GLSL } from '../paint'
import { D_BUNCH, D_FACE, D_GROW, D_MASK } from './d'
import type { HeadPaint } from './paints'

const f = (x: number) => x.toFixed(4)
/** her skin, sRGB (the hands' plain material takes the same) */
const SKIN = [0.86, 0.62, 0.47] as const
const SKIN_HEX = `#${SKIN.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`
const glslV = (c: readonly number[]) => `vec3(${c.map(f).join(', ')})`
/** back to the head's design size (d.ts builds it there and grows it) */
const UNGROW = `p = ${glslV(D_GROW.c)} + (p - ${glslV(D_GROW.c)}) / ${f(D_GROW.s)};`

/** the face: u measured along the curve, eyes as ovals round (±E.u, E.y), every feature branch-free */
function faceSpec(uniforms: PaintSpec['uniforms']): PaintSpec {
  const { cx, R, eye: E, mouthY } = D_FACE
  return {
    uniforms,
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a; vec2 w = p - a; return length(w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0)); }
    vec4 paint(vec3 p, vec3 n) {
      ${UNGROW}
      float u = atan(p.z, p.x - ${f(cx)}) * ${f(R)};
      float au = abs(u);
      float sg = sign(u + 1e-6);
      float front = smoothstep(0.1, 0.4, n.x);
      vec3 skin = ${glslV(SKIN)};
      vec3 col = skin * (0.975 + 0.05 * fbm(p * 45.0));
      // rosy cheeks, soft discs low and out
      float blush = 1.0 - smoothstep(0.0, 0.034, length(vec2(au - 0.112, (p.y - 1.44) * 1.15)));
      col = mix(col, vec3(0.93, 0.5, 0.45), 0.55 * blush * front);
      // the nose's tip a touch warmer
      col = mix(col, vec3(0.9, 0.56, 0.44), 0.35 * (1.0 - smoothstep(0.0, 0.018, length(vec2(u, p.y - 1.472)))) * front);
      // the smile: open, between two arcs, a tongue at the bottom, the corners tucked up
      float yt = ${f(mouthY + 0.008)} + 3.0 * u * u;
      float yb = ${f(mouthY - 0.016)} + 16.0 * u * u;
      float md = max(p.y - yt, yb - p.y) + step(n.x, 0.0);
      vec3 mouthCol = mix(vec3(0.42, 0.12, 0.12), vec3(0.88, 0.42, 0.44), fill(length(vec2(u * 0.9, p.y - ${f(mouthY - 0.02)})) - 0.014));
      col = mix(col, mouthCol, fill(md));
      col = mix(col, vec3(0.5, 0.22, 0.18), fill(abs(md) - 0.0011) * 0.6);
      // happy brows over the mask's inner edge
      float bx = au - 0.05;
      float brow = seg(vec2(bx, p.y - 1.611 + 7.0 * bx * bx), vec2(-0.022, 0.0), vec2(0.022, 0.0)) - 0.0028 * (1.0 - 0.5 * abs(bx) / 0.022);
      col = mix(col, vec3(0.2, 0.12, 0.09), fill(brow) * front);
      // the eyes: an oval, the lid coming down from its top edge to a closed smile curve
      vec2 e = vec2(au - ${f(E.u)}, p.y - ${f(E.y)});
      float ex = clamp(e.x / ${f(E.rx)}, -1.0, 1.0);
      float top = ${f(E.ry)} * sqrt(max(0.0, 1.0 - ex * ex));
      float lid = mix(top, -0.35 * top, uBlink);
      float oval = (length(e / vec2(${f(E.rx)}, ${f(E.ry)})) - 1.0) * ${f(E.rx)};
      float open = fill(oval) * fill(e.y - lid);
      // the iris follows uLook (toward the figure's right is +u: outward on the right eye, inward on the left)
      vec2 ic = vec2(sg * uLook.x * 0.0065, uLook.y * 0.006 - 0.001);
      vec2 ie = e - ic;
      vec3 eyeCol = vec3(0.98, 0.97, 0.95);
      float ir = length(ie);
      vec3 iris = mix(vec3(0.23, 0.12, 0.07), vec3(0.5, 0.29, 0.14), smoothstep(0.004, 0.02, ir) * smoothstep(0.0, -0.02, ie.y) + 0.2);
      eyeCol = mix(eyeCol, iris, fill(ir - 0.0195));
      eyeCol = mix(eyeCol, vec3(0.06, 0.03, 0.03), fill(ir - 0.0092));
      eyeCol = mix(eyeCol, vec3(1.0), fill(length(ie - vec2(sg * 0.006, 0.0075)) - 0.0056));
      eyeCol = mix(eyeCol, vec3(1.0), fill(length(ie - vec2(-sg * 0.0065, -0.0075)) - 0.0026));
      // a soft shadow under the upper lid
      eyeCol *= mix(1.0, 0.8, smoothstep(-0.012, 0.0, e.y - lid));
      col = mix(col, eyeCol, open);
      // the lash line along the lid's edge, thicker toward the outer corner, a small flick there
      float th = 0.0021 + 0.0016 * smoothstep(-0.8, 1.0, ex) + 0.003 * pow(abs(ex), 6.0);
      float lash = fill(abs(e.y - lid) - th) * step(abs(e.x), ${f(E.rx + 0.001)});
      lash = max(lash, fill(seg(e, vec2(${f(E.rx - 0.003)}, lid - top + ${f(E.ry * 0.25)} * (1.0 - uBlink)), vec2(${f(E.rx + 0.006)}, lid - top + ${f(E.ry * 0.5)})) - 0.0022));
      // a thin lower line
      lash = max(lash, 0.35 * fill(abs(oval) - 0.0008) * step(e.y, -0.006));
      col = mix(col, vec3(0.1, 0.06, 0.05), lash);
      return vec4(col, 0.74);
    }`,
    envIntensity: 0.25,
  }
}

/** the antifaz: the monarca's forewing in the face's (a, b) plane; the body and the holes' rims black; the back and
 * the cut edges black too */
function maskSpec(): PaintSpec {
  const { cx, R, eye: E } = D_FACE
  const M = D_MASK
  return {
    paint: /* glsl */ `
    ${WING_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      ${UNGROW}
      float u = atan(p.z, p.x - ${f(cx)}) * ${f(R)};
      float a = abs(u) - ${f(M.bodyW)};
      float b = p.y - ${f(M.rootY)};
      float c = cos(${f(M.phi)});
      float s = sin(${f(M.phi)});
      a /= ${f(M.ka)};
      b /= ${f(M.kb)};
      vec2 q = vec2(-a * s + b * c, a * c + b * s) + ROOT2;
      vec4 w = foreWing(q, 0.024, 0.03);
      vec3 col = w.rgb;
      // the little body on the bridge, and a black rim round each eye hole
      float body = (length(vec2(u / ${f(M.body.ra)}, (p.y - ${f(M.rootY + M.body.b)}) / ${f(M.body.rb)})) - 1.0) * ${f(M.body.ra)};
      float hole = (length(vec2((abs(u) - ${f(E.u)}) / ${f(M.hole.ru)}, (p.y - ${f(E.y)}) / ${f(M.hole.ry)})) - 1.0) * ${f(M.hole.ru)};
      col = mix(col, vec3(0.169, 0.145, 0.133), max(fill(body - 0.002), fill(hole - 0.0075)));
      // a row of white dots down the body
      col = mix(col, vec3(0.965, 0.945, 0.894), fill(length(vec2(u, fract((p.y - 1.5) / 0.016) * 0.016 - 0.008)) - 0.0026) * fill(body + 0.006));
      // the back (toward her face) and the cut edges: black card
      vec3 rad = normalize(p - vec3(0.02, 1.54, 0.0));
      float face = smoothstep(0.35, 0.7, dot(n, rad));
      col = mix(vec3(0.12, 0.11, 0.1), col, face);
      return vec4(col * paperFibre(p * 1.4), 0.86);
    }`,
    bump: /* glsl */ `float bump(vec3 p) { return 0.00012 * fbm(p * 260.0); }`,
    envIntensity: 0.22,
  }
}

/** the hair: strands running from the parting down toward each braid's root (the angle round it, seen from the side) */
const HAIR_SPEC: PaintSpec = (() => {
  const B = D_BUNCH
  const strand = /* glsl */ `
  float strands(vec3 p) {
    ${UNGROW}
    float sg = step(0.0, p.z) * 2.0 - 1.0;
    vec3 d = p - vec3(${f(B.x)}, ${f(B.y)}, ${f(B.z)} * sg);
    float ang = atan(dot(d.xy, vec2(0.7071, 0.7071)), dot(d.xy, vec2(-0.7071, 0.7071)));
    float r = length(d);
    // broad locks with darker grooves between, fine strands over them
    float lock = smoothstep(0.15, 0.85, vnoise(vec3(ang * r * 130.0, r * 5.0, sg * 7.0)));
    float fine = vnoise(vec3(ang * r * 420.0, r * 7.0, sg * 3.0));
    return 0.62 * lock + 0.38 * fine;
  }`
  return {
    paint: /* glsl */ `
    ${strand}
    vec4 paint(vec3 p, vec3 n) {
      float s = strands(p);
      ${UNGROW}
      vec3 col = vec3(0.14, 0.09, 0.07) * (0.55 + 0.8 * s);
      // a faint lighter sheen on the crown
      col *= 1.0 + 0.15 * smoothstep(0.6, 0.95, n.y);
      // the parting: a line of scalp down the middle
      col = mix(col, ${glslV(SKIN)} * 0.78, fill(abs(p.z) - 0.0024) * step(1.47, p.y));
      return vec4(col, 0.62);
    }`,
    // (the paint's source comes first in the shader: bump reuses its strands())
    bump: /* glsl */ `float bump(vec3 p) { return 0.0003 * strands(p); }`,
    envIntensity: 0.3,
  }
})()

/** the braids: the same hair, strands along each lobe */
const BRAID_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float s = vnoise(vec3(p.x * 380.0 + p.z * 200.0, p.y * 60.0, p.z * 380.0));
    return vec4(vec3(0.13, 0.085, 0.065) * (0.7 + 0.6 * s), 0.62);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0006 * vnoise(vec3(p.x * 380.0 + p.z * 200.0, p.y * 60.0, p.z * 380.0)); }`,
  envIntensity: 0.3,
}

/** satin-ish ribbon, but matte: a fine weave */
const ribbon = (c: string, rough: number): PaintSpec => ({
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(${c} * (0.94 + 0.08 * vnoise(p * 900.0)), ${f(rough)}); }`,
  envIntensity: 0.3,
})

export const paint: HeadPaint = (env, eyes) => {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  return {
    skin: plainMaterial(SKIN_HEX, 0.74),
    dFace: P(faceSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
    dMask: P(maskSpec()),
    dHair: P(HAIR_SPEC),
    dBraid: P(BRAID_SPEC),
    dRibbon: P(ribbon('vec3(0.14, 0.12, 0.12)', 0.7)),
    dBow: P(ribbon('vec3(0.96, 0.52, 0.1)', 0.62)),
    dBand: P(ribbon('vec3(0.12, 0.11, 0.11)', 0.75)),
    dWire: plainMaterial('#1a1717', 0.55),
    dPom: P({
      paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.97, 0.55, 0.12) * (0.8 + 0.3 * vnoise(p * 900.0)), 0.95); }`,
      bump: /* glsl */ `float bump(vec3 p) { return 0.0012 * vnoise(p * 900.0); }`,
      envIntensity: 0.15,
    }),
  }
}
