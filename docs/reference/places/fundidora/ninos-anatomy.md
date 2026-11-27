# Niños CONARTE y Muscera: the buildings, part by part (draft)

This is the part list for two small buildings between the **Centro de las Artes** (key `artes`, north) and the
**Papalote** (key `papalote`, west and south), one landmark under the key `ninos`:

- **Niños CONARTE**: CONARTE's children's library and arts centre, in the **Nave de Ruedas**, the Fundidora's old
  railway-wheel factory and bronze foundry. It's a protected brick-and-iron nave from about 1900. Anagrama fitted it out
  inside without touching the structure.
- **The Muscera** (Museo de Cera de Monterrey): a wax museum, opened in 2014, in a two-storey stuccoed block beside it.

Tier **N/L-light** (two plain buildings and their paving). The player **walks round** them (no interiors, no climbing):
both buildings are solid, and the paving between and round them is walkable. Every style builds all of **N1, N2, M1, M2
and G1** from the shared blueprint (`src/pinata/prototype/edificios/ninos/blueprint.ts`).

**Status:** the blueprint is written from one new web photo (w01), the photos already in `images/artes/` and
`images/papalote/` (u01, u05, u10, u13, w03), the Esri satellite and OSM. Its massing (variant I) waits for the user's OK
on the layout. The [?] items are listed at the end.

Confidence tags: **[OSM]** measured from OpenStreetMap (±1–3 m); **[SRC]** stated by a cited source; **[PHOTO]** read off
a photo; **[SAT]** read off the satellite crop; **[?]** a guess.

## 1. Sources

### Downloaded into `images/ninos/`

| File | Source | Size | Viewpoint and what it shows |
|---|---|---|---|
| `w01-ninos-entrance-commons.jpg` | Wikimedia Commons, "Fachada Conarte.jpg", WendyAvilesR, 2022-12-09, CC BY-SA 4.0: <https://commons.wikimedia.org/wiki/File:Fachada_Conarte.jpg> (the 960 px thumbnail of 3024 × 4032) | 254,101 B | Ground, straight at **Niños' west gable**, looking **east-south-east**: Horno 3's furnace stands behind the gable's right (south-east) corner, and the Muscera's white wall with arched windows is at the right edge. It shows pale grey brick; a plain gable with a thin moulding and a brown eave; "NIÑOS CONARTE" and four coloured shapes high on the gable; a **two-storey glazed box in a yellow frame** (~5.4 m wide, ~6.6 m tall, ~1.5 m deep) a little north of the gable's middle; a **yellow louvre panel** either side (the south one ~5.5 × 4.4 m); a CONARTE banner; and the Papalote's paving (concrete squares in terracotta bands) and red bollard rails in front. |
| `satellite-esri-z19-north-up.jpg` | Esri World Imagery z19 tiles (GETs to `server.arcgisonline.com`), stitched | 354,237 B | A 160 m square centred on park (60, 478), north up, 0.269 m/px before the 2× upscale. Overlays: OSM buildings (red), the park's paths at their width (blue), the neighbours' paving (green: the Papalote's plaza and the Centro de las Artes' aprons and yard), this landmark's paving (magenta), and ticks every 10 m (yellow every 50 m). It's calibrated by fitting the five nearest OSM footprints' corners to park.json's rings (worst residual 0.17 m); the ground (the Juegos round, the paths) falls within ~1 m. **The imagery leans:** roofs sit ~5 m east and ~1–2 m north of their walls (an 8–10 m roof), as the artes anatomy found. |
| `massing-drone.jpg` | the stage, variant I | | Top: the satellite crop of the drone's exact window (x 2.3…115.8, z 440.5…511.5, the same overlays). Bottom: the massing from a camera 160 m straight up, fov 25, north up. |

### Shared with the neighbours (not copied)

