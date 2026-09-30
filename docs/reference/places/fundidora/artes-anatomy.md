# Centro de las Artes: the buildings, part by part (draft)

This is the part list for the **Centro de las Artes** of CONARTE in Parque Fundidora: **Centro de las Artes I** (the old
Nave Taller de Máquinas, home of the **Cineteca** and the **Fototeca Nuevo León**) and **Centro de las Artes II** (the old
Nave de Vaciados, the Teatro and the galleries), with CdA II's two annexes, the lattice pylon, the water tower and the
paving round them. Tier **L** (the user, 2026-09-29: "All tier L"); the player **walks round** it (no interiors, no
climbing). Every style builds all of **A1–A6** from the shared blueprint
(`src/pinata/prototype/edificios/artes/blueprint.ts`); key `artes`.

**Status:** the blueprint is written from the user's photos (u01–u14), four web photos (w01–w04), the one photo already
on disk, the Esri satellite and OSM; its massing (variant I) waits for the user's OK on the layout. The [?] items are
listed at the end.

Confidence tags: **[OSM]** measured from OpenStreetMap (±1–3 m); **[SRC]** stated by a cited source; **[PHOTO]** read off
a photo; **[SAT]** read off the satellite crop; **[?]** a guess.

## 1. Sources

### The user's photos (saved in `images/artes/`, 2026-09-29)

| File | Viewpoint | What it shows |
|---|---|---|
| `u01-google-satellite-labelled-north-up.webp` | Google satellite (slightly oblique, from the south-east), north up, labelled | **Settles the names.** "Cineteca y Fototeca Nuevo León \| CONARTE" on the big hall top-left = **CdA I** (OSM 345533997). "Centro de las Artes" on the hall to its east = **CdA II** (345533996), with a smaller hall joined to its north side's west half ("Comité Técnico del Instituto de Movilidad…") and "Tanque Elevado" on the lawn east of it. South of them: "Niños CONARTE" (431291250), "Muscera" (431291255), "Megapantalla IMAX Papalote" (431291252) and the Papalote. Both halls' roofs orange, their brick east ends visible. |
| `u02-truly360-small-nave-oculus-lattice-pylon.webp` | Street View (Sep 2018), on the paved path between the naves, north-west of CdA II, looking south-east | **CdA II's NW annex**: a two-storey brick nave, its west gable with a round **oculus** and three tall windows, its north side with low windows; a **steel lattice pylon** (antenna arms at the top, about 24 m) just west of that gable; CdA II's taller arched gable behind to the right. The path's paving: pale squares framed in **terracotta bands**. |
| `u03-truly360-cda1-gable-and-long-side.webp` | Street View (Sep 2018), from the south-west, looking north-east | **CdA I's west gable and south side**: the nave's gable with **three tall arches**, windows in them; the **south aisle's lean-to** end on its right, its roof edge on brackets; the **tall clerestory glazing** on the nave's south wall over the aisle; two storeys of arched windows along the south wall; an arched timber door; a glazed entrance behind the tree at the gable's north part; the paved plaza (squares in terracotta bands), benches, globe lamps; the polychrome sculpture on the south lawn (right). |
| `u04-truly360-cda1-cineteca-fototeca-entrance.webp` | Street View (Sep 2018), straight at a gable, looking along the axis | **The Cineteca and Fototeca's entrance**: glass doors under a **dark flat canopy** (a steel frame over it) at the middle of the nave's gable, the CINETECA / FOTOTECA banner beside it, three **equal arches** in the gable, arched timber doors at both aisles' ends, benches and café tables in front. Which gable is open (below); it matches u12's west gable. |
| `u12-cda1-gable-salon-de-la-fotografia.webp` | ground, from the south-west (2011) | The same view as u03 and the conarte photo, sharper: the **section** reads clearly: the nave's gable in the middle; the **north aisle** a low step on its left (north); the **south aisle's lean-to** on its right, its rake falling from under the clerestory to the corner; the clerestory band; "Salón de la Fotografía" banner. |
| `u13-aerial-naves-orange-roofs-toward-horno3-cerro.png` | drone, north-west of CdA I, looking south-east (Horno 3 and the Cerro de la Silla beyond) | CdA I's **north side**: the north aisle's roof, the glazed step, the nave's north slope; CdA II (left) with its NW annex and the pylon; Niños CONARTE, Muscera, the IMAX nave and the Papalote's works beyond. |
| `u14-aerial-halls-roofs.png` | high, from the south-east | The same image as arteinformado's (below): **the section from the south**: each nave's broad south aisle roof, the clerestory band, the nave's roof over it; CdA II's **SE annex** (gabled to the south, a white chimney) and its fenced plant yard; CdA I's east gable with three arches. |

