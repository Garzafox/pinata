// PROTOTYPE — throwaway look test (see ./viejito.ts): the Viejito's materials. As for the other humans
// (../../humano/paint.ts), every pattern is a branch-free GLSL function of the rest-pose position: the mask's satin
// pink wood (rosy cheeks and nose, carved grin, crow's feet), the eyes that glance and blink (uniforms), woven straw,
// manta with flowers embroidered round the trouser hems, the sarape's Saltillo stripes, the wooden cane.
import * as THREE from 'three'
import { type Materials, type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { EYE_Y, EYE_Z, GRIN, HAT, HEM_Y, SARAPE, SHIRT_HEM } from './viejito'

const f = (x: number) => x.toFixed(4)
export const vec3 = (hex: string) => {
  const c = new THREE.Color(hex)
  return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`
}
const v3 = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`

export const PINK = '#f7cfc0'
export const ROSE = '#ec8a8e'

/** the mask: satin pink wood. Features are carved; the paint only colours them. */
export const MASK: PaintSpec = {
  paint: /* glsl */ `
  float grinD(vec3 p) {
    float z2 = p.z * p.z;
    return max(${f(GRIN.L0)} + ${f(GRIN.L2)} * z2 - p.y, p.y - ${f(GRIN.U0)} - ${f(GRIN.U2)} * z2);
  }
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = ${vec3(PINK)} * (0.95 + 0.07 * fbm(p * 9.0));
    // the grain, faint under the paint
    col *= 0.975 + 0.025 * sin(p.y * 170.0 + fbm(p * 6.0) * 9.0);
    float front = smoothstep(0.06, 0.12, p.x);
    // rosy cheeks and a rosy nose, soft-edged
    float ck = length(vec2(p.y - 1.472, abs(p.z) - 0.1) / vec2(0.042, 0.04));
    col = mix(col, ${vec3(ROSE)}, front * 0.7 * (1.0 - smoothstep(0.2, 1.0, ck)));
    float nz = length(vec3(p.x - 0.262, p.y - 1.51, p.z) / vec3(0.04, 0.04, 0.045));
    col = mix(col, ${vec3(ROSE)}, 0.45 * (1.0 - smoothstep(0.3, 1.0, nz)));
    // crow's feet: three short creases fanning out from each eye's outer corner
    vec2 cf = vec2(abs(p.z) - ${f(EYE_Z + 0.036)}, p.y - ${f(EYE_Y - 0.004)});
    float ca = atan(cf.y, cf.x);
    float cr = length(cf);
    float feet = front * step(0.0, cf.x) * smoothstep(0.024, 0.008, cr) * step(abs(ca), 0.7);
    col = mix(col, ${vec3(ROSE)} * 0.85, 0.4 * feet * fill(abs(fract(ca / 0.55 + 0.5) - 0.5) * cr * 0.55 - 0.0018));
    // the grin: a red lip round it, dark inside (the cavity's walls face sideways, so they're limited by normal)
    float g = grinD(p) * 0.8;
    float corner = step(abs(p.z), ${f(Math.sqrt((GRIN.U0 - GRIN.L0) / (GRIN.L2 - GRIN.U2)) - 0.004)});
    float lip = front * corner * step(0.4, n.x) * fill(abs(g - 0.0045) - 0.0032);
    col = mix(col, vec3(0.78, 0.26, 0.3), lip);
    float inside = max(fill(g + 0.0006), fill(g - 0.004) * (1.0 - smoothstep(0.35, 0.6, n.x))) * step(0.1, p.x) * step(abs(p.z), ${f(Math.sqrt((GRIN.U0 - GRIN.L0) / (GRIN.L2 - GRIN.U2)))});
    col = mix(col, vec3(0.2, 0.04, 0.05), inside);
    // a dark line in the smile folds' grooves (they face in: limited by normal against the plain curve)
    return vec4(col, mix(0.62, 0.8, inside));
  }`,
  bump: /* glsl */ `float bump(vec3 p) { return 0.0005 * sin(p.y * 170.0 + fbm(p * 6.0) * 9.0) + 0.0006 * fbm(p * 45.0); }`,
  envIntensity: 0.25,
}

/** the eyeballs: a warm brown iris following uLook, heavy pink lids (a kindly squint), a lash line along each lid */
export const eyeSpec = (uniforms: Record<string, THREE.IUniform>): PaintSpec => ({
  uniforms,
  paint: /* glsl */ `
  uniform vec2 uLook;
  uniform float uBlink;
  vec4 paint(vec3 p, vec3 n) {
    vec3 look = normalize(vec3(1.0, 0.3 * uLook.y - 0.05, 0.4 * uLook.x));
    float di = length(n - look);
    vec3 col = vec3(0.97, 0.95, 0.9);
    col = mix(col, vec3(0.33, 0.19, 0.1), fill(di - 0.5));
    col = mix(col, vec3(0.04), fill(di - 0.26));
    col = mix(col, vec3(1.0), fill(length(n - normalize(look + vec3(0.0, 0.3, 0.25))) - 0.1));
    // upper lid down to a squint, lower lid pushed up by the smile; a blink closes the upper one
    float up = 0.36 - 1.5 * uBlink;
    float upper = fill(up - n.y);
    float lower = fill(n.y + 0.5);
    vec3 lidC = ${vec3(PINK)};
    col = mix(col, lidC, max(upper, lower));
    col = mix(col, vec3(0.25, 0.12, 0.1), fill(abs(n.y - up) - 0.05) * step(0.2, n.x));
    return vec4(col, mix(0.2, 0.62, max(upper, lower)));
  }`,
  clearcoat: 0.5,
})

/** white hair: brows combed in strands */
export const BROW: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float s = vnoise(vec3(p.x * 300.0, p.y * 300.0, p.z * 40.0)); return vec4(vec3(0.97, 0.96, 0.93) * (0.84 + 0.2 * s), 0.7); }`,
  bump: `float bump(vec3 p) { return 0.0007 * vnoise(vec3(p.x * 300.0, p.y * 300.0, p.z * 40.0)); }`,
}

/** woven palm straw: a fine weave, a pink-and-green woven band round the crown, a darker binding on the edge */
export const HAT_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    vec3 q = p - ${v3(HAT)};
    float r = length(q.xz);
    float a = atan(q.z, q.x);
    // weave: over-under along the curve (rings on the brim, round the crown)
    float crown = step(r, 0.172) * step(0.02, q.y);
    float u = mix(r, q.y, crown) * 260.0;
    float v = a * mix(r, 0.16, crown) * 260.0;
    float cell = step(0.5, fract(floor(u) * 0.5 + floor(v) * 0.5));
    float fu = abs(fract(u) - 0.5);
    float fv = abs(fract(v) - 0.5);
    float strand = mix(fv, fu, cell);
    vec3 straw = vec3(0.93, 0.8, 0.5) * (0.9 + 0.1 * fbm(p * 60.0));
    vec3 col = straw * (0.86 + 0.14 * smoothstep(0.5, 0.2, strand));
    // the band round the crown: magenta with a green zigzag
    float bandV = (q.y - 0.024) / 0.04;
    float band = crown * step(0.0, bandV) * step(bandV, 1.0);
    col = mix(col, vec3(0.86, 0.16, 0.45), band);
    col = mix(col, vec3(0.15, 0.6, 0.3), band * zig(a * 0.16, bandV, 0.03, 0.6, 0.1));
    // the rolled edge, bound in a darker straw
    col = mix(col, straw * 0.68, step(0.33, r));
    return vec4(col, 0.85);
  }`,
  bump: /* glsl */ `
  float bump(vec3 p) {
    vec3 q = p - ${v3(HAT)};
    float r = length(q.xz);
    float a = atan(q.z, q.x);
    float crown = step(r, 0.172) * step(0.02, q.y);
    float u = mix(r, q.y, crown) * 260.0;
    float v = a * mix(r, 0.16, crown) * 260.0;
    return 0.0006 * sin(u * 6.2832) * sin(v * 6.2832);
  }`,
  envIntensity: 0.3,
}

