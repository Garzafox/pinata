# Oficinas Generales y Parque Acero: the park's offices and the ball park's grandstand, part by part (draft)

This is the part list for the landmark `oficinas`: the **Oficinas Generales del Parque Fundidora** (the park's
administration) and, beside them, the grandstand of the **Parque de Béisbol Acero** ("Parque Acero", the park's sports
zone), on the park's north-east edge by gate A5 on Av. Madero. Tier **L** by registration, but it builds like an **N**
(see `docs/pinata-buildings.md`): the player **walks round** the offices (solid, no interiors) and may walk onto the
stands' aisle and up the seats, as spectators do (they're open slopes). Nothing is climbed beyond that. Every style
builds all of **O1–O2, G1–G3** from the shared blueprint (`src/pinata/prototype/edificios/oficinas/blueprint.ts`).

**Status (2026-10-10, round 1):** references, the satellite, the blueprint (87 parts, `checkBlueprint` 0) and the massing
(variant I, 1,892 triangles) are done; the massing waits for the user's OK on the layout. No photos from the user yet.
The open questions are at the end.

**Round 2 (2026-10-10, style L):** the user: "apply the texture to all of them", so variant L (`variants/l.ts`, "Mosaico")
in Horno 3 L's mosaic, 5,430 triangles, and its night plan (`night.ts`). One blueprint change, from the photos: **the
first-base arm's roof runs to u = 38 m, not 14** (a camera solve of w03 puts its end at u 37–43 for every principal point
and camera position tried, with the back wall's white posts coming out 9.8–9.9 m apart on both arms; w02 shows seven bays
of columns along it; the east end comes out at 12–18, kept at 14). The satellite's and w01's cream sheet stops at ~16 m:
past it the same roof is grey galvanised sheet (w01's and the satellite's flat grey on that arm), so L paints it grey.
The third-base arm's tower moved to 38 m along its arm (w03's right mast; nothing stands at 17 m there). Seven columns a
row on the first-base arm now (95 parts). Shots: `images/oficinas/L-w03-photo-vs-render.png`,
`L-w01-photo-vs-render.png`, `L-stands-under-roof.png`, `L-offices-solar.png`.

Confidence tags: **[OSM]** measured from OpenStreetMap / `park.json` (±1–3 m); **[SAT]** read off the satellite crop;
**[PHOTO]** read off a photo; **[SRC]** stated by a cited source; **[MAP]** the official map's hotspots; **[?]** a guess.

## What the two OSM ways are (identity settled)

