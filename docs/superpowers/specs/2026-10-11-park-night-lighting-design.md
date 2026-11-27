# Parque Fundidora at night: lamps, a light map, and trees that read in the dark

Date: 2026-10-11. Follows the park spec (`2026-09-26-fundidora-park-design.md`), the far-ground spec
(`2026-09-29-park-far-ground-design.md`) and the landmarks' night plans (`edificios/fx/night.ts`, `fx/lamps.ts`).

## Why

The user asked to "add lighting to the park at night" and "make the trees look good". At 22:00 on
`/prototype/parque?time=22` (fly-over, F):

- **The landmarks are lit.** Each has its night plan (floodlights, windows, its own plaza lanterns), and they read well
  from afar.
- **Everything between them is dark.** Lawns, paths and the lake get only the moon. No lamp stands on any paseo. OSM has
  no `street_lamp` nodes to place from.
- **The trees are black blobs** in the photo look and flat dark green in the storybook look (N). Nothing catches the
  moon, and nothing lights them from below.
- **The trees already cost most of the frame:** 611k of 789k triangles (77%) in the fly-over. Anything added must be
  cheap per tree, not per light.

Of three approaches (A: real point lights only; B: a painted light map only; C: both), the user chose **C**. They also
chose the night's mood: **"real, a bit brighter"**.

## References

Saved in `docs/reference/places/fundidora/images/night/` (CC BY-SA 4.0, credits and geotags in `CREDITS.md`):

| Photo | Where (park metres) | What it shows |
|---|---|---|
| `commons-noche-1.jpg` | (15, 516), the rail-track path NE of Casa Rosa | one white globe lamp on a slim post, dark between lamps |
| `commons-noche-8.jpg` | (−286, 668), the stepped plaza where Canal Santa Lucía ends | a row of trees, whole crowns full of warm string lights, warm paving |
| `commons-noche-9.jpg` | (−342, 673), the canal's end basin with the Crisol | string-lit trees on the shore, their reflections, low markers on the edge |

Linked only (all rights reserved): the Flickr search "parque fundidora noche" shows trees uplit from ground spots in
front of Horno 3 and by the Crisol, and sodium-orange lamps in older photos. In 2024 the park replaced 1,500 lamps
with LED (Publimetro, 2025-05-25), so today's path light is white. Luztopía, the Christmas light festival, is seasonal
and out of scope.

So the real night is a few bright clusters (the landmarks, the Santa Lucía arrival) joined by pools of white lamplight
along the paths, with dark lawns and silhouetted trees between them.

## Goal

Walking or flying the park at night, every path reads as lit, and you can always see where you're going. The Santa
Lucía arrival glows like photos #8 and #9. Every tree crown reads against the sky. Nothing pops, flickers or swaps
visibly in motion, from the gardener's view or from 400 m up. The cost is at most +1 ms a frame on desktop in the
fly-over, and the phone keeps its current frame rate. The user judges from the park at 22:00 in both night looks,
against the three photos at their geotags.

## Design

### 1. The lights: a list made at load

A new module, `parque/night/lights.ts`, turns `park.json` into one typed list of lights, made once at load
(deterministic, seeded like the trees):

```ts
type ParkLightKind = 'path' | 'edge' | 'string' | 'up'
interface ParkLight { kind: ParkLightKind; x: number; z: number; y: number; radius: number; color: number; on: number; tree?: number }
```

`on` is the switch-on point in the dusk (`uNight`, 0.25–0.45), jittered so the park lights up in a cascade like the
landmarks. `tree` is the index into `park.trees` for `string` and `up`.