export const MANTA = /* glsl */ `
vec3 manta(vec3 p) { return vec3(0.95, 0.93, 0.87) * (0.94 + 0.06 * fbm(p * 70.0)) * (0.97 + 0.03 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0)); }`

const SHIRT: PaintSpec = {
  paint: /* glsl */ `
  ${MANTA}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = manta(p);
    // a row of blue running stitches above the hem
    float v = p.y - ${f(SHIRT_HEM + 0.018)};
    float u = atan(p.z, p.x) * 0.17;
    col = mix(col, vec3(0.2, 0.36, 0.72), fill(abs(v) - 0.0022) * step(0.4, fract(u * 90.0)));
    return vec4(col, 0.95);
  }`,
}

const SLEEVE: PaintSpec = { paint: /* glsl */ `${MANTA}\nvec4 paint(vec3 p, vec3 n) { return vec4(manta(p), 0.95); }` }

/** the trousers: manta, with small five-petal flowers (pink, blue, green) embroidered in a band round each hem */
export const PANTS: PaintSpec = {
  paint: /* glsl */ `
  ${MANTA}
  vec4 paint(vec3 p, vec3 n) {
    vec3 col = manta(p);
    float cz = sign(p.z) * 0.1;
    float u = atan(p.x - 0.002, (p.z - cz) * sign(p.z)) * 0.07;
    float v = (p.y - ${f(HEM_Y + 0.008)}) / 0.058;
    float band = step(0.0, v) * step(v, 1.0) * step(p.y, 0.3);
    // edging lines in red
    col = mix(col, vec3(0.8, 0.14, 0.2), band * (fill(abs(v - 0.05) - 0.035) + fill(abs(v - 0.95) - 0.035)));
    // flowers on a staggered grid, the colour cycling
    float cw = 0.03;
    float row = floor(v * 2.0);
    vec2 g = vec2(u / cw + row * 0.5, v * 2.0);
    vec2 id = floor(g);
    vec2 fc = (fract(g) - 0.5) * vec2(cw, 0.029);
    float k = mod(id.x + id.y * 2.0, 3.0);
    vec3 fl = mix(mix(vec3(0.93, 0.33, 0.6), vec3(0.2, 0.45, 0.85), step(0.5, k)), vec3(0.2, 0.62, 0.32), step(1.5, k));
    float fa = atan(fc.y, fc.x);
    float petals = fill(length(fc) - (0.0065 + 0.0035 * cos(fa * 5.0)));
    float inner = step(0.12, v) * step(v, 0.88);
    col = mix(col, fl, band * inner * petals);
    col = mix(col, vec3(0.98, 0.8, 0.22), band * inner * fill(length(fc) - 0.0025));
    // little leaves between the flowers
    vec2 lc = (fract(g + vec2(0.5, 0.0)) - 0.5) * vec2(cw, 0.029);
    col = mix(col, vec3(0.2, 0.55, 0.3), band * inner * fill(length(lc * vec2(1.0, 2.4)) - 0.0028));
    return vec4(col, 0.95);
  }`,
}