| OSM way | Tags | Park centroid | Size | What it is |
|---|---|---|---|---|
| **579371888** | `building=yes` | (323.4, −41.0) | 3,229 m², `park.json` extrudes it 12 m (a default) | **The Oficinas Generales** (the park's administration). The official map's hotspot 40 "Oficinas Generales" ("the general offices in charge of the administration of Parque Fundidora… Acceso A5 · Est. E5") fits at park (360, −64) ±30 m, between this building and the stands (an affine fit of the map's hotspots to nine OSM points round the north edge; the brief's fit gave (334, −44)) [MAP]. Milenio: parking lot E5 "Acero" is entered from Av. Madero "at the height of the park's general offices" [SRC] — E5 is the lot along this building's west side. The aerial w01 shows it: a long white two-storey block with a rounded roof edge [PHOTO]. |
| **579371887** | `building=roof` | (405.2, −91.8) | 2,382 m², extruded 4 m | **The grandstand of the Parque de Béisbol Acero**: the V of stands behind home plate, partly roofed. The pitch (way 30987028, `leisure=pitch`, `sport=baseball`, name "Parque Acero", 0.76 ha) shares its inner edge. ESTADIOSdeMÉXICO: "a baseball park for 3,600 spectators, inside Parque Fundidora" [SRC]; the official map's hotspot 61 "Parque Acero", the sports zone, and gate A5 "Parque Acero" [MAP]. It also hosts concerts on the field (Macrofest, 23 Nov 2025) [SRC]. OSM's "roof" outline is the whole stands (covered and open), not just the roof. |

Nearby and **not** this landmark: gate A5's canopy (way 579371868, the `accesos` landmark); the official map's
"Seguridad" (38) and one "Renta de Bicicletas" (41) — the fit puts them at park ≈ (257, 9) and (221, −45), west of E5 by
the Prieto garden, with no OSM building; the Línea 6 station north of Av. Madero (way 1525789457, outside the fence).

## Sources

### Saved in `images/oficinas/` (downloaded 2026-10-10)

| File | Source | Viewpoint (checked) | What it shows |
|---|---|---|---|
| `w01-parque-acero-aerial-from-south-mxestadios.jpg` (739 × 415) | @MXESTADIOS on X, 23 May 2025, [status 1926054188628234648](https://x.com/MXESTADIOS/status/1926054188628234648) (`pbs.twimg.com/media/Grq3n0TXIAAYivn.jpg`) | drone, high, **south** of the field looking **north**: Av. Madero and the elevated Metro line across the top, the outfield and Boulevard Acero's path at the bottom | **Both buildings.** The offices (left): a long white block with a rounded parapet edge along the parking lot, a short wing bent north-east at its north end, a wing angled along the first-base side from its south end (the rounded south-west corner, a dark rooftop hatch), the service yard between them with stalls; a red light mast by its south-east corner. The stands (right): the V round home plate, its middle under a pale curved roof, both arms' outer ends open grey concrete, the field's dirt infield and grass; red light masts round the outfield and behind the stands. The roofs are white here (before the solar panels). |
| `w02-stands-roof-from-third-base-aisle-mxestadios.jpg` (1354 × 1020) | the same post (`Grq3qTlW4AA_Oap.jpg`) | on the **east (third-base) arm's** front aisle, looking **west-south-west** toward home and across to the first-base stands (the field on the left, the seats rising on the right) | **The section.** A front aisle behind a low wall and a steel rail; numbered concrete seat rows rising to the back; the roof: corrugated sheet on **red steel rafters** sloping up toward the field, on **two rows of red columns** (one mid-seats, one at the back), its front edge cantilevered over the aisle; across the field the other arm's open seats and its roof's end; a dugout's canvas; two red light masts. |
| `w03-stands-from-centre-field-mxestadios.jpg` (1766 × 908) | the same post (`Grq4CC1WwAEVRVb.jpg`) | the outfield, looking **north** at home plate (dusk) | **The front.** The roofed middle (about 60 % of the stands' width as seen; the roof's front edge dips a little at the corner), the open wings both sides; a **green-painted field wall** with **two dugout openings**; white posts along the stands' back; two tall red masts behind the stands near the roof's ends. |
| `w04-field-light-masts-looking-southeast-macrofest.jpg` (2048 × 1366) | @JulietaLopezBa on X, 23 Nov 2025, [status 1992743734442897547](https://x.com/JulietaLopezBa/status/1992743734442897547) (`G6el3SOXIAAgRSB.jpg`) | on the field during the Macrofest, looking **east-south-east** (the Cerro de la Silla behind, three of the chimneys) | The **light masts**: red, ~25–30 m, lamp frames on top; a tall tower on the left (north-east, on Madero). |
| `satellite-esri-z19-north-up.jpg` | Esri World Imagery z19, resampled into **park coordinates** (x east, z south from the garden), park x 288.5…471.5, z −141.5…41.5 (183 m square, 0.229 m/px), ticks every 10 m (yellow every 50 m, labelled); OSM buildings red, the pitch blue, paths and roads cyan, the parking lot orange | north up | The plan (below). The imagery sits ~3–5 m north-west of OSM here (tall things lean), and it shows the offices' roofs covered in **solar panels** (rows over almost the whole roof) and the yard's carports/stalls. |
| `massing-drone.png`, `massing-drone-vs-satellite.jpg` | the stage, variant I, a camera straight down over the same square (fov 34°, 300 m up) | north up | The massing beside the satellite: they agree (see the check below). |

Also looked at and not kept: the Macrofest stage and performer shots (no buildings), Wikimedia Commons (no photos within
200 m of the site), Foursquare and mxfirmas listings (no usable photos). **No photo of the offices from the ground** was
found: their façades, doors and windows are unknown.

### Text

- **Oficinas Generales:** official map hotspot 40, group Servicios, "Acceso: A5 · Est. E5" [MAP,
  [parquefundidora.org/mapa](https://www.parquefundidora.org/mapa/)]. Milenio on the parking lots: E5 "Acero" is reached
  from Av. Francisco I. Madero "a la altura de las oficinas generales del Parque" [SRC,
  [Milenio](https://www.milenio.com/politica/comunidad/estacionamientos-de-parque-fundidora-horario-precio-cuales-son)].
  The park's postal address is Av. Fundidora y Adolfo Prieto S/N, Col. Obrera [SRC, ibid.]. Its history (a Fundidora
  building reused, or new with the park) is unknown [?].
- **Parque de Béisbol Acero:** "un estadio de beisbol para 3,600 espectadores" [SRC, ESTADIOSdeMÉXICO, w01's post]; the
  park's first master plan included "el parque de béisbol infantil" [SRC,
  [es.wikipedia Parque Fundidora](https://es.wikipedia.org/wiki/Parque_Fundidora)]; the official map: "zona deportiva…
  conecta con la pista del Boulevard Acero" [MAP]. Also called "Campo de Béisbol Acero" [SRC, the Macrofest posts].

### OSM and the park data

| What | OSM | Park position | Size |
|---|---|---|---|
| The offices | way **579371888**, `building=yes` | centroid **(323.4, −41.0)** | 3,229 m²; west wing ~110 × 17 m (its faces at bearing ~175°), the north-east tip ~29 × 8 m, the south link ~33 × 15 m, the south wing ~43 × 15 m (bearing ~31°) with a wider head at its north end |
| The grandstand | way **579371887**, `building=roof` | centroid **(405.2, −91.8)** | 2,382 m²; two arms ~18.6–19.1 m deep, the outer corner rounded |
| The pitch "Parque Acero" | way 30987028, `leisure=pitch`, `sport=baseball` | (417, −37) | 0.76 ha; its foul-line edges at bearings ~153° and ~53°, 79.6° apart, the corner chamfered |
| Estacionamiento E5 | way 431291261, `amenity=parking` | (281, −70) | the lot along the offices' west side |
| Gate A5 and its canopy | point A5 (451.4, −127.4); way 579371868 | (451, −127) | the `accesos` landmark's |
| The fence | `park.json` `fence` | (300.3, −135.3) → (317.9, −136.8) → (476, −149.8), then south along the east side | 15–25 m north of everything here |

- **Distance from the garden** (park (0, 0)): the offices **326 m**, the stands **415 m**, the landmark's origin 363 m, all
  to the east-north-east. Both are past the near range (250 m): **the garden sees the far version.** From the garden
  the offices show as a long low white wall end-on, past Prieto's auditorio; beyond, the stands' pale roof and the light
  towers' red masts (28 m) over the trees.
- **One owner:** no other landmark's blueprint or `BUILDINGS` list has anything inside these footprints (Prieto ends at
  park x ≈ 250; `accesos` owns gate A5's canopy, 5 m north of the stands' east end).

## Where things are

**Frame:** the landmark's origin is `info.ts` `ORIGIN`, park **(358.1, −62.6)**, the two footprints' combined area
centroid (no hero; the park places it by this point). x east, z south, ground 0. The offices are laid out on their OSM
edges' lines; the stands in the frame `STANDS` (below). All parts are written in park coordinates and moved into the
frame with `park()`.

### The offices (OSM, the satellite, w01)

A **J**: the long **west wing** along E5 (17 m wide, from z ≈ −102 to +7), a short **tip** bent north-east from its north
end (to (334, −121)), a **link** along the south (the rounded south-west corner, radius ~6 m), and the **south wing**
angled north-north-east from the link along the field's first-base side, its north end a wider **head** cut on the
diagonal (its end face from (341, −57) to (358, −37)). Two storeys, ~8 m to a rounded parapet [PHOTO w01, ?: OSM's 12 m
is the park's default]. Flat roofs, now covered in solar panels [SAT]. Between the wings, the service yard: asphalt with
a service road (way 942543915), stalls and carports (not in OSM; not built).

### The grandstand (OSM, the satellite, w01–w03)

`STANDS`: the field's two front lines (the pitch's edges) meet at the apex (399.7, −108.8). The stands' front rounds
the corner on a circle of radius **10 m** about **(403.2, −93.6)** — it passes through the pitch's three chamfer points
within 0.3 m — and each arm runs on from its tangent point: the **first-base arm** 50.1 m south-south-west, the
**third-base arm** 53.8 m east-north-east, the stands outward (away from the field) 18.5 m deep [OSM: 18.6–19.1 along the
arms, ~17.3 at the corner]. The roof covers the rounded corner and **the first 14 m of each arm** [SAT: the white roof ends
~23 m from the apex along the front; w03: ~60 % of the width as seen]; the arms' outer ends are open seats.

Section, outward from the field's front line: the field wall (0.3 m, 1.5 m tall: 0.3 m over the aisle, green), the
front aisle (2.2 m wide, 1.2 m up), the seats (14.7 m, from 1.6 to 8.0 m: 23.5°, ~18 rows), the back wall (to 9.0 m).
The roof over v 0.8…18.8: its front edge 11.3 m up, its back 10.5 (it rises toward the field: w02), on two rows of red
columns (mid-seats and the back) [PHOTO w02, heights ?].

### The light towers

Four red masts round the outfield, placed from their shadows on the satellite (park (358.5, 0.8), (401.3, 15.8),
(446.3, 6.8), (457.5, −25.5)), and two behind the stands near the roof's ends (w01, w03; placed [?]). 28 m [PHOTO w04, ?],
a lamp frame on top facing the field's middle.

## The parts (as built in the blueprint)

| Group | Part(s) | What | Size / where |
|---|---|---|---|
| **O1** | `office-west` | the long west wing on E5 | 110 × 17 m, 8.0 m [OSM; height PHOTO/?] |
| O1 | `office-tip` | the tip bent north-east at its north end | 29.1 × 8.5 m, 7.9 m [OSM, SAT] |
| O1 | `office-link` | the link along the south | 33 × 15.2 m, 7.84 m [OSM] |
| O1 | `office-south` | the south wing along the first-base side | 44 × 14.9 m, 8.0 m [OSM] |
| O1 | `office-head` | the south wing's wider north end, cut on the diagonal | 26.3 × 10.5 m, 7.92 m [OSM, SAT] |
| O1 | `office-corner` | the rounded south-west corner | a quarter round, r 5.9 m, 7.72 m [OSM, PHOTO w01] |
| **O2** | `office-*-roof` | each wing's flat roof, inset 0.3 m inside its parapet | 6 cm over its wing [SAT] |
| O2 | `office-*-solar` | each wing's solar array (where no taller wing covers it) | 15 cm over the roof [SAT] |
| **G1** | `stands-field-wall-0…7` | the green field wall round the V (the arms and the corner's six chords) | 0.3 m, 1.5 m [PHOTO w03] |
| G1 | `stands-aisle` | the front aisle, one slab round the V | 2.2 m wide, 1.2 m up [PHOTO w02] |
| G1 | `stands-seats-w`, `-c0…c5`, `-e` | the raked seats: a slope per arm, one per wedge of the corner | 14.7 m deep, 1.6 → 8.0 m [OSM, PHOTO; ?] |
| G1 | `stands-back-wall-0…7` | the back wall | 0.3 m, 9.0 m [?] |
| G1 | `stands-dugout-w`, `-e` | the dugouts, field side of the wall, 10–22 m along each arm | 12 × 2.6 m, 1.1 m [PHOTO w03, ?] |
| **G2** | `roof-w`, `roof-c0…c5`, `roof-e` | the roof's sheets: one per arm, one per wedge; every other one lifted 6 cm and lapped 10 cm over its neighbours | v 0.8…18.8, 11.3 → 10.5 m, 0.25 m thick [SAT, PHOTO w02; heights ?] |
| G2 | `roof-col-*` | the red columns: two rows (v 8.5 and 16.5), three per arm, one per wedge | 0.35 m square, 24 [PHOTO w02] |
| **G3** | `tower-0…5`, `tower-*-lamps` | the light towers and their lamp frames | 28 m [SAT, PHOTO w01/w03/w04; ?] |

**The check:** `checkBlueprint` reports **0**, with the kit's rules and four of this landmark's, each proved with a
seeded break (a copy of PARTS with one part moved or resized):

| Rule | What it checks | Seeded break | Reported |
|---|---|---|---|
| `flush` (copied from Prieto) | no two solids' faces in one plane facing the same way where they overlap | the tip raised to the west wing's 8.0 m | `office-west`'s and `office-tip`'s tops flush |
| `fence` | everything 1 m or more inside the park's fence | a north tower moved 52 m north | −3.65 m from the fence |
| `roof-laps` | the roof's sheets round the V lap 5–15 cm, one 6 cm over the other | the east sheet dropped flush; a corner sheet widened to lap 0.4 m | flush; laps 0.40 m |
| `headroom` | 2.1 m clear from every seat and the aisle to the roof's underside | the west sheet dropped 1 m | 1.42 m over the seats |

**The massing against the satellite** (`images/oficinas/massing-drone-vs-satellite.jpg`, the same 183 m square): the
offices' J, the tip, the head and the rounded corner sit on the satellite's roofs (the satellite's ~3–5 m lean to the
north-west aside); the stands' V, the rounded corner and the roof's extent over the corner and the arms' first bays match;
the four outfield masts stand at their shadows' feet. The satellite's offices are ~2–4 m wider than OSM's ring
(their rounded parapet overhangs); the blueprint keeps OSM's.

## Not part of this landmark

- **Gate A5's canopy** and the fence (`accesos` and the park's).
- **The ball field itself:** its infield dirt, grass, bases and mound are the park's ground; the backstop net, the
  outfield fence (a low green rail, w03) and the field's bullpens are not built (props, later, if wanted).
- **Estacionamiento E5** and its carports; the yard's stalls, tents and carports (not in OSM).
- **The Línea 6 station** across Av. Madero (city ring).

## Still [?], for the user's check

1. **The offices' height and façades:** ~8 m, two storeys, as w01 suggests (OSM/park: 12 m)? No ground photo was found:
   where's the entrance (the yard side, or E5's)?
2. **The light towers:** keep all six masts as part of this landmark (they're the field's), or drop them?
3. ~~**The stands' roof**~~ settled in round 2: the first-base arm's runs 38 m (w02, w03), the third-base arm's 14 m.
4. **The dugouts:** low blocks in front of the field wall as built, or sunk into the stands' front?
5. **The solar panels on the offices' roofs** (the satellite, recent): keep them, or the plain white roofs of w01?
