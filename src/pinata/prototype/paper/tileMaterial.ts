// PROTOTYPE — shared by the piñata studies: the body's paper-tile look, independent of UVs.
//   1. Each fragment projects onto an object-space plane (x, y or z) and snaps to a grid of tiles a little
//      wider than tall (~1.3:1), in loose brick rows: each row slid by a random amount, each tile's width
//      jittered ±15% and its edges turned ±5°. The plane is picked per tile (the one the surface faces
//      most, nudged by a per-tile coin flip), so where planes meet the seam steps along tile edges.
//   2. The tile's centre is lifted back onto the surface (tangent plane) and looked up in a coarse 3D grid of
//      band regions painted per part on the CPU. The whole tile takes that one region, so band edges are
//      stepped tile by tile.
//   3. Per tile: ±20% value around the region colour (hue fixed), a slightly darker edge so each square
//      reads on its own, and a hint of shingling (lower lip lighter than the top).
//   Works on skinned meshes too: tiles are laid out on the rest pose (position and normal before skinning),
//   so they stay glued to the paper while bones move.
import * as THREE from 'three'
import type { V3 } from './sdf'
import { refcount } from './share'

/** Band regions on a vox-sized 3D grid (one byte per voxel, an index into the paper's colours). */
export interface Tiles {
  data: Uint8Array
  min: V3
  dims: V3
}

/** The paper itself: one sRGB colour per region, the tile size and the region-grid cell (model units). */
export interface Paper {
  colors: [number, number, number][]
  tileW: number
  tileH: number
  vox: number
}

export interface TileLook {
  /** how dark each tile's edge gets (0 = black, 1 = none) */
  shingle: number
  /** per-tile value spread (0.2 = ±20%) */
  value: number
  /** per-tile normal wobble */
  tilt: number
  roughness: number
  /** paper relief (?paper=relief), a normal map worked out per tile in the shader, so the bumps are exactly the
   * mosaic's squares: each tile is a little plate, lifted at its bottom lip (over the tile below) and tucked in
   * at its top (under the row above), with rounded edges. 0 or absent = flat (the plain mosaic). */
  relief?: number
  /** how much the plate slopes from its lifted bottom lip to its tucked top, in tile heights */
  lift?: number
  /** the rounded edge's width, in tile heights */
  bevel?: number
  /** shadow under the lip of the row above (0 = none) */
  lipShadow?: number
}

/**
 * Ink: a mark painted per fragment rather than per tile (a mouth line), so its edge is smooth instead of stepped tile by
 * tile. The body geometry carries a float attribute `ink` (e.g. the distance to the mark); bands are applied in order,
 * each covering where ink < below with its sRGB colour, anti-aliased, with no tile edges, relief or wobble inside.
 */
export type Ink = { below: number; color: [number, number, number] }[]

/**
 * A tube wrapped in paper rings (a horn): its tiles are laid round the tube instead of on the x, y or z plane, in rows
 * running round it, so a colour ring is a whole row of tiles with a straight edge. The geometry carries a vec4 attribute
 * `tileFrame` = (cos a, sin a, s, on): the angle round the tube, the length along it and whether the vertex is on it
 * (> 0.5), and a vec3 `tileAxis`, the tube's direction there (rest pose). From row `start` (rows are the paper's tileH
 * long, from s = 0) each run of `rows` rows is one ring, coloured `regions` in turn; a row has `around[0]` tiles at
 * s = 0 → `around[1]` at s = `length` (rounded, at least `around[2]`), so it closes on itself with no seam.
 */
export interface TileFrame {
  start: number
  rows: number
  regions: number[]
  around: [number, number, number]
  length: number
}

/** The relief defaults (?paper=relief), added on top of a view's TileLook. */
export const RELIEF = { relief: 0.5, lift: 0.35, bevel: 0.12, lipShadow: 0.15 } satisfies Partial<TileLook>

// ── shared with the other paper looks (./stripPaper.ts) ─────────────────────────────────────────────────────────

/** The shared region textures, by tile grid: every instance of a model passes the same `tiles` object (baked models are memoised). */
const regionTextures = new WeakMap<Tiles, { tex: THREE.Data3DTexture; holders: ReturnType<typeof refcount> }>()