| File | Viewpoint (checked) | What it shows here |
|---|---|---|
| `images/artes/u01-google-satellite-labelled-north-up.webp` | Google satellite, north up, labelled | **Settles the names:** "Niños CONARTE" on the long orange-roofed nave (431291250), "Baños públicos" in its east half, "Muscera" on the grey-roofed block (431291255) south-west of it. It also shows light grey paving between the two and along Niños' south side, a planted strip by Niños' south wall, and units by the Muscera's east end. |
| `images/papalote/u05-truly360-ninos-conarte-horno3-behind.webp` | street view (Nov 2018), on the Papalote's plaza north-west of Niños, looking **south-east** (Horno 3 behind the nave, CdA II's red brick at the far left across a tree-lined walk) | Niños' **west gable** (the sign, the yellow box, the louvres) and its **north side** receding left: arched doors and windows in pale brick, a yellow louvre near the west end, a lawn strip with shrubs along it. At the right is the **Muscera's west face**: cream stucco, a cornice, arched upper windows in brown surrounds, a shop under a red band at the north end, and a **dark portal box with the "muscera" letters** at the south end, on the walk. The stepping-stone fountain in front is on the Papalote's plaza. |
| `images/papalote/u10-truly360-ninos-conarte-yellow-side.webp` | street view (Nov 2018), on the Papalote's walk by the Muscera's north-west corner. It looks **north-north-east**, not west as the Papalote's anatomy says: CdA II's lattice pylon stands behind the gable, CdA I's brick at the far left. | Niños' **south side** from its west end: the **roof's step** (the lower slope, a dark clerestory band, the upper roof); yellow louvres over the first three bays; arched brown doors further east; a **hedge** along the wall; a globe lamp; the Muscera's letters at the right edge; and a yellow-and-maroon hexagon fence in the foreground. |
| `images/artes/w03-aerial-from-horno3-looking-nw-cda2-cda1.jpg` | Flickr, Fermín Téllez (2008), from Horno 3's top looking **north-west** | Niños **from the south-east**: its **east gable** (pale, a broad arched opening) and its south side (white pilasters, windows); the **stepped roof**, a lower south slope, a clerestory band and the upper slope ("its roof monitor" in the artes anatomy); and a **narrow gabled annex** at the east gable's south corner, standing out ~2.5 m. In front is a paved yard (a tent, a pickup). At the left are the Muscera's area and white temporary boxes. |
| `images/artes/u13-aerial-naves-orange-roofs-toward-horno3-cerro.png` | drone from the north-west, looking south-east | Niños' orange roof beyond CdA II, and the Muscera's pale block (a "white box") at its right. |

### Text sources

- **Secretaría de Cultura** (via search, gob.mx, "Niños Conarte recibió 80 mil visitas…"): Niños CONARTE is in "lo que
  fue la fábrica de ruedas de ferrocarril y fundición de bronce" of the Fundidora [SRC]. Its address is "Nave Ruedas"
  (Yelp) [SRC].
