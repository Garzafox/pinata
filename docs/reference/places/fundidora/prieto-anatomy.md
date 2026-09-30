# Carlos y Adolfo Prieto: the auditorio, the school and their grounds, part by part (draft)

This is the part list for the landmark `prieto`: the **Auditorio Carlos Prieto** and the **Escuela Adolfo Prieto**
(both CONARTE's, on the park's north edge by gate A4 on Av. Madero), with the **Explanada Carlos Prieto** between them
and the **fountain garden** east of the school. Tier **L** (see `docs/pinata-buildings.md`); the player **walks round
them**, over the Explanada, up the school's steps and ramp to its doors and along the garden's walks (the user,
2026-09-29). The buildings are solid; no interiors. Every style builds all of **S1–S3, A1–A3, G1–G2** from the shared
blueprint (`src/pinata/prototype/edificios/prieto/blueprint.ts`).

**Status:** the blueprint is written from six web photos (w01–w06), the Esri satellite and OSM; its massing (variant I)
is waiting for the user's OK on the layout. No photos from the user yet. The open questions are at the end.

Confidence tags: **[OSM]** measured from OpenStreetMap / `park.json` (±1–3 m); **[SAT]** read off the satellite crop;
**[PHOTO]** read off a photo; **[SRC]** stated by a cited source; **[?]** a guess.

## Sources

### Saved in `images/prieto/` (downloaded 2026-09-29)

