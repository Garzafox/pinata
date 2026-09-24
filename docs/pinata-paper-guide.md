# Piñata paper in three.js: strip texture + normal/AO maps + alpha shells

A port of a Blender workflow for the Viva Piñata look to our React Three Fiber prototypes (`src/pinata/prototype/`).
The idea: **don't model the paper**. Paint one tileable texture of paper strips, derive a normal map and an
ambient-occlusion (AO) map from it, shade the body with them, then stack 2–3 slightly inflated, alpha-cut copies
of the body ("shells") that show only the strips — that gives the fluffy, layered edge.

## The source workflow (what the video does)

1. **Height texture (Photoshop).** Square black canvas. White rectangles shaped like paper strips, arranged in
   staggered columns (each column offset vertically from its neighbours). Each rectangle gets a **gradient mask
   fading one side** — bright where the strip's free edge lifts up, fading to black where it tucks under the next.
   Gaussian blur to soften the edges. Offset the image by half its size and fix the seams, so it **tiles**.
2. **Derived maps (normalmap-online).** From that grayscale image: a **normal map** (Sobel filter, strength ≈2.5)
   and an **AO map** (dark in the gaps between strips). The grayscale itself doubles as a **roughness/alpha** map.
3. **Base material (Blender).** Base color × AO (multiply, factor ≈0.77), normal map at low strength (≈0.3), texture
   scale driven by one value (so strip size is one knob). Color stays the model's own; the texture only adds relief.
4. **Shell material.** A duplicate of the body, slightly expanded (Solidify, thickness ≈0.035, offset −1), with the
   same color × AO but **no normal map**, and the strip texture → **color ramp** → **alpha**, blend mode **Alpha
   Hashed**. Duplicate the shell once or twice more, each a little further out, for more depth.

## The three.js version

### 1. Generate the strip height texture in code (no image files)

A `CanvasTexture`, 512×512, made once and cached. Draw it to *tile* by wrapping every rectangle that crosses an edge
(draw it again shifted by ±512 on that axis) — that replaces Photoshop's offset step.

- Fill black.
- `ROWS` (≈5) rows of `COLUMNS` (≈6) strips; each row gets a random horizontal phase so the joins stagger like bricks.
- Each strip: width ≈ column width − a small gap, height ≈ 1/6–1/5 of the tile, with a black gap of ≈10–15% of the
  strip height between strips in a column.
- Fill each strip with a **vertical linear gradient**: dark gray at the top (where the row above overlaps it) →
  white at the bottom free edge. Optionally also darken toward one side, as in the video.
- Blur a little: `ctx.filter = 'blur(2px)'` when drawing, or draw into a second canvas with the filter.
- Strips must **hang down** on the model, so the texture's +y has to map to the model's up (see triplanar below).

Keep the canvas pixels: the normal and AO maps below are computed from them.

### 2. Derive normal + AO + alpha on the CPU (once)

From the height `h(x, y)` in [0, 1] (read `getImageData`, wrap at the edges so the maps tile too):

- **Normal (tangent space):** Sobel `dx`, `dy`; `n = normalize(-dx * S, -dy * S, 1)` with `S ≈ 2.5`; store as
  `rgb = n * 0.5 + 0.5` in a `DataTexture` (`NoColorSpace`, `RepeatWrapping`, mipmaps on, `generateMipmaps = true`,
  `LinearMipmapLinearFilter`). Check the green-channel convention: three.js normal maps are OpenGL (+Y up); flip
  `dy` if the lighting looks inverted (strip edges lit from below).
- **AO:** `ao = mix(0.55, 1.0, blur(h, radius ≈ 6px))`, i.e. dark in gaps and under each strip's top edge.
- **Alpha for shells:** just `h` (sampled with a threshold in the shader, the "color ramp").

Pack them into as few textures as convenient (e.g. normal RGB; AO in R, height in G of a second texture).

### 3. Our meshes have no UVs → triplanar sampling

The SDF meshes (`paper/sdf.ts` → `surfaceNets`) have positions and normals only. Sample the textures **triplanar**
in object space (rest pose, like `tileMaterial.ts` already does, so skinned parts stay glued):

- Project onto the three planes: `uvX = pos.zy`, `uvY = pos.xz`, `uvZ = pos.xy`, times `1 / STRIP_TILE` (world size
  of one texture tile, ≈0.25–0.35 model units for the fox, so a strip is ~1/15 of the head). Keep **v = +y** on
  the X and Z planes so strips hang down; the Y plane (tops) can use `pos.xz`.
- Weights `w = pow(abs(n), 4)` normalised (sharper blend = fewer smeared zones).
- Color/AO/alpha: blend the three samples by `w`.
- **Normals:** don't blend normal-map RGB naïvely. Use the whiteout/"reoriented" triplanar blend: for each plane,
  swizzle the tangent-space normal into object space around that plane's axis, add it to the geometric normal, then
  blend by `w` and normalize (see Ben Golus, "Normal Mapping for a Triplanar Shader").
