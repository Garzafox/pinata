# Parque Fundidora: ground, paths and water that hold up from afar

Date: 2026-09-29. Follows the park spec (`2026-09-26-fundidora-park-design.md`) and the tree impostors (39fd474).

## Why

After the tree impostors, the user flew over the park and said the trees look great. They asked for "similar tricks" for
the ground, water and roads, so that these "look good and consume less memory". They then made the target clear: "I was
meaning more the low res when looked from far away".

What the fly-over shows today (`/prototype/parque`, F):

- **Lawn:** it fades into one averaged green, mottled by noise (`jardin/leafGround.ts`: `far` and `fade`). The Briznas or
  Flecos paper, the soil under trees, and the dry straw all vanish.
- **Paths and avenues:** they become plain bands of one colour. The cut stones fade with the lawn. The edges come from a
  1 m texture that is mip-blurred with distance, so paths look soft and wide.
- **Far ground:** it is lit as if perfectly flat (the far chunk mesh has straight-up normals), so the park's gentle rolls
  and the lake basins lose their shape.
- **Water:** one flat, translucent blue sheet (`parque/water.tsx`). The lake bed and the paths painted under it show
  through as green blobs and white lines. From afar it doesn't read as water.

Memory today:

| What | Size |
|---|---|
| Ground map, 1 m RGBA (2232 × 1346) | 12 MB, ~16 MB on the GPU with mips |
| JS copy of the ground map | 12 MB |
| Walk grid | 3 MB |
| Cached, merged chunk geometries (`ground.tsx`, up to 400 × ~65 KB) | ~26 MB |
| **Total** | **~57 MB** |

The chunk re-merge on level changes is also a likely source of hitches.

## Goal

Far ground, paths, avenues and water keep the character they have up close, all the way to the fog, the way far trees
do now. The memory total for the ground drops to 24 MB or less (from ~57 MB), and nothing is rebuilt as the camera moves. This is judged by the user from the fly-over and from third
person. Three looks are offered to pick from.

## Design

### 1. Line, area and height maps (replace the 1 m ground map)

Built in the browser from `park.json`, the cover classes and the landmark pads, then uploaded. The JS keeps only what the
CPU needs. All three are pure functions, so `check.mjs` can test them in Node.

- **Lines map:** RGBA8 at 2 m per texel over the map rectangle.
  - **R:** distance to the nearest path centreline, 0–16 m
  - **G:** that path's half-width, 0–8 m
  - **B:** distance to the nearest avenue centreline, 0–16 m
  - **A:** that avenue's half-width, 0–16 m

  A path's edge is where the distance equals the half-width. Distance to a line interpolates exactly between texels, so
  3 m paths stay whole at 2 m per texel, where a signed distance field would lose them.
- **Areas map:** RGBA8 at 2 m.
  - **R:** signed distance to plazas and parking, ±16 m
  - **G:** signed distance to the shore, ±16 m, with islands as holes
  - **B:** dry grass
  - **A:** tree shade, the satellite trace's own soft classes
- **Height map:** R16F at 2 m over everything drawn (`park.bounds`, the city ring too). It holds the final ground: the
  gentle roll, the water basins (from the shore distance), and the landmark pads (`height.ts`: `heightFn(water, pads)`,
  from `faa5696`).
  - The CPU samples the same half-float values bilinearly, so the GPU mesh and everything standing on the ground (the
    gardener, the trees, the grass, the buildings) agree to under 2 cm.
  - Within 31 m of the plot's centre, the jardín's hills stay on the CPU (the plot, the collar), as now.
- **Crisp edges at any distance:** the shader turns each distance into an edge with `fwidth` anti-aliasing, as the tree
  grout does, so edges stay one crisp line near and far instead of mip-blurring. Mips are generated. At the mip level a
  pixel falls on, a distance stays a distance, and the edge softens by at most about a pixel.
- **Avenues:** now drawn by the ground shader. The flat grey strips in `edge.tsx` go.
- **CPU side:** `GroundMap` keeps its API (`sample(ch, x, z)`, `walkable`, `contains`) and its channels.
  - Channel 0 (paving) and channel 3 (water) are coverage computed from the distances.
  - Channels 1 and 2 come from the areas map.
  - The walk grid is packed to 1 bit per metre (about 0.4 MB).
  - Nothing else stays in JS.