### Web photos (downloaded into `images/artes/`)

| File | Source | Size | Viewpoint and what it shows |
|---|---|---|---|
| `w01-cda1-east-gable-cineteca-porch-night-from-east.jpg` | Wikimedia Commons, "Cineteca Nuevo León.jpg", ProtoplasmaKid, 2022-11-15, CC BY-SA 4.0: <https://commons.wikimedia.org/wiki/File:Cineteca_Nuevo_Le%C3%B3n.jpg> (1280 px thumbnail) | 212,600 B | Night, close under a gable, looking up. Geotagged 25.677661 N, 100.284008 W = park (30.7, 402.4), **4 m east of CdA I's east gable**, so looking west at it. A **glazed porch** with a dark box over it at the gable's middle, three arches over it, windows either side, a CINETECA banner. |
| `w02-cda2-east-gable-water-tower-from-east.jpg` | Flickr, "Tanque elevado utilizado para almacenaje de agua en el parque fundidora", 2015-04-26: <https://www.flickr.com/photos/8485437@N06/17157702508> | 63,181 B | Ground, east of CdA II, looking west: the **water tower** (a riveted drum on a cone bottom, four splayed legs, two rings of braces, a ladder, a balcony ring) on the lawn before **CdA II's east gable** (arches, an arched timber door). |
| `w03-aerial-from-horno3-looking-nw-cda2-cda1.jpg` | Flickr, Fermín Téllez, "Vista aérea del Parque Fundidora" ("en primer plano Centro de las Artes I y II"): <https://www.flickr.com/photos/fermin_tellez/2913525150> | 106,073 B | From Horno 3's top, looking north-west (the Arena and Nave Lewis beyond, Topo Chico on the horizon): **CdA II from the south-east**: the south aisle's roof, the clerestory, the nave's roof; its east gable with three tall arches; the SE annex with the white chimney; the arched doorway on the south wall; Niños CONARTE with its roof monitor in front. |
| `w04-cda2-south-entrance-teatro-exposiciones.jpg` | nuevoleon.travel, "Centro de las Artes CONARTE": <https://www.nuevoleon.travel/centro-de-las-artes-conarte/> (image <https://nltravel.s3.us-east-2.amazonaws.com/wp-content/uploads/2024/08/15102526/x8dJtBm0.jpeg>) | 122,749 B | Ground, straight at **CdA II's entrance**: glass doors under a dark band lettered "CENTRO DE LAS ARTES" in an arched brick bay; the **TEATRO** and **EXPOSICIONES** banners west of it; arched windows either side; a concrete apron. |

`u14` is the image at <https://static.arteinformado.com/resources/app/docs/organizacion/95/117995/image.jpg>
(arteinformado.com, "Centro de las Artes"); it wasn't downloaded again.

### Already on disk

- `images/conarte/image.png` (1660 × 1107; left where it is, since other files may point at it): **CdA I's west gable and
  south side from the south-west**, the same viewpoint as u03 and u12 (a "Revisión 2015 · Fotografías de Nuevo León"
  banner, the Fototeca's biennial). The long side on the right is the **south** side (its broad aisle and the tall
  clerestory are on the south in every aerial), so the gable on the left is the **west** one, its north aisle on the far
  left behind the tree; the afternoon sun lights both faces from the south-west.

### The satellite

