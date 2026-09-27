// PROTOTYPE — variant H (cartonería): the paint. A papier-mâché figure is layered strips of torn paper, then painted by
// hand in bold folk-art patterns and outlined in dark ink. No UVs on the meshed shapes, so every pattern is a GLSL
// function of the object position `vec3 paint(vec3 p, vec3 n)` → sRGB, reading the per-vertex attributes the sculptor
// leaves (./sculpt.ts): the piece's tint, how far the vertex is from a seam with another piece (inked), the axis point,
// axis direction and length along the piece (so a band can go round a branch) and a random per piece.
// On top of the pattern, every material shares the paper: torn strips (a warped Voronoi, each strip a slightly different
// layer and tone, with a raised, frayed edge), fibre, and here and there a chip where the paint is gone and the
// newsprint shows.
import * as THREE from 'three'

export const LIB = /* glsl */ `
varying vec3 vObj;
varying vec3 vObjN;
varying vec3 vTint;
varying float vSeam;
varying vec3 vCtr;
varying vec3 vAxis;
varying float vAlong;
varying float vLobe;
uniform float uSeamW;
uniform float uChip;
uniform float uStrip;
uniform vec3 uInk;
const float TAU = 6.2831853;

float h13(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 h33(vec3 p) { return vec3(h13(p), h13(p + 17.13), h13(p + 31.71)); }
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }
/** 1 where d < 0 (d in metres), antialiased over the pixel's footprint on the surface (not fwidth(d), which a motif's
 * jump from one scattered point to the next would smear into a dashed seam) */
float aa(float d) { float w = max(length(fwidth(vObj)) * 0.5, 1e-4); return smoothstep(w, -w, d); }

/**
 * Scatter on the surface: the nearest of a jittered 3D grid of points (cell cs), measured in the tangent plane and
 * counted only within a slab half a cell thick around it, so each bit of surface sees about one point per cs² and every
 * motif is drawn full size (points deep inside or far outside are skipped). off = the point − p, in the tangent plane.
 */
float scatter(vec3 p, vec3 n, float cs, float seed, out vec3 off, out float id) {
  vec3 q = p / cs + seed * 13.7;
  vec3 i = floor(q); vec3 f = fract(q);
  float best = 1e9; off = vec3(0.0); id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = (g + 0.12 + 0.76 * h33(i + g) - f) * cs;
    float dn = dot(r, n);
    vec3 rt = r - n * dn;
    float d = length(rt) + step(0.5 * cs, abs(dn)) * 1e3;
    if (d < best) { best = d; off = rt; id = h13(i + g + 5.3); }
  }
  return best;
}
/** a tangent frame: tu along dir (projected), tv across */
void tframe(vec3 n, vec3 dir, out vec3 tu, out vec3 tv) {
  vec3 t = dir - n * dot(dir, n);
  t = dot(t, t) < 1e-3 ? cross(n, vec3(0.0, 0.0, 1.0)) : t;
  tu = normalize(t); tv = cross(n, tu);
}
/** the motif's local coordinates: p relative to the scattered point, turned by (id − 0.5)·spin from dir */
vec2 motifUV(vec3 n, vec3 off, vec3 dir, float spin, float id) {
  vec3 tu, tv; tframe(n, dir, tu, tv);
  float a = (id - 0.5) * spin;
  vec3 eu = tu * cos(a) + tv * sin(a);
  vec3 ev = cross(n, eu);
  return vec2(dot(-off, eu), dot(-off, ev));
}

/** a painted dot: (fill, ink ring) */
vec2 dotMotif(vec3 p, vec3 n, float cs, float r, float lw, float seed, out float id) {
  vec3 off; float d = scatter(p, n, cs, seed, off, id);
  float dd = d - r * (0.75 + 0.5 * fract(id * 7.13));
  return vec2(aa(dd), aa(abs(dd) - lw));
}
/** a painted leaf, pointed at both ends, len along dir (± spin): (fill, ink outline, vein) */
vec3 leafMotif(vec3 p, vec3 n, float cs, float len, float wid, float lw, vec3 dir, float spin, float seed, out float id) {
  vec3 off; scatter(p, n, cs, seed, off, id);
  vec2 q = motifUV(n, off, dir, spin, id);
  float s = clamp(2.0 * q.x / len, -1.0, 1.0);
  float w = wid * pow(max(1.0 - s * s, 0.0), 0.75);
  float dd = max(abs(q.y) - w, abs(q.x) - 0.5 * len);
  float vein = aa(abs(q.y) - lw * 0.55) * aa(abs(q.x) - 0.36 * len);
  return vec3(aa(dd), aa(abs(dd) - lw), vein);
}
/** a feathery spray hanging along dir: a rachis with slanted barbs (a stroke mask) */
float featherMotif(vec3 p, vec3 n, float cs, float len, float wid, float lw, float sp, vec3 dir, float spin, float seed, out float id) {
  vec3 off; scatter(p, n, cs, seed, off, id);
  vec2 q = motifUV(n, off, dir, spin, id);
  float s = q.x / len + 0.5;                 // 0 at the root → 1 at the tip
  float inside = step(0.0, s) * step(s, 1.0);
  float w = wid * sin(3.14159 * clamp(s, 0.0, 1.0)) * (1.1 - 0.5 * s);
  float rachis = aa(abs(q.y) - lw) * inside;
  float g = (q.x - abs(q.y) * 0.9) / sp;
  float e = fract(g);
  float barb = aa(min(e, 1.0 - e) * sp - lw * 0.8) * aa(abs(q.y) - w) * inside * step(0.06, s);
  return max(rachis, barb);
}
/** a five-petal flower: (petals, ink outline, centre) */
vec3 flowerMotif(vec3 p, vec3 n, float cs, float r, float lw, float seed, out float id) {
  vec3 off; scatter(p, n, cs, seed, off, id);
  vec2 q = motifUV(n, off, vec3(0.0, 1.0, 0.0), 6.28, id);
  float th = atan(q.y, q.x);
  float rr = r * (0.8 + 0.4 * fract(id * 5.7));
  float pr = rr * (0.5 + 0.5 * abs(cos(2.5 * th)));
  float dd = length(q) - pr;
  return vec3(aa(dd), aa(abs(dd) - lw), aa(length(q) - rr * 0.3));
}
/** round the piece's axis: (angle, distance along), and the radius there */
vec3 ringCoord(vec3 p) {
  vec3 ax = normalize(vAxis + vec3(1e-5));
  vec3 d = p - vCtr;
  vec3 t1 = normalize(abs(ax.y) < 0.9 ? cross(ax, vec3(0.0, 1.0, 0.0)) : cross(ax, vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(ax, t1);
  return vec3(atan(dot(d, t2), dot(d, t1)), vAlong, length(d - ax * dot(d, ax)));
}
/** a zig-zag stroke round the piece at distance at along it: count teeth, amplitude amp (m), half-width lw */
float zigRing(vec3 rc, float at, float count, float amp, float lw) {
  float tri = abs(fract(rc.x / TAU * count) - 0.5) * 2.0;
  return aa(abs(rc.y - at - (tri - 0.5) * amp) - lw);
}
/** a straight band round the piece: 1 between at − hw and at + hw */
float bandRing(vec3 rc, float at, float hw) { return aa(abs(rc.y - at) - hw); }
/** a row of dots round the piece */
float dotRing(vec3 rc, float at, float count, float r) {
  float u = (fract(rc.x / TAU * count) - 0.5) * TAU * rc.z / count;
  return aa(length(vec2(u, rc.y - at)) - r);
}

/** the torn strips: (distance to the strip's edge, strip id) over a warped Voronoi of cell cs */
vec2 strips(vec3 p, float cs) {
  vec3 w = vec3(vnoise(p * 7.0), vnoise(p * 7.0 + 11.3), vnoise(p * 7.0 + 23.7)) - 0.5;
  vec3 q = p / cs + w * 0.45;
  vec3 i = floor(q); vec3 f = fract(q);
  float d1 = 9.0; float d2 = 9.0; float id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + h33(i + g + 3.1) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h13(i + g + 9.7); }
    else if (d < d2) { d2 = d; }
  }
  return vec2((sqrt(d2) - sqrt(d1)) * cs * 0.5, id);
}
`

