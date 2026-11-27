// PROTOTYPE — the pavorreal's train paper: flat feather cards (see trainOf in ./pavorreal.ts) drawn per fragment in
// each feather's own coordinates (u across, v along from its root), so nothing depends on the mesh's few vertices:
//   outline  — the card is cut to the feather's half-width profile (discarded outside), with a cut-paper fringe of
//              slits along the edges of its shaft part;
//   paper    — the fox's tile mosaic laid in rows along the feather (each row's lip toward the tip, so the closed
//              train reads as shingled scales), each tile a little plate with relief, bronze at the root stepping to the
//              feather's colour tile row by tile row;
//   eye-spot — ink in the feather's frame, never tiles or a decal: rings from the outside in (for real: copper, green,
//              turquoise, a navy heart notched toward the root);
//   quills   — plain grey-brown with a pale shaft;
//   backs    — each card's back a duller colour with the eye-spot faint (the train seen from below or behind).
// Skinned like any mesh; the relief's frame goes through the skinning like three's own normals.
import * as THREE from 'three'
import type { Rgb } from '../paper/flaps'
import { restPoseVaryings, type TileLook } from '../paper/tileMaterial'
import type { PavoPalette } from './pavorreal'

const lin = (c: Rgb) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace)

/** the edge slits' [depth, pitch] */
const FRINGE: [number, number] = [0.022, 0.014]