| Kind | Placement | Look |
|---|---|---|
| `path` | every 24 m along `footway`, `pedestrian` and `service` paths (~32 km, so ~1,300 lamps; the real park has ~1,500), alternating sides 0.8 m outside the path's edge; skipped inside a landmark's `covers()`, in water, on `steps` (a lamp at the top and the bottom instead), and within 10 m of another lamp where paths meet | white globe on a slim post, 4.5 m; cool LED white `#e8f0ff`; pool radius 9 m |
| `edge` | every 6 m along the shore of Canal Santa Lucía and the Crisol basin (the water rings within 120 m of photo #9's geotag), and along Lago Aceración's paved edge | a 0.5 m marker post, warm `#ffcf8a`, pool radius 2.5 m |
| `string` | the trees within 8 m of the plaza's steps and the basin's shore, inside a 90 m circle round (−310, 670) (photos #8, #9); about 20–30 trees | bulbs through the crown (§3); warm `#ffd9a0`; glow radius = the crown's |
| `up` | 2–4 trees at each landmark forecourt that has a gate or plaza in front (Horno 3, the Crisol, Nave Lewis): the nearest trees to its entrance points | a ground spot at the trunk; warm white `#fff1d6` |

Placement rules live in pure functions with unit tests (`lights.test.ts`):
- spacing holds along every path
- no lamp in water or inside a landmark
- no lamp on the path itself (it's always outside the path's half-width)
- no lamp closer than 1.2 m to a tree's trunk
- the same `park.json` always gives the same list

The lamp posts are walk obstacles (thin circles in the walk grid, as the bollards are).

### 2. The lamp heads and posts

`parque/night/Lamps.tsx`: the posts and globes as two `InstancedMesh`es, in the house style (L's mosaic from
`edificios/kit/mosaic.ts`, the post dark steel, the globe matte white paper). The globes' emissive rises with each
lamp's `on` against `uNight`, with a short flicker when it switches on (as `fx/night.ts` does).

Far away, a lamp is a halo. One `Points` draw with a soft round sprite, sized in screen pixels (2–5 px) and faded with
the fog, so the paths sparkle from the sky. There is no bloom pass in the park and none is added.

Landmark yards keep their own lanterns (`fx/lamps.ts`); the park's lamps stop at the yard's edge.

### 3. The light map (B: the painted light)

`parque/night/lightMap.ts` draws every light into one world-fixed texture over `park.map`. It uses 2 m texels,
RGBA8, about 1116 × 673: ~3 MB, ~4 MB with mips. It's drawn once on the GPU at load (instanced quads with a radial
falloff, additive) and redrawn only if the list changes.

| Channel | Holds |
|---|---|
| R | the `path` lamps' white pools |
| G | the warm light: `edge` markers and the `string` trees' glow |
| B | the `up` lights' spots |
| A | the `on` time of the strongest light at the texel, so the cascade shows on the ground too |

A module-level uniform object, `NOCHE`, follows the `CIELO` pattern: a material does
`Object.assign(shader.uniforms, NOCHE.uniforms)` and pastes `NOCHE_GLSL`. That gives it `uLightMap`, `uLightRect`,
the colours, and `parkNightLight(worldPos, normal, heightAboveGround) → vec3 radiance`. The radiance is added to the
material's outgoing light as `albedo × radiance`. White and warm fall off with height above the ground: a path lamp
lights the path fully, a crown at 8 m about a third. Uplight is the opposite: it grows on faces that look down
(`normal.y < 0`) and fades over the tree's height. Everything is scaled by `uNight` and gated by each texel's `on`.

**Who reads the map:**
- the ground (`groundMaterial.ts`): paths, lawns, beaches
- the grass (`parkGrass.tsx`)
- the tree paper (`treePaper.ts`) and the impostors (`impostors.ts`, which already light with MeshStandardMaterial's
  chunks)
- the piñatas and the gardener, through one helper `withNightLight(material)` applied where their materials are made:
  `paper/stripPaper.ts`, `paper/flaps.ts`, the gente looks

Landmark materials don't read it; they have their own night. The water reads it with a mirrored sample for lamp
reflections later (§7), not in this pass.

### 4. The real light pool (A: up close)

`parque/night/LightPool.tsx`: on desktop, **6 `PointLight`s, always mounted** (so the shader's light count never
changes and nothing recompiles), with intensity 0 when unused. A few times a second, the pool takes the 6 lamps
(`path` and `up`) nearest the gardener within 30 m. A lamp coming in fades its light up over 0.5 s, and one going
out fades down. They cast no shadows.

**The hand-over:** `NOCHE.uniforms.uPoolLamps` (6 × vec4: x, z, radius, weight) masks each pooled lamp's own painted
pool out of the light-map sample, in proportion to the real light's weight. So the sum stays the same and nothing
brightens or pops as a lamp moves between painted and real. This is the same idea as the painted and real shadows'
hand-over in `sun.tsx`.

The real lights' colour, radius and falloff are fitted to the painted pool's profile, with a dev toggle
(`window.__parkNight = { pool: false }`) to compare the two.

On phones (`isPhone()`) the pool isn't mounted; the light map alone lights everything.

### 5. Trees at night

These go in this order, and the variant round comes before anything is placed in the park.

**5a. Moon rim, on every tree.** In `treePaper.ts` and the impostor shader: a cool rim, `#9fb4ff` in the photo look,
softer in storybook, on the crepe facing away from the camera toward the moon. Its strength is
`uNight × (1 − facing)²`, so crowns stand out against the sky. A uniform only, no geometry. It also applies to
`?trees=C`.

**5b. String-lit trees (the round).** On `/prototype/arboles?time=22`, three variants, each on all four kinds
(sabino, encino, anacahuita, palo verde):

- **A: warm-white bulbs** like photos #8 and #9. Many small bulbs (≈ 1 per 0.4 m² of crown surface) on the clumps'
  outer faces.
- **B: paper-lantern bulbs** in the piñata palette: fewer, larger, each a tiny folded lantern.
- **C: glowing crown.** Fewer, bigger bulbs, and the crepe itself glows warm from inside, like tissue over a lamp.

All three variants add the moon rim and the uplight, so they're judged together.

The bulbs are instanced emissive quads or spheres placed on the crown clumps' surfaces, from the data each tree's build
already has. Each tree is one `InstancedMesh` per bulb kind. The crown's glow is the light map's G channel in the
park, or a local uniform on the stage.

The round follows the usual loop: a full `localhost:3003` link per variant, and the user's pick ends it. "Go with X"
means the other variants are deleted.

**5c. In the park.** The picked string lights go on the `string` trees. Full trees get bulbs as built. The impostors
get a third atlas per kind (beside albedo and normal), **`lit`**: the bulbs' emissive, baked once with the others and sampled only for trees
flagged `string` (an instance attribute). That's ~25 trees, and the atlas costs ~2 MB with the existing atlas budget
raised to match. `up` trees get the light map's B channel; nothing else.

### 6. Looks and timing

- Everything is scaled by `CIELO.uniforms.uNight` and switches on in the cascade (each light's `on`).
- **Photo look (`uLook` 0):** the whites are cool LED, the string lights warm, the lawns between pools dark.
- **Storybook look (1):** every light is ~25% softer and warmer, and the moon rim is gentler. The storybook sky already
  lifts the dark.
- The panel's Dusk/Dawn buttons and T show the cascade. `?time=22` starts at night.

### 7. Out of scope (later)

- Lamps reflected in the water (photo #9's streaks): a water pass that samples the light map at the mirrored point.
  It's on the open list beside "fly-over water at 18:30 reads slate".
- Lamp shadows.
- Luztopía.
- Night in the garden plot (`/prototype/jardin`). The `NOCHE` helpers will work there when the garden gets lamps.
- Corrupted-zone lighting (build step 7).

## Perf budget

| What | Cost |
|---|---|
| Lamp posts + globes | 2 instanced draws holding only the lamps within 250 m (~200 of the ~1,300; ~85 triangles a lamp: a 6-sided post, a 60-tri globe, so ~17k); past 250 m only the halo `Points` (1 draw) |
| Light map | ~4 MB GPU, one extra texture fetch in ground, grass, tree and character shaders |
| Light pool | 6 point lights on desktop: their per-fragment cost on lit materials. This is the biggest item and is checked first on the bench |
| String bulbs | only on ~25 trees; one instanced draw per kind in view |
| Impostor `lit` atlas | ~2 MB, one fetch only for flagged instances |

**Targets:** +1 ms or less on desktop for the fly-over and the walk at 22:00, measured with `?bench=1` at night (the
bench gets a `time` option, since today it always runs at noon). The phone keeps its fps with no pool. The perf panel
(P) shows a `night` row.

## Testing

- **Unit:** placement rules (`lights.test.ts`); the light map's falloff and the pool's hand-over sum (painted + real
  equals painted alone, within 2%).
- **Motion:** `scripts/parque/motion.mjs` at 22:00. Walk a lit path and fly over at 400 m, checking for no pop as
  lamps join and leave the pool, no flicker on the halos, and no seams at the light map's texel edges.
- **Walk:** `scripts/parque/walk.mjs` still passes with the posts as obstacles.
- **Side by side:** renders from the three photos' geotags and headings, beside the photos, in both looks, sent to the
  user.

## Order of work

1. Moon rim on the trees (5a): the cheapest, and the biggest visible win.
2. The tree night round on `/prototype/arboles` (5b). The user picks.
3. The light list and its tests (§1), the lamp posts, globes and halos (§2).
4. The light map and `NOCHE` in the ground, grass, trees, impostors and characters (§3).
5. The real light pool and its hand-over (§4), on desktop.
6. String and uplit trees in the park (5c), including the `lit` atlas.
7. Bench at night, motion check, side by sides; then the user's review.

Other sessions edit `groundMaterial.ts`, `load.ts` and `parkGrass.tsx`. Commit those hunks only (`git apply --cached`
of a patch made against HEAD), as before.

## Revisions made while planning (2026-10-11)

These replace the sections they name. The plan (`docs/superpowers/plans/2026-10-11-park-night-lighting.md`) follows them.

1. **The cascade is by position, not stored (§1, §3).** Each light's `on` is `nocheOn(x, z)`: 0.25 at the Santa Lucía
   arrival (−310, 670), rising to 0.45 at 2 km. The park lights up outward from the canal. The shaders compute the
   same function, so the light map's A channel is free.
2. **The light map's channels (§3):** R holds the path lamps' pools, G the edge markers', B the uplights' spots, and A
   the string trees' glow. The glow doesn't fade with height, but the others do. The height above ground comes from
   `GroundMap`'s existing height texture. The map is painted on the CPU at load (≈1,300 small stamps; testable in node),
   not on the GPU.
3. **Who reads the map (§3):** every `MeshStandardMaterial` / `MeshPhysicalMaterial` in the scene. They're patched by
   one catcher (`NocheFrame`) that walks the scene before every render, rather than per file, so a material is patched
   before its first compile; a precompile catches its group first (`catchNoche`). Landmark walls near a path
   lamp catch its light too. Tree meshes (under a `perf: 'trees'` group) also get the moon rim.
4. **The real pool takes path lamps only (§4).** Uplights stay painted.
5. **Bulbs are one `Points` layer at every distance (§5c).** They're depth-tested against full trees and impostors
   alike, so there's no `lit` impostor atlas. Lamp posts are plain dark-steel `MeshStandardMaterial`s (at 12 cm thick
   the mosaic wouldn't show), like `fx/lamps.ts`.
6. **The hand-over is exact on the ground (§4, Testing).** On a 2 m map, bilinear sampling falls short of a lamp
   pool's peak by up to ~0.1 near its foot. So the painted white is not clamped after the pooled lamps' pools are
   subtracted: it can dip a little below 0 there, and the real light makes it back exactly. The shaders clamp only the
   total light at 0.

## Results (2026-10-11)

Everything in §1–§6 shipped except what's listed under "Open" below. `?bench=1` now honours `?time=` (the route's default is
still 12, so `?bench=1` alone is noon).

### Bench

Two rigs. **Pane:** the desktop app's browser pane (the baseline's rig, 800×600, vsync-capped at ~72 Hz, so p95 14 ms is
"every frame on time"). Only the noon run and the night meadow row finished unthrottled there: the pane drops to ~1 fps
whenever the session isn't on screen. **Chrome:** headless Chrome through `playwright-core` with Metal/GPU (the rig
`scripts/parque/walk.mjs` uses), 800×600, once with vsync (60 Hz cap) and then uncapped (`--disable-gpu-vsync
--disable-frame-rate-limit`), which shows the headroom the cap hides. The scripts live in the session's scratchpad, not in the repo.

