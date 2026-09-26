// PROTOTYPE — throwaway look test (see ./a.ts): head option A · Papel's materials. A matte papier-mâché face painted
// like a cartonería doll (warm gouache skin with a faint mottle, big eyes that glance and blink through
// uLook / uBlink, soft brows, rosy cheek spots, a small open smile), dark hair with strands, orange ribbon, a black
// headband, tissue wings painted with the garden monarca's pattern (WING_GLSL) and fuzzy black pipe cleaners. All
// branch-free, the face measured along its curve. Her hands and legs are recoloured to the face's skin.
import * as THREE from 'three'
import { type PaintSpec, paintMaterial, plainMaterial } from '../../../humano/paint'
import type { V3 } from '../../../paper/sdf'
import { WING_GLSL } from '../paint'
import { A_BOW, A_BUNCH_DIR, A_CRANIUM, A_FACE, A_TIE } from './a'
import type { HeadPaint } from './paints'

const f = (x: number) => x.toFixed(4)
const v3 = (p: V3) => `vec3(${p.map(f).join(', ')})`

const SKIN = 'vec3(0.9, 0.64, 0.49)'
const SKIN_HEX = '#d9987a'

/** the face: papier-mâché painted with gouache (matte), the features measured along the head's curve */
function faceSpec(): PaintSpec {
  return {
    paint: /* glsl */ `
    uniform vec2 uLook;
    uniform float uBlink;
    vec4 paint(vec3 p, vec3 n) {
      vec3 col = ${SKIN} * (0.965 + 0.05 * fbm(p * 18.0));
      float u = atan(p.z, p.x - ${f(A_FACE.cx)}) * ${f(A_FACE.R)};
      float face = step(0.05, p.x);
      float au = abs(u);
      // rosy cheek spots, soft-edged like a brush dab
      float ck = length(vec2(au - 0.118, p.y - 1.438));
      col = mix(col, vec3(0.95, 0.47, 0.45), face * 0.75 * smoothstep(0.036, 0.018, ck));
      // a warmer nose tip
      col = mix(col, vec3(0.93, 0.56, 0.47), 0.5 * smoothstep(0.022, 0.0, length(vec2(u, p.y - 1.479))) * step(0.19, p.x));
      // the eyes: tall ovals, a big brown iris that glances (uLook), two catchlights, a lash line and two lashes at the
      // outer corner; the lids come down with uBlink
      vec2 e = vec2(au - 0.072, p.y - 1.527);
      vec2 R = vec2(0.031, 0.038);
      float rr = length(e / R);
      float white = face * fill(rr - 1.0);
      vec2 se = vec2(u - sign(u) * 0.072, p.y - 1.527);
      vec2 look = vec2(uLook.x * 0.011, -0.003 + uLook.y * 0.008);
      float di = length((se - look) / vec2(1.0, 1.1));
      vec3 eye = vec3(0.98, 0.97, 0.94);
      eye = mix(eye, vec3(0.36, 0.2, 0.11), fill(di - 0.024));
      eye = mix(eye, vec3(0.2, 0.1, 0.06), fill(di - 0.018) * 0.6);
      eye = mix(eye, vec3(0.05, 0.03, 0.03), fill(di - 0.011));
      eye = mix(eye, vec3(1.0), fill(length(se - look - vec2(0.008, 0.011)) - 0.0065));
      eye = mix(eye, vec3(1.0), fill(length(se - look - vec2(-0.007, -0.009)) - 0.003));
      // the lid: skin from the top down to its edge, a dark line along the edge
      float lid = R.y * (1.0 - 2.1 * uBlink);
      eye = mix(eye, col, step(lid, e.y));
      col = mix(col, eye, white);
      vec3 ink = vec3(0.17, 0.09, 0.07);
      // the upper lash line: thick over the top of the eye (or along the lid while it's down)
      float top = step(0.0, e.y) * step(lid - 0.002, e.y) * fill(abs(rr - 1.0) - 0.12) + fill(abs(e.y - lid) - 0.0035) * fill(rr - 1.05) * step(0.05, uBlink);
      col = mix(col, ink, face * clamp(top, 0.0, 1.0));
      // a thinner line under it
      col = mix(col, ink, face * 0.55 * step(e.y, -0.012) * fill(abs(rr - 1.02) - 0.06) * step(1.0 - uBlink * 1.5, 1.0) * step(uBlink, 0.6));
      // two lashes flicking out at the outer, upper corner
      for (int i = 0; i < 2; i++) {
        float ang = 0.35 + 0.42 * float(i);
        vec2 dir = vec2(cos(ang), sin(ang));
        vec2 base = R * dir * 0.98;
        vec2 q = e - base;
        float along = dot(q, dir);
        float across = abs(dot(q, vec2(-dir.y, dir.x)) + 0.4 * along * along / 0.01);
        col = mix(col, ink, face * step(0.0, along) * step(along, 0.013) * fill(across - 0.0028 * (1.0 - along / 0.014)) * step(uBlink, 0.5));
      }
      // soft brows: thin arcs, brown
      vec2 b = vec2(au - 0.076, p.y - 1.585);
      float barc = abs(b.y - 0.006 * (1.0 - (b.x / 0.03) * (b.x / 0.03))) - 0.0034 * (1.0 - 0.5 * abs(b.x / 0.03));
      col = mix(col, vec3(0.28, 0.16, 0.11), face * step(abs(b.x), 0.03) * fill(barc));
      // a small open smile: a crescent, dark red with a pink tongue, the corners turned up
      float yu = 1.416 + 2.8 * u * u;
      float yl = 1.4 + 16.0 * u * u;
      float inside = face * step(au, 0.03) * fill(yl - p.y) * fill(p.y - yu);
      vec3 mouth = mix(vec3(0.45, 0.1, 0.1), vec3(0.93, 0.48, 0.5), smoothstep(0.004, 0.0, p.y - yl - 0.005));
      col = mix(col, mouth, inside);
      col = mix(col, vec3(0.5, 0.16, 0.14), face * fill(abs(p.y - yu) - 0.0022) * step(au, 0.034) * step(0.19, p.x));
      col = mix(col, vec3(0.5, 0.16, 0.14), face * fill(length(vec2(au - 0.034, p.y - yu - 0.002)) - 0.0026) * step(0.19, p.x));
      // the ears' insides a little rosier
      col = mix(col, vec3(0.88, 0.55, 0.45), 0.6 * smoothstep(0.03, 0.012, length(vec3(p.x + 0.016, p.y - 1.462, abs(p.z) - 0.205))));
      return vec4(col, 0.82);
    }`,
    bump: /* glsl */ `
    float bump(vec3 p) {
      return 0.0002 * fbm(p * 60.0);
    }`,
    envIntensity: 0.22,
  }
}

