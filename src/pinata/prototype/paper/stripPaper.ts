// PROTOTYPE — the "strip" paper look (?paper=strips), after docs/pinata-paper-guide.md: instead of modelling the
// paper, one tileable texture of paper strips gives the body its relief, and a few inflated, alpha-cut copies of
// the body ("shells") show only the strips' free ends, for a fluffy, layered edge.
//   1. The strip height texture is drawn once on a canvas (in the browser, at material time — the baked models
//      don't change): rows of strips, joins offset row to row, each a vertical gradient from dark (its top, tucked under the
//      strip above) to white (its free, lifted bottom edge), drawn wrapped so it tiles, then softened.
//   2. From it, on the CPU: a tangent-space normal map (Sobel, wrapped) and an AO map (dark in the gaps and under
//      each strip's top); the height itself is the shells' alpha.
//   3. The meshes have no UVs, so everything is sampled triplanar on the rest pose (like ./tileMaterial.ts), with
//      the texture's +v along the model's +y on the side planes, so strips hang down. The band colour still
//      comes from the region grid, looked up once per strip (at the strip's centre, lifted back onto the
//      surface), so band edges step strip by strip and stay crisp.
//   4. Shells: the same colour × AO, no normal map, pushed out along the normal (after skinning), alpha from the
//      strip height through a ramp that tightens outward, alpha-hashed; each shell's strips hang a bit lower.
import * as THREE from 'three'
import { seeded } from './flaps'
import type { V3 } from './sdf'
import { type Paper, type Tiles, paletteColors, regionGlsl, regionTexture, regionUniforms, restPoseVaryings } from './tileMaterial'

/** The knobs (guide §5), one object per model/view. */
export interface StripLook {
  /** world size of one texture tile (STRIP_COLUMNS strips across, STRIP_ROWS down) */
  stripTile: number
  /** tangent-space normal map strength on the base (0 = flat) */
  normalStrength: number
  /** AO multiply factor (0 = none, 1 = full) */
  aoStrength: number
  /** per-strip value spread (0.1 = ±10%) */
  value: number
  roughness: number
  /** triplanar weight exponent: higher = narrower blends where the projection planes meet */
  sharpness: number
  /** number of shells (0 = none) */
  shells: number
  /** how far each shell sits out from the previous one (model units) */
  shellStep: number
  /** how far each shell sags below the previous one (model units): the strips' free ends hang down, so the
   * outer layers fall along the body instead of standing off it sideways */
  shellSag: number
  /** shell opacity kept where a shell is seen edge-on (0 = none): there the stacked layers stop reading as
   * paper and show up as loose slivers floating beside the body */
  silhouette: number
  /** shells fade out as the surface turns toward the camera, between these |n·v| values: face-on, the base's
   * normal-mapped strips already read as layered paper, and a shell over them reads as a second, floating layer;
   * near the outline the shells give the ragged, fluffy edge */
  shellFace: [number, number]
  /** the innermost shell's alpha ramp over the strip height: smoothstep(t0, t1, h) */
  shellCut: [number, number]
  /** how much the ramp rises per shell (outer shells keep only the strips' bright free ends) */
  shellRise: number
  /** how far each shell's strips hang below the previous one's (fraction of a strip's height) */
  shellDrop: number
  /** 'hashed' = alpha-hashed (soft, fibrous); 'cutout' = alpha test at 0.5 (crisp cut paper) */
  alpha: 'hashed' | 'cutout'
  /** put the old silhouette flaps / fringe strips back on as well */
  flaps: boolean
}

/** tiles = the flat mosaic; relief = the mosaic with per-tile relief normals; strips = the strip texture */
export type PaperMode = 'tiles' | 'relief' | 'strips'

export interface StripOptions {
  /** spheres (rest pose) the shells stay off: eyes, nose, lips */
  keepOff?: { p: V3; r: number }[]
  /** region indices without paper (plain colour, no relief, no shells): a beak, feet */
  bare?: number[]
}

// ── 1–2. the strip texture and its maps ─────────────────────────────────────
const SIZE = 512
export const STRIP_COLUMNS = 6
export const STRIP_ROWS = 5
/** horizontal gap between columns (fraction of a column); a strip's length in rows (the rest hides under the next) */
const GAP_X = 0.035
const OVERLAP = 1.4
/** normal map Sobel strength, height blur, extra blur for the normals (rounds the strips' edges over instead
 * of leaving razor-thin rims that catch the light), and AO blur radii (px) */
const SOBEL = 2.5
const BLUR = 2
const NORMAL_BLUR = 3
const AO_BLUR = 6
/** AO: the blurred height mapped [AO_LO, AO_HI] → [AO_FLOOR, 1] */
const AO_FLOOR = 0.4
const AO_LO = 0.2
const AO_HI = 0.8