export interface CartonSpec {
  /** a unique name (the program cache key) */
  name: string
  /** GLSL: vec3 paint(vec3 p, vec3 n) → sRGB; may read vTint, vLobe, ringCoord(p)… */
  paint: string
  /** ink line half-width along seams, m */
  seamW: number
  /** the torn strips' size, m */
  strip: number
  /** share of strips chipped to bare newsprint */
  chip: number
  /** how far (m) the strips stand in relief */
  relief: number
  roughness?: number
}

export const INK = '#2a1b2c'

/** '#rrggbb' → a GLSL sRGB vec3 literal */
export const glsl = (h: string) => {
  const c = [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4))
  return `vec3(${c.join(', ')})`
}

export function cartonMaterial(spec: CartonSpec): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: spec.roughness ?? 0.62, metalness: 0 })
  const ink = new THREE.Color(INK)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSeamW = { value: spec.seamW }
    shader.uniforms.uChip = { value: spec.chip }
    shader.uniforms.uStrip = { value: spec.strip }
    shader.uniforms.uInk = { value: new THREE.Vector3(ink.r, ink.g, ink.b) } // linear; mixed after the sRGB paint is decoded
    shader.uniforms.uRelief = { value: spec.relief }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 tint;
        attribute float seam;
        attribute vec3 ctr;
        attribute vec3 axis;
        attribute float along;
        attribute float lobe;
        varying vec3 vObj;
        varying vec3 vObjN;
        varying vec3 vTint;
        varying float vSeam;
        varying vec3 vCtr;
        varying vec3 vAxis;
        varying float vAlong;
        varying float vLobe;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vObj = position; vObjN = normal; vTint = tint; vSeam = seam; vCtr = ctr; vAxis = axis; vAlong = along; vLobe = lobe;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIB}\nuniform float uRelief;\n${spec.paint}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 cN = normalize(vObjN);
        vec2 cStrip = strips(vObj, uStrip);
        vec3 cCol = paint(vObj, cN);
        // hand-painted: the brush's load varies, and each strip under the paint catches the light a little differently
        cCol *= 0.93 + 0.12 * fbm(vObj * 2.3) + 0.05 * (cStrip.y - 0.5);
        // chips: the paint gone, the newsprint under it, with a torn white rim
        float cChip = step(cStrip.y, uChip) * step(0.25, vSeam);
        float cRows = step(0.45, fract(vObj.y / 0.034)) * step(0.42, vnoise(vec3((vObj.x + vObj.z) * 55.0, vObj.y / 0.034, 3.0)));
        vec3 cNews = mix(vec3(0.91, 0.88, 0.8), vec3(0.45, 0.43, 0.42), cRows * 0.8);
        cNews = mix(cNews, vec3(0.98, 0.97, 0.94), aa(cStrip.x - 0.012));
        cCol = mix(cCol, cNews, cChip);
        vec3 cLin = pow(max(cCol, 0.0), vec3(2.2));
        // ink along the seams between pieces
        cLin = mix(cLin, uInk, aa(vSeam - uSeamW));
        diffuseColor.rgb *= cLin;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // the strips' relief: each strip a layer of its own, its torn edge standing up, with paper fibre over all
          float hh = uRelief * (0.5 * cStrip.y + smoothstep(0.03, 0.0, cStrip.x) * 0.9 + 0.35 * vnoise(vObj * 38.0));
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
  m.customProgramCacheKey = () => `carton-h-${spec.name}`
  return m
}