- `images/artes/satellite-esri-z19-north-up.jpg`: Esri World Imagery z19, 216 m square, north up, OSM's outlines in red,
  10 m ticks (yellow every 50 m). Its centre is park (32.9, 407.0), i.e. (−7.0, 1.0) from the blueprint's origin
  (calibrated on OSM's corners of CdA II: 0.2692 m/px). The imagery leans a little: roofs sit up to ~3 m east of their
  walls. The roofs show **pale** (sunlit, south-facing) and **brown** (north-facing) bands and a dark shadow band on the
  north.

### Text sources

- **es.wikipedia, "Cineteca Nuevo León"** (<https://es.wikipedia.org/wiki/Cineteca_Nuevo_Le%C3%B3n>): in the "Nave-Taller
  de Máquinas de la Fundidora", 3,500 m², "construido originalmente con acero, techo de lámina y muros de tabique";
  architects Javier Sánchez García, Héctor Domínguez Peral, Isabel Ahgue; works from 1997, opened 29 Apr 1998;
  coordinates 25.677781 N, 100.284128 W = park (18.7, 389.2), inside CdA I [SRC].
- **Travesías, "Una vuelta por el Centro de las Artes"**
  (<https://www.travesiasdigital.com/estilo-de-vida/autos/kia/vuelta-centro-de-artes-parque-fundidora/>): the Cineteca and
  Fototeca in the **Nave Taller de Máquinas**; the Teatro and the exhibition hall in the **Nave de Vaciados**; the
  Pabellón de Ruedas and the Escuela Adolfo Prieto for residencies [SRC].
- **CONARTE, "Centro de las Artes"** (<https://conarte.org.mx/centro-de-las-artes/>): "2 antiguas naves industriales";
  a theatre (348 seats), the Fototeca, the Cineteca, the Nave Generadores and 2 galleries; its events page calls CdA II
  "Centro de las Artes – Nave Dos" [SRC].
- **nuevoleon.travel**: the Cineteca "en el antiguo taller de maquinaria situado al frente del centro de las artes"; the
  Centro de las Artes "en el antiguo edificio de fundición, construido en 1910" [SRC]. **arteinformado**: "tres naves y un
  pabellón", remodelled 1998–99 [SRC].
- **SIC (Secretaría de Cultura), Museo de Cera**: 25.677256 N, 100.284296 W = park (1.8, 447.3), which falls in 431291252
  (the IMAX nave) rather than 431291255 where u01 puts Muscera [SRC, conflicting].

### OSM and the park data

| Feature | OSM | Park position | Size |
|---|---|---|---|
| Centro de las Artes I | way 345533997 (`amenity=arts_centre`) | centroid (−7.24, 392.14) | 71.25 × 38.6 m, 2,752 m², long walls 108.0° [OSM] |
| Centro de las Artes II | way 345533996 (`amenity=arts_centre`) | centroid (87.04, 419.87) | 70.35 × 36.55 m, 2,568 m², long walls 108.2° [OSM] |
| "Cineteca" | node 1859153895 (`amenity=cinema`) | (−18.4, 389.6) | inside CdA I, 11 m west of its centroid [OSM] |
| Niños CONARTE (u01) | way 431291250 | (65.6, 468.5) | 60 × 16 m, a roof monitor (w03) |
| Muscera (u01) | way 431291255 | (45.1, 491.9) | 34 × 14 m |
| IMAX nave, Papalote logo nave | ways 431291252, 431291254 | (−13.3, 440.5), (−3.1, 477.3) | the Papalote's |

`park.json` has both naves as plain 10 m prisms (`hero: null`).

## 2. Where things are

**Frame (`artes/info.ts`):** the origin is the **midpoint of the naves' centroids**, park **(39.9, 406.0)**; x east,
z south, ground 0. The blueprint is written in the naves' frame: **u** along them (bearing 108°, ESE), **v** across them
(bearing 18°, NNE). CdA I's centre is at (u, v) = (−49.12, −1.39), CdA II's at (49.12, 1.38): one axis, 98.2 m apart, the
gap between their gables 27.4 m.

**The Cineteca is inside CdA I, not a separate building.** The evidence: u01's label on CdA I; OSM's cinema node and
es.wikipedia's coordinates both inside CdA I's footprint; w01's geotag at its east gable; every source puts the Cineteca
and the Fototeca together in the Nave Taller de Máquinas, and "2 antiguas naves" are the whole Centro.

## 3. The section (both naves)

Read off u12, u03, u04, u13, u14 and w03 for the form, and measured across both roofs on the satellite (brightness
profiles at 0.27 m/px, perpendicular to the naves) for the widths:

| Band, south → north | CdA I (satellite) | CdA II (satellite) | What it is |
|---|---|---|---|
| pale, with a thin bright line in it | 22.8 m, the line ~7 m in | 21.1 m, the line 10.3 m in | the **south aisle's** roof, the clerestory's lit face (the line), the **nave's south slope** |
| brown | 9.2 m | 10.3 m | the **nave's north slope** |
| dark, then dull brown | 3.3 + 3.1 m | 3.6 m (+ ~1.4 lost to OSM's width) | the shadow of the **north step**, the **north aisle's** roof |

The blueprint takes (sum = OSM's width):

| | CdA I | CdA II | Tag |
|---|---|---|---|
| south aisle | 10.5 m | 10.7 m | [SAT] (CdA II's line; CdA I's faint line read ~7 m, but u12's gable shows the south aisle about half the nave's width: taken as CdA II's) |
| nave | 21.6 m, ridge on its middle | 21.6 m | [SAT] [PHOTO] (u04: the gable symmetric about the middle arch) |
| north aisle | 6.5 m | 4.25 m | [SAT] |

Heights [PHOTO], scaled by doors (~3.5 m) and window rows in u04, u12 and the conarte photo: south aisle eave **10 m**
(on brackets, a 1 m deep eave), its top against the nave **13 m**; the clerestory band 13 → 16 m; the nave's eaves
**16 m**, ridge **19.8 m** (19° pitch); the north aisle's top **13.8 m** (a 2.2 m glazed step), its eave **12 m**. The
gable ends: three storeys of windows, three tall arches under the nave's gable.

## 4. The parts

### A1 · Centro de las Artes I (the Nave Taller de Máquinas)

| Part | Size, position | Tag |
|---|---|---|
| `cda1` the brick body | one hall of the section above, 71.25 × 38.6 m, on OSM's rectangle | [OSM] [SAT] [PHOTO] |
| `cda1-roof-aisle-s` | the south aisle's sheet, 1 m past the eave, into the nave's wall | [PHOTO] |
| `cda1-roof-nave-s`, `-nave-n` | the nave's two slopes, 0.6 m past the eaves over the clerestories | [PHOTO] |
| `cda1-roof-aisle-n` | the north aisle's sheet, 0.5 m past its eave | [SAT] |
| `cda1-clerestory-s` | the glass band on the nave's south wall, 13.25–15.85 m, the length less 1.2 m each end | [PHOTO] u12 |
| `cda1-clerestory-n` | the short glazed step on the north, 14.1–15.85 m | [SAT] [PHOTO] u13 |

Every sheet lies 6 cm over its roof, 8 cm thick, 0.3 m past the gables.

### A2 · CdA I's entrances and additions

| Part | Size, position | Tag |
|---|---|---|
| `cda1-entrance-w-glass` | glass doors 4.8 × 3.6 m, 6 cm proud of the **west** gable, at the nave's middle | [PHOTO] u04, u12 |
| `cda1-entrance-w-canopy` | the dark flat canopy, 6.4 m wide, 2.4 m deep, 3.7–4.9 m up | [PHOTO] u04 |
| `cda1-sign` | "CINETECA · FOTOTECA" on the canopy's face, 5.2 × 0.8 m | [?] (u04 has banners only; the lettering is for legibility) |
| `cda1-banners` | two banners south of the door, 0.7 × 3.2 m | [PHOTO] u04 |
| `cda1-porch-e`, `-box` | the **east** gable's glazed porch 7 × 3.1 × 4.3 m and a dark box over it (to 6.8 m) | [PHOTO] w01 |
| `cda1-block-se` | a low flat-roofed white block, 14 × 6 m, 4.5 m, at the south-east corner | [SAT] u01, [?] what it is |

### A3 · Centro de las Artes II (the Nave de Vaciados)

The same pieces as A1 (`cda2`, its four sheets, two clerestories) on its own widths; the south aisle's sheet and the
south clerestory stop at the SE annex (18.4 m east of the middle), which stands over the aisle's east end. And:

| Part | Size, position | Tag |
|---|---|---|
| `cda2-entrance-glass` | glass doors 4.6 × 3.5 m on the **south** wall, 11.9 m east of the middle | [PHOTO] w04, w03 |
| `cda2-sign` | "CENTRO DE LAS ARTES", 5.6 × 0.9 m, 4.4 m up over the door | [PHOTO] w04 |
| `cda2-banners` | TEATRO and EXPOSICIONES, 1 × 4.4 m, west of the door | [PHOTO] w04 |

### A4 · CdA II's annexes

| Part | Size, position | Tag |
|---|---|---|
| `annex-nw` + 2 sheets | a gabled brick hall 24 × 15.6 m, eaves 10 m, ridge 13.2 m, along the north side's west half (3.6 m in from the west gable), 0.3 m into CdA II's north wall | [SAT] u01, [PHOTO] u02 |
| `annex-se` + 2 sheets | a gabled block over the south aisle's east 17 m, its gable to the south, eaves 13.3 m, ridge 15.4 m, 0.3 m proud of the south wall and the east gable | [SAT] [PHOTO] u14, w03 |
| `chimney` | white, 1.5 m across, 19.5 m, rising through the SE annex's north part | [PHOTO] u14, w03 |
| `yard-w`, `-e`, `-s`, `yard-floor`, `yard-unit-1…3` | the fenced plant yard south of the SE annex: brick walls 2 m, 17 × 6.4 m, three grey units | [SAT] |

### A5 · The pylon and the water tower

| Part | Size, position | Tag |
|---|---|---|
| `pylon`, `pylon-head` | a square steel lattice 1.6 m, 24 m, its antenna head to 25.2 m, 1.2 m west of the NW annex's gable, 3 m north of CdA II | [PHOTO] u02, [?] its exact spot |
| `tank` | the riveted drum 5.2 m across, a cone bottom from 12.9 m, the drum 14.4–18.4 m, a low cone roof to 19.4 m | [PHOTO] w02 |
| `tank-leg-1…4`, `tank-brace-*` | four splayed legs from a 6.4 m square to a 2.8 m one into the tank's bottom, two rings of braces (5 m, 10 m) | [PHOTO] w02 |

The tower stands 20 m east of CdA II's east gable, 3 m south of its axis [?] (u01's pin; w02 has it just south of the
gable's door).

### A6 · The grounds

| Part | Where | Tag |
|---|---|---|
| `plaza-west` | before CdA I's west gable, from 0.3 m under it out to the concrete footway round it (park.json), south-west to the Papalote path's corner | [PHOTO] u03, u04 [SAT] |
| `apron-east` | before CdA I's east gable (8 m), down the court between the naves to the **sculpture court** (the park's square footway loop, 17 × 17 m) | [SAT] [PHOTO] w01 |
| `apron-cda2` | CdA II's entrance apron, 12 m wide, from its wall to the footway 14 m south | [PHOTO] w04 [SAT] |
| `sculpture-pad`, `sculpture-lawn` | the polychrome sculpture on CdA I's south lawn, on its pad | [PHOTO] u03 |
| `sculpture-court-1…3` | three stand-ins for the court's sculpture group | [SAT] |

The paving is **pale concrete squares framed in terracotta bands** (u02, u03), with benches and globe lamps; a style
draws the pattern, the massing only its extent. Lawn and trees everywhere else are the park's. The paving reaches the
park's paths on every side, so `parque/joins.ts` can join them.

## 5. The silhouette from the garden

The origin is **408 m** from the garden (park (0, 0)), bearing **174°** (south); CdA I at 392 m (bearing 181°), CdA II
at 429 m (168°). Both naves stand **behind Nave Lewis**: from the garden it spans bearings 162–226° at 190–230 m, 17 m
tall (3.6° over a 4 m eye), while the naves' ridges (19.8 m at ~400 m) reach 2.3°, the pylon 3.0° and the tank 2.1°.
So from the garden the Centro is **hidden**; only its far version from the Explanada B.O.F. and the paths north of it
shows. On the stage (no Nave Lewis) the garden view shows two long orange roofs side by side, the pylon and the tank.

## 6. Not part of it

- **Niños CONARTE** (431291250, south of CdA II; the Nave/Pabellón de Ruedas, the old railway-wheel factory) and
  **Muscera** (431291255): park buildings (the user, via u01).
- **The IMAX nave** (431291252) and the Papalote logo nave (431291254): the Papalote's. The boundary is the concrete
  footway along CdA I's south side (the blueprint's `boundary` rule keeps every part north of it).
- **The Nave Generadores** (CONARTE's third nave, now a design house; OSM puts it about 250 m south-east, near Horno 3):
  not in this key.
- **The Escuela Adolfo Prieto and the Auditorio Carlos Prieto:** the `prieto` key.

## 7. Open questions (for the user)

1. **Which gable has which entrance?** u04's frontal gable (a dark flat canopy over glass doors) matches u12's west
   gable; w01 (2022, geotagged at the east gable) shows a glazed porch with a dark box. The blueprint has **both**: the
   canopy on the west gable, the porch on the east. Is one of them wrong (or did the canopy become the porch)?
2. **CdA I's south aisle:** 10.5 m like CdA II's (u12's proportions), or ~7 m (the satellite's faint line)?
3. **The low white block** at CdA I's south-east corner (u01, the satellite): a café, a service block? Kept as a plain
   4.5 m box.
4. **The pylon's exact spot and height** (u02 only) and the **water tower's** (u01's pin, w02).
5. **The sculptures:** the court's group is three stand-in blocks; photos of them would let a style shape them.
6. **CdA II's east gable:** w03 hints at a flat ledge in front of the gable at eave height (a porch or a parapeted end
   block?). Not modelled.