export interface StripMaps {
  /** tangent-space normal (rgb) */
  normal: THREE.DataTexture
  /** r = AO, g = height */
  aoHeight: THREE.DataTexture
  /** each row's horizontal phase (tile units), so the shader can find the strip under a point */
  phase: number[]
}

let maps: StripMaps | null = null

/** Box blur, wrapped, `passes` times along each axis (≈ gaussian). */
function blur(src: Float32Array, r: number, passes = 2) {
  let a = src.slice()
  let b = new Float32Array(a.length)
  const n = 2 * r + 1
  for (let pass = 0; pass < passes; pass++)
    for (const horizontal of [true, false]) {
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          let s = 0
          for (let k = -r; k <= r; k++) {
            const xx = horizontal ? (x + k + SIZE) % SIZE : x
            const yy = horizontal ? y : (y + k + SIZE) % SIZE
            s += a[yy * SIZE + xx]!
          }
          b[y * SIZE + x] = s / n
        }
      ;[a, b] = [b, a]
    }
  return a
}

export function stripMaps(): StripMaps {
  if (maps) return maps
  const rand = seeded(918273)
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  const g = c.getContext('2d')!
  // the paper underneath, glimpsed between strips: low, but not a deep groove
  g.fillStyle = 'rgb(64,64,64)'
  g.fillRect(0, 0, SIZE, SIZE)
  // canvas row y is texture v = y / SIZE (v up): the DataTextures below upload row 0 as v = 0
  const cw = SIZE / STRIP_COLUMNS
  const rh = SIZE / STRIP_ROWS
  // Rows of strips, like fringe glued on in horizontal bands: each row shifted sideways by its own phase, so the
  // joins between strips never line up from row to row (lined-up joins read as grooves on broad surfaces and as
  // rings around a snout or tail).
  const rows = Array.from({ length: STRIP_ROWS }, () => ({
    phase: rand(),
    strips: Array.from({ length: STRIP_COLUMNS }, () => ({
      w: cw * (1 - GAP_X) * (0.93 + 0.07 * rand()),
      // how far the free edge hangs below its row line (fraction of a row): a little ragged
      hang: (rand() - 0.5) * 0.1,
      dx: (rand() - 0.5) * cw * 0.05,
      ang: (rand() - 0.5) * 0.06,
      lean: rand() < 0.5,
    })),
  }))
  const phase = rows.map((r) => r.phase)
  // Rows are glued bottom-up, so each row is drawn over the top of the one below it: only its lower ~row's worth
  // shows, from its bright free edge up to where the next row covers it. Global rows k are drawn in order,
  // clipped by the canvas, which tiles exactly (row k uses row k mod ROWS).
  for (let k = -2; k <= STRIP_ROWS; k++) {
    const row = rows[((k % STRIP_ROWS) + STRIP_ROWS) % STRIP_ROWS]!
    for (let col = 0; col < STRIP_COLUMNS; col++) {
      const st = row.strips[col]!
      const len = rh * OVERLAP
      const y0 = ((k + st.hang) / STRIP_ROWS) * SIZE
      const x0 = (row.phase + col / STRIP_COLUMNS) * SIZE + (cw - st.w) / 2 + st.dx
      for (const dx of [-SIZE, 0, SIZE]) {
        if (x0 + dx > SIZE || x0 + st.w + dx < 0 || y0 > SIZE || y0 + len < 0) continue
        g.save()
        g.translate(x0 + dx + st.w / 2, y0)
        g.rotate(st.ang)
        // its shadow on the row below
        const sh = g.createLinearGradient(0, -rh * 0.3, 0, 0)
        sh.addColorStop(0, 'rgba(0,0,0,0)')
        sh.addColorStop(1, 'rgba(0,0,0,0.45)')
        g.fillStyle = sh
        g.fillRect(-st.w / 2, -rh * 0.3, st.w, rh * 0.3)
        // the strip: white at the lifted free edge, darker toward its tucked-in top
        const grad = g.createLinearGradient(0, 0, 0, len)
        grad.addColorStop(0, 'rgb(255,255,255)')
        grad.addColorStop(0.08, 'rgb(240,240,240)')
        grad.addColorStop(1 / OVERLAP, 'rgb(120,120,120)')
        grad.addColorStop(1, 'rgb(70,70,70)')
        g.fillStyle = grad
        g.fillRect(-st.w / 2, 0, st.w, len)
        // curled across its width: both long edges lower than the middle, one a bit more (it leans)
        const side = g.createLinearGradient(-st.w / 2, 0, st.w / 2, 0)
        side.addColorStop(0, `rgba(0,0,0,${st.lean ? 0.3 : 0.18})`)
        side.addColorStop(0.3, 'rgba(0,0,0,0)')
        side.addColorStop(0.7, 'rgba(0,0,0,0)')
        side.addColorStop(1, `rgba(0,0,0,${st.lean ? 0.18 : 0.3})`)
        g.fillStyle = side
        g.fillRect(-st.w / 2, 0, st.w, len)
        g.restore()
      }
    }
  }
  const px = g.getImageData(0, 0, SIZE, SIZE).data
  const raw = new Float32Array(SIZE * SIZE)
  for (let i = 0; i < raw.length; i++) raw[i] = px[i * 4]! / 255
  const h = blur(raw, BLUR)
  const soft = blur(h, AO_BLUR)
  const hn = blur(h, NORMAL_BLUR)
  const at = (x: number, y: number) => hn[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!
  const nrm = new Uint8Array(SIZE * SIZE * 4)
  const aoh = new Uint8Array(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      // Sobel, normalised to a per-pixel slope
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) / 8
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) / 8
      // slope per pixel → per strip-sized feature: scale so a soft edge tilts the normal noticeably
      const k = SOBEL * 7
      const nx = -dx * k
      const ny = -dy * k
      const l = Math.hypot(nx, ny, 1)
      const i = (y * SIZE + x) * 4
      nrm[i] = ((nx / l) * 0.5 + 0.5) * 255
      nrm[i + 1] = ((ny / l) * 0.5 + 0.5) * 255
      nrm[i + 2] = ((1 / l) * 0.5 + 0.5) * 255
      nrm[i + 3] = 255
      // dark in the gaps and in the shadow under each strip's free edge; ~1 on the strips' open faces
      const o = Math.min(1, Math.max(0, (soft[y * SIZE + x]! - AO_LO) / (AO_HI - AO_LO)))
      aoh[i] = (AO_FLOOR + (1 - AO_FLOOR) * o * o * (3 - 2 * o)) * 255
      aoh[i + 1] = h[y * SIZE + x]! * 255
      aoh[i + 2] = 0
      aoh[i + 3] = 255
    }
  const tex = (data: Uint8Array) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType)
    t.colorSpace = THREE.NoColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.needsUpdate = true
    return t
  }
  maps = { normal: tex(nrm), aoHeight: tex(aoh), phase }
  return maps
}