- **Anagrama, "Niños Conarte"** (<https://anagrama.com/project/ninos-conarte?lang=esp>): the library is in "una antigua
  nave de fierro y ladrillo considerada patrimonio del estado", so they couldn't touch the structure; the colourful
  installation is all inside [SRC].
- **Vanguardia / Posta** (2025–26): the Muscera opened in September 2014 with ~50 figures and now has ~106–108, in six
  or seven rooms [SRC]. No source describes the building.
- **SIC (Secretaría de Cultura), Museo de Cera**: its coordinates fall in the IMAX nave (431291252), not here (noted in
  the artes anatomy) [SRC, conflicting]. The user's u01 puts the Muscera in 431291255, as here.

### OSM and the park data

| Feature | OSM | Park position | Size |
|---|---|---|---|
| Niños CONARTE | way 431291250 (`building=yes`, untagged) | area centroid (65.6, 468.5); ring (38.2, 451.5), (34.0, 466.5), (91.2, 485.6), (97.7, 470.2) | long sides 62.4 and 60.3 m at 107.4° and 108.5°, ends 15.6 and 16.7 m; 988 m² [OSM] |
| Muscera | way 431291255 (`building=yes`) | area centroid (45.1, 491.9); ring (30.7, 480.0), (27.0, 493.0), (58.8, 503.8), (63.5, 490.7) | 34.5 / 33.6 × 13.5 / 13.9 m at 108.1°; 467 m² [OSM] |
| footway between them | park.json | (94.4, 494.5) → (25.6, 472.9), 3 m | 8.3–8.7 m south of Niños' south wall, ~5.2 m north of the Muscera |
| footway south of the Muscera | park.json | (8.5, 530.3) → (72.7, 506.3) → (89.7, 497.5) → (102.4, 489.4) → …, 3 m | meets the first one at (94.4, 494.5) |

`park.json` has both as plain 8 m prisms (`hero: null`). No roads come near: the paving runs out to the park's paths.

## 2. Where things are

**Frame (`ninos/info.ts`):** the origin is the two footprints' **combined area centroid**, park **(59.0, 476.0)**; x
east, z south, ground 0. Each building has its own frame: **u** along it (bearing 108°, east-south-east) and **v** across
it (bearing 198°, south-south-west), from its OSM centroid:
- `NINOS`, centred on park (65.6, 468.5): a 61.4 × 16.0 m rectangle that best fits OSM's slightly skewed quad.
- `MUSCERA`, centred on park (45.0, 491.9): 34.0 × 13.7 m.

In Niños' frame the Muscera spans u −29.1…+4.9 and v 21.6…35.4. The gap between the buildings is 13.9 m, with the
footway down its middle (v ≈ 16.5).

**The neighbours, and who owns what** (each blueprint read, `BUILDINGS` lists checked):
- **The Papalote** owns the plaza west of both buildings. Its east edge runs along Niños' west gable, across the gap from
  Niños' south-west corner (34.3, 466.4) to the Muscera's north-west corner (31.0, 480.1), then down the Muscera's west
  face. It also owns the red-railed channel, the round planter and the walk south to the Juegos round. **This paving
  abuts that edge exactly** (a shared edge, no overlap: checked on a 0.25 m grid).
- **The Centro de las Artes** owns the sculpture court and the east apron north-west of Niños, CdA II's entrance apron
  (south edge z ≈ 452–456) and its plant yard (to z ≈ 454.5) north and north-east. Between them and Niños' north wall
  are the park's walk and a lawn strip: none of mine.
- Neither neighbour has a part inside these footprints. Niños' entrance box and the Muscera's portal stand on the
  Papalote's paving, which the Papalote laid up to the walls; they're parts of these buildings, not paving.

## 3. Niños CONARTE's section

**Round 3 (the user's mark on w01):** the gable is one clean symmetric triangle, the ridge over the middle; the step the
round-1 section had is a **monitor** standing on the ridge, set back from both gables, so it never shapes the gable's
outline. From w01, u05, u10 and w03 (the heights scaled by the entrance box's two storeys, ~6.6 m):

| | v (south +) | y | Tag |
|---|---|---|---|
| eaves | ±8 | 6.0 | [PHOTO] w01 |
| ridge | 0 | 9.4 (23°) | [PHOTO] w01: with the camera's roll taken out, the peak stands 110 px over the eave line on a 525 px gable, and 118 px over 3.6 m gives the same 33 px/m as across it |
| monitor's glass walls | ±2 | from the main sheets (~8.75) to 9.45 | [PHOTO] u10 (south), u05 (north): a dark band over each main slope |
| monitor's ridge | 0 | 10.2 (20.6°) | [PHOTO] u10, w03 |
| monitor's ends | 7.2 m in from each gable | | [PHOTO] u10 (its dark west end over the south side's second louvre), w03 (it stops short of the east gable) |

The monitor is ~0.15 m lower than the photos suggest, so the west gable hides it from the stage's first view as well
as from w01's eye (the rule below). The roof is four terracotta sheets: the two main slopes, eave to ridge, and the
monitor's two, 0.4 m past its glass and 0.3 m past its ends.

## 4. The parts

### N1 · Niños CONARTE: the nave

| Part | Size, position | Tag |
|---|---|---|
| `ninos` | the pale-brick hall, 61.4 × 16 m, a symmetric gable (eaves 6.0, ridge 9.4), on OSM's rectangle | [OSM] [PHOTO] |
| `ninos-roof-n`, `-s` | the main sheets, 6 cm over their slopes, 12 cm thick, 0.4 m past the eaves, 0.3 m past the gables, lapping 0.1 m past the ridge | [PHOTO] |
| `ninos-monitor` | the clerestory monitor: a 4 × 47 m narrow hall in the glass role (eaves 9.45, ridge 10.2), laid out from the nave's floor inside it, so only its glass walls (~0.7 m over the main sheets), its gabled ends and its sheets show | [PHOTO] u10, u05, w03 |
| `ninos-roof-mn`, `-ms` | the monitor's sheets, 0.4 m past its glass, 0.3 m past its ends | [PHOTO] u10, w03 |
| `ninos-annex` | the narrow gabled bay at the east gable's south corner, 3.4 m wide, standing out 2.6 m, eaves 5.4, ridge 6.6 (along u), its south face 0.2 m in from the nave's | [PHOTO] w03 [SAT] (the little brown roof) |

### N2 · Niños CONARTE: the west front and its dress

| Part | Size, position | Tag |
|---|---|---|
| `ninos-entrance`, `-frame` | the glazed box (round 3: glass 5.5 m, frame 5.75 m tall, its top just under the pediment's eave moulding as in w01; it was 6.35 / 6.6 m): glass 5.1 m wide standing out 1.8 m (`ENTRANCE_OUT`; 1.5 m in round 1, which read flat against the gable), its yellow frame 5.5 × 6.6 m (0.1 m shallower, so the glass shows in front), centred 2.2 m north of the gable's middle | [PHOTO] w01 |
| `louvre-w-n`, `louvre-w-s` | the gable's yellow louvre panels, 2.05 and 5.5 m wide, 1.2–5.6 m up, 0.1 m proud | [PHOTO] w01 |
| `louvre-s-1…3`, `louvre-n-1` | 2.6 m panels over the south side's first three bays and the north side's first, 1.3–5.0 m up | [PHOTO] u10, u05 |
| `ninos-sign` | "NIÑOS CONARTE" (and the shapes), 3.8 × 1.4 m, centred on the ridge, its middle at 7.45 m, facing west, inside the pediment (round 1: 5.2 m wide, 1.3 m north) | [PHOTO] w01 |
| `pediment-w-*`, `pediment-e-*` | each gable's pediment mouldings (round 3, the user's mark): the eave moulding across at 5.95 m (on the east into the annex's north wall) and the two rakes 0.3 m under the roof's line up to the apex; beams 16 cm tall, 12 cm proud, sunk 2 cm | [PHOTO] w01, w03 |
| `ninos-hedge` | the hedge along the south side's west half, 28.5 m × 1.95 m, 1 m tall | [PHOTO] u10 [SAT] |

### M1 · The Muscera: the block

| Part | Size, position | Tag |
|---|---|---|
| `muscera` | cream stucco, 34 × 13.7 m, 8.4 m to the parapet's top (two storeys) | [OSM] [PHOTO] u05 |
| `muscera-cornice` | the band under the parapet, 7.55–7.95 m, 0.25 m out | [PHOTO] u05 |
| `muscera-roof` | the grey flat roof, a slab 0.4 m in from the walls, 6 cm over the parapet (reads as the coping round it) | [SAT] |

### M2 · The Muscera: the west front and the yard

| Part | Size, position | Tag |
|---|---|---|
| `muscera-portal` | the dark entrance box at the west face's south end, 5.4 m wide, standing out 2.4 m, 5 m tall | [PHOTO] u05 |
| `muscera-sign` | "MUSCERA" on the portal's face, 4.6 × 1.2 m at 4 m (in reality pink and yellow letters standing on the portal's top) | [PHOTO] u05 |
| `muscera-awning` | the shop's red band and awning at the west face's north end, 5 m wide, 1.35 m deep, 3.0–3.25 m up | [PHOTO] u05 |
| `muscera-units` | the air-handling units on the ground along the east end, 10.7 × 2 m, 1.8 m tall, 1.2 m off the wall | [SAT] u01 |

### G1 · The paving

| Part | Where | Tag |
|---|---|---|
| `paving` | 10 cm concrete. It abuts the Papalote's plaza on the edge (34.3, 466.4)–(31.0, 480.1), then runs east 0.3 m under Niños' south wall, round under its east gable to an **east apron** 6 m deep (to park (101.4, 477.0)), down to the south-east footway, west along the footway between the buildings (tucked 0.5 m under its south edge) to the Muscera's east end, and back 0.3 m under the Muscera's north wall | [SAT] u01, w03, u10 |

The paving's pattern is concrete squares in terracotta bands (u10, w01), like the Papalote's and the Centro's. A style
draws it; the massing draws only its extent. The park's footway between the buildings runs under it, and the south-east
one meets its edge, so `parque/joins.ts` can join them.

**31 parts** in all; the massing is **704 triangles** (564 before round 3).

## 5. The silhouette from the garden

The origin is **480 m** from the garden (park (0, 0)), bearing **173°** (south). Niños is at 473 m, the Muscera at
494 m. Both are past the near range (250 m), and from home both stand **behind Nave Lewis** (bearings 162–226° at
190–230 m, 17 m tall, 3.6° over a 4 m eye). Niños' ridge (10.5 m at 473 m) reaches 0.8°, and CdA II (19.8 m) stands in
front of it too. So from the garden it's **hidden**; the far version shows from the paths round the Centro de las Artes
and the Papalote. On the stage the garden view shows a long low orange roof, with the Muscera's pale block at its
right.

## 6. Not part of it

- The **Papalote's** plaza west of both, its stepping-stone fountain (u05), the red-railed channel and its rails, the
  round planter, the walk and the Juegos round.
- The **Centro de las Artes'** aprons, sculpture court, plant yard, pylon and water tower; the park's walk along CdA
  II's south side, and the lawn strip north of Niños.
- The **Muscera's garden** south of the block (the satellite: beds, trees and a fence line, between it and the
  footway): left as park lawn and trees [?].
- The yards east of the footways' junction (towards Horno 3's precinct).