/**
 * The band regions as a nearest-sampled 3D texture (one byte per voxel). Every call for the same tile grid gets the same
 * texture and counts as a holder: a texture per call cost each instance its own GPU upload (the conejo's is 2.61 MB).
 * Its dispose is the holder's release, so the callers' `texture.dispose()` stay as they are; the last release frees it
 * after a short grace (see ./share.ts).
 */
export function regionTexture(tiles: Tiles) {
  let entry = regionTextures.get(tiles)
  if (!entry) {
    const tex = new THREE.Data3DTexture(tiles.data, ...tiles.dims)
    tex.format = THREE.RedFormat
    tex.type = THREE.UnsignedByteType
    tex.minFilter = THREE.NearestFilter
    tex.magFilter = THREE.NearestFilter
    tex.unpackAlignment = 1
    tex.needsUpdate = true
    const holders = refcount(() => {
      regionTextures.delete(tiles)
      THREE.Texture.prototype.dispose.call(tex)
    })
    tex.dispose = holders.release
    regionTextures.set(tiles, (entry = { tex, holders }))
  }
  entry.holders.acquire()
  return entry.tex
}

/** The paper's region colours, linear. */
export const paletteColors = (paper: Paper) =>
  paper.colors.map(([r, g, b]) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace))

/** Uniforms read by regionGlsl. */
export function regionUniforms(tex: THREE.Data3DTexture, tiles: Tiles, paper: Paper, colors: THREE.Color[]) {
  return {
    uRegions: { value: tex },
    uMin: { value: new THREE.Vector3(...tiles.min) },
    uDims: { value: new THREE.Vector3(...tiles.dims) },
    uVox: { value: paper.vox },
    uPal: { value: colors },
  }
}

/**
 * Vertex patch: the rest-pose position and normal (before skinning) as varyings vObjPos / vObjN, so the paper
 * is laid out on the rest pose and stays glued to the surface while bones move.
 */