**Pane, fps / p95 ms (baseline taken before any night code):**

| phase | baseline noon | noon now | night, meadow only |
|---|---|---|---|
| meadow | 75 / 14 | 74 / 14 | 73 / 14 |
| to Nave Lewis | 65 / 14 | 65 / 14 | not measured |
| to the lake | 70 / 14 | 68 / 14 | not measured |
| fly-over | 44 / 14 | 44 / 14 | not measured |

Noon now equals the baseline within the rig's resolution (fps within 2, p95 identical).

**Chrome, 60 Hz:** noon, night and night B all run 56–60 fps with p95 18 ms in every phase. This only says the cap holds.

**Chrome, uncapped, interleaved N C B N C B N C B N** (noon, night C, night B; 4 noon runs, 3 of each night look; per phase the
median over those runs; mean frame ms = 1000 / fps; p95 / p99 / worst in ms):

| phase | noon: mean, p95 / p99 / worst | night C | night B |
|---|---|---|---|
| meadow | 3.34, 6 / 8 / 127 | 3.55, 6 / 9 / 114 | 3.68, 7 / 9 / 240 |
| to Nave Lewis | 3.16, 4 / 8 / 244 | 3.86, 6 / 9 / 253 | 3.52, 5 / 9 / 382 |
| to the lake | 3.24, 4 / 8.5 / 283 | 3.47, 5 / 9 / 262 | 3.53, 5 / 9 / 312 |
| fly-over | 2.93, 4 / 8.5 / 245 | 3.32, 5 / 9 / 338 | 3.51, 5 / 10 / 344 |