/** the sarape: Saltillo stripes across the folded band (rainbow bands between fine black and white lines) */
export const SARAPE_SPEC: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    // along the band (down from the shoulder); the tails hang, so there it's just the height
    // measured round the band's loop (in its own plane), so the stripes cross it evenly over the shoulder too
    vec3 q = p - ${v3(SARAPE.c)};
    vec3 nn = ${v3(SARAPE.n)};
    vec3 dn = cross(nn, vec3(1.0, 0.0, 0.0));
    float along = -atan(dot(q, dn), q.x) * 0.2;
    float s = along / 0.034;
    float id = floor(s);
    float fs = fract(s);
    vec3 cols[6] = vec3[6](vec3(0.84, 0.13, 0.33), vec3(0.95, 0.6, 0.1), vec3(0.98, 0.83, 0.2), vec3(0.14, 0.55, 0.36), vec3(0.17, 0.37, 0.72), vec3(0.5, 0.18, 0.55));
    vec3 col = cols[int(mod(id, 6.0))];
    // a fine line between stripes: black, then white
    col = mix(col, mix(vec3(0.08), vec3(0.96, 0.94, 0.88), step(0.5, mod(id, 2.0))), fill(0.43 - abs(fs - 0.5)));
    col *= 0.9 + 0.12 * fbm(p * 90.0);
    return vec4(col, 0.95);
  }`,
}

/** the cane: a dark polished wood, the grain running along the shaft */
const CANE: PaintSpec = {
  paint: /* glsl */ `
  vec4 paint(vec3 p, vec3 n) {
    float g = sin(p.y * 40.0 + fbm(p * vec3(30.0, 4.0, 30.0)) * 12.0);
    vec3 col = vec3(0.43, 0.25, 0.13) * (0.88 + 0.12 * g) * (0.92 + 0.12 * fbm(p * 80.0));
    return vec4(col, 0.5);
  }`,
  clearcoat: 0.3,
  envIntensity: 0.5,
}

const SOLE: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { vec3 c = vec3(0.62, 0.42, 0.24) * (0.92 + 0.08 * sin(p.z * 520.0 + fbm(p * 30.0) * 6.0)); c *= mix(0.78, 1.0, step(0.011, p.y)); return vec4(c, 0.7); }`,
}
const STRAP: PaintSpec = {
  paint: /* glsl */ `vec4 paint(vec3 p, vec3 n) { float w = step(0.5, fract((p.x + p.z) * 120.0)); vec3 c = vec3(0.45, 0.26, 0.14) * (0.88 + 0.14 * w); return vec4(c, 0.6); }`,
}


export function materials(env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const P = (s: PaintSpec) => paintMaterial(s, env)
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  const ribbon = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide, envMap: env, envMapIntensity: 0.6 })
  return {
    eyes,
    mats: {
      skin: plainMaterial('#a86b45', 0.62),
      shirt: P(SHIRT),
      sleeve: P(SLEEVE),
      pants: P(PANTS),
      sarape: P(SARAPE_SPEC),
      sole: P(SOLE),
      strap: P(STRAP),
      mask: P(MASK),
      eye: P(eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
      tooth: plainMaterial('#f7f2e6', 0.45),
      brow: P(BROW),
      hat: P(HAT_SPEC),
      ribbon,
      cane: P(CANE),
      caneEye: plainMaterial('#140c08', 0.3),
      ferrule: plainMaterial('#c9a24a', 0.35, 0.85, env, 1),
    },
  }
}