## 7. Open questions (for the user)

1. **Niños' roof:** answered in round 3: a symmetric gable with a clerestory monitor on its ridge, set back from both
   gables (§3).
2. **The east annex:** w03 (2008) shows a narrow gabled bay at the east gable's south corner. Is it still there, and is
   the east gable an entrance (the toilets, "Baños públicos")?
3. **The hexagon fence** (u10, yellow and maroon): along Niños' south side in front of the hedge, or round the Muscera's
   north side? Left out for now.
4. **The Muscera's garden** south of it (a fenced lawn with beds on the satellite): model a fence, or leave it as park?
5. **Heights:** Niños' eaves 6.0 m and ridge 10.5 m, the Muscera 8.4 m, all read off w01 and u05 by the entrance box.
   OK?

**Photos not found** (the user can paste their own): the Muscera from the north or the south, its roof; Niños' east
gable and its annex today; and a closer view of the roof's step.

## 8. For styling (tier L, later)

- The brick is pale grey, not red: role `white` with a pale brick paint. The Muscera's stucco is `white` too, so a style
  needs a per-part paper (the `paint` hint is there: `#d4cdbf` brick, `#efe6d2` stucco).
- Yellow is the identity: the entrance frame and the louvres are `accent`. The louvres want slats (a style's job, from
  the box).
