# Naves Generadores, Mitsubishi y Sopladores: anatomy

Key `naves`. The Horno Alto No. 1 naves east of Horno 3, with the Explanadas between them, the service yard north of
them and the Auditorio Banamex's back-of-house row across that yard. Tier **N**, **walked round only**: no interiors and
no climbing. The halls are solid. The Explanada, its lawns and the yard are walkable ground.

**Status (2026-10-10):** round 1 is done. The anatomy, the blueprint (`src/pinata/prototype/edificios/naves/blueprint.ts`,
68 parts) and the massing (variant I, 2,126 triangles) are written. `checkBlueprint` reports 0 problems. The user OKs
the layout before any styling.

**Round 2 (2026-10-10):** the user's verdict on the massings was "apply the texture to all of them", so variant L
("Mosaico", `variants/l.ts` with `l/{kinds,paint,far}.ts`) is built straight in Horno 3 L's mosaic, and the night plan is
in `night.ts`. The open questions below keep their defaults: the Generadores is brick, the back-of-house is plain boxes,
the duct ends on its pedestal, the parapet has three steps, and the blueprint is unchanged. The near version has 6,977
triangles and the far version 936. The flicker test is clean from 250 m oblique and 400 m straight down. The shots are
in `images/naves/L-*.png`: three photo|render pairs (m02, s01, s02) and the drone view.

Confidence tags:
- **[OSM]** measured from `park.json` (±1–3 m)
- **[SAT]** read off the Esri z19 satellite, moved 4.5 m west onto OSM
- **[PHOTO]** read off the photos below
- **[SRC]** stated by a cited source
- **[MAP]** from the official map's hotspots
- **[?]** a guess

## Sources

All files are in `images/naves/` unless a path is given.