// ── 3–4. the materials ──────────────────────────────────────────────────────
const MAX_KEEP_OFF = 32

/** GLSL shared by the base and the shells: triplanar strip sampling and the per-strip band colour. */
const stripGlsl = (colorCount: number) => `
        ${regionGlsl(colorCount)}
        uniform sampler2D uStripN;
        uniform sampler2D uStripAH;
        uniform float uPhase[${STRIP_ROWS}];
        uniform float uStripTile;
        uniform float uDrop;
        uniform float uSharp;
        uniform float uValue;
        uniform float uAO;
        uniform int uBare;
        float stripHash(vec4 p) { return fract(sin(dot(p, vec4(127.1, 311.7, 74.7, 191.3))) * 43758.5453); }
        // plane i's texture coordinates (tile units; +v is "up" for the strips, toward where they're glued, so their
        // free ends hang the other way), its tangent T = dp/du and bitangent B = dp/dv (object space), and f, the
        // u sign. Side planes: v = +y, strips hang down. Top/bottom plane: v runs toward the midline (z = 0), so
        // strips hang off each side of a ridge like fringe does; rows then run along the body, not across it, so a
        // snout or tail pointing along x doesn't turn into rings of rows.
        void stripFrame(int i, vec3 p, vec3 sg, out vec2 t, out vec3 T, out vec3 B, out float f) {
          if (i == 0) { f = -sg.x; t = vec2(f * p.z, p.y); T = vec3(0.0, 0.0, f); B = vec3(0.0, 1.0, 0.0); }
          else if (i == 1) {
            float side = p.z < 0.0 ? -1.0 : 1.0;
            f = sg.y * side;
            t = vec2(f * p.x, -side * p.z);
            T = vec3(f, 0.0, 0.0); B = vec3(0.0, 0.0, -side);
          }
          else { f = sg.z; t = vec2(f * p.x, p.y); T = vec3(f, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
          t = t / uStripTile + vec2(float(i) * 0.37, uDrop);
        }
        // a point with plane i's strip coordinates c (model units, before the tile scaling), as the region lookup's
        // planeUv coordinates (zy, zx, xy)
        vec2 stripPlaneUv(int i, vec2 c, float f, vec3 p) {
          if (i == 0) return vec2(f * c.x, c.y);
          if (i == 1) { float side = p.z < 0.0 ? -1.0 : 1.0; return vec2(-side * c.y, f * c.x); }
          return vec2(f * c.x, c.y);
        }
        // the strip under t (tile units): its id (column, row) and its centre
        vec2 stripCell(vec2 t, out vec2 ctr) {
          float row = floor(t.y * ${STRIP_ROWS}.0);
          float ph = uPhase[int(mod(row, ${STRIP_ROWS}.0))];
          float col = floor((t.x - ph) * ${STRIP_COLUMNS}.0);
          ctr = vec2((col + 0.5) / ${STRIP_COLUMNS}.0 + ph, (row + 0.5) / ${STRIP_ROWS}.0);
          return vec2(col, row);
        }
        // triplanar: blended AO / height / normal offset, and one strip's band colour and own height (from the
        // plane the surface faces most, nudged per strip so the seam between planes steps along strip edges; the
        // shells cut their alpha from that strip alone, so a shell's pieces never ghost two projections together)
        // bare = the strip's region is one without paper (beak, feet): plain colour, no relief, no shells
        void stripSample(out vec3 color, out float ao, out float height, out float stripH, out vec3 dn, out float bare) {
          vec3 on = normalize(vObjN);
          vec3 sg = vec3(on.x < 0.0 ? -1.0 : 1.0, on.y < 0.0 ? -1.0 : 1.0, on.z < 0.0 ? -1.0 : 1.0);
          vec3 w = pow(abs(on), vec3(uSharp));
          w /= w.x + w.y + w.z;
          ao = 0.0; height = 0.0; dn = vec3(0.0);
          float best = -1.0;
          color = vec3(1.0);
          bare = 0.0;
          stripH = 0.0;
          for (int i = 0; i < 3; i++) {
            vec2 t; vec3 T; vec3 B; float f;
            stripFrame(i, vObjPos, sg, t, T, B, f);
            vec4 ah = texture(uStripAH, t);
            ao += ah.r * w[i];
            height += ah.g * w[i];
            vec2 tn = texture(uStripN, t).xy * 2.0 - 1.0;
            dn += (tn.x * T + tn.y * B) * w[i];
            vec2 ctr;
            vec2 id = stripCell(t, ctr);
            vec4 sid = vec4(id, float(i) + (f > 0.0 ? 0.0 : 3.0), 0.0);
            float score = w[i] + (stripHash(sid + 9.0) - 0.5) * 0.3;
            if (score > best) {
              best = score;
              stripH = ah.g;
              vec2 uvc = (ctr - vec2(float(i) * 0.37, uDrop)) * uStripTile;
              int region = paperRegion(paperLift(float(i), stripPlaneUv(i, uvc, f, vObjPos), vObjPos, on));
              float v = 1.0 + (stripHash(sid + vec4(0.0, 0.0, 0.0, float(region)) + 5.1) * 2.0 - 1.0) * uValue;
              bare = float((uBare >> region) & 1);
              color = uPal[region] * mix(v, 1.0, bare);
            }
          }
          ao = mix(1.0, ao, uAO * (1.0 - bare));
          dn *= 1.0 - bare;
        }`