| File | Source | Viewpoint (checked) | What it shows |
|---|---|---|---|
| `w01-escuela-east-front-commons.jpg` | Wikimedia Commons, [File:Escuela Rodolfo Prieto - Fundidora Monterrey.jpg](https://commons.wikimedia.org/wiki/File:Escuela_Rodolfo_Prieto_-_Fundidora_Monterrey.jpg) (CC BY-SA 4.0, Sahaquiel9102; the 1280 px thumbnail) | ground, on the forecourt, square to the **east** front, looking west. Taken 12 Oct 2025 15:34: the sun is in the south-west and the front is in shade, so it faces east | The **entrance front**: two storeys of white render to a flat parapet (~10 m), a **cream plinth** (~1.1 m), a regular grid of steel windows in bays of ~2.3 m, **"ESCUELAS"** in raised letters in the parapet band, **"“ADOLFO PRIETO”"** over the entrance; the entrance a projecting **frame with a Greek-key (fretwork) border** (~6.6 m wide, ~5.6 m tall) round recessed dark double doors; four red steps up; a **ramp** with a steel rail running to the right (north) along the front; the forecourt paved in pale squares with dark bands. |
| `w02-escuela-east-front-from-northeast-conarte.jpg` | CONARTE, [Espacios](https://conarte.org.mx/espacios/) (`IMG_4316-1-840x560.jpg`) | ground, the forecourt north-east of the entrance, looking south-west. EXIF 21 Jul 2021 12:25 (the sun high in the east: the front is lit) | The whole east front: the entrance left of the middle as seen, 9 bays to its left (south) and 6 to its right, the north end's corner; the flat parapet; the paving grid. |
| `w03-escuela-aerial-from-northeast-mexicoescultura.jpg` | México es Cultura, [Escuela Adolfo Prieto](https://www.mexicoescultura.com/recinto/68689/escuela-adolfo-prieto.html) (`escuela_adolfo_prieto_aerea_dji_0057_997x560.jpg`) | drone, high, north-east of the school, looking south-west: Nave Lewis with its Domo left of centre, the Sierra Madre and downtown's towers behind, the Arena's roof right | **The section.** The east front (receding left) and the long north side (receding right); the **red flat roof** all round; the **pale gabled sheet roof** over the courtyard, its eaves on the flat roof, its **east gable open on a triangular steel truss**, its ridge ~4 m over the roof; a row of rooftop units along the north; a small red-roofed porch on the north side by the east corner; the paved grid forecourt with a red play frame. |
| `w04-auditorio-west-front-elnorte.jpg` | El Norte, ["Se queda sin sede Mexico Opera Studio"](https://www.elnorte.com/se-queda-sin-sede-mexico-opera-studio/ar2564299) (`5442034.jpg`) | ground, close, on the Explanada, looking east at the **west** end (see the orientation below) | **The auditorio's front**: white **Art Déco** render; at the left a **two-storey block** (three small upper windows, one below); a **pylon** with a **relief panel** (an animal) over two tall steel windows; a **recessed porch** under a flat lintel with the dark doors (México Ópera Studio's banners); a second, narrower **pylon** with a relief; a lower end with one window. A tree and the Explanada's paving in front. |
| `w05-auditorio-interior-stage-to-balcony-elnorte.jpg` | the same article (`5442032.jpg`) | inside, from the stage looking to the back | The **hall**: a **gabled timber ceiling on arched steel trusses** springing from pilasters, high windows in the side walls, a **balcony** across the back under a row of clerestory windows. (Not built: exterior only; it sets the hall's gable and the stage/balcony ends.) |
| `w06-escuela-courtyard-galleries-roof-minube.jpg` | minube, [Escuela Adolfo Prieto](https://www.minube.com/rincon/Escuela-adolfo-prieto-a3578266) (`48cde140….jpg`, downscaled here from 3264 px to 1280) | inside the courtyard | The **courtyard**: two storeys of galleries on red columns round it, papel-picado banners, the **translucent roof** over it (the satellite's pale gable). |
| `satellite-esri-z19-north-up.jpg` | Esri World Imagery z19 (0.27 m/px), resampled into **park coordinates** (x east, z south from the garden; ticks every 10 m, yellow every 50 m, labelled), 200 × 180 m (park x 60…260, z −150…30); OSM outlines red, park paths cyan, the fence magenta, the park's areas and water blue | north up | The plan (below). Crops in each building's own frame are in the scratchpad (`framecrop.py`). The image leans: the school's roof sits ~5 m east of its OSM outline and its west wall shows as a dark strip. |

Also looked at and not kept: CONARTE's interior workshop photos, México Ópera Studio press photos (interiors),
a yarn-bombing photo of the school's steps (Commons). The user's photos, if they add any, go in the same folder.

### Text

- **Escuela Adolfo Prieto:** the Fundidora's schools "Acero Mixta" were founded in 1911 by the Spanish educator Adolfo
  Prieto and renamed "Adolfo Prieto" in 1945; this building is "monumental, in the style of the 1950s" [SRC,
  [cultura.gob.mx / México es Cultura](https://www.mexicoescultura.com/recinto/68689/escuela-adolfo-prieto.html),
  via a search summary]. Today CONARTE's centre for training and production in contemporary art [SRC,
  [CONARTE Espacios](https://conarte.org.mx/espacios/)]. OSM tags it `building=school`, 2 levels, note "Conarte".
- **Auditorio Carlos Prieto:** artistic heritage (INAH) from the 1920s, built for concerts, dance, theatre and film;
  run in turn by the Fundidora, Fonapas, Conarte and the Fórum [SRC, [Milenio, J. R. Mendirichaga, 2014](https://www.milenio.com/opinion/jose-roberto-mendirichaga/tribuna-sembradora/auditorio-carlos-prieto)];
  also called "Auditorio Acero". Home of México Ópera Studio from 2020 until February 2026 [SRC,
  [Enfoque Monterrey](https://enfoquemonterrey.com.mx/2026/02/25/se-despide-mexico-opera-studio-del-auditorio-carlos-prieto/)].
  The README's "in an industrial shed" fits the hall's steel-trussed gable (w05) behind an Art Déco front (w04).
- **The Explanada Carlos Prieto** holds the **Fuente Obreros del Acero**, a tribute to the steelworkers [SRC, a search
  summary; es.wikipedia's page doesn't say it: **[?]**]. The fountain in the Explanada has a sculpture group on a
  pedestal (the satellite's shadow).

### OSM and the park data

| What | OSM | Park position | Size |
|---|---|---|---|
| Escuela Adolfo Prieto | way **695977672**, `building=school`, `building:levels=2` | area centroid **(123.35, −32.70)**; `park.json` extrudes it 8 m | **64.8 × 38.7 m**, long sides at bearing **85.2°**, 2,511 m² |
| Auditorio Carlos Prieto | way **431291264**, `amenity=theatre` | area centroid **(200.48, −85.25)**; `park.json` extrudes it 14 m | **51.1 × 18.0 m**, long sides at bearing **84.4°**, 919 m² (the satellite: ~22 m across) |
| Acceso 4 (gate A4's canopy) | way **579371871**, `building=roof` | (161.1, −107), the gate point A4 at (161.1, −108) | 22 × 10 m; the park's canopy building |
| The Explanada | a `plaza` area | centroid (153, −83) | 4,213 m², from the fence to the school, down the school's east side |
| The two basins | `natural=water` | (143.1, −84.1) and (198.7, −42.0) | 65 m² each: 8 m squares turned alike (their sides at 39.5° / 129.5°) |
| The parking lot and its carports | a `parking` area | (107, −85) | 2,169 m²; its rows of carport roofs aren't in OSM |
| The fence (Av. Madero) | `park.json` `fence` | (117.1, −119.4) → (159.1, −123.1) → (192, −125.9) → (246.2, −130.6) | |

- **Distance from the garden** (park (0, 0)): the school's centroid **128 m** (its south-west corner **93 m**), the
  auditorio **218 m**, both to the east-north-east. Both are inside the near range (250 m): **the near version is
  always on screen from home**, as with Nave Lewis. Keep the style lean.
- **One owner:** no other landmark's blueprint has parts here (the chimneys, the Centro de las Artes and Papalote are all
  200 m or more south).

## Where things are

**Frame:** the landmark's origin is `info.ts` `ORIGIN`, park **(144.0, −46.8)**, the two footprints' combined area
centroid (it has no hero; the park places it by this point). x east, z south, ground 0. Each building has its own frame
(`SCHOOL`, `AUD`): **u** along its long side (bearing ~85°), **v** across (bearing ~175°), from its OSM centroid.

### Orientation (the evidence)

- **The school's entrance is on its east end.** The drone photo w03 looks south-west from the north-east (Nave Lewis and
  the Domo left of centre): the entrance front recedes to the left, i.e. runs north–south. It is 17 bays wide (w01, w02),
  the 38.7 m end, not a long side. The courtyard's gable runs away from it (w03), and runs east–west on the satellite. And
  the light agrees: w01 at 15:34 in October has the front in shade, w02 at 12:25 in July has it lit.
- **The auditorio's entrance is on its west end, onto the Explanada.** Its Art Déco front (w04) is ~22 m wide, which fits
  the west end, not the 51 m long sides; the forecourt in the photo is paved and tree-shaded like the Explanada; on the
  satellite the west edge shows a white strip (the porch's lintel) south of the middle. Inside (w05) the stage is at the
  east end and the balcony at the west end, over the foyer.

### The grounds (the satellite, rectified; `park.json`)

- **The Explanada** is paved in pale squares (~6 m) framed by darker bands. In the park convention these are
  terracotta-red bands (the user's Truly360 shots next door), and a style should paint the grid. It runs from the fence
  (a strip along it) south to the school's north face, and from the parking lot's edge (x ≈ 123–127) east to the
  auditorio's west front. An arm, the school's **forecourt** (~20 m wide), runs down the school's east side to z ≈ −18,
  where two sett footways carry on south. A north-east lobe runs round the east of the gate's canopy. Trees stand in it
  (the park's), with the **Fuente Obreros del Acero** in the middle of its west half.
- **The Fuente Obreros del Acero:** a diamond basin, 8 m square, turned 39.5° (OSM's water), with a pale rim about 0.6 m
  wide and a sculpture on a pedestal in the middle (its shadow is tall).
- **The fountain garden** lies east of the forecourt, about 60 × 55 m (park x 178…238, z −75…−20). It has dense trees,
  lawn and picnic tables. **Diagonal walks** run square to the diamond basin at its middle (8.1 m, turned like the
  other): an apron round the basin and four arms, the north-west one reaching the forecourt. The arms' reach under the
  trees is [SAT, ?].
- **Round the auditorio:** trees from its north side to the fence; a paved strip along its south side, then the garden;
  lawn and trees east to the service road (x ≈ 245–254).

## The parts (as built in the blueprint)

| Group | Part(s) | What | Size / where |
|---|---|---|---|
| **S1** | `school`, `school-plinth` | the two-storey block to its parapet; the cream plinth 10 cm proud | 64.8 × 38.7 m [OSM], 9.8 m [PHOTO w01]; plinth 1.1 m [PHOTO] |
| S1 | `school-roof` | the red flat roof, inset 0.3 m inside the parapet | [SAT, w03] |
| S1 | `school-porch-n` | the little red-roofed porch on the north side by the east corner | 4 × 3 m, 3.2 m [PHOTO w03, ?] |
| **S2** | `school-court-canopy` | the courtyard's pale gabled sheet roof, standing on the flat roof, ridge east–west | 57.2 × 26.8 m; eaves 0.5 m, ridge 4.7 m over the roof (14.1 m) [SAT, w03]; 2 m from the west end, 5.6 m from the east, 6 m from the long sides [SAT] |
| S2 | `school-plant-n1…n4`, `-s1…s3` | rooftop units in a row along each side of the courtyard roof | 2.2 × 1.4 × 1.1 m [SAT, w03] |
| **S3** | `school-portal`, `school-doors` | the fretwork frame round the entrance; the dark doors 6 cm proud of it | 6.6 × 5.6 m, 0.35 m proud; doors 3.8 × 3 m [PHOTO w01] |
| S3 | `school-landing`, `school-steps`, `school-ramp` | the floor 0.6 m up outside the doors; four steps down to the forecourt; the ramp down along the front to the north (1:12) | landing 1.6 m, steps 1.85 m, ramp 1.5 × 6 m [PHOTO w01] |
| S3 | `sign-escuelas`, `sign-adolfo-prieto` | "ESCUELAS" in the parapet band; "“ADOLFO PRIETO”" over the portal | [PHOTO w01] |
| **A1** | `aud-hall` | the tall hall, gabled along its length (the satellite's white box, its north slope grey) | 28.6 × 14.4 m, eaves 9.5, ridge 12.6 [SAT; heights ?] |
| **A2** | `aud-foyer-n`, `aud-porch-back`, `aud-foyer-s` | the foyer across the west end, 7.2 m; the porch's back wall 2.5 m in | 11.5 × 22 m [SAT, w04] |
| A2 | `aud-foyer-upper` | its two-storey north end (w04's left block) | 7.5 × 6.5 m, to 9.4 m [PHOTO] |
| A2 | `aud-south`, `aud-east` | the one-storey south range (rooftop plant), the backstage block east | 39.5 × 7.8 m, 5.5 m; 11.5 × 14.2 m, 7 m [SAT; heights ?] |
| A2 | `aud-*-roof`, `aud-plant-1…3` | their red flat roofs; the plant on the south range | [SAT] |
| **A3** | `aud-pylon-n`, `aud-pylon-s` | the Art Déco pylons with their relief panels (the reliefs are the style's) | 4.9 m and 3.6 m wide, 0.4 m proud, 9.8 m [PHOTO w04] |
| A3 | `aud-porch-lintel`, `aud-doors` | the lintel over the porch (4.8–7.2 m); the dark doors at its back | porch 5.1 m wide [PHOTO w04] |
| **G1** | `plaza` | the Explanada's paving (one sheet, 10 cm): the park's plaza ring, its north edge 1 m inside the fence, run to the auditorio's front and into its porch, tucked 0.3 m under the school | [OSM, SAT] |
| G1 | `obreros-rim-a…d`, `water-obreros`, `obreros-statue` | the Fuente Obreros del Acero: its seat-rim (0.6 m), water 6 cm under it, the sculpture on its pedestal | 8 m basin [OSM]; statue 4.9 m [?] |
| **G2** | `garden-walks` | the garden's walks: the apron round the basin and four arms, 2.5 m wide, 6 cm over the paving they lap onto | arms NW 23 m (to the forecourt), SE 19, NE 14, SW 14 [SAT, ?] |
| G2 | `garden-rim-a…d`, `water-garden`, `garden-jet` | the garden's fountain: its rim, water, a low jet bowl | 8.1 m basin [OSM] |

### The silhouette from the garden

From the garden (93–218 m, looking east-north-east) you see the school's **west end and its south side**: a long,
low white block with a cream plinth, the **courtyard roof's west gable** rising 4 m over the parapet, and the rooftop
units. Beyond the school's north-west corner, the auditorio's **hall gable** (12.6 m) stands over its red-roofed foyer.
The Explanada's fountain shows over the grass to the left. The school's west end has no photo: its windows are the
style's guess.

### Not part of this landmark

- **Gate A4's canopy** (Acceso 4, the park's canopy building) and the **fence** along Av. Madero: the park's. The paving
  runs under the canopy and stops 1 m inside the fence; nothing else stands within 1 m of the canopy (the `gate` rule).
- **The parking lot** west of the Explanada and its **rows of carport roofs** (the "pavilions"): the park's parking area.
  The carports aren't in OSM, so the park doesn't draw them; they're worth a prop later.
- **The two small grey-roofed buildings** south of the garden (park (202–234, −24…−11)): not in OSM; not drawn.
- **The semicircular white bench** by the fence at (180, −119) and the long planter along the fence: props, later.
- Lamps, benches, picnic tables and the play frame on the forecourt (w03): props, later. The park's trees stay.

## Still [?], for the user's check

1. **The auditorio's front:** is w04 its **west end**, onto the Explanada, as built? Or is it the south side, facing the
   garden? And is the tall pale box on the satellite **one gabled hall**, or a taller stage house at its west end (the
   satellite's grey west third is wider)?
2. **The auditorio's depth:** OSM says 18 m, the satellite ~22 m. The massing takes 22.
3. **The school's west end:** the satellite shows a dark strip there and the courtyard roof reaching within 2 m of it. Is
   there a west range at all, and what does that face (the one the garden sees) look like?
4. **The heights:** the auditorio's hall (eaves 9.5, ridge 12.6) and its blocks (7.2 / 9.4 / 7 / 5.5 m), and the
   courtyard roof's rise (4.2 m), are estimates.
5. **The garden's walks:** four arms from the fountain as built, or more of a network under the trees? And should the
   picnic tables and the carports come in as props?
6. **The fountain's name and sculpture:** is the Explanada's the Fuente Obreros del Acero, and what does its group
   look like? A close photo would settle it.