- **Noise.** The noon runs alone span 2.50–4.35 ms in the meadow, 2.67–3.33 to Nave Lewis, 2.94–3.51 to the lake and
  2.85–2.94 in the fly-over, and drift upward over the session (noon run 1 is the fastest, run 4 the slowest). The first night
  run (C1) was +1.5 to +1.8 ms over its noon in all four phases, the others far less. The rig can't resolve ±1 ms; p95 and
  p99 are whole milliseconds. Two earlier pairs (uncapped, same rig) read +0.5 to +1.0 ms mean in one and none in the other.
- **Night C vs noon.** Point estimate, the median of three night runs against the mean of the two noon runs bracketing each:
  fly-over +0.4 ms mean, lake +0.1, Nave Lewis +0.7, meadow −0.1 (the medians of the tables above give +0.4, +0.2, +0.7,
  +0.2). p95 is one millisecond higher in three phases (4 to 5 or 6). Verdict: **at the +1 ms budget, within the rig's noise;
  these runs show no cost above 1 ms mean, but the p95 step of 1 ms can't be told from the noise.**
- **Night B vs C.** B is not cheaper: median mean +0.1 to +0.2 ms over C in the meadow, lake and fly-over (+0.2 in
  the fly-over), −0.3 to Nave Lewis; in the earlier pair B was slower in three of four phases (meadow ~+1.5 ms). Treat the two as equal
  within the noise, and B as no cheaper despite 3.1k bulbs against 12.9k.
