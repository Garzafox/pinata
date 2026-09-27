# Parque Fundidora: the real park as the game's world

Step 1 of the build order in [`docs/game-vision.md`](../../game-vision.md) §4, "Walk the park": the gardener walks out of
the home plot into the real Parque Fundidora, laid out from OpenStreetMap and satellite imagery. The research it builds on
is [`docs/reference/places/fundidora/README.md`](../../reference/places/fundidora/README.md) (offsets there are metres
east/north of Horno 3).

## Decisions (with the user, 2026-09-26)

| Question | Decision |
| --- | --- |
| Home plot | **The north-west meadow** by gate A3 (research §3 #2). **Zona Oriente stays free**: the user has plans for it. |
| How much is walkable | **The whole main body** (the OSM park polygon east of Av. Fundidora, about 85 ha), streamed in chunks. |
| Scale | **Real scale, 1:1, in metres.** No rescaling of anything referenced. Travel time is solved by **riding the caballo**, in its own spec right after this one (not fast travel). |
| Landmarks | **Heroes + extruded**: four hero landmarks modelled in code as papercraft (Horno 3, the chimneys, Nave Lewis with its dome, Arena Monterrey); every other building raised from its real footprint. Looks are settled in prototype rounds. |
| Trees and lawns | **Both**: traced from satellite as the base, a hand-edited layer on top. |
| The edge | **Fence and paper skyline**: the real fence and gates stop the gardener; avenues as paper strips, a ring of low paper city blocks, the mountains at their real bearings. Zona Oriente behind a restoration fence. |
| Approach | **A new route with the plot inside**: `/prototype/parque`, reusing the jardín's parts; `/prototype/jardin` stays as it is until the two merge. |
| Attributions | Kept in **`docs/credits.md`** for the finished game's credits screen, not shown on the page. |

## 1. Scope

**Route and space.** `/prototype/parque` (`ssr: false`), the perf panel always on. Real scale in metres, **north is −z,
east is +x**. The world origin is **the plot's centre**, so the jardín's code (heightfield, ground paper, grass, lights,
gardener, camera) works unchanged; the park data is translated so the plot lands in the meadow, about 160 m west and 550 m
north of Horno 3, on open lawn clear of the S-shaped path: `build-park.mjs` picks the nearest clear 26 m square to the
meadow's centroid, checked on the debug map in build step 1 and overridable (`PLOT_SEED` in `scripts/parque/site.ts`).
The camera starts behind the gardener looking south-east, toward Horno 3 and the Cerro de la Silla.

**In:**

- The whole main body walkable (the fence polygon east of a cut 520 m west of Horno 3; the tail is west of it), bounded by the park fence and its gates (A3, A4, A5, A6, A7… drawn open, but the walkable area stops at them: they lead
  nowhere yet). Zona Oriente behind a restoration fence; the Santa Lucía tail visible beyond Av. Fundidora, not walkable.
- The ground: lawn in the jardín's paper (Briznas on a desktop, Flecos on a phone, as `/prototype/jardin` picks them);
  the real paths, the Boulevard Acero loop and plazas as paving; Lago Aceración and the fountains as water; trees where
  the satellite shows canopy, adjusted by the hand layer. The park is nearly flat, so the ground is flat with gentle
  undulation, except the lake basin.
- Buildings: the four heroes, and every other building extruded from its OSM footprint, with heights from a hand table.
- The edge: avenues (Madero, Fundidora, Constitución, Colón) as paper strips, a ring of low paper city blocks about
  300 m deep, and the Silla (SE, 7 km), the Sierra Madre (SSW–SW, 11–12 km) and the Mitras (W, 13–16 km) as horizon
  silhouettes at their real bearings (research §4.2).
- The plot in the meadow, holding a **fixed preset garden** (a pond, cempasúchil, a tree, a nopal) in the jardín's
  ground.
- The gardener walks (WASD, tap) and runs (shift). A debug key (F) flies the camera high and fast, for checking the whole
  map.

**Out** (later, each on its own):

- Riding the caballo: the next spec.
- Editing the plot and the attract loop on this route: they stay on `/prototype/jardin` until the pages merge. This build
  never edits `Garden.tsx`.
- Piñatas roaming the park, night, building interiors, anything in Zona Oriente, the Santa Lucía tail as walkable ground.

## 2. The park data, made once by scripts

Two Node scripts in `scripts/parque/` write data files that are committed; the page never calls OpenStreetMap or the
imagery server.

### 2.1 `build-park.mjs`: OpenStreetMap → `src/pinata/prototype/parque/data/park.json`

- **Inputs:** the existing `docs/reference/places/fundidora/osm.json`, plus a second saved Overpass pull,
  `docs/reference/places/fundidora/edge.json`, for what lies outside the park polygon: Arena Monterrey, Cintermex, the
  bounding avenues and the building/block outlines in a ring about 300 m out (the query goes in the research README's
  §1.2 next to the first).
- **Processing:** clip park features to the park polygon (way 30987006) and edge features to their ring; project
  lat/lon to metres with an equirectangular projection about the plot centre (centimetre error at this size); simplify
  lines and polygons (Douglas–Peucker, ~0.5 m).
- **Output** (plain arrays, under ~500 KB; the trees alone are ~150–200 KB):
  - `paths`: centre line, width by type (footway ~3 m, pedestrian ~5 m, service and the Boulevard Acero ~7 m, steps
    ~3 m), surface (`paved` / `gravel`); pedestrian areas as polygons.
  - `water`: polygons with holes (the lake's two islands), with a depth.
  - `buildings`: footprint, height, kind (`hero:<name>` / `extruded` / `canopy` for the gate roofs).
  - `points`: chimneys (OSM's 6 plus the 7th from the official map, research §2.4), gates A1–A10, fountains.
  - `outlines`: the fence (the park polygon), the walkable boundary, Zona Oriente's outline.
  - `trees`: see 2.3.
- **Heights:** OSM has almost none. A hand table, `scripts/parque/heights.ts`, keyed by OSM id: Horno 3 ~70 m, chimneys,
  Nave Lewis, the Auditorio, Arena Monterrey, Casa Rosa…, from the research where it has figures and sensible guesses
  where it doesn't; everything else defaults by footprint area (small pavilions ~4 m, halls ~12 m).

### 2.2 `trace-cover.mjs`: satellite → `src/pinata/prototype/parque/data/cover-traced.png`

- Downloads the Esri World Imagery tiles over the park polygon's bounding box and a 60 m margin (the tail too) at zoom 18 (~0.6 m/px) into the session
  scratchpad, never the repo. Only the derived classification is kept.
- Classifies each 2 m cell by colour into `canopy`, `lawn`, `dry` (tan grass), `paved`, `water`; cleans it up with a
  majority filter (fill small holes, drop specks).
- Writes one single-channel PNG, about 1115 × 670 px (`cover-traced.png`, with its rectangle in `cover-traced.json`).
  `build-park.mjs` applies the hand layer to it and writes the `cover.png` the page reads.

### 2.3 The hand layer, and trees

- `scripts/parque/edits.ts`: a typed list of shapes applied over the cover at build time, in order, in metres from the
  plot: `clear` (trees out), `lawn` (everything → lawn: the plot and its surroundings), `grove` (→ canopy), `sightline` (a
  corridor cleared of trees: the garden to Horno 3). Editable by hand, reviewable in diffs.
- Trees are scattered at build time by Poisson-disc sampling over the edited canopy (denser where the canopy is solid),
  with a kind by place: **sabino** within ~15 m of water, **encino** and **anacahuita** in the woods, **palo verde** on
  lawn edges (research §5.1). Written into `park.json` as position, kind and size. The kinds' papercraft models are settled
  in a look round.

### 2.4 Checks and credits

- `scripts/parque/check.mjs` asserts known facts from the research, each within 10 m (or 10 % for areas): Horno 3 → Nave
  Lewis, Horno 3 → the lake's centroid, Horno 3 → gate A3, the lake's area (~2.03 ha), the park polygon's area (~108 ha).
- `docs/credits.md` lists every source to credit in the game: "© OpenStreetMap contributors" (ODbL), Esri World Imagery
  (and its providers), iNaturalist where species lists were used, and the official park map as reference.

## 3. How it's drawn, and the phone budget

**Chunks.** The map is cut into 64 m chunks (about 19 × 13 over the main body, plus the edge ring). Each chunk has three
levels by distance from the camera, with a few metres of hysteresis so they don't flicker:

| Level | Distance | Drawn |
| --- | --- | --- |
| near | < ~90 m | ground with the full paper pattern, grass tufts (the jardín's tuft, in a window round the gardener), full papercraft trees, buildings in full |
| mid | 90–300 m | no tufts, lighter trees (a few crossed paper cards), buildings without trim |
| far | > 300 m | trees merged into clumps per chunk, buildings as plain paper prisms; the heroes keep a simplified far version so they read from the meadow |

**The ground in one pass.** A ground-map texture at 1 m/px, built at load from `cover.png` with the paths and water
rasterised in, drives one shader: lawn, paving, gravel, dry grass, soil under trees, water edges. The patterns are the
jardín's own (`jardin/leafGround.ts`), with paving and gravel added. Paths are painted into the ground, not separate
meshes. Outside the ground map (the city ring) the ground is plain grey card. The lake is carved into the ground with the jardín's water surface on it. The plot's heightfield sits in a hole
in the park ground and meets it at its edge, the way `jardin/skirt.ts` meets it today.

**Draw calls.** Trees instanced per kind and level (~6 calls), extruded buildings merged per chunk, each hero one mesh,
the edge city one merged mesh, the mountains as today's horizon silhouettes.

**Shadows.** The sun's shadow map follows the gardener (`Lights`' `follow`), covers ~60 m and redraws only on change (the
phone session's `ShadowMap`); nothing beyond casts. The gardener keeps its blob shadow.

**Budget** (iPhone 14 Pro, measured with the perf panel and a `?bench=1` walk of the park): **≤ ~300k triangles,
≤ ~120 draw calls, ≥ 45 fps while walking.** Fog hides the far edge.

**Walking.** Walkable is the park polygon minus buildings and water: a 2D collision grid from the ground map, no physics
engine. The gardener's fixed `REACH = 60` is replaced on this route by that grid, through optional props on `Gardener`
(the ground height and passability): backwards-compatible, the jardín passes nothing and keeps its behaviour.

**Deviations from this section, as built.** Buildings are one merged mesh at every distance, not per chunk. Far trees are
individual 4-sided instances, not clumps per chunk. The heroes have no far version yet. The fence runs continuously
across the gates. Tree meshes aren't frustum-culled. The look rounds should hold far trees to about 15 triangles or
fewer each, or make them per-chunk clumps.

## 4. Build order, look rounds and testing

Each step is playable before the next, and each is committed with the user's verdict in the message.

1. **Data**: both scripts, `heights.ts`, `edits.ts`, `check.mjs`, `docs/credits.md`. To look at: a top-down debug map
   (`?map=1`) of paths, water, buildings, cover and trees in flat colours, to compare with the satellite view and pick the
   plot's exact spot.
2. **Walk the flat park**: the route, chunks and levels, the ground from the ground map, the collision grid, the
   gardener, the fly key, the edge and the mountains; buildings as plain prisms, trees as placeholder cones. Perf is
   measured on a phone before any look round.
3. **Look round: trees**: 2–3 structurally different papercraft tree styles on `?variant=` (← / →), with their mid and
   far levels.
4. **Look round: extruded buildings**: e.g. card walls with painted brick and windows vs layered cut paper vs corrugated
   card.
5. **Look round: paving and water**: paving and gravel patterns beside the lawn, the lake's shore.
6. **Heroes, one per round**: Horno 3, the chimneys, Nave Lewis with its dome, Arena Monterrey; each with variants and a
   far version.
7. **The plot**: its preset garden and the seam where it meets the park.

**Testing.**

- Data: `node scripts/parque/check.mjs`.
- Headless: a playwright script (adapted from the jardín's) loads the route, walks a fixed route from the meadow past
  Nave Lewis to the lake, flies over the whole map, records fps / triangles / draw calls per leg, and screenshots fixed
  viewpoints (the meadow looking SE to Horno 3, the lake, the fence at gate A3, high over the park).
- Phone: `pnpm test:phoneLAN`, then `?bench=1` on the park route.
- Types: `npx tsc --noEmit` (only this work's errors count; other sessions' may be present).

**Working alongside the other sessions.** New code lives in `src/pinata/prototype/parque/`, `scripts/parque/` and
`src/routes/prototype.parque.tsx`. The jardín's modules are imported, not changed, except for small backwards-compatible
hooks (the `Gardener` props above), made after checking with whichever session has uncommitted work in that file. Commits
stage only this work's hunks.

## Implementation plan

[`docs/superpowers/plans/2026-09-26-fundidora-park.md`](../plans/2026-09-26-fundidora-park.md) covers build steps 1–2 and
the phone benchmark; the look rounds (steps 3–7) each get a short plan of their own when they start.