/** strands: noise across the hair, stretched along it (`dir` the strand's way at p) */
const STRAND_GLSL = /* glsl */ `
float strand(vec2 across, float along) {
  // locks (clumps), then strands, then fine hairs
  return 0.4 * vnoise(vec3(across * 90.0 + 7.0, along * 1.2)) + 0.4 * vnoise(vec3(across * 300.0, along * 2.5)) + 0.2 * vnoise(vec3(across * 750.0 + 3.0, along * 5.0));
}
vec3 hairCol(float s, vec3 p) {
  vec3 dark = vec3(0.13, 0.08, 0.06);
  vec3 lite = vec3(0.3, 0.19, 0.13);
  return mix(dark, lite, smoothstep(0.35, 0.75, s)) * (0.9 + 0.12 * fbm(p * 30.0));
}
`

/** the hair cap: strands along the meridians from the crown (the bangs fall forward, the rest down) */
function hairSpec(): PaintSpec {
  const c = A_CRANIUM.c
  const body = `vec3 d = p - ${v3(c)}; vec2 h = vec2(atan(d.z, d.x) * 0.2, 0.0); float along = acos(clamp(d.y / length(d), -1.0, 1.0));`
  return {
    paint: /* glsl */ `
    ${STRAND_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      ${body}
      float s = strand(h, along);
      vec3 col = hairCol(s, p);
      // a soft sheen band round the crown
      col *= 1.0 + 0.18 * smoothstep(0.5, 0.0, abs(along - 0.75)) * smoothstep(0.3, 0.8, s);
      // the parting down the back, toward the two bunches (it hides where the strands' angle wraps)
      col = mix(col, vec3(0.45, 0.28, 0.2), fill(abs(p.z) - 0.0022) * step(p.x, ${f(c[0] - 0.03)}) * step(1.43, p.y));
      return vec4(col, 0.66);
    }`,
    bump: /* glsl */ `
    float bump(vec3 p) { ${body} return 0.0007 * strand(h, along); }`,
    envIntensity: 0.3,
  }
}