- **Frame spikes.** There are 100–400 ms worst frames in noon and night alike (the baseline's worst was 988–2,122 ms
  from compiles in the pane), p99 is 8–9 ms at noon and 8–10 at night. So there's no claim of "no frame over budget": the worst
  frames are not clearly worse at night (fly-over 245 vs 338 ms is the largest gap; the lake is better at night), but three or four
  runs per look can't show it.
- **Draw and triangle drift since the baseline.** Noon now has more than the pre-night baseline: meadow 157k / 58 to
  167k / 63, Nave Lewis 287k / 79 to 294–296k / 85, lake 282k / 82 to 289–296k / 88, fly-over 152k / 56 to 153k / 60. That is
  the night layers, which draw at noon by design (posts and globes, edge markers and the halo `Points` aren't switched
  off by day): the perf panel's `night` row at noon reads 4 meshes / 9,632 triangles, which is the meadow's +9.5k
  triangles and 4 of its +5 draws (one more draw unexplained). No other commit touched the park between the baseline and now
  (`git log` of `parque/`, `edificios/`, `jardin/`, `cielo/`: only night commits); other sessions' uncommitted edits to
  `Park.tsx`, `load.ts` and `trunks.ts` are the remaining candidate for the odd draw.
- At night the same draws read 64–65 / 87 / 90 / 61 (C): about 2 more draws than noon, a few thousand triangles.
- **Not measured:** night rows 2–4 in the pane (throttled), a phone, and a long soak.