- The signs are canvas prints (`kit/sign.ts`): NIÑOS CONARTE with its four coloured shapes (red ring, orange dots, an
  orange arc, a pink bowl, a green wave), and MUSCERA in pink and yellow letters.
- Budget: well under 10k near.

## 9. Style L, as built (round 2)

The user: "apply the texture to all of them", so it's straight to Horno 3 L's mosaic (`ninos/variants/l.ts`, `l/`), with
the open questions in §7 left at the blueprint's defaults. **3,707 triangles** near (far 275), checkBlueprint 0, and the flicker
test is clean from 250 m oblique and from 400 m straight down. The night plan is `ninos/night.ts`.

- **The roof is terracotta.** The satellite shows Niños' south slopes cream, but the same glare bleaches the Centro de
  las Artes' roofs, which are terracotta in every photo. Every ground and drone photo (u05, u10, u13, w03) shows Niños'
  sheets orange, a touch lighter than the Centro's.
- **The papers** are shared with the neighbours (copied from artes and papalote L): the same brick courses, here in pale
  grey; the same corrugated sheet paper; the same paving squares, with terracotta bands every 2.8 m.
- **The paving** sits on depth layers 2 (squares) and 3 (bands), one step over the Papalote plaza's layer 1. So where the
  two abut, one always wins.
- **The louvres' slats** are a paper (15 cm rows with dark gaps, on the straight grid), not geometry. They fade to flat
  yellow from ~20 m away, so there's no moiré.
- **The entrance** stands 1.8 m out on the Papalote's plaza (round 2 fix, from w01): black glass on its front and both
  sides, the yellow frame wrapping its front and sides (fascia, corner posts, the transom band between the storeys),
  the double doors at the foot of its front (a black head rail and kick rail, two steel pulls). It draws no bottom face,
  so it never fights the Papalote's deck it stands in.
- **The signs** are canvas prints (`l/prints.ts`): NIÑOS CONARTE with its five marks, and muscera in pink with a yellow
  edge.

Shots: `images/ninos/L-west-gable-photo-render.jpg` (w01 | render), `L-south-side-photo-render.jpg` (u10 | render),
`L-from-northwest.jpg`, `L-aerial-from-southeast.png`.

## 10. Round 3 (the user's marks)

The user's mark (`user-markup-01-gable.webp`, w01 | our render, the stage's first view): a red triangle over the west
gable. In w01 it's one clean symmetric triangle with a pediment of mouldings (the two rakes under the roof's edge, the
eave line across, the sign inside); ours had the round-1 step in its right (south) slope and the ridge 1 m north.