/** the bunches: strands along each bunch, from the tie out */
function bunchSpec(): PaintSpec {
  const body = `vec3 d = vec3(p.x, p.y, abs(p.z)) - ${v3(A_TIE)}; vec3 D = ${v3(A_BUNCH_DIR)}; float along = dot(d, D); vec3 r = d - D * along; vec3 rn = normalize(r + 1e-5); vec2 h = vec2(dot(rn, vec3(1.0, 0.0, 0.0)), dot(rn, normalize(cross(D, vec3(1.0, 0.0, 0.0))))) * 0.03;`
  return {
    paint: /* glsl */ `
    ${STRAND_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      ${body}
      float s = strand(h + d.xy * 0.2, along);
      return vec4(hairCol(s, p), 0.66);
    }`,
    bump: /* glsl */ `
    float bump(vec3 p) { ${body} return 0.0007 * strand(h + d.xy * 0.2, along); }`,
    envIntensity: 0.3,
  }
}

/** a tissue wing of the bow: the monarca's pattern in the plan laid on the bow's plane, tissue fibre and a crinkle */
function wingSpec(fore: boolean): PaintSpec {
  const lay = fore ? A_BOW.fore : A_BOW.hind
  return {
    paint: /* glsl */ `
    ${WING_GLSL}
    vec4 paint(vec3 p, vec3 n) {
      vec3 d = vec3(p.x, p.y, abs(p.z)) - ${v3(A_BOW.root)};
      vec2 q = planOf(dot(d, ${v3(A_BOW.out)}), dot(d, ${v3(A_BOW.up)}), ${f(lay.k)}, ${f(lay.phi)});
      vec4 w = ${fore ? 'foreWing' : 'hindWing'}(q, 0.026, 0.03);
      // tissue: soft colour, fibres, a little lighter where it's thin
      vec3 col = mix(w.rgb, vec3(1.0, 0.95, 0.85), 0.06) * (0.93 + 0.1 * fbm(p * 140.0));
      return vec4(col, 0.92);
    }`,
    bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * fbm(p * 45.0) + 0.00015 * fbm(p * 200.0); }`,
    envIntensity: 0.2,
  }
}

/** the bow's little body: black crêpe paper dotted white */
const BODY_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = vec3(0.13, 0.11, 0.11) * (0.9 + 0.2 * fbm(p * 90.0));
    vec3 g = fract(p / 0.022 + vec3(0.5, 0.25, 0.5)) - 0.5;
    col = mix(col, vec3(0.96, 0.94, 0.89), fill(length(g) * 0.022 - 0.0042));
    return vec4(col, 0.9);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0003 * fbm(p * 150.0); }`,
  envIntensity: 0.2,
}

/** fuzzy black pipe cleaner: twisted fibres, no shine */
const ANTENNA_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float fz = fbm(p * 900.0);
    vec3 col = vec3(0.1, 0.09, 0.09) * (0.7 + 0.8 * fz);
    return vec4(col, 1.0);
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0012 * fbm(p * 700.0); }`,
  envIntensity: 0.1,
}

export const paint: HeadPaint = (env, eyes) => {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const two = (m: THREE.Material) => Object.assign(m, { side: THREE.DoubleSide })
  return {
    skin: plainMaterial(SKIN_HEX, 0.8),
    aFace: P({ ...faceSpec(), uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }),
    aHair: P(hairSpec()),
    aBunch: P(bunchSpec()),
    aRibbon: P({
      paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { return vec4(vec3(0.96, 0.52, 0.1) * (0.93 + 0.08 * fbm(p * 120.0)) * (0.97 + 0.03 * sin((p.x + p.y) * 1400.0)), 0.8); }`,
      envIntensity: 0.25,
    }),
    aBand: plainMaterial('#1d1818', 0.8),
    aBowFore: two(P(wingSpec(true))),
    aBowHind: two(P(wingSpec(false))),
    aBowBody: P(BODY_SPEC),
    aAntenna: P(ANTENNA_SPEC),
  }
}