### Counts (dev console)

`park night: 723 lamps, 44 edge markers, 40 string trees, 6 uplit, placed in 15 ms`; light map 1116×673 painted in ~10 ms;
bulbs 12,894 (look C) / 3,100 (look B) on those 40 trees, built in 21–33 ms once at load (cold first run 33 ms, the dev
StrictMode's second 21 ms). The park's sampler has headroom for one more texture unit (15 of
16 used).

### The bulb pick

C, "Copa encendida" (warm round bulbs glowing in the crown) is the default; B, "Farolitos" (multicolour paper lanterns) stays
as `?bulbs=B`. A was dropped.

### Uplit trees (Horno 3 and Nave Lewis forecourts)

Verified at `?time=22` by flying to each of the six uplit trees (3 at the Horno 3 forecourt around (201, 529), 3 at Nave
Lewis around (−37, 249)) and rendering each at 7 m with `STRENGTH.up` as shipped and at 0 (a temporary edit, reverted).
**Six of six** show warm light on the trunk and low limbs (orange-brown against blue-black when off), up to roughly 2.5–3 m;
the frame's mean luminance rises 1–4 units, single pixels by up to 125 of 255. The two small trees (Horno 3's third and Nave
Lewis's third) have crowns low enough to catch it too (pale lit undersides); the four mature trees' crowns stay dark.
The design intended the crown undersides to catch the light; they don't (see Open). One 18 m view (tree 5) came out
identical on and off, so only the 7 m views count. Shots: `.superpowers/sdd/2026-10-11-park-night-lighting/shots/task10-uplit-tree{0,1,2,3,4,5}-low-off-vs-on.jpg`
(left off, right on) and two wide ones.

### Tests

`node --test src/pinata/prototype/parque/night*.test.ts`: 40 / 40. `pnpm test:fauna`: 289 / 289. `tsc --noEmit`: no errors in
the night files, `Park.tsx`, trees, impostors, trunks, geo, arboles or the two routes (the 27 errors are in
`aguila/aguila.ts` and `AguilaStage.tsx`, another session's). `scripts/parque/walk.mjs`: walks 8.8 m with W held, ends
outside Nave Lewis, then the known "gardener walked into the water" failure, which is the same without the night code.

### Open

- Uplit crowns don't catch the light: the uplight's B-channel disc has a 2 m radius and the mature crowns' undersides lie
  further out than that, so they stay dark and only trunks and low limbs are lit (it isn't a matter of height). The knob is
  that radius, not `STRENGTH.up`; not retuned.
- Water reflections (§7): the lamps don't streak in the lakes and canals; the fly-over water at 18:30 still reads slate.
- ~~`MeshLambertMaterial` surfaces get no night light~~ Fixed: `catchAll` now patches Lambert and Phong materials too (the six
  real PointLights light them, so without it a light faded in around the gardener on OSM buildings, the far edge and the
  massing that had no painted pool). Checked on the GPU at `?time=22`: 134 programs, none failed to link (no shader error),
  37 Lambert materials patched; no Phong material is in the park's scene, so Phong is covered by the node tests only.
- Phone frame rate at night: unmeasured (needs the iPhone; run `?bench=1&time=22` there).
- Edge markers: 44 where the plan hoped for more (they only go where a path runs by water and no building or plot covers).
- At 400 m the string trees read as a faint sparkle, not a glow.
- The sampler headroom is 15 of 16 units: the next texture in the ground or tree shaders needs one freed first.
- The pane can't bench at night when the session is off screen (throttled to ~1 fps), and the Chrome rig's noise is ±1 ms: a
  tighter budget check needs the pane on screen, or many more interleaved pairs.