| File | Source | Size | Looks | What it shows |
|---|---|---|---|---|
| `s01-sopladores-south-gable-east-side-ducts-from-se.jpg` | Wikimedia Commons, [Pabellón Planta Eléctrica - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Pabell%C3%B3n_Planta_El%C3%A9ctrica_-_panoramio.jpg) (panoramio, CC BY-SA), downloaded at 1280 px | 1280×960, 357 kB | from the **south-east**, looking north-west | The **Sopladores**' south gable (two arched doors at its west half, brick pilaster strips, a raking cornice) and its east long side: two storeys of windows (arched below), a louvred clerestory under the eaves, **rust ducts** run along it at ~6 and ~9 m, a railed platform cluster sits high up, the upper duct leaves past the gable's corner going west, and a **dust cyclone** stands on a post at the right. Commons calls it the "Pabellón Planta Eléctrica". The ducts and the cyclone, the gable facing the stoves, and the pipe toward them (as in chimeneas/user-14) make it the blower house. |
| `s02-sopladores-east-side-ducts-water-tower-stoves-from-e.jpg` | Commons, [Horno 1, Pabellón Planta Eléctrica - panoramio (1).jpg](https://commons.wikimedia.org/wiki/File:Horno_1,_Pabell%C3%B3n_Planta_El%C3%A9ctrica_-_panoramio_(1).jpg) | 1280×960, 319 kB | from the **east**, slightly raised, looking west | The **Sopladores' east side**: the red corrugated gable roof, the louvred clerestory band, brick bays between steel pilasters, the two ducts and the platform with valves. Further back, to the left: the water tower (stone base, steel tank), the five stoves, a rust caged cylinder and the B&W brick chimney. In the foreground, the lawn grid. |
| `m01-mitsubishi-south-gable-auditorio-behind-bw-estufas-from-wsw.jpg` | Commons, [Pabellón Planta Eléctrica, Horno 1 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Pabell%C3%B3n_Planta_El%C3%A9ctrica,_Horno_1_-_panoramio.jpg) | 1280×960, 149 kB | from the **west-south-west**, along the stove row, looking east-north-east | The **Mitsubishi's south gable** at the left: a **stepped parapet**, the oculus, a tall window and the door over steps. The Auditorio's vault is behind it. At the right, the B&W chimney with the five stoves receding behind it. The paving with dark squares is the Explanada's south. |
| `m02-mitsubishi-south-gable-restored-from-s-inah.jpg` | A. Casillas, "Historia y reconversión arquitectónica industrial del Departamento de Fuerza Motriz…", *Boletín de Monumentos Históricos* 47 (INAH, 2019), [PDF](https://revistas.inah.gob.mx/index.php/boletinmonumentos/article/download/19586/20983): a figure taken from the PDF | 471×354, 14 kB | from the **south** | The restored **Mitsubishi south gable**. It has five steps a side to its parapet, pilasters and string courses, the oculus, two tall windows, and the arched timber door over a short flight. The **Generadores** stands against its west side (two rows of windows, its wall top about level with the Mitsubishi's side wall). The Auditorio's grey drum is behind at the right. |
| `m03-mitsubishi-1986-south-gable-east-side-from-above-se-inah.jpg` | the same article: its photo of the building at the 1986 closure | 566×372, 27 kB | from **above, south-east** | The **Mitsubishi** abandoned. You see the stepped south gable with the oculus under a hood, and its **east side**: five pilaster bays with string courses and the **sliding steel door**. The corrugated gable roof runs north–south. |
| `m04-turbogeneradores-section-drawing-inah.jpg` | the same article: a section drawing ("Planta Turbogeneradores" [?]) | 513×343, 17 kB | a section | A brick-walled hall on a basement with a crane girder under a Fink truss (~23–27° pitch). The eaves stand ~0.9 × the span. It's used for the Mitsubishi's roof pitch **[?]** (it may be the 1961 plant). |
| `satellite-esri-z19-north-up.jpg` | Esri World Imagery z19 tiles (`server.arcgisonline.com/…/World_Imagery/MapServer/tile/19/{y}/{x}`), resampled to park coordinates at 0.269 m/px, **moved 4.5 m west** onto OSM; OSM outlines red, park paths cyan, roads yellow | 1280×800 | north up | The same window as the stage's straight-down drone, `cam 19 280 3.6 → 19 0 3.5`: park x 229.9…573.9, z 380.3…595.3. |
| `satellite-esri-z19-naves-grid.jpg` | the same, resampled onto the naves' grid (u along bearing 84.2° from park (360, 500)), 0.25 m/px, ticks every 10 m | 1240×480 | grid-up | The plan read square to the buildings. Every (u, v) below comes from it. |
| `massing-drone.png`, `massing-drone-over-satellite.png`, `satellite-vs-massing-drone.jpg` | the stage, variant I, the drone camera above (UI hidden) | 1280×800 | north up | The massing alone, half-blended over the satellite, and side by side. |

Also used, but not copied here:
- `images/chimeneas/user-14-horno1-sopladores-water-tower.webp` (Truly360/Google, Sep 2018). From the south-west, it shows the **Sopladores' south gable and west side**: tall brick, a row of clerestory windows under the eaves, a rust pipe at ~7 m leaving the gable westward toward the stoves, and the water tower in front.
- `images/chimeneas/user-15-estufas-horno1-water-tower.webp`.
- `images/auditorio/u01-satellite-wide-north-up.webp`: Google's labels **"Nave Generadores del Centro de las Artes"** on the long red-roofed nave, **"Pabellón Sopladores"** on the north–south hall and **"Explanada Sopladores"** on the lawn-grid plaza.
- `images/auditorio/u09-stage-house-south.webp`: from the Explanada looking north. It shows the lawn squares in paving, a planter and the **green steel fence**, and behind it the back-of-house's beige stucco blocks with low yellow roofs.

**Texts:**
- The official map (parquefundidora.org/mapa, hotspots 2, 3, 4, 17, 18, 24).
- The INAH article above (pp. 7–44). Its section "Reconversión del edificio de la Planta Generadora de Electricidad o Nueva Planta Eléctrica" describes the Mitsubishi, and its p. 16 says *"otra nueva Planta Eléctrica anexa al edificio de calderas del Horno Alto número uno, justo al norte de las cuatro estufas"*.
- monterreyfilmfestival.com (the Mitsubishi: 1923, its 1960s turbine, now a cultural and social forum).
- El Financiero 2016: Cintermex took the concession for events in the Mitsubishi, Lewis and Sopladores naves.

## Identities (settled)

| OSM way | What it is | Evidence |
|---|---|---|
| **345534555**, west 68 m (u −101.7 … −33) | **Nave Generadores**: CONARTE's (Centro de las Artes) nave, now a design and exhibition house, and once the works' generator hall | Google's label on it; the official map's hotspot fits (292, 505), ±30 m; the satellite shows one long red gable with flat-roofed aisles north and south, crowded with rooftop plant **[SAT, MAP, SRC]** |
| **345534555**, east 16 m (u −33 … −17) | **Nave Mitsubishi**: the *Nueva Planta Eléctrica* (1921–23), renamed in 1975 for the Mitsubishi turbo-blower that fed Horno 3. Restored as an events forum, run by Cintermex since 2016 | INAH: "next to the boiler house of Horno Alto 1, just north of its stoves". It has concrete walls on a steel frame, a corrugated gable roof on trusses with a parabolic bottom chord, **stepped parapets on the front and back (north and south) gables**, a pair of central oculi in metal rings, glass-block windows north and south, and a sliding steel door with steps in the **east** wall. Its photos (m01–m03) show the stepped south gable with the Generadores against its west side and the Auditorio behind. On the satellite it's the tan-roofed block with a north–south ridge at the ring's east end. The map's hotspot fits (357, 505) **[SRC, PHOTO, SAT, MAP]** |
| **345534554** | **Pabellón Sopladores**: the blower house of Horno Alto 1 (American Bridge Co., 1900–01), its blowing engines feeding the furnace's stoves | Google's label; the chimneys' anatomy (the brick hall behind the water tower); s01, s02 and user-14 **[SAT, PHOTO, SRC]** |
| plaza between them | **Explanada Mitsubishi** (west half) and **Explanada Sopladores** (east half): one paved event plaza | Google's "Explanada Sopladores" pin; the map's hotspots fit Sopladores (402, 508) on its east half and Mitsubishi (359, 536) on its west half **[MAP, SAT]** |
| **532336757, 758, 760, 761, 762, 763** | the **Auditorio Banamex's back-of-house**: flat-roofed service blocks (beige stucco, rooftop units, one with solar panels) | Their north faces sit on the auditorio's own OSM outline (758 and 760 share its vertices); the satellite; u09 **[OSM, SAT, PHOTO]** |
| **532336759** (4 m) | the back-of-house's **striped translucent canopy** (a covered loading area) between 758 and 760 | the satellite's white stripes **[SAT]** |
| **532336764** (4 m) | a small low **service block** in the yard by the Sopladores' north gable (toilets or maintenance **[?]**) | the satellite (white roof) **[SAT]** |

The map's **"Mirador del Horno"** (hotspot 24, fitted near (498, 521)) is on top of Horno 3 (its own text says so). It isn't here.

## OSM and the frame

- **The naves' grid:** every OSM edge here runs at **bearing 84.2°**: the naves' long sides, the Sopladores' gables and the back-of-house row. So the blueprint is written on one grid. **u** runs along 84.2° (east by a little north), **v** across it (174.2°, south by a little east), from park (360, 500). The satellite agrees once moved 4.5 m west. The chimneys' anatomy found the same 5 m offset.
- **ORIGIN:** the ten footprints' combined area centroid, park **(382.85, 484.27)**.

| Way | Area | Park centroid | On the grid (u, v) |
|---|---|---|---|
| 345534555 | 2,440 m² | (297.2, 524.1) | u −101.7…−17.0, v 0.3…36.5. The west block u < −56 with its aisles; the east part v 5.8…26.5 |
| 345534554 | 614 m² | (430.0, 517.9) | u 60.2…75.4, v 4.5…45.2 (15.2 × 40.5 m) |
| 532336757 | 630 m² | (298.1, 471.4) | u −75.6…−38.5, v −44.2…−24.2 (an L) |
| 532336758 | 391 m² | (341.6, 470.1) | u −26.6…−2.9, v −41.2…−20.6 (an L) |
| 532336759 | 290 m² | (365.4, 462.4) | u −3.6…26.2, v −43.4…−26.1 (irregular) |
| 532336760 | 778 m² | (404.2, 458.7) | turned 39.6° to the grid, along the auditorio's south-east edge |
| 532336761 | 751 m² | (449.3, 446.8) | u 74.9…112.0, v −54.6…−32.8 |
| 532336762 | 482 m² | (484.6, 451.7) | u 117.1…141.0, v −46.3…−24.9 |
| 532336763 | 841 m² | (525.5, 443.7) | u 153.8…189.8, v −53.3…−25.9 |
| 532336764 | 283 m² | (450.1, 485.2) | u 76.0…106.0, v −10.5…−0.7 |

- **The service road:** `park.json`, a 7 m `service` path, runs at v ≈ −13…−18 between the row and the naves, curving north past u 178. The yard's paving runs to its kerbs, which are the centreline offset 3.0 m (half the width less 0.5).
- **The auditorio's outline** (way 175305228): its south side runs through (270.3, 432.4), (329.6, 463.5), (395.8, 451.5) and (444.8, 401.4). Nothing here comes within 0.3 m of it. The yard stops 0.5 m short.

## The parts

Heights come from the photos and the satellite's shadows. The stove stacks (40 m) cast ~1.4 × their height north. The
Sopladores' west wall casts a 4.5 m strip, which gives ~15.5 m eaves. The Generadores' north shadow reaches ~20 m past
its wall, which gives ~13–14 m.

### G1 · the Nave Generadores

| Part | Size | Tags |
|---|---|---|
| `gen-hall`: the main gabled hall, its ridge along u | u −101.5…−32.9 (68.6 m), v 6.0…26.3 (20.3 m); eaves 11.3, ridge 13.2 (kept under the Mitsubishi's eaves) | [OSM, SAT]; heights [?] |
| `gen-aisle-n`: the flat-roofed north aisle (OSM's north notch) | u −101.7…−56.0, v 0.3…6.2; 6.5 m | [OSM, SAT] |
| `gen-aisle-s`: the flat-roofed south aisle (OSM's south wing) | u −101.7…−57.5, v 26.1…36.5; 6.3 m | [OSM, SAT] |
| `gen-core`: the raised grey box at the north aisle's east end (a stair core) | 5.2 × 5.9 m, 9 m | [SAT]; height [?] |
| `gen-plant-n1/n2/s1/s2`: the rooftop units on the aisles | 4 blocks, 1.6 m | [SAT] |

### M1 · the Nave Mitsubishi

| Part | Size | Tags |
|---|---|---|
| `mit-hall`: the hall, its ridge north–south | u −33…−17 (16 m), v 5.8…26.5 (20.7 m); eaves 13.4, ridge 16.8 (~23°) | [SAT, OSM, PHOTO]; pitch from m04 [?] |
| `mit-parapet-{n,s}{1,2,3}`: the stepped parapet of each gable, three slabs astride the gable | 17.4 m wide (12.0–14.7), 11.0 m (14.5–16.0), 4.8 m (15.8–17.8) | [SRC, PHOTO]. The real one has five steps a side and pilasters through it; the massing has three |
| `mit-oculus-{n,s}`: an oculus ring high in each gable | r 0.85, centred 13.8 m up | [SRC, PHOTO] |
| `mit-door-s`, `mit-landing`, `mit-steps`: the south gable's arched timber door, its landing 0.9 m up and the flight down | door 3.4 × 6.0 m; landing 5.2 × 1.9 m; steps 4.4 m wide | [PHOTO] |
| `mit-door-e`: the sliding steel door in the east wall, onto the Explanada | 4.4 × 5.0 m | [SRC, PHOTO] |

### S1 · the Pabellón Sopladores

| Part | Size | Tags |
|---|---|---|
| `sop-hall`: the tall brick hall, its ridge north–south | u 60.2…75.4 (15.2 m), v 4.8…45.2 (40.4 m); eaves 14.5, ridge 18.5 (~28°) | [OSM, SAT shadows, PHOTO]. The satellite's roof reads ~20 m wide, but that's the lean; the photos' gable proportions fit OSM's 15 m |
| `sop-door-1/2`: two arched doors in the south gable's west half | 2.0 × 4.4 m and 2.8 × 5.0 m | [PHOTO s01] |
| `sop-platform`: the railed platform high on the east side | 2.4 × 7 m at 10.4 m, v 33.5…40.5 | [PHOTO s01, s02] |
| `sop-duct-upper`: the big duct (r 0.55). It drops from the platform, runs south along the east side at 7.6 m, goes round the south gable and west past it, then down into `sop-duct-pedestal` | ~50 m | [PHOTO]. Where it ends west of the gable is a guess (user-14 shows it heading for the stoves) [?] |
| `sop-duct-lower`: the second duct (r 0.45), off the upper one, north along the east side at 5.4 m into the cyclone | ~27 m | [PHOTO s02] |
| `sop-cyclone`: the dust cyclone on its post by the east side | r 1.5, 10.6 m, at (79.2, 16.8) | [PHOTO s01, SAT] |

### E1 · the Explanadas Mitsubishi y Sopladores

| Part | Size | Tags |
|---|---|---|
| `explanada`: the pale paving. It runs from the yard's fence (v 2.5) to the stoves' lawn (v 47), from the Mitsubishi (and the Generadores' south side, to its aisle at u −57.8) to the Sopladores, lapping 0.3 m under their walls; its top is 0.14 m | ~118 × 45 m | [SAT] |
| `lawn-*`: 20 lawns, 8 cm over the paving: a 4 × 4 grid of ~8 m squares in 2.2 m paths (u −10.5…29, v 6…45), three more along the north row, and the long lawn down the east half (u 31.5…40, v 15.5…45) | | [SAT] |
| `fence`, `fence-return`: the green steel fence along the yard (2.4 m, vertical rails), from the north-west way in (u −12) to the Sopladores' north-west corner | 72 m + 2.3 m | [PHOTO u09, SAT shadow] |

### Y1 · the service yard

| Part | Size | Tags |
|---|---|---|
| `yard-n`: asphalt from the road's north kerb to the auditorio's outline (0.5 m short) and the row's north faces, u −88…191 | | [SAT, OSM] |
| `yard-s`: asphalt from the road's south kerb to the Generadores' north face, the fence and the Sopladores' gable, past 532336764 to u 108 | | [SAT, OSM] |

The road itself is the park's and isn't modelled.

### A1 · the back-of-house row (each a plain box at its OSM outline)

| Part | Height | Tags |
|---|---|---|
| `b757-a/b`: an L | 7.5 / 6.0 | [OSM 8] |
| `b758-a/b`: an L | 7.5 / 5.0 | [OSM 8] |
| `b759-canopy`: the striped canopy on posts | 4.0 | [OSM 4, SAT] |
| `b760-a/b`: turned 39.6° with the auditorio's south-east edge | 7.0 / 5.5 | [OSM 8] |
| `b761-a/b` | 7.0 / 5.0 | [OSM 8] |
| `b762` (solar panels on the roof) | 7.0 | [OSM 8] |
| `b763-a/b/c` | 7.0 / 6.0 / 6.0 | [OSM 8] |
| `b764`: the small block in the yard | 4.0 | [OSM 4] |

## What the player does here

The player **walks round only**. They cross the Explanada between the naves and along its lawns, past the Mitsubishi's
door steps and under the Sopladores' ducts. They can walk the yard to the road. Nothing is climbed and nothing is
entered.

## The silhouette from the garden

The garden (park (0, 0)) is **617 m** to the north-west, bearing 322° from here. The Generadores' west gable is 579 m
off and the Sopladores 650 m, both at bearings 135–150° from the garden. Horno 3 is at 573 m, 164°.

The tops (13–18.5 m) stand **1.2–1.7°** over a 4 m eye, below the park's 10–15 m tree line (3–4°). So from home they're
**hidden**, like the chimneys' Horno Alto 1 yard in front of them. Only the far version matters, from the Explanada
B.O.F. and from the paths round Horno 3. On the stage's garden view, a low red line of the naves sits left of the beige
back-of-house row, under the Cerro de la Silla.

## Not part of it

- **The chimneys' Horno Alto 1 yard**, south of the Explanada: the stoves, their stacks and main, the furnace shell and its planter, the bridge, the B&W chimney and its wall, and the water tower 12 m south of the Sopladores' gable. The `neighbours` rule keeps every part 1 m clear of it.
- **The lawn-grid garden** south of the Generadores (round the shell's planter, u −100…−35, v 45…55) is park ground.
- **The Auditorio Banamex** and everything inside its outline.
- **The service road** is the park's.
- **The Mirador del Horno** is on Horno 3.

### A finding for the chimneys' owner

The chimneys' yard looks **mirrored east–west**. Three things in this round's references put the furnace shell at the
row's **east** end and the B&W chimney at its **west** end:

- Commons m01 looks east-north-east along the stove row from beyond its west end. The **B&W brick chimney stands nearest**, with the stoves receding behind it, and no shell between.
- s02, from the east, has the **rust caged cylinder in front of the B&W**.
- On the satellite, a fat round shadow (~7 m wide, ~35 m long, like a 26 m shell) leaves the row's east end, from about park (406, 547). There's a round object there (u 40…47, v 45…50).

The chimneys' blueprint puts the shell at (341.4, 567.8) and the B&W at (396, 564). If they move the shell to about
(406, 547), the Explanada's south-east corner (u > 40, v > 45) will need trimming round it. Only the paving and the
`lawn-1f`/`lawn-east` edges are near it.

## Open questions (for the user)

1. **The Generadores' brick:** red brick like the Sopladores and the Mitsubishi (yes/no)? There's no clear photo of its own faces.
2. **The back-of-house row:** keep it as plain flat-roofed boxes (yes/no)?
3. **The Sopladores' rust pipe** west of its south gable: end it on a pedestal, as now, or run it on to the stoves (pedestal/stoves)?
4. **The Mitsubishi's parapet:** five steps a side as in the photos, rather than the massing's three (yes/no)?
5. **The chimneys' Horno Alto 1 yard:** tell its owner it looks mirrored, with the shell at the east end (yes/no)?

**Photos missing (the user can paste their own):**
- the Nave Generadores' west gable, its north side and its south aisle (only its east end shows, in m02)
- the Sopladores' north gable
- the back-of-house row up close
- a recent photo of the Mitsubishi's east side