export function trainMaterial(pal: PavoPalette, look: TileLook, tile: [number, number]) {
  const m = new THREE.MeshStandardMaterial({ roughness: look.roughness, metalness: 0, side: THREE.DoubleSide })
  const feathers = pal.feather.map(lin)
  const oc = pal.oc.map(lin)
  const relief = look.relief ?? 0
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTile = { value: new THREE.Vector2(...tile) }
    shader.uniforms.uLook = { value: new THREE.Vector3(look.shingle, look.value, look.tilt) }
    shader.uniforms.uRelief = { value: new THREE.Vector4(relief, look.lift ?? 0.35, look.bevel ?? 0.12, look.lipShadow ?? 0.15) }
    shader.uniforms.uFeather = { value: feathers }
    shader.uniforms.uOc = { value: oc }
    shader.uniforms.uRoot = { value: lin(pal.root) }
    shader.uniforms.uQuill = { value: lin(pal.quill) }
    shader.uniforms.uBack = { value: lin(pal.back) }
    shader.uniforms.uFringe = { value: new THREE.Vector2(...FRINGE) }
    shader.vertexShader = restPoseVaryings(shader.vertexShader)
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 fuv;
        attribute vec4 fshape;
        attribute vec4 fsty;
        attribute vec3 ftan;
        varying vec4 vFuv;
        varying vec4 vShape;
        varying vec4 vSty;
        varying vec3 vTan;
        varying mat3 vObjToView;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFuv = fuv;
        vShape = fshape;
        vSty = fsty;
        vTan = ftan;`,
      )
      .replace(
        '#include <skinnormal_vertex>',
        `#include <skinnormal_vertex>
        #ifdef USE_SKINNING
          vObjToView = normalMatrix * mat3(skinMatrix);
        #else
          vObjToView = normalMatrix;
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uTile;
        uniform vec3 uLook;
        uniform vec4 uRelief;
        uniform vec3 uFeather[${feathers.length}];
        uniform vec3 uOc[${oc.length}];
        uniform vec3 uRoot;
        uniform vec3 uQuill;
        uniform vec3 uBack;
        uniform vec2 uFringe;
        varying vec3 vObjPos;
        varying vec3 vObjN;
        varying vec4 vFuv;
        varying vec4 vShape;
        varying vec4 vSty;
        varying vec3 vTan;
        varying mat3 vObjToView;
        vec3 reliefN;
        float inkMask;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float colEdge(float k, float row) { return k + (h2(vec2(k, row)) - 0.5) * 0.3; }
        vec3 ocColor(int i) {
          vec3 c = uOc[0];
          for (int k = 0; k < ${oc.length}; k++) if (k == i) c = uOc[k];
          return c;
        }
        vec3 featherColor(int i) {
          vec3 c = uFeather[0];
          for (int k = 0; k < ${feathers.length}; k++) if (k == i) c = uFeather[k];
          return c;
        }
        // a band's coverage: 1 inside d < edge, antialiased
        float band(float d, float edge) { float aa = fwidth(d) * 0.8 + 1e-4; return 1.0 - smoothstep(edge - aa, edge + aa, d); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float u = vFuv.x;
          float v = vFuv.y;
          float len = vFuv.z;
          float id = vFuv.w;
          float kind = vSty.w;
          // the outline: the half-width profile (see featherHalfWidth), a rounded tip past the peak
          float vp = vShape.z;
          float hw = v <= vp ? vShape.x + (vShape.y - vShape.x) * max(v, 0.0) / vp
                             : vShape.y * sqrt(max(0.0, 1.0 - pow((v - vp) / (len - vp), 2.0)));
          if (abs(u) > hw) discard;
          // the cut-paper fringe: slits along the edges (a barb fringe on the train feathers' shaft part)
          float fr = kind < 0.5 ? uFringe.x * (1.0 - smoothstep(vp * 0.7, vp, v)) : 0.0;
          if (fr > 0.0 && abs(u) > hw - fr && fract(v / uFringe.y + id * 0.37) < 0.42) discard;
          // tiles in the feather's frame: rows along it (counted from the tip, so each row's lip faces the tip)
          float vv = len - v;
          float row = floor(vv / uTile.y);
          float shift = h2(vec2(row, id * 1.7 + 3.7));
          float x = u / uTile.x + shift;
          float k = floor(x);
          float a = colEdge(k, row);
          float b = colEdge(k + 1.0, row);
          if (x < a) { k -= 1.0; b = a; a = colEdge(k, row); }
          else if (x >= b) { k += 1.0; a = b; b = colEdge(k + 1.0, row); }
          float tw = b - a;
          vec2 tf = vec2((x - a) / tw, vv / uTile.y - row);
          vec4 tid = vec4(k, row, id, 1.0);
          float tval = 1.0 + (h2(vec2(k * 1.3 + id, row * 0.7 + 5.1)) * 2.0 - 1.0) * uLook.y;
          float ang = (h2(vec2(k + 8.3, row + id)) - 0.5) * 0.175;
          vec2 half_ = vec2(tw * uTile.x, uTile.y) * 0.5;
          vec2 q = (tf - 0.5) * half_ * 2.0;
          q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * q;
          vec2 e = half_ - abs(q);
          float edge = min(e.x, e.y);
          float shade = mix(uLook.x, 1.0, smoothstep(-0.001, 0.0045, edge));
          shade *= mix(1.05, 0.94, tf.y);
          // the colour: bronze at the root, stepping to the feather's colour tile row by tile row
          float rowV = len - (row + 0.5) * uTile.y;
          vec3 base = kind > 0.5 ? uQuill : mix(uRoot, featherColor(int(vSty.y + 0.5)), smoothstep(0.08, 0.45, rowV / len));
          bool front = gl_FrontFacing;
          if (!front) base = mix(base, uBack, 0.6);
          vec3 on = normalize(vObjN);
          vec3 tB = normalize(-vTan);
          vec3 tT = normalize(cross(on, tB));
          ${
            relief > 0
              ? `{
            vec2 qt = q / uTile.y;
            vec2 et = e / uTile.y;
            vec2 g = vec2(0.0, -uRelief.y);
            vec2 t = clamp(et / uRelief.z, 0.0, 1.0);
            g -= sign(qt) * 6.0 * t * (1.0 - t) / uRelief.z;
            g = vec2(cos(ang) * g.x + sin(ang) * g.y, -sin(ang) * g.x + cos(ang) * g.y);
            reliefN = normalize(on - uRelief.x * (g.x * tT + g.y * tB));
            shade *= 1.0 - uRelief.w * smoothstep(0.6, 1.0, tf.y);
          }`
              : 'reliefN = on;'
          }
          diffuseColor.rgb = base * tval * shade;
          inkMask = 0.0;
          if (kind > 0.5) {
            // the quill's pale shaft
            float w = band(abs(u), 0.006);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.9, 0.84), w);
            inkMask = w;
          } else {
            // the shaft: a thin darker line up the feather's middle to its eye-spot, so the fan shows its rays
            float sw = band(abs(u), 0.0035) * (1.0 - smoothstep(vSty.x - vShape.w * 1.3, vSty.x - vShape.w, v));
            diffuseColor.rgb = mix(diffuseColor.rgb, uRoot * 0.7, sw * 0.8);
          }
          if (kind < 0.5 && vShape.w > 0.0) {
            vec2 p = vec2(u, v - vSty.x) / vShape.w;
            int off = int(vSty.z + 0.5);
            float faint = front ? 1.0 : 0.3;
            // the eye-spot's rings, the outermost a little taller than wide, the navy heart notched toward the root
            float r = length(p * vec2(1.0, 0.82));
            vec2 hp = (p - vec2(0.0, 0.06)) * vec2(1.2, 1.0);
            float heart = length(hp) + 0.16 * exp(-pow(p.x / 0.16, 2.0)) * smoothstep(0.0, -0.3, p.y - 0.06);
            float w0 = band(r, 1.0) * faint;
            float w1 = band(r, 0.8) * faint;
            float w2 = band(r, 0.6) * faint;
            float w3 = band(heart, 0.4) * faint;
            diffuseColor.rgb = mix(diffuseColor.rgb, ocColor(off), w0);
            diffuseColor.rgb = mix(diffuseColor.rgb, ocColor(int(mod(float(off + 1), ${oc.length}.0))), w1);
            diffuseColor.rgb = mix(diffuseColor.rgb, ocColor(int(mod(float(off + 2), ${oc.length}.0))), w2);
            diffuseColor.rgb = mix(diffuseColor.rgb, ocColor(int(mod(float(off + 3), ${oc.length}.0))), w3);
            inkMask = w0;
          }
          reliefN = normalize(mix(reliefN, on, inkMask));
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = normalize(vObjToView * reliefN) * faceDirection;`,
      )
  }
  m.customProgramCacheKey = () => `pavo-train-${feathers.length}-${oc.length}-${relief > 0 ? 'r' : 'f'}`
  return m
}

/**
 * The body's white face marks: ink of their own over the paper (the geometry's `faceInk`, − inside a mark), so a
 * stripe finer than a tile has a smooth edge and never crosses the bill's ink windows. Patches a tileMaterial.
 */
export function withFaceInk(m: THREE.MeshStandardMaterial, white: Rgb) {
  const base = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  const c = lin(white)
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.uniforms.uFaceWhite = { value: c }
    // (with relief, the mark lies flat like the other ink)
    const flat = shader.fragmentShader.includes('vec3 reliefN;') ? 'reliefN = normalize(mix(reliefN, normalize(vObjN), w));' : ''
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute float faceInk;\n        varying float vFaceInk;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vFaceInk = faceInk;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n        varying float vFaceInk;\n        uniform vec3 uFaceWhite;`)
      .replace(
        '#include <normal_fragment_begin>',
        `{
          float aa = fwidth(vFaceInk) * 0.75 + 1e-5;
          float w = 1.0 - smoothstep(-aa, aa, vFaceInk);
          diffuseColor.rgb = mix(diffuseColor.rgb, uFaceWhite, w);
          inkMask = max(inkMask, w);
          ${flat}
        }
        #include <normal_fragment_begin>`,
      )
  }
  m.customProgramCacheKey = () => `${key}-face`
  return m
}