function makeMaterial(
  tiles: Tiles,
  tex: THREE.Data3DTexture,
  colors: THREE.Color[],
  look: StripLook,
  paper: Paper,
  shell: number,
  { keepOff = [], bare = [] }: StripOptions,
) {
  const m = stripMaps()
  const isShell = shell > 0
  const mat = new THREE.MeshStandardMaterial({ roughness: look.roughness, metalness: 0 })
  if (isShell) {
    if (look.alpha === 'hashed') mat.alphaHash = true
    // no alphaToCoverage: on Chrome/Metal it draws light seams wherever one shell's cut edge overlaps another's
    else mat.alphaTest = 0.5
  }
  const keep = keepOff.slice(0, MAX_KEEP_OFF)
  const cut = new THREE.Vector2(look.shellCut[0], look.shellCut[1]).addScalar((shell - 1) * look.shellRise)
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, regionUniforms(tex, tiles, paper, colors), {
      uStripN: { value: m.normal },
      uStripAH: { value: m.aoHeight },
      uPhase: { value: m.phase },
      uStripTile: { value: look.stripTile },
      // each shell's strips hang lower: sampling further up the texture moves its pattern down
      uDrop: { value: (shell * look.shellDrop) / STRIP_ROWS },
      uSharp: { value: look.sharpness },
      uValue: { value: look.value },
      uAO: { value: look.aoStrength },
      uNormalStrength: { value: look.normalStrength },
      uShellOffset: { value: shell * look.shellStep },
      uShellSag: { value: shell * look.shellSag },
      uSilhouette: { value: look.silhouette },
      uShellFace: { value: new THREE.Vector2(...look.shellFace) },
      uCut: { value: cut },
      uKeepOff: { value: keep.map((k) => new THREE.Vector4(...k.p, k.r)) },
      uBare: { value: bare.reduce((m, r) => m | (1 << r), 0) },
    })
    shader.vertexShader = restPoseVaryings(shader.vertexShader).replace('#include <common>', `#include <common>\n        varying mat3 vObjToView;`)
    if (isShell)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n        uniform float uShellOffset;\n        uniform float uShellSag;`)
        // after skinning: push out along the (skinned) normal, and let it hang
        .replace(
          '#include <skinning_vertex>',
          `#include <skinning_vertex>\n        transformed += normalize(objectNormal) * uShellOffset;\n        transformed.y -= uShellSag;`,
        )
    else
      shader.vertexShader = shader.vertexShader.replace(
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
        ${stripGlsl(colors.length)}
        uniform float uNormalStrength;
        uniform vec2 uCut;
        uniform float uSilhouette;
        uniform vec2 uShellFace;
        ${keep.length ? `uniform vec4 uKeepOff[${keep.length}];` : ''}
        varying mat3 vObjToView;
        vec3 stripDn;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 col; float ao; float h; float sh; float bare;
          stripSample(col, ao, h, sh, stripDn, bare);
          diffuseColor.rgb = col * ao;
          ${
            isShell
              ? `float a = smoothstep(uCut.x, uCut.y, sh) * (1.0 - bare);
          ${keep.length ? `for (int i = 0; i < ${keep.length}; i++) a *= smoothstep(uKeepOff[i].w, uKeepOff[i].w * 1.35, distance(vObjPos, uKeepOff[i].xyz));` : ''}
          // edge-on, fade toward uSilhouette (vNormal / vViewPosition: the interpolated view-space normal and
          // the fragment's position, before the normal map)
          float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
          a *= mix(uSilhouette, 1.0, smoothstep(0.08, 0.4, facing));
          // face-on, only the base: the shell's strips shrink back (the cut rises) until none are left
          a *= 1.0 - smoothstep(uShellFace.x, uShellFace.y, facing);
          diffuseColor.a = a;`
              : ''
          }
        }`,
      )
    if (!isShell)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = normalize(vObjToView * normalize(normalize(vObjN) + stripDn * uNormalStrength)) * faceDirection;`,
      )
  }
  mat.customProgramCacheKey = () => `paper-strips-${colors.length}-${isShell ? `shell-${keep.length}` : 'base'}`
  return mat
}

