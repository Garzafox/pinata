# Accesos del parque: anatomy (gates A1–A10)

**Key:** `accesos` · **Folder:** `src/pinata/prototype/edificios/accesos/` · **Tier:** prop-sized landmark (N/P), about
650 triangles a gate in card · **What the player does:** walks through them. They don't climb them or go inside. The
gates stand swung open into the park, as they do by day.

**Status (2026-10-10):** round 1 gave the blueprint and massing variant I
(`http://localhost:3003/prototype/edificios?b=accesos&variant=I`). The user answered "apply the texture to all of them",
so round 2 styled it straight in Horno 3 L's mosaic: variant L, "Mosaico"
(`http://localhost:3003/prototype/edificios?b=accesos&variant=L`), with its night plan in `night.ts` (see "Style L"
at the end). The open questions keep the blueprint's defaults.

**Confidence tags:**
- **[OSM]** comes from `park.json` or `osm.json`, accurate to about 1–2 m.
- **[SAT]** is read off the Esri z19 crops, which have about 0.27 m pixels and a 2–5 m lean (see the grounds section).
- **[PHOTO]** is estimated from the web photos.
- **[?]** is a guess.

## Sources

| File | Source | Looks | Shows |
|---|---|---|---|
| `w01-acceso5-corten-booth-green-canopy-totem-telediario-2025.jpg` | Telediario, [Accesos Pa'l Norte 2025](https://www.telediario.mx/espectaculos/accesos-pal-norte-2025-a-parque-fundidora) (`el-acceso-al-parque-fundidora.jpg`, 1200×675) | Acceso 5 from the street side. Line 6's viaduct is under construction behind it, and the Sierra Madre is behind that, so the camera probably looks south or south-west [?]. | The **totem**: a black board on two posts reading "ACCESO 5 / BIENVENIDOS". The **booth**: a block clad in corten panels, taller than the canopy. The **canopy**: translucent green panels on black cantilevered ribs, running into the booth's face. The black bar fence along the street. |
| `w02-under-canopy-gate-line-black-gates-telediario-2021.jpg` | Telediario, [reapertura 2021](https://www.telediario.mx/local/parque-fundidora-reabrira-puertas-actividades-fisicas) (`123_1_3.jpg`, 1200×747) | Under a canopy, along its gate line. The gate's number is unknown. | **Black square columns** stand on the gate line between **black bar gate leaves** about 2.3 m tall. The **roof** is green translucent panels between black ribs. Its **edge beam is arched along the gate line** and comes down toward one end, where a corten panel shows. |
| `w03-under-canopy-red-gates-round-columns-milenio-2014.jpg` | Milenio, [Blindan perímetro de Fundidora](https://www.milenio.com/estados/blindan-perimetro-fundidora-visita-pena-nieto) (2014, 375×253) | Under a canopy, toward the park. | The **earlier finish**: pale round columns, **red** bar gates, and a curved, ribbed roof. |
| `w04-booth-window-corten-sill-black-gate-reforma-2020.jpg` | Reforma, [Reabre Parque Fundidora](https://www.reforma.com/reabre-parque-fundidora/ar1998217) (2020, 960×640) | At a gate, beside its booth. | The **booth's window** over a corten sill, onto the passage (the access-rules poster hangs in it). A black gate leaf is swung open. The canopy's ribs are overhead. |
| `w05-corten-block-pal-norte-queue-reforma-2024.jpg` | Reforma, [Arman largas filas para entrar a Pa'l Norte](https://www.elnorte.com/arman-largas-filas-para-entrar-a-pa-l-norte/ar2781647) (2024, 960×640) | A gate on Av. Madero, with the yellow pedestrian bridge. | A tall **corten block** (about 5–6 m) with the canopy's dark soffit beside it. |
| `w06-acceso4-remodel-proposal-render-behance.jpg` | Behance, [Parque Fundidora – Casetas de acceso](https://www.behance.net/gallery/189867687/Parque-Fundidora-Casetas-de-acceso) (1200×675). El Norte used it for "Licita / Remodelará accesos Parque Fundidora". | Acceso 4 from Av. Madero. | **A proposal, not what stands.** A brick box carries the PARQUE FUNDIDORA logo, an arched black portal canopy stands in front of it, and there is a totem "ACCESO 4". It keeps the arch. Nothing in the photos up to 2025 shows it built. |
| `satellite-esri-z19-gates-north-up.jpg` | Esri World Imagery z19, resampled into park coordinates. There is one 60 × 60 m crop per gate, centred on its OSM ring, with 5 m ticks. The OSM rings are red, the fence magenta, the paths cyan and the roads orange. | North up. | The plans (see the next section). |
| `massing-drone.jpg` | Each satellite crop next to the massing's drone view, straight down at the same 60 m scale. | North up. | The layout check. |

**Not used:** a Posta photo of a gate under a black "PARQUE FUNDIDORA" fascia beside a corten tower carries the
"POSTIA" mark, which Posta uses for its AI images. Milenio's "imagen generada" was dropped for the same reason.

**Not found:** a clear photo of any canopy from outside, taken straight on in daylight. The user could paste one
(Street View at A3 or A4 on Av. Madero would settle the arch's height and which end the booth is at).

## The ten gates [OSM]

The official map ([parquefundidora.org/mapa](https://www.parquefundidora.org/mapa/), its "Accesos" hotspots) names
them. In `osm.json`, A3–A9 are `building=roof, layer=1` ("Acceso n Parque Fundidora") and A1 and A10 are
`building=yes`. `park.json` gives every one a height of 4 m. A2 and A7 do have OSM structures: A2's is way 1121947592
and A7's is way 579371862. Both have `city: true` in `park.json` because their centroids lie just outside the fence.

| Gate | Map name | Way | Area centroid (park x, z) | Ring L × W, long side's bearing | Park side | From the garden |
|---|---|---|---|---|---|---|
| A1 | Cintermex | 1121947593 | (−536.65, 477.30) | 21.6 × 10.1, 7.2° | east (+v) | 718 m |
| A2 | Nave Lewis | 1121947592 | (−502.22, 173.82) | 19.6 × 5.9, 7.1° | east (+v) | 531 m |
| A3 | Parque Fundidora | 579371874 | (−166.05, −78.05) | 21.4 × 10.0, 95.6° | south (+v) | 183 m |
| A4 | Escuela Adolfo Prieto | 579371871 | (161.07, −107.03) | 21.9 × 9.7, 86.1° | south (+v) | 193 m |
| A5 | Parque Acero | 579371868 | (451.47, −127.38) | 19.6 × 9.2, 86.8° | south (+v) | 469 m |
| A6 | Auditorio Citibanamex | 579371866 | (663.22, 69.90) | 17.6 × 8.9, 91.6° | south (+v) | 667 m |
| A7 | Horno 3 | 579371862 | (229.40, 684.40) | 19.4 × 7.2, 84.1° | north (−v) | 722 m |
| A8 | Salón de la Fama Béisbol | 579371857 | (−1102.45, 993.75) | 20.6 × 8.5, 113.8° | north (−v) | 1.48 km |
| A9 | Santa Lucía | 579371852 | (−1341.08, 962.78) | 42.6 × 9.0, 159.2° | north (−u) | 1.65 km |
| A10 | Torre Administrativa | 1121948933 | (−617.88, 752.04) | 24.5 × 9.5, 158.6° | east (−v) | 973 m |

The park side comes from the park's fence and the streets:
- Av. Madero runs north of A3–A5.
- Av. Fundidora runs west of A1, A2 and A10.
- Av. Constitución runs south of A7.
- The plaza and the street south of A8.
- Calle Washington runs south of A9.

`park.json` also has nine `gate` points (A1, A3–A10), each at its ring's centroid or at its OSM `barrier=gate` node.

## One design (nine gates) and A9's bridge

The satellite shows **the same roof at A1–A8 and A10** [SAT]:
- a ~20 m strip of translucent ribs, the paving showing through it;
- a narrow, opaque, pale band along its **street** side (west at A1, A2 and A10; south-south-west at A8);
- at A3, A4, A6, A7 and A8, a dark, full-width block at the **east end**, standing 3–4 m out past the OSM ring.

The photos (w01–w05) give the build:

### The parts (per standard gate, in its frame: u along the gate line, +u the booth's end; v across, the way through)

| Part | Kind / role | Size | Tag |
|---|---|---|---|
| `aN-canopy-roof` | Translucent green panels on ribs. A raised hall of its own section: an arched strip run across the gate. | It spans the ring's length (to 15 cm into the booth). Its underside springs at 3.9 m at both ends and rises 1.1 m to the middle. It is 0.18 m thick and runs from the street band to the ring's park edge. | [PHOTO] arch; [?] heights ±0.5 |
| `aN-canopy-band` | White fascia band (the satellite's pale strip). | 1.2 m wide and 0.6 deep along the street edge. It laps 10 cm over the roof, and its top sits 8 cm above the roof's. | [SAT] position; [?] depth |
| `aN-canopy-spine` | Black arched beam on the gate line. | 0.3 wide and 0.45 deep under the roof, lapping 5 cm into it. | [PHOTO] |
| `aN-col-i` | Black steel columns on the gate line. | 0.3 m square, about 4 m bays (4–5 per gate), each rising into the spine. | [PHOTO] |
| `aN-gate-ia/b` | Black bar gate leaves, two to a bay. | 2.3 m tall, swung open 90° into the park. | [PHOTO] |
| `aN-booth` | Corten block at the +u end. | 4.4 m along u (0.6 inside the ring's end, the rest past it), from the street edge to 3 m past the gate line, 5.4 m tall. | [SAT] [PHOTO] |
| `aN-booth-window` | The booth's window onto the passage. | 3.2 × 1.4 m, 1.0 m up. | [PHOTO] |
| `aN-totem` + `aN-sign-acceso` | Black board on the street side by the free end, reading "ACCESO n". | 1.2 × 4.2 m, 1.8 m out from the street edge. | [PHOTO] (w01) |
| `aN-sign-parque` | "PARQUE FUNDIDORA" on the band's front at the crown. | 5.0 × 0.36 m. | [?] |

The gate line sits under the middle of the translucent part, 0.6 m to the park side of the ring's centre line. The
park's fence (`park.json` `fence`, drawn by the park) meets each gate's free end and its booth.

### A9: a covered footbridge over the Canal Santa Lucía [SAT]

The ring is 42.6 × 9 m and crosses the canal. On the axis, the water runs from u −7 to +6 (`park.json` water).

| Part | What | Size |
|---|---|---|
| `a9-roof-n`, `a9-roof-s` | Pale flat roofs over each bank, on posts. | 10 × 9 m each, top at 4.0 m. |
| `pergola-a9` | Slatted roof over the water between them. | 23.4 × 8.4 m. Its posts stand on the banks, 0.4 m inside the roofs. |
| `a9-deck` | The bridge deck. | u −10…+9 (3 m onto each bank), 4.8 m wide, 15 cm up, railed along its sides. |
| `a9-booth` + window | The gatehouse under the south roof, east of the way through. | 4.4 × 2.7 × 3 m. |
| `a9-col-w/e`, `a9-gate-w/e` | The gate across the way under the south roof's north edge. Each leaf hangs on a column rising into the roof and is swung open north. | |
| `a9-totem` | The "ACCESO 9" totem past the south end. | |

## The grounds and what's not here

- **The satellite leans.** Every roof shows 2–5 m east of its OSM ring: about 2–3 m at A3, A4, A6 and A7, and about
  5 m at A1, A2 and A10, with the shadows falling west. The blueprint keeps the OSM positions, because the park's paths
  and fence are drawn from OSM too.
- **No paving of its own.** The forecourts are already the park's `plaza` areas (A1, A3, A7, A8). The Explanada Carlos
  Prieto, which the prieto landmark paves, runs under A4. The Arena's `lot-south` laps 1.5 m under A2's south end. No
  other landmark owns any part of a gate. Cintermex leaves Acceso 1 to this landmark, and Prieto leaves A4's canopy.
- **Not here:**
  - the fence;
  - the Puente Verde, the footbridge over Av. Constitución whose landing lies just south of A7;
  - the semicircular bench by A4, which belongs with the props.

## From the garden

- **A3** is 183 m to the west-north-west, across the NW meadow.
- **A4** is 193 m to the north-east, on the Explanada.

Both are inside the near range: low canopies (≤ 5.4 m) mostly hidden by the meadow's trees. Every other gate is
469 m to 1.65 km away and out of sight from home.

## Placement (for the lead)

The gates span 2 km and about 25 m of fall. A landmark spread over `sites` gets one pad height at its frame's centre
(`parque/load.ts`), so that can't work here. The blueprint writes each gate as its own group in its own frame, offset
from ORIGIN (A3's centroid). There are two ways to place them:
- give each gate a site with its own pad height;
- instance A3's parts at the other eight standard frames, and place A9 on its own.

## Open questions

1. Does the canopy arch along the gate line, high in the middle and low at the ends, as built here? (Yes/No)
2. Is the booth at the east end, as the satellite suggests, at A1, A2, A5 and A10 too? (Yes/No)
3. Does the white band carry "PARQUE FUNDIDORA" lettering? (Yes/No)
4. Should the gates stand open (walk through) rather than shut? (Open/Shut)
5. Is A9 a covered footbridge over the canal, as the satellite shows? (Yes/No)

## Style L (round 2)

`variants/l.ts` and `variants/l/{kinds,paint,prints,far}.ts`. 11,574 triangles for all ten gates: 1.09–1.36k for each
standard gate and 772 for A9.

- **The roof.** The ground photo from under a canopy (w02) shows ribs across the roof about 1 m apart, with green panels
  between them and a purlin along the roof. The satellite shows a diamond or chevron lattice through the panels (A2 and
  A3 show it most clearly). L draws both:
  - The panels are translucent green paper on the straight grid, one tile row per panel. They are see-through up close
    and opaque past ~110 m. Their underside is lit by the sun coming through, so it glows pale green as in w02.
  - Under the panels sit black ribs every 1.5 m, on the paper's own joint lines, and a zig-zag of braces on each side of
    the spine.
  - From far off the opaque sheet hides the lattice, and its joints fade to flat colour, so there is no moiré.
- **The band** is white render paper, with "PARQUE FUNDIDORA" as dark letters printed on it.
- **The steel** (spine, columns, roof edge frame, ribs) is black. The **gate leaves** are bar gates: four rails, with a
  bar every 24 cm.
- **The booth** is clad in corten panels in two rusts, under a dark cap. Its window uses the dark green mirror paper in a
  black frame.
- **The totem** is a black board between two silver posts. Its print follows w01: "ACCESO" in white, the gate's own
  number large in pink, and "BIENVENIDOS" in white, with a pale panel below carrying "PARQUE FUNDIDORA". The blueprint's
  sign now fills that face, 1.12 × 3.8 m, where round 1 had a 1.0 × 0.9 m board.
- **A9** has pale roofs on the grid paper, on posts tucked under them. Its slatted roof is dark steel, with slats every
  0.9 m lapped into their beams. Its deck is pale concrete with black rails.

Shots: `images/accesos/L-photo-render-under-canopy.jpg` (w02 beside the render),
`L-photo-render-street-totem.jpg` (w01 beside the render), `L-above-lattice.jpg` and `L-a9-street.png`.

**Still open:** whether the diagonal lattice runs under the panels or over them. From below, w02 shows only the ribs and
a purlin. A daylight photo looking up at a canopy, or one of the roof from the Puente Verde, would settle it.