### 2. Far swatches: the impostor trick for the ground

The near ground is procedural paper per pixel (Briznas or Flecos leaves, soil, straw, cut stones). With distance it
aliases, so today it fades to a flat colour. Instead, like the tree impostors, we photograph it.

- **At load, after the first paint,** the real near shader (`leafMaterial` with the park patch) is rendered on a flat
  quad into small tiling swatches, one per surface:
  - lawn
  - dry grass
  - shade under trees
  - path (the chosen look's paving)
  - avenue
  - shore sand

  They go into one atlas of 256² swatches with mips. Lit flat, like the impostor albedo bake, so the scene's lights and
  Cielo's time of day light them as they do everything else. Budget: 2 MB or less.
- **Beyond a band** (start at about 40–70 m, tuned so the hand-over can't be seen), the ground samples its swatches, mixed
  by the edge and cover maps. It no longer fades to the averaged green. The mips carry the texture's character to the
  horizon.
- **The band** is a smooth blend by distance, not a dither. It is the same surface photographed, so a blend doesn't
  double anything.
- **Repetition:** swatches are sampled at two scales, rotated per cell by a hash, and modulated by a very low-frequency
  macro tone (mowing-stripe-like bands on lawns, a patchy tone on dry grass), so the far lawn reads as a real lawn and not
  a repeating tile or noise.

### 3. The ground mesh: one grid, reused (geometry clipmap)

- A small grid (for example 64 × 64 quads) is drawn in about 5–6 nested square rings, each twice as coarse as the one
  inside it (1 → 32 m cells). It is centred on the camera and snapped to each ring's own step, so vertices don't swim.
  One `InstancedMesh`, or one mesh per ring: 1–6 draw calls.
- **Vertex shader:** reads the height from the edges map, and blends each ring's outer edge into the next ring's
  positions (CDLOD-style morph), so there are no cracks and nothing pops.
- **Per-pixel normals** from the height map's differences, so far ground is shaded by its real shape. That fixes the flat
  lighting.
- **The plot and the collar stay as they are** (CPU meshes, the jardín's heightfield). The clipmap leaves a hole over the
  collar's square (the origin chunk), discarded in the vertex stage, with a skirt or overlap so no sky shows at the seam.
- **Taps to walk:** the ray is marched against `height(x, z)` on the CPU (a coarse step, then a bisection), replacing
  the mesh raycast. The plot keeps its own.
- **Shadows:** the rings receive shadows. They don't cast; the ground doesn't today either.
- `chunks.ts` and `levels.ts` stay for the trees (`Trees` reads `levels`), until the trees stop needing the chunk
  levels. The ground no longer uses them. `ground.tsx` is replaced, and its chunk cache goes.

### 4. Water

- **Opaque,** with a basin colour baked into the shader, so the lake bed and painted paths no longer show through.
- **From the shore distance (B):**
  - a light shore band, with a thin foam line at the edge
  - colour deepening toward the middle
- **Ripples:** two scrolling normal-noise layers in world space (on `CIELO.uniforms.uClock`), faded by `fwidth`, so far
  ripples turn into soft glints and not noise.
- **Sky reflection by Fresnel:** at grazing angles the water takes the sky's colour. Use three's `fogColor` for the
  horizon and a zenith tint from `uNight` and `uShade`. So from afar, water glows with the time of day: gold at golden
  hour, deep blue at night, and it catches the sun's highlight.
- One mesh, one draw call, as now. No render-to-texture reflections.
- The ground's own shore sand (leafGround) stays at the water line.

### 5. Three looks (`?look=A|B|C`)

A look is a set of path, avenue and water treatments on the same maps. It is a small shader-chunk module per look under
`parque/looks/`, and the far swatches are baked from the chosen one.

- **A, today's, sharpened:**
  - paths: cut stones with a crisp edge
  - avenues: grey card
  - water: blue with the shore band
- **B, cut paper:**
  - paths: card strips with a thin darker kerb line and a soft shadow step at the lawn's edge
  - avenues: darker card with a dashed centre line
  - water: layered paper bands, darker toward the middle, with drawn ripple lines
- **C, inked:**
  - paths and avenues: kraft paper with hand-inked outlines
  - water: layered tissue with inked ripple lines, like the medusa's tissue mode

Each look is shown near (third person on a path by the lake), far (the fly-over at a grazing angle) and **top-down**
(straight down from about 150 m over Lago Aceración and the round plaza south of it, the user's own view on 2026-09-29, where
the ground, paths and water read as flat colour beside the detailed trees), at 12:00 and 18:30. The user picks
or mixes, and the default switches to the pick. Lawn, dry grass and shade stay as they are (Briznas or Flecos). Only
their far version changes, in part 2.

### 6. Budgets and invariants

- **Memory for the ground, water and maps** (GPU plus retained JS): 24 MB or less, down from ~57 MB. (Revised when planning:
  a signed distance at 2 m can't hold a 3 m path, so paths and avenues are stored as the distance to their centreline plus
  their half-width (four channels), and the height needs its own half-float map over the whole drawn area (the city ring
  too), about 3 MB, so the GPU and CPU agree exactly; the first estimate of 8 MB assumed three channels at 2 m.) Measured and reported
  (`renderer.info.memory` plus sizes).
- **Ground triangles:** the user's perf panel showed the ground at 72k triangles (45% of the frame) in that top-down view.
  The clipmap draws 45k or fewer in any view.
- **Phone budget unchanged:** ≤ 300k triangles, ≤ 120 draw calls. Desktop 60 fps on `node scripts/parque/walk.mjs --bench`,
  with p95 no worse than today's 18 ms. The ground's draw calls go from 4 to 6 or fewer.
- **No hitches from the ground** while walking or flying. The bench's worst frames are reported, before and after.
- **Everything stands where it stood:**
  - trees, grass, buildings, the landmark pads and the gardener's feet within 2 cm of the new ground
  - `walkable` unchanged along `walk.mjs`'s routes
  - `check.mjs` gains checks for these
- **The plot seam** (collar and heightfield) is unchanged and shows no gap from any camera angle.
- **Time of day:** every new shader takes the scene's lights and fog, and CIELO's uniforms where named. Checked at 12:00,
  18:30, 20:00 and 23:00.

## Order

1. **Maps:** the edge and cover maps, the `GroundMap` API on them, freed copies, and look A's paths and avenues drawn
   from distances. `check.mjs` covers placement.
2. **Water:** the new water, look A.
3. **Far swatches:** the bake and the band.
4. **Clipmap:** the ground as one reused grid, and taps by ray-march. This is the memory and hitch win.
5. **Looks B and C:** the variant round, which ends with the user's pick.

Each step lands as its own commit, with before and after shots (near, fly-over and top-down) and the bench.

## Files

- **New** under `src/pinata/prototype/parque/`:
  - `fields.ts` (the pure distance, SDF, encoding and height builders)
  - (the maps, their textures and the CPU sampler stay in `groundMap.ts`, rewritten)
  - `clipmap.tsx`
  - `groundFar.ts`: the swatch bake
  - `looks/{a,b,c}.ts`
- **Rewritten:** `groundMap.ts` (same API), `groundMaterial.ts`, `water.tsx` and `ground.tsx` (becomes the clipmap).
- **Adjusted:** `Park.tsx`, and the route (`look` search param).
- **Coordinate with the landmark session**, which also edits `load.ts`, `height.ts`, `buildings.tsx` and `Park.tsx`
  (Horno 3's pad and zone). Commit only this work's hunks, never theirs. The height map must be rebuilt when landmarks and
  pads change.
- **Not touched:** `jardin/`, `paper/`, `cielo/`, `edificios/` and `arboles/`. The park patches `leafMaterial` through
  `onBeforeCompile` with anchors that throw if missing, as it does today. Leave `skyline.tsx` alone.

## Out of scope

- Real planar or screen-space reflections, and water refraction.
- The plot's own ground.
- New lawn styles.
- Park lamps at night.
- Any change to the trees (`Trees` keeps reading `levels`).