/**
 * The strip paper for one model: the base material and one material per shell (shell k is pushed out k ×
 * shellStep). Shell meshes share the body's geometry (and skeleton, for skinned bodies).
 */
export function stripPaper(tiles: Tiles, look: StripLook, paper: Paper, options: StripOptions = {}) {
  const tex = regionTexture(tiles)
  const colors = paletteColors(paper)
  const mats = Array.from({ length: look.shells + 1 }, (_, k) => makeMaterial(tiles, tex, colors, look, paper, k, options))
  return {
    base: mats[0]!,
    shells: mats.slice(1),
    // the strip maps themselves are shared and cached for the page's lifetime
    dispose: () => {
      mats.forEach((m) => m.dispose())
      tex.dispose()
    },
  }
}

/**
 * Knob overrides from the URL, for tuning by eye: `?knobs=stripTile:0.25,shells:2,shellCut:0.4/0.8,alpha:cutout`.
 * Works on any look (strip or tile); keys the look doesn't have and unparsable values are ignored.
 */
export function withKnobs<T extends object>(look: T, knobs: string | undefined): T {
  if (!knobs) return look
  const out: Record<string, unknown> = { ...(look as Record<string, unknown>) }
  for (const pair of knobs.split(',')) {
    const [k, v] = pair.split(':')
    if (!k || v === undefined || !(k in look)) continue
    const cur = out[k]
    if (Array.isArray(cur)) {
      const [a, b] = v.split('/').map(Number)
      if (Number.isFinite(a) && Number.isFinite(b)) out[k] = [a, b]
    } else if (typeof cur === 'number' && Number.isFinite(Number(v))) out[k] = Number(v)
    else if (typeof cur === 'boolean') out[k] = v === '1' || v === 'true'
    else if (k === 'alpha' && (v === 'hashed' || v === 'cutout')) out[k] = v
  }
  return out as T
}