- **Re-reading the roof against every photo:** w01 and u05 show the gable symmetric, the ridge over its middle (23°,
  §3). The "step" is real, but it's a **monitor** straddling the ridge, set back from both gables: u10 (from the
  south-west) shows the main south slope running up to the gable's apex and the dark clerestory band with the monitor's
  roof starting ~7 m in; u05 (from the north-west) shows a dark band over the main north slope too and the monitor's
  dark end behind the gable; w03 shows it stopping short of the east gable. So the step was on both sides, not only the
  south, and never in a gable.
- **The blueprint:** the nave is a plain symmetric gable (`NAVE` eaves 6, ridge 9.4; `roofAt`); `MONITOR` (7.2 m in from
  each gable, 4 m wide, eaves 9.45, ridge 10.2) is a narrow hall in the glass role inside the nave, with its own two
  sheets; the old `ninos-roof-up/-low` and `ninos-clerestory` are gone. The sign moved onto the ridge's line and down to
  w01's size (3.8 × 1.4 m) so it sits inside the pediment; the entrance box and the louvres are unchanged.
- **The rule** (`roofSheets`): every sheet 2–20 cm over its slope; the monitor 0.5 m inside the nave's plan, its glass
  ≥ 0.5 m over the main sheets, its sheets ≥ 0.2 m past its glass and ends; and from the plaza's eyes (`GABLE_EYES`:
  1.6 m up 8–30 m out, on the axis and 6 m either side; 4 m up on the axis; and the stage's first view, whose orbit
  leaves the camera 6.3 m up, 23.7 m out) no corner of the monitor or its sheets shows over the west gable's roof line.
  Seven seeded breaks caught (the monitor set back 1 m, 0.35 m and 1.2 m taller, its eaves at 9.0, its sheets cut to its
  ends, a main sheet sunk 15 cm, the monitor 15.6 m wide). From higher or further off (the stage's drone, u05's ~35 m)
  the monitor shows behind the gable, as it does in u05.
- **Style L** (`l/kinds.ts`): each gable one pentagon with a symmetric pediment (the rakes meet over the ridge); the
  monitor's glass walls and gabled ends on the clerestory's mirror paper from 5 cm under the main roof's line; its far
  colour the clerestory's; at night its glass warm (`night.ts`).
- **3,707 → 3,649 triangles** near (massing 564 → 632); checkBlueprint 0; tsc clean; flicker clean at 250 m oblique
  and 400 m from above over the gable and the monitor's west end; the gardener sent at it from eight sides: never
  inside a part.
- **Shots:** `L-west-gable-photo-render.jpg` (w01 | the stage's first view, the user's camera: a clean triangle),
  `L-west-gable-low-eye-photo-render.jpg` (w01 | a level 1.5 m eye 14 m out, w01's position; the stage's orbit can't
  look up), `L-south-side-photo-render.jpg` (u10 | render, the monitor's band starting a bay in), `L-from-northwest.jpg`,
  `L-aerial-from-southeast.png`, `L-night.png`.
- **For the user:** from w01's low eye the entrance's fascia (6.6 m) hides the sign's row of shapes; in w01 the frame's
  top is at about the eave line (~6.0 m), well under the shapes. Lowering the frame ~0.6 m would match; left as is,
  since the entrance wasn't marked.
- **Round 3, second pass (the same mark):** the red triangle traced the pediment's mouldings. They are now blueprint
  parts on both gables (`pediment-w-*`, `pediment-e-*`; w03 shows the east gable's too): beams 16 cm tall, 12 cm proud,
  sunk 2 cm; style L draws each as w01's double line, a pale band over a darker 6 cm fillet. The entrance frame came
  down to 5.75 m (glass 5.5 m, transom 2.8–3.02 m), just under the eave moulding, so the sign's shapes show over it from
  w01's eye; the louvres' tops (5.6 m) already sat just under the frame's, as in w01. A new rule (`pedimentRule`): the
  west mouldings present, the sign inside the triangle and the frame and west louvres under the eave moulding, each 4 cm
  or more clear; six seeded breaks caught (the frame back at 6.6 m, the sign 5.2 m wide, the sign dropped to 6.5 m, a
  rake missing, the eave moulding 0.5 m off the wall, a rake sunk 0.3 m). **3,709 triangles** near (massing 704),
  checkBlueprint 0, flicker clean at 250 m, the gardener never inside a part. Both west-gable pairs re-shot.