export function restPoseVaryings(vertexShader: string) {
  return vertexShader
    .replace(
      '#include <common>',
      `#include <common>
        varying vec3 vObjPos;
        varying vec3 vObjN;`,
    )
    .replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
        vObjN = objectNormal;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
        vObjPos = transformed;`,
    )
}

/**
 * Fragment declarations for the band lookup: the region uniforms, the rest-pose varyings, and
 *   planeUv(a, p)          — plane coordinates for axis a (0 x, 1 y, 2 z); the second component runs "up" the rows
 *   paperLift(a, c, p, n)  — the point with plane coordinates c, back on the surface (tangent plane at p, normal n)
 *   paperRegion(P)         — the region index at P
 */
export const regionGlsl = (colorCount: number) => `
        uniform highp sampler3D uRegions;
        uniform vec3 uMin;
        uniform vec3 uDims;
        uniform float uVox;
        uniform vec3 uPal[${colorCount}];
        varying vec3 vObjPos;
        varying vec3 vObjN;
        vec2 planeUv(float a, vec3 p) { return a == 0.0 ? p.zy : a == 1.0 ? p.zx : p.xy; }
        vec3 paperLift(float a, vec2 c, vec3 p, vec3 n) {
          vec2 uv = planeUv(a, p);
          float na = a == 0.0 ? n.x : a == 1.0 ? n.y : n.z;
          float depth = a == 0.0 ? p.x : a == 1.0 ? p.y : p.z;
          vec2 nuv = planeUv(a, n);
          float dc = depth - dot(nuv, c - uv) / na;
          return a == 0.0 ? vec3(dc, c.y, c.x) : a == 1.0 ? vec3(c.y, dc, c.x) : vec3(c.x, c.y, dc);
        }
        int paperRegion(vec3 P) { return int(texture(uRegions, (P - uMin) / (uDims * uVox)).r * 255.0 + 0.5); }`

/**
 * `bare`: region indices without paper (plain colour, no tiles or relief): a beak, feet. `ink`: see Ink. `shade`: the
 * geometry carries a float attribute `shade`, a baked light multiplier (e.g. occlusion in a hollow the lights don't show).
 * `bias`: the geometry carries a vec3 attribute `planeBias`, added to each tile plane's score (x, y, z), so a region can
 * keep its tiles on one plane where the surface faces two about equally (a face whose rows should run straight across).
 * `line`: the geometry also carries a vec4 attribute `inkLine`, each vertex's offset to the nearest point of a thin
 * inked line (xyz) and an amount added to that distance (w, thins the line). The line's ink is its length plus w, taken
 * per fragment: where the line is locally straight the offset is affine, so it interpolates exactly and a line far
 * finer than the mesh still has a smooth, even edge (a per-vertex distance would break into dashes).
 */
export function tileMaterial(
  tiles: Tiles,
  look: TileLook,
  paper: Paper,
  {
    bare = [],
    ink = [],
    shade = false,
    bias = false,
    line = false,
    frame = null,
  }: { bare?: number[]; ink?: Ink; shade?: boolean; bias?: boolean; line?: boolean; frame?: TileFrame | null } = {},
) {
  const tex = regionTexture(tiles)
  const colors = paletteColors(paper)
  const inkColors = paletteColors({ ...paper, colors: ink.map((b) => b.color) })

  const m = new THREE.MeshStandardMaterial({ roughness: look.roughness, metalness: 0 })
  const relief = look.relief ?? 0
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, regionUniforms(tex, tiles, paper, colors))
    shader.uniforms.uTile = { value: new THREE.Vector2(paper.tileW, paper.tileH) }
    shader.uniforms.uLook = { value: new THREE.Vector3(look.shingle, look.value, look.tilt) }
    shader.uniforms.uBare = { value: bare.reduce((m, r) => m | (1 << r), 0) }
    shader.uniforms.uRelief = { value: new THREE.Vector4(relief, look.lift ?? 0.35, look.bevel ?? 0.12, look.lipShadow ?? 0.15) }
    shader.vertexShader = restPoseVaryings(shader.vertexShader)
    if (shade)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n        attribute float shade;\n        varying float vShade;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vShade = shade;`)
    if (bias)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n        attribute vec3 planeBias;\n        varying vec3 vPlaneBias;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vPlaneBias = planeBias;`)
    if (frame) {
      shader.uniforms.uFrame = { value: new THREE.Vector4(frame.start, frame.rows, frame.regions.length, frame.length) }
      shader.uniforms.uFrameAround = { value: new THREE.Vector3(...frame.around) }
      shader.uniforms.uFrameRegion = { value: frame.regions }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n        attribute vec4 tileFrame;\n        attribute vec3 tileAxis;\n        varying vec4 vFrame;\n        varying vec3 vFrameAxis;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vFrame = tileFrame;\n        vFrameAxis = tileAxis;`)
    }
    if (ink.length) {
      shader.uniforms.uInkBelow = { value: ink.map((b) => b.below) }
      shader.uniforms.uInkColor = { value: inkColors }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n        attribute float ink;\n        varying float vInk;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vInk = ink;`)
      if (line)
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n        attribute vec4 inkLine;\n        varying vec4 vInkLine;`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vInkLine = inkLine;`)
    }
    if (relief > 0)
      // the object-space relief normal goes to view space through the skinning, like three's own normals
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n        varying mat3 vObjToView;`)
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
        ${regionGlsl(colors.length)}
        uniform vec2 uTile;
        uniform vec3 uLook;
        uniform vec4 uRelief;
        uniform int uBare;
        ${relief > 0 ? 'varying mat3 vObjToView;\n        vec3 reliefN;' : ''}
        float inkMask;
        ${shade ? 'varying float vShade;' : ''}
        ${bias ? 'varying vec3 vPlaneBias;' : ''}
        ${frame ? `varying vec4 vFrame;\n        varying vec3 vFrameAxis;\n        uniform vec4 uFrame;\n        uniform vec3 uFrameAround;\n        uniform int uFrameRegion[${frame.regions.length}];` : ''}
        ${ink.length ? `varying float vInk;\n        uniform float uInkBelow[${ink.length}];\n        uniform vec3 uInkColor[${ink.length}];` : ''}
        ${ink.length && line ? 'varying vec4 vInkLine;' : ''}
        float tileHash(vec4 p) { return fract(sin(dot(p, vec4(127.1, 311.7, 74.7, 191.3))) * 43758.5453); }
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        // one column boundary of a row, jittered ±15% of a tile width
        float colEdge(float k, float row) { return k + (h2(vec2(k, row)) - 0.5) * 0.3; }
        // loose brick grid: every row slides by its own random amount and every tile's width is jittered.
        // Returns the cell id (column, row); f = position inside the tile (0…1), w = the tile's width in
        // tiles, ctr = the tile's centre in plane coordinates.
        vec2 brickCell(vec2 uv, out vec2 f, out float w, out vec2 ctr) {
          vec2 g = uv / uTile;
          float row = floor(g.y);
          float shift = h2(vec2(row, 3.7));
          float x = g.x + shift;
          float k = floor(x);
          float a = colEdge(k, row);
          float b = colEdge(k + 1.0, row);
          if (x < a) { k -= 1.0; b = a; a = colEdge(k, row); }
          else if (x >= b) { k += 1.0; a = b; b = colEdge(k + 1.0, row); }
          w = b - a;
          f = vec2((x - a) / w, g.y - row);
          ctr = vec2((a + b) * 0.5 - shift, row + 0.5) * uTile;
          return vec2(k, row);
        }
        vec4 tileId;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 on = normalize(vObjN);
          vec3 an = abs(on);
          // choose a plane per tile: the one the surface faces most, with a per-tile nudge so the seam is stepped
          float ax = 0.0; float bestScore = -1.0; vec2 c = vec2(0.0); vec2 tf = vec2(0.0); float tw = 1.0; vec2 cc = vec2(0.0);
          for (int i = 0; i < 3; i++) {
            float a = float(i);
            vec2 f; float w; vec2 ctr;
            vec2 ci = brickCell(planeUv(a, vObjPos), f, w, ctr);
            float score = an[i] + (tileHash(vec4(ci, a, 9.0)) - 0.5) * 0.3${bias ? ' + vPlaneBias[i]' : ''};
            if (score > bestScore) { bestScore = score; ax = a; c = ci; tf = f; tw = w; cc = ctr; }
          }
          float na = ax == 0.0 ? on.x : ax == 1.0 ? on.y : on.z;
          // the tile's centre, back on the surface (tangent plane)
          int region = paperRegion(paperLift(ax, cc, vObjPos, on));
          tileId = vec4(c, ax + (na > 0.0 ? 0.0 : 3.0), float(region));
          // the plane's axes in object space (planeUv: zy, zx, xy), for the relief
          vec3 tT = ax == 2.0 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
          vec3 tB = ax == 1.0 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
          ${
            frame
              ? `// a tube wrapped in rings: rows round it, whole rows per colour ring
          if (vFrame.w > 0.5 && vFrame.z >= uFrame.x * uTile.y) {
            float row = floor(vFrame.z / uTile.y);
            float n = max(uFrameAround.z, floor(mix(uFrameAround.x, uFrameAround.y, clamp((row + 0.5) * uTile.y / uFrame.w, 0.0, 1.0)) + 0.5));
            float shift = h2(vec2(row, 3.7));
            float x = (atan(vFrame.y, vFrame.x) / 6.2831853 + 0.5) * n + shift;
            // column edges jittered as colEdge, but by the column's index round the tube, so the row closes on itself
            float k = floor(x);
            float a0 = k + (h2(vec2(mod(k, n), row)) - 0.5) * 0.3;
            float a1 = k + 1.0 + (h2(vec2(mod(k + 1.0, n), row)) - 0.5) * 0.3;
            if (x < a0) { k -= 1.0; a1 = a0; a0 = k + (h2(vec2(mod(k, n), row)) - 0.5) * 0.3; }
            else if (x >= a1) { k += 1.0; a0 = a1; a1 = k + 1.0 + (h2(vec2(mod(k + 1.0, n), row)) - 0.5) * 0.3; }
            tw = a1 - a0;
            tf = vec2((x - a0) / tw, vFrame.z / uTile.y - row);
            c = vec2(mod(k, n), row);
            float ring = mod(floor((row - uFrame.x) / uFrame.y), uFrame.z);
            region = 0;
            for (int i = 0; i < ${frame.regions.length}; i++) if (float(i) == ring) region = uFrameRegion[i];
            tileId = vec4(c, 7.0, float(region));
            tB = normalize(vFrameAxis - on * dot(vFrameAxis, on));
            tT = cross(on, tB);
          }`
              : ''
          }
          float v = 1.0 + (tileHash(tileId + 5.1) * 2.0 - 1.0) * uLook.y;
          // each tile turned by up to ±5°: its darker edge is measured in its own rotated frame
          float ang = (tileHash(tileId + 8.3) - 0.5) * 0.175;
          vec2 half_ = vec2(tw * uTile.x, uTile.y) * 0.5;
          vec2 q = (tf - 0.5) * half_ * 2.0;
          q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * q;
          vec2 e = half_ - abs(q);
          float edge = min(e.x, e.y);
          float shade = mix(uLook.x, 1.0, smoothstep(-0.001, 0.0045, edge));
          // a hint of shingling: lower lip a touch lighter than the top
          shade *= mix(1.05, 0.94, tf.y);
          ${
            relief > 0
              ? `// relief: the gradient g of the tile's height (in tile heights) over its turned local frame q
          {
            vec2 qt = q / uTile.y;
            vec2 et = e / uTile.y;
            // a plate sloping down from the lifted bottom lip (q.y < 0) to the tucked top
            vec2 g = vec2(0.0, -uRelief.y);
            // rounded edges: the height falls to 0 over the last uRelief.z of each side (smoothstep's slope)
            vec2 t = clamp(et / uRelief.z, 0.0, 1.0);
            g -= sign(qt) * 6.0 * t * (1.0 - t) / uRelief.z;
            // undo the tile's turn, then from the plane's axes (planeUv: zy, zx, xy) to object space
            g = vec2(cos(ang) * g.x + sin(ang) * g.y, -sin(ang) * g.x + cos(ang) * g.y);
            reliefN = normalize(on - uRelief.x * (g.x * tT + g.y * tB));
            // the row above's lip shades the top of this tile
            shade *= 1.0 - uRelief.w * smoothstep(0.6, 1.0, tf.y);
          }`
              : ''
          }
          if (((uBare >> region) & 1) == 1) {
            v = 1.0;
            shade = 1.0;
            ${relief > 0 ? 'reliefN = on;' : ''}
          }
          diffuseColor.rgb = uPal[region] * v * shade${shade ? ' * vShade' : ''};
          inkMask = 0.0;
          ${
            ink.length
              ? `// ink over the paper, per fragment: plain colour, smooth edge
          float inkV = ${line ? 'min(vInk, length(vInkLine.xyz) + vInkLine.w)' : 'vInk'};
          float inkAa = fwidth(inkV) * 0.75 + 1e-5;
          for (int i = 0; i < ${ink.length}; i++) {
            float w = 1.0 - smoothstep(uInkBelow[i] - inkAa, uInkBelow[i] + inkAa, inkV);
            diffuseColor.rgb = mix(diffuseColor.rgb, uInkColor[i], w);
            inkMask = max(inkMask, w);
          }
          ${relief > 0 ? 'reliefN = normalize(mix(reliefN, on, inkMask));' : ''}`
              : ''
          }
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${relief > 0 ? 'normal = normalize(vObjToView * reliefN) * faceDirection;' : ''}
        // (bare regions have no tiles, so no per-tile tilt either)
        normal = normalize(normal + (vec3(tileHash(tileId + 1.3), tileHash(tileId + 17.1), tileHash(tileId + 33.7)) - 0.5) * uLook.z * (1.0 - inkMask) * (((uBare >> int(tileId.w + 0.5)) & 1) == 1 ? 0.0 : 1.0));`,
      )
  }
  m.customProgramCacheKey = () => `paper-tiles-${colors.length}${relief > 0 ? '-relief' : ''}-ink${ink.length}${shade ? '-shade' : ''}${bias ? '-bias' : ''}${line ? '-line' : ''}${frame ? `-frame${frame.regions.length}` : ''}`
  return { material: m, texture: tex }
}