- Implement via `onBeforeCompile` on `MeshStandardMaterial`: pass rest-pose position/normal as varyings, then
  replace `#include <normal_fragment_maps>` (perturb `normal`) and multiply AO into
  `reflectedLight.indirectDiffuse` / diffuse after `#include <aomap_fragment>` (or just into `diffuseColor.rgb`,
  factor ≈0.75, like the Blender multiply). Keep the existing band color lookup from `tileMaterial.ts` as the color
  source — this technique only replaces the *tile mosaic relief*, not the colors.
- Normal strength on the base: low (≈0.3–0.5). The video found full strength too harsh.

### 4. Shells: fluffy layered edge

- 2–3 extra meshes sharing the body geometry (or instances), each **pushed out along the normal** in the vertex
  shader by `k * SHELL_STEP` (`SHELL_STEP ≈ 0.012–0.02` model units; k = 1..N). For skinned bodies do it after
  skinning (`#include <skinning_vertex>` then offset `transformed` by the skinned normal).
- Same triplanar color × AO, **no normal map**.
- Alpha from the strip height with a ramp: `alpha = smoothstep(t0, t1, h)` where `t0` rises with k (outer shells
  keep only the brightest, free ends of the strips). Also offset each shell's texture a little downward (strips on
  outer layers hang lower) so layers don't align exactly.
- Material: `alphaHash: true` (three.js r154+; equivalent to Blender's Alpha Hashed — no sorting problems, a little
  noisy, looks like paper fibres), `transparent: false`, `depthWrite: true`. Alternative: `alphaTest` with a hard
  cutoff (crisper, more "cut paper").
- Performance: N shells = N extra draws of the body; 2–3 is cheap for a handful of animals.

### 5. Knobs to expose (one object per model/view)

`stripTile` (texture world size), `normalStrength`, `aoStrength`, `shells` (count), `shellStep`, `shellCut`
(`t0`/`t1` ramp), `hashed | cutout`. Everything else stays as today (band colors, eyes, flaps are optional now —
the shells replace most of what the paper flaps were doing).

### What we ended up with

In the prototypes the **base alone** (strip texture, normal + AO, triplanar) reads best: face-on it already looks
like layered paper. Shells over it read as a second, floating layer, and edge-on each shell collapses into a thin
dashed line beside the body (the usual shell-fur limit). They are off by default (`shells: 0`); when on, they fade
out as the surface turns to the camera (`shellFace`). For a fluffy outline, use real cards at the silhouette
instead (`?flaps=1`, the outline flaps from `paper/flaps.ts`).

### Relief on the mosaic instead (`?paper=relief`)

The strip texture's squares came out bigger than the mosaic tiles, and the mosaic's size reads better. So the same
idea (a normal map for relief plus a little shadow) is also built straight into the mosaic shader
(`paper/tileMaterial.ts`): no texture, the height is worked out per tile from the tile's own local coordinates, so
every bump is exactly one mosaic square. Each tile is a small plate lifted at its bottom lip and tucked under the row
above (`lift`), with rounded edges (`bevel`) and a soft shadow under the lip above (`lipShadow`); `relief` is the
normal strength. Knobs work the same way: `&knobs=relief:0.7,bevel:0.15`.

### Pitfalls

- A non-tiling texture shows seams every `stripTile`; always draw wrapped.
- Mipmaps on the normal map are essential or it shimmers; `anisotropy` 8 helps at grazing angles.
- Triplanar on thin parts (ears, tail tips) can smear where two planes blend — sharpen the weights there.
- `alphaHash` + `flat` renderer tone mapping: fine; but don't also set `transparent: true`.
- **Shells floating off the body.** Keep the total shell extent to ~⅓ of a strip's height (fox: 3 × 0.006), let
  each shell sag down a little instead of only pushing out along the normal, and fade shells where they are seen
  edge-on — otherwise the silhouette shows loose slivers standing off the body sideways.
- **Don't use `alphaToCoverage` on the shells.** On Chrome/Metal it draws light seams wherever one shell's cut edge
  overlaps another's. Plain `alphaTest` is clean; at 2× pixel ratio its edges are fine.
- **Use rows, not columns.** Lay strips out in horizontal rows with each row's joins offset (like bricks, or fringe
  glued in bands). Columns with a per-column phase make the column gaps continuous lines: grooves on broad
  surfaces, and rings around anything long, like a snout or tail.
- **Top/bottom projection.** Have the strips on up/down-facing surfaces hang off each side of the midline (v toward
  z = 0), so rows run along the body. With v along x, the rows cut across a snout and read as rings.
- **Soft normals.** Blur the height a few more pixels before Sobel and keep the slope modest; razor-thin edges
  turn into bright rims that sparkle at a distance.
- **Opaque canvas.** Shell fragments keep alpha < 1; with a transparent canvas (`gl.alpha`, the default) the page
  shows through them. Use `gl={{ alpha: false }}` and a scene background.
- Keep the fox's current route rendering available for comparison (e.g. `?paper=tiles|strips`).
