# Parque Fundidora (Monterrey, N.L.): layout reference

Reference for a stylized open-world browser game set in Parque Fundidora. Researched 2026-09-26.

- **Confidence tags** used below: **[OSM]** = measured from OpenStreetMap geometry (good to ~5–20 m); **[MAP]** = from the official interactive map's hotspot coordinates, fitted to OSM (mean error about 40 m, max about 100 m); **[SAT]** = my own read of satellite imagery (rough, ±20–30 % on areas); **[SRC]** = stated by a cited source; **[?]** = uncertain or unverified.
- All offsets are given as **metres East / North of Horno 3** (Museo del Acero, OSM centroid 25.67637 N, -100.28281 W). North is up.
- Files in this folder:
  - `README.md`: this document.
  - `osm.json`: the raw Overpass result (408 elements). See [§1.2](#12-openstreetmap--overpass).

---

## 0. The park at a glance

| Fact | Value | Source |
|---|---|---|
| Official area | 144 ha, about 80 ha of it green (older figure: 76 ha) | [parquefundidora.org](https://www.parquefundidora.org), [es.wikipedia](https://es.wikipedia.org/wiki/Parque_Fundidora) |
| OSM `leisure=park` polygon (way 30987006) | **108 ha**, perimeter 6.4 km **[OSM]** | computed from `osm.json` |
| Bounding box of that polygon | 2.11 km E–W × 1.22 km N–S **[OSM]** | 25.67159–25.68265 N, -100.29834 – -100.27733 W |
| "Main body" (east of Av. Fundidora) | about 85 ha, roughly 1.2 km × 0.8 km **[OSM]** | |
| Paseo Santa Lucía "tail" (south-west) | about 23 ha, roughly 0.9 km × 0.3 km, running along the canal **[OSM]** | |
| Other facts | 16 historic buildings, 127 pieces of steel machinery, 23 fountains, 2 lakes, 3.4–3.5 km running/cycling loop ("Boulevard Acero"), open daily 6:00–22:00, free entry | [parquefundidora.org](https://www.parquefundidora.org), [historia](https://www.parquefundidora.org/historia/), [en.wikipedia](https://en.wikipedia.org/wiki/Fundidora_Park) |

**Why 108 ha and not 144 ha [?]:** the OSM polygon leaves out several blocks: Cintermex (7.9 ha OSM landuse), the Arena Monterrey block with parking lots E2/E3, the former Plaza Sésamo site (9.3 ha) and lot E10. Adding these back gives roughly 135–145 ha, which is consistent with the official figure. This is my reconciliation; no source states it.

**Overall shape:** a fat, roughly rectangular main body in the north-east, and a narrow tail that runs south-west along the Santa Lucía canal toward downtown. Av. Constitución and the Río Santa Catarina bound the whole south-east edge on a diagonal (SW→NE).

### Schematic (not to scale, N up)

```
            Calz. Francisco I. Madero  (N edge; Metro L1 elevated along Madero/Colón)
   ┌──────────────────────────────────────────────────────────────────────────────────┐
 A │  E2/E3   ARENA    │A3   NW MEADOW      A4 Esc. Adolfo Prieto   A5 Parque Acero     │
 v │  parking MONTERREY│    (open lawn)       Aud. Carlos Prieto      (ball field)  A6 │
   │                   │  Expl.de las S's  ~~~~ LAGO ACERACIÓN ~~~~    chimneys  E6    │ ZONA ORIENTE
 F │                   │  Nave Lewis+Domo       chimneys  Pista de Hielo       parking │ (ex-Plaza Sésamo,
 u │   CINTERMEX       │   Cineteca/Fototeca · Centro de las Artes   AUDITORIO         │  ~9 ha, being
 n │                   │   Papalote · Jardín Especies Nativas        CITIBANAMEX       │  re-greened)
 d │ A1  Holiday Inn   │ Casa Rosa · Archivo   HORNO 3 · N.Generadores · Estufas · Mujer Mexicana
 i │ A10 ─┐            │ (pond / Expedición Amazonia)  SOUTH WOODLAND   Grúa Portal  A7 ┘
 d │  ~~~~ canal ~~~~ Embarcadero                                          ╱ Puente Verde
 o │ SW TAIL: Paseo Santa Lucía, Lago de las Olas,          Av. Constitución (SE edge)
 r │ Salón de la Fama (A8), dog park, Tenerías (A9)  ~~~~~~ Río Santa Catarina ~~~~~~
 a └─ A9 ← canal continues ~2.5 km WSW to Macroplaza          Cerro de la Silla → SE, 7 km
```

---

## 1. Map sources

### 1.1 Official park map (parquefundidora.org)

- Interactive map page: <https://www.parquefundidora.org/mapa/>.
- Illustrated map image, 2026 edition, uploaded 2026-08:
  - full size: <https://www.parquefundidora.org/wp-content/uploads/2026/08/mapa-ilustrado-parque-fundidora-accesos.webp>
  - 1290×725: <https://www.parquefundidora.org/wp-content/uploads/2026/08/mapa-ilustrado-parque-fundidora-accesos-1290x725.webp>
- The page embeds a JSON list of **about 100 hotspots**. Each has an id, title, group, normalized `coord` [x, y] on the image, and a description. Groups: Accesos, Valor Histórico, Espacios Culturales, Servicios, Entretenimiento, Lagos, Área Deportiva, Estacionamiento. To extract it, `curl` the page, HTML-unescape it, and JSON-decode the array after `"locations":`. I fitted an affine transform from these coords to OSM using 19 shared points. The mean residual is 41 m and the max is 96 m. That fit is the source of every **[MAP]** position below.
- The official map uses the same orientation as OSM (N up). It shows gates **A1–A10** and parking lots **E1–E10**. It also draws the former Plaza Sésamo as green park, labelled "Zona Oriente" (#52).

### 1.2 OpenStreetMap / Overpass

- **Park polygon:** closed **way 30987006**, tagged `leisure=park`, `name=Parque Fundidora`, `name:en=Fundidora Park`. Link: <https://www.openstreetmap.org/way/30987006>. It is a way, not a relation. Its Overpass area id is `2400000000 + 30987006 = 2430987006`.
- **Other useful OSM ids:**

| OSM id | Feature | Size / tags |
|---|---|---|
| relation 1346285 | Lago Aceración | multipolygon, 2.03 ha net, with 2 islands |
| relation 12131527 | Canal Santa Lucía | water area, 4.1 ha in total, of which about 2.9 ha lies inside the park |
| way 31007751 | Canal Santa Lucía waterway centerline | |
| way 30988074 | "Parque Fiesta Aventuras" (the former Plaza Sésamo) | `tourism=theme_park`, 9.3 ha; the tag is stale, see §2.9 |
| way 345533995 | CINTERMEX | `landuse=commercial` |

- **Query I ran.** It returns the park boundary plus every path, water feature, building, green area and point of interest inside the park:

```overpassql
[out:json][timeout:90];
way(30987006);
map_to_area->.park;
(
  way(30987006);                       // park boundary
  way(area.park)[highway];             // paths, service roads, avenues crossing it
  way(area.park)[railway];
  way(area.park)[waterway];            // canal centerline
  nwr(area.park)[natural];             // water, scrub
  nwr(area.park)[water];
  nwr(area.park)[building];
  nwr(area.park)[leisure];             // gardens, playgrounds, pitches, ice rink
  nwr(area.park)[landuse];             // grass, flowerbed
  nwr(area.park)[amenity];             // fountains, toilets, parking, theatres
  nwr(area.park)[tourism];             // museums, artworks, viewpoints, picnic site
  nwr(area.park)[historic];            // monuments (ladle cars, crucible…)
  nwr(area.park)[man_made];            // chimneys, water tower, bridges, tunnel
  nwr(area.park)[name];
);
out body geom;
```

- **How to run it:**

```sh
curl -s --data-urlencode data@query.overpassql https://overpass-api.de/api/interpreter -o osm.json
```

  - On 2026-09-26 the main `overpass-api.de` instance returned a dispatcher error. `https://overpass.private.coffee/api/interpreter` worked, and so did `https://maps.mail.ru/osm/tools/overpass/api/interpreter`.
  - The saved `osm.json` came from private.coffee. Its data timestamp is **2026-06-01T08:52Z**.
  - Interactive version: paste the query into <https://overpass-turbo.eu/>.
- **Caveat:** `way(area.park)` returns the *whole* way when any part of it is inside the park. A few large features therefore spill far outside:
  - the "Centro" residential landuse (988 ha)
  - Metro Línea 6 (under construction)
  - the canal centerline, which continues to Macroplaza
  - CINTERMEX

  Clip everything to the park polygon before using it.

- **The edge pull** (`edge.json`, 2026-09-26, via the maps.mail.ru mirror): what lies round the park, for the game's city ring. It covers the buildings and the avenues in a box about 300 m past the park's bounding box, the former Plaza Sésamo (way 30988074), Arena Monterrey (way 476715983) and Cintermex (way 30987005).

```overpassql
[out:json][timeout:120][bbox:25.6689,-100.3013,25.6854,-100.2743];
(
  way[building];
  way[highway~"^(trunk|primary|secondary|tertiary|trunk_link|primary_link|secondary_link)$"];
  way(30988074);
  way[leisure=stadium];
  nwr[name~"Arena Monterrey|Cintermex|CINTERMEX"];
);
out body geom;
```

#### Feature counts in `osm.json` (408 elements: 350 ways, 56 nodes, 2 relations)

| Key | Counts |
|---|---|
| highway | footway 162 (≈23.1 km), service 71 (≈7.2 km; includes the Boulevard Acero loop and parking aisles), pedestrian 8 (≈5.8 km), steps 6, primary 4 + primary_link 4, secondary 3, tertiary 3, trunk_link 2 |
| building | yes 31, roof 8 (these are the entrance canopies of gates A3–A9), hotel 1, public 1, school 1 |
| water / natural | natural=water 7 (ponds 2, canal 2, fountains 2), waterway=canal 3, natural=scrub 1 |
| leisure | garden 3, park 2, playground 2, pitch 2, ice_rink 1, swimming_pool 1 (hotel), bleachers 1 |
| landuse | grass 1, flowerbed 1, commercial 1 (Cintermex), residential 1 (spill-over) |
| amenity | fountain 10, toilets 9, parking 7, theatre 2, arts_centre 2, public_building 2, drinking_water 2, cinema 1, library 1, ferry_terminal 1 (Embarcadero), bicycle_parking 1, vending_machine 1 |
| tourism | artwork 12, museum 4, viewpoint 3, hotel 2, information 2, attraction 1, theme_park 1, picnic_site 1 |
| historic | monument 7, memorial 2 |
| man_made | chimney 6, bridge 2, water_tower 1, tunnel 1, flagpole 1, other 1 |
| railway | monorail 1 (Línea 6 under construction, which only touches the park) |

**Important gap:** lawns and tree cover are almost **not mapped** in OSM. There is only 1 `landuse=grass` (0.16 ha), 3 gardens, 1 scrub and 1 flowerbed. To get green areas, treat them as "park polygon minus everything else", or trace them from imagery. The park is visibly very wooded.

### 1.3 Satellite / Google references

- Google Maps, satellite view: <https://www.google.com/maps/@25.6771,-100.2860,1500m/data=!3m1!1e3>
- Google Maps place page: <https://maps.google.com/?q=Parque+Fundidora+Monterrey>
- Google Earth web (3D, useful for Horno 3, chimneys and the skyline): <https://earth.google.com/web/@25.6771,-100.2860,540a,2500d,35y,0h,0t,0r>
- Esri World Imagery tiles (no key needed; I used z17 for the §3 estimates): `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`. Tiles x 29017–29026 and y 55854–55860 at z17 cover the park. The capture date is unknown [?]; the imagery still shows the Plaza Sésamo rides.
- iNaturalist places, useful for flora and fauna lists:
  - [Parque Fundidora (114412)](https://mexico.inaturalist.org/places/parque-fundidora)
  - Parque Fundidora – Paseo Santa Lucía (117768)

### 1.4 Site plans / master plans

- **1988:** the site became a federal trust ([voluptart.org](https://voluptart.org/de-industria-a-espacio-urbano-el-parque-fundidora/)).
- **July 1989:** SEDUE (the federal urban development ministry) approved the first **Plan Maestro**. Later master plans grew out of it, and 85 of the then 112 ha were set aside as an ecological park that keeps the historic buildings ([voluptart.org](https://voluptart.org/de-industria-a-espacio-urbano-el-parque-fundidora/)).
- One secondary summary credits the first plan to the firm of Eduardo Terrazas **[?]**. I could not confirm this in a primary source.
- **2024–2026:** a new master plan to redesign **20+ ha** of the east zone. It covers the 10 ha of the former Plaza Sésamo plus about 10 ha "from parking E6 to Parque Acero" ([El Horizonte](https://www.elhorizonte.mx/nuevoleon/anexan-plaza-sesamo-a-fundidora-nuevo-pulmon-quedara-en-2026/3901602658), [Milenio](https://www.milenio.com/politica/comunidad/gobierno-nl-pone-fin-parque-plaza-sesamo-reconvertiran-pulmon-urbano), [MVS](https://mvsnoticias.com/nuevo-leon/2024/12/4/rehabilitaran-plaza-sesamo-como-nuevo-parque-urbano-para-2026-668536.html), [NL gov bulletin](https://www.nl.gob.mx/es/boletines/transformara-parque-fundidora-plaza-sesamo-en-un-nuevo-pulmon-urbano)).
- I found no published PDF site plan or CAD drawing. The official illustrated map plus OSM is the best public plan.

---

## 2. Zone-by-zone breakdown

The offsets are metres East / North of Horno 3. Sizes are OSM footprints unless noted.

### 2.1 Central industrial core: Horno 3 and the blast-furnace yard (centre-south of the main body)

| Feature | Offset (E, N) | Size / notes |
|---|---|---|
| **Museo del Acero Horno 3** (Horno Alto No. 3) | 0, 0 | footprint 3,900 m² **[OSM]**. The structure is about **70 m** tall, built 1965–68, and ran until 1986. It became a museum in 2007 with about 8,000 m² of exhibits, a "Show del Horno" and diagonal elevators up the furnace ([horno3.org](https://www.horno3.org/somos-horno), [es.wikipedia Museo del Acero](https://es.wikipedia.org/wiki/Museo_del_acero)). The platform height is quoted as 40 m in some sources and as the top in others **[?]**. Restaurante El Lingote is inside, with a terrace facing the mountains. |
| Grúa Portal (gantry crane) | +82, −79 | 631 m² footprint **[OSM]**; south of Horno 3, near gate A7 |
| Nave Generadores (old power house, now Centro de las Artes/CONARTE galleries) | +136, +24 **[OSM]** | |
| Nave Mitsubishi (1923 power house, named for a 1960s Mitsubishi turbine) | about +210, +60 **[MAP]** | |
| Pabellón Sopladores (blower house of Horno Alto No. 1, American Bridge Co., 1900–01) | about +300, +65 **[MAP]** | |
| Explanadas Sopladores and Mitsubishi | about +210 to +260, +30 to +60 **[MAP]** | open paved event plazas |
| **Las Estufas** (hot-blast stoves of Horno Alto No. 1) + water tower | +280, −9 / +247, 0 **[OSM]** | Official text: the Horno Alto No. 1 area keeps its stoves and auxiliary equipment. Whether the Horno 1 shell itself survives is unclear **[?]**. |
| Chimenea de las calderas Babcock & Wilcox | about +250, +30 **[MAP]** | |
| Paseo de la Mujer Mexicana (spiral plaza, gardens, stelae; "views of Cerro de la Silla") | +476, 0 | 0.59 ha flowerbed spiral **[OSM]**; south-east corner |

### 2.2 Culture cluster: Centro de las Artes (centre, just north-west of Horno 3)

| Feature | Offset | Notes |
|---|---|---|
| Centro de las Artes I | −154, +149 | 2,755 m² **[OSM]**. The **Cineteca Nuevo León / Fototeca** (founded 1998 in an old workshop) is here **[MAP]**. |
| Centro de las Artes II | −58, +120 | 2,572 m² **[OSM]** |
| Niños CONARTE | about −50, +90 **[MAP]** | in the former railway-wheel factory |
| Museo de Cera (Muscera) | about −85, +70 **[MAP]** | |
| **Papalote Museo del Niño** | −172, +46 **[OSM]** | underground, green-roofed building |
| **Jardín de Especies Nativas** (native-species garden) | −192, +61 | 0.44 ha **[OSM]**; a good flora reference spot |
| SINTRAM / "Expreso Fundidora" | about −60, +150 **[MAP]** | electric tourist train. Whether it runs on rails or is a road train is unverified **[?]**. |
| Plaza Maquinaria (machinery display) | about −190, +260 **[MAP]** | |

### 2.3 Administration heritage row (south-west of the main body)

| Feature | Offset | Notes |
|---|---|---|
| **Casa Rosa** | −390, −44 | 579 m² **[OSM]**. Director's house, built 1927–28; first occupant engineer Melitón Ulmer in 1929 **[MAP desc]**. |
| **Archivo Histórico de N.L.** | about −300, −40 | 1,007 m² **[OSM]**. The old Fundidora general offices; about 6 million documents since 2009. |
| Plaza de la Poesía / Vaso Roto | about −460, −200 **[MAP]** | steel sculpture inscribed with verses, among trees |
| Expedición Amazonia (aviary / adventure park, formerly "Casa de los Loros" in OSM) + a pond | −348, −134 / pond −339, −225 | The pond is 0.52 ha **[OSM]**. The official map does not name it; it only lists 2 lakes **[?]**. |
| Monuments: Crisol de Fundición, Olla de Vaciado #9 (a ladle car turned into a fountain), Olla de Fundición #4 | around −350 to −600, −100 to +40 **[OSM]** | |

### 2.4 North-central: Nave Lewis and the Aceración (steelmaking) zone

| Feature | Offset | Notes |
|---|---|---|
| **Nave Lewis** (Molino de Combinación Lewis, rolling mill from 1956) | −217, +367 | Long shed on a WNW–ESE diagonal, about 250 m long, 11,196 m² footprint **[OSM]**. Exhibition centre with 10,000+ m² in two halls; hosted the Fórum Universal de las Culturas in 2007. |
| Domo de Proyecciones (silver dome, 2007) | −196, +406 **[OSM]** (way 618082307, a 22 m circle) | On the **north side of Nave Lewis, at its middle**, joined to it by two tubes (way 618082306). It is 21 m across and 18 m high **[SRC]**. The earlier [MAP] fit (−135, +390) and "west end" were wrong; see `nave-lewis-anatomy.md`. |
| **Lago Aceración** | +220, +432 | 2.03 ha net, bbox about 350 m × 115 m, 2 islands **[OSM]**; north-east quadrant |
| Explanada B.O.F. / Zona Infantil / Plaza Fórum | about +30 to +110, +285 to +445 **[MAP]** | paved plaza, industrial-themed playground |
| **Chimneys** | OSM maps 6 of them in a band from about −100 to +220 E and +230 to +360 N **[OSM]** | The official map lists 7: Molino Lewis reheating furnaces, B.O.F. furnace, Aceración furnaces (a group by the lake), Molino 46", Molinos 32"/28", Molino 40" reheating furnaces, and the B&W boilers by the Horno Alto No. 1 area. Heights are not documented **[?]**. |
| Explanada de las S's | about −130 to −50, +450 to +490 **[MAP]**/**[SAT]** | named after the S-shaped curved duct/chimney structures; an event lawn and plaza |
| Pista de Hielo (roofed ice rink) | +40, +229 **[OSM]** | |

### 2.5 North edge (along Av. Madero)

| Feature | Offset | Notes |
|---|---|---|
| Escuela Adolfo Prieto (the old Fundidora technical school for workers' children, now CONARTE contemporary-art centre) | −34, +580 | 2,520 m² **[OSM]** |
| Auditorio Carlos Prieto (in an industrial shed) | +44, +631 **[OSM]** | |
| Small garden + picnic site | +28 to +50, +530 to +600 | 0.32 ha garden, 2 fountains **[OSM]** |
| **Parque Acero** (sports zone; a ball diamond in the imagery) | +261, +581 | pitch 0.76 ha **[OSM]**. The park's general offices and a bike rental are nearby. |
| Gates A3 (−330, +610), A4 (≈0, +650), A5 (+260, +690) **[OSM]** | | |

### 2.6 East: Auditorio Citibanamex and the big parking lot

| Feature | Offset | Notes |
|---|---|---|
| **Auditorio Citibanamex** (OSM: "Auditorio Banamex") | +203, +145 | 12,800 m² footprint **[OSM]**. About 8,000–8,200 seats; opened 1994, later roofed ([MAP], [en.wikipedia](https://en.wikipedia.org/wiki/Fundidora_Park)). |
| Parking E6 | +306, +251 | 5.8 ha **[OSM]**, the park's largest open hardscape |
| Gate A6 (+470, +510), gate A7 (+80, −140) | | A7 leads to the **Puente Verde** footbridge over Av. Constitución toward the river **[MAP image]**. |

### 2.7 West edge: event venues (outside or at the edge of the OSM park polygon)

| Feature | Offset | Notes |
|---|---|---|
| **Cintermex** (convention centre, opened 1991) | −559, +219 | 7.9 ha block **[OSM]**; west side, between Av. Fundidora and the park |
| **Arena Monterrey** (about 17,500 capacity) | −551, +501 **[OSM]** | North-west corner, north of Cintermex, at Av. Fundidora and Av. Madero. It sits *across* the park fence, with lots E2 and E3 around it. |
| Holiday Inn Parque Fundidora (8 storeys) | −593, +5 **[OSM]** | tunnel to Cintermex |
| Gates A1 (Cintermex side), A2 (Nave Lewis/Arena side), A10 (Torre Administrativa, by the canal) **[MAP]** | | |

### 2.8 South-west tail: Paseo Santa Lucía

- **Where the canal enters the park:** the Paseo Santa Lucía reaches the park at its **west tip**. That point is at Av. Félix U. Gómez, next to gate **A9** (−1,490, −390), Metro Línea 3 "Santa Lucía" station and Restaurante Tenerías.
- **Its course inside the park:** the canal runs about **1.25 km** east-north-east **[OSM]**. Partway along it widens into **Lago de las Olas**, a basin with a jet fountain; the canal water in that stretch totals about 1.5 ha **[OSM]**. The official map calls it the park's second lake and notes its "views toward Cerro de la Silla".
- **Where it ends:** it passes under the Av. Fundidora / Constitución interchange (an OSM `man_made=tunnel`) and **ends at the Embarcadero Santa Lucía** boat landing at (−492, −136), beside the Olla de Vaciado #9 fountain and west of Expedición Amazonia.
- **The whole canal:** 2.5 km long (other sources say 2.35 km) and about 1.2 m deep. It opened 15–16 Sept 2007 for the Fórum and links to the **Macroplaza** downtown ([es.wikipedia](https://es.wikipedia.org/wiki/Paseo_Santa_Luc%C3%ADa), [en.wikipedia](https://en.wikipedia.org/wiki/Santa_Luc%C3%ADa_riverwalk)).

Other features in the tail:

- **Salón de la Fama del Béisbol Mexicano:** (−1,349, −399), 7,786 m², a red-brick building on the south bank **[OSM]**.
- **Zona Canina:** a 1 ha dog park with a picnic area at the far west **[MAP]**.
- Plaza Mirador, Plaza del Tiempo and Terraza Fundidora **[MAP]**.
- 4 playgrounds, and parking lots E8, E9 and E10.
- Artworks: Beso Robado, Carrusel, Carrera con Obstáculos, El Eco de la Serpiente, La Espiral, and the Fuente de Aros fountain.

### 2.9 East: Zona Oriente, the former Parque Plaza Sésamo

- **Where it is:** east of lot E6. It is bounded by Av. Constitución to the south-east, Av. Cristóbal Colón Oriente / Puente Guadalupe to the north-east, and Colonia Agrícola streets to the north.
- **Size:** 9.3 ha, about 520 m N–S × 325 m E–W, centroid at about (+670, +285) **[OSM]**.
- **History:**
  - Opened 12 Oct 1995 as Parque Plaza Sésamo.
  - Rebranded "Parque Fiesta Aventuras" in 2022.
  - The concession ended in Oct–Nov 2024, and the land returned to the park.
  - Reforestation was planned to start in autumn 2025. The first phase was targeted for the June–July 2026 World Cup, and full completion for 2027 ([Milenio](https://www.milenio.com/politica/comunidad/gobierno-nl-pone-fin-parque-plaza-sesamo-reconvertiran-pulmon-urbano), [El Horizonte](https://www.elhorizonte.mx/nuevoleon/anexan-plaza-sesamo-a-fundidora-nuevo-pulmon-quedara-en-2026/3901602658), [Infobae](https://www.infobae.com/mexico/2024/11/28/que-pasara-con-el-terreno-que-algun-dia-fue-el-plaza-sesamo-de-monterrey/)).
- **Current state [?]:** I could not confirm the state as of Sept 2026. The official 2026 map already draws it as green parkland ("Zona Oriente", #52). The satellite tiles still show the old rides.

### 2.10 Items from the brief that do not match anything in the park

- **Pabellón M:** this is **not in the park**. It is a downtown skyscraper about 3.7 km WSW (bearing about 250°), visible on the skyline.
- **"Explanada de los Aceros":** no such name appears on the official map or in OSM. The real explanades are B.O.F., de las S's, Sopladores and Mitsubishi, and the loop is the "Boulevard Acero". Possibly a mix-up **[?]**.
- **Tracks / rails:**
  - OSM maps no preserved rail track inside the park.
  - Rail heritage survives as ladle and "olla" cars on display, among the 127 machinery pieces, and in the history of the site's products (rails and train wheels).
  - Metro Línea 6 (a monorail, under construction) will have a "Parque Fundidora" station on Aramberri at (−731, −240) and a "Y Griega" station at the north-east corner.
  - Metro Línea 1 runs elevated along Madero/Colón on the north edge. OSM names its station at Madero and Fundidora "Arena Monterrey"; historically it was "Parque Fundidora" **[?]**.
- **Boulevard Acero:** a 3.4–3.5 km loop road and trail through the main body, used for running and cycling. The 2001–2006 Champ Car Grand Prix ran on a 3.4 km circuit inside the park. The loop most likely follows parts of that circuit **[?]**.

---

## 3. Open green areas without attractions (home-plot candidates)

The park is **heavily wooded**; mostly closed canopy south of the Horno 3–Casa Rosa axis. Truly open lawns are few. Sizes are rough **[SAT]** polygons unless marked **[OSM]**.

| # | Area | Where | Approx. size | Character | Caveats |
|---|---|---|---|---|---|
| 1 | **Zona Oriente (ex-Plaza Sésamo)** | East edge, beyond lot E6. Centroid 25.6790 N, -100.2761 W (+670, +285). | **9.3 ha [OSM]** | Former amusement park being turned into public green space. A blank slate, and a strong lore fit ("reclaimed land"). | State in 2026 unverified [?]. The master plan may add courts, theatre and paths. |
| 2 | **NW meadow** | Inside the park just south-east of gate A3 (Av. Madero). West of Escuela Adolfo Prieto, north of Nave Lewis, east of lot E3 / Arena. Centroid ≈ 25.6813 N, -100.2845 W (≈ −160, +550). | **≈3.4 ha**, about 240 × 180 m bbox | The largest *open* lawn in the main body: dry, tan grass with scattered trees, cut by a winding S-shaped path. No hotspot on the official map except restrooms. | Very likely used for festival staging (Pa'l Norte and similar) [?]. |
| 3 | **South woodland ("el bosque")** | Between the Boulevard Acero loop and Av. Constitución, south of Casa Rosa/Horno 3. Centroid ≈ 25.6748 N, -100.2847 W (≈ −190, −175). | **≈3.7 ha** | Dense grove with paths at its edges. Would suit a "clearing in the woods" home plot. Close to Plaza de la Poesía, the pond and gate A7. | Traffic noise from Av. Constitución; almost no open lawn. |
| 4 | **Santa Lucía tail, north lawn** | North of the canal between Av. Félix U. Gómez and Lago de las Olas. Centroid ≈ 25.6739 N, -100.2959 W. | **≈5 ha** | Lawn with scattered trees and meandering paths. | Has 3–4 playgrounds, restrooms, and the 1 ha dog park at its west end. |
| 5 | **Santa Lucía tail, south lawn** | Terraced strip between Lago de las Olas and Av. Constitución. ≈ 25.6721 N, -100.2936 W. | **≈1.9 ha**, about 370 × 80 m | Sunny, open slopes facing the lake. | Narrow; borders the expressway. |
| 6 | Lawn by the Explanada de las S's / lake-west | West end of Lago Aceración. ≈ 25.6802 N, -100.2828 W. | ≈0.9 ha | Small round lawn plus an open slope toward the lake. | Next to a paved event plaza and a playground; busy. |
| 7 | SE corner: Paseo de la Mujer Mexicana surroundings | +480 to +590 E, 0 to +75 N | 0.59 ha spiral garden + 0.47 ha scrub **[OSM]** | Garden with views of Cerro de la Silla. | The spiral is a monument; only the scrub patch is really "empty". |
| 8 | NE picnic garden by Escuela Adolfo Prieto | (+50, +600) | 0.32 ha garden + picnic site **[OSM]** | Small, formal. | |

- **Best fits for a player "home garden":**
  - **#1 Zona Oriente:** it has the space, the narrative ("the city gave this land back to the people") and a clear edge.
  - **#2 NW meadow:** open sky, and the Horno 3 and chimney silhouettes are visible to the south-east.
- **Other contexts:** #3 works for a secluded shady plot, and #5 for a lakeside plot.

---

## 4. Surroundings, boundaries and skyline

### 4.1 Boundaries

| Side | Street / feature | Beyond it |
|---|---|---|
| **North** | **Calzada Francisco I. Madero** ("Av. Madero"), which continues east as Prolongación Madero, with Av. Cristóbal Colón running parallel. Metro **Línea 1** runs elevated along this corridor; stations are at Arena/Fundidora and **Y Griega** at the north-east corner. | Dense low-rise neighbourhoods (Col. Obrera and others) |
| **West** | **Av. Fundidora** (N–S): Arena Monterrey, Cintermex and the Holiday Inn line its east side. Further south-west the tail is bounded by **Calle Aramberri / Calle Washington** (north) and **Av. Félix U. Gómez** (west tip). | **Colonia Obrera**, the Fundidora workers' neighbourhood (Metro L3 "Colonia Obrera" station); downtown Monterrey. |
| **South / South-east** | **Av. Constitución**, a trunk expressway on a SW→NE diagonal along the whole south edge | The **Río Santa Catarina**, a wide, usually dry, gravel-and-scrub riverbed, then south Monterrey. Puente Verde footbridge from gate A7. |
| **East** | Former Plaza Sésamo (Zona Oriente). Beyond it, Av. Constitución curves north-east and meets **Av. Colón Oriente / Puente Guadalupe**. | The **Guadalupe** municipality. Av. Churubusco is *not* adjacent in OSM **[?]**. |

### 4.2 Skyline from the park

These are bearings and distances from Horno 3, computed from OSM peak and landmark nodes. Elevations are OSM `ele` tags; the city itself sits at about 540 m.

| Landmark | Bearing | Distance | Notes |
|---|---|---|---|
| **Cerro de la Silla**: Pico Norte 1,820 m, Pico Sur 1,750 m, Pico Antena 1,750 m | **≈145° (SE)** | **≈7 km** | Monterrey's icon, the "saddle". It dominates the view across the river from the south and south-east edge, from Paseo de la Mujer Mexicana, Lago de las Olas and the Horno 3 mirador. |
| **Cerro de las Mitras**: peaks tagged Apache 1,897 m, Perico 1,935 m, Pirámide 2,022 m, Cuauhtémoc 2,063 m | ≈284–287° (W, slightly N) | ≈13–16 km | Long jagged ridge on the western horizon (the "mitres"). Assigning these OSM peaks to Las Mitras is my inference **[?]**. |
| **Sierra Madre Oriental / Chipinque**: Copete de las Águilas 2,220 m, La "M" 2,000 m | ≈213–229° (SSW–SW) | ≈11–12 km | Tall green-grey wall behind San Pedro. |
| Cerro de la Campana | ≈202° (SSW) | ≈4.7 km | Low hill in the near south. |
| Cerro del Topo Chico, 1,175 m | ≈329° (NNW) | ≈12.5 km | Isolated hill to the north. |
| Downtown: Macroplaza / Faro del Comercio / Pabellón M | ≈247–256° (WSW) | 2.8 / 3.1 / 3.7 km | Reached along the Santa Lucía canal. |
| Torre Obispado (T.OP), Mexico's tallest tower | ≈264° (W) | ≈6.6 km | |
| Estadio BBVA (Guadalupe) | ≈103° (E) | ≈3.9 km | Beside the river. |

**Game-art takeaway:** there are mountains on three sides.

- **SE:** the Silla, close and dramatic, and the most important.
- **S–SW:** the high Sierra Madre wall.
- **W:** the jagged Mitras.
- **North:** relatively open and flat city.

---

## 5. Flora and climate

### 5.1 Plants actually observed in the park

The top species by observation count come from iNaturalist places 114412 and 117768: 243–270 plant species recorded (API `observations/species_counts`, queried 2026-09-26).

- **Signature trees:**
  - **Anacahuita** (*Cordia boissieri*, white flowers; state flower of Nuevo León; the park planted 201 of them in one reforestation, per [Milenio](https://www.milenio.com/estados/fundidora-sembrara-arboles-17-mdp-fondo-metropolitano))
  - **Palo verde** (*Parkinsonia aculeata*, yellow flowers)
  - **Sabino / ahuehuete** (*Taxodium mucronatum*, Montezuma cypress; along the canal and lakes)
  - **Encino** (*Quercus polymorpha*, Monterrey oak; *Q. fusiformis*)
  - **Palo blanco / hackberry** (*Celtis laevigata*)
  - **Anacua** (*Ehretia anacua*)
  - **Ébano** (*Ebenopsis ebano*)
  - **Fresno** (*Fraxinus* spp.)
  - **Sauce** (*Salix nigra*, black willow, at the water)
  - **Palma sabal** (*Sabal mexicana*)
  - **Mezquite** (*Neltuma laevigata*)
  - **Retama / tronadora** (*Tecoma stans*, yellow trumpets)
  - Also: goldenrain tree (*Koelreuteria elegans*, ornamental), orchid tree (*Bauhinia*), white mulberry, leucaena.
- **Shrubs and flowers:**
  - lantana (*L. camara*, *L. horrida*)
  - **cenizo** (*Leucophyllum frutescens*; purple bloom after rain)
  - firebush (*Hamelia patens*)
  - Mexican ruellia
  - sleeping hibiscus (*Malvaviscus*)
  - Mexican holdback (*Erythrostemon mexicanus*)
  - peanut-butter cassia
  - pink evening primrose (*Oenothera speciosa*)
  - sunflowers
  - tropical milkweed
  - candelilla
  - fountain grass
- **Groundcover / "lawn weeds":**
  - straggler daisy (*Calyptocarpus vialis*, the most observed plant)
  - trailing daisy (*Sphagneticola*)
  - creeping zinnia
  - frogfruit
  - dandelion
  - white clover
  - purslane
- **Native palette for Monterrey more broadly** ([Primero Reforestar list](https://1reforestar.wordpress.com/arboles-y-plantas-nativas-de-monterrey/)): Monterrey oak, live oak, walnuts (*Juglans mollis*), pecan, sycamore, Texas ebony, anacua, anacahuita, huizache, mezquite, retama, colorín, yucca (*Yucca filifera*), sotol, lechuguilla, maguey, nopal, ocotillo, biznaga, guajillo, native grasses.
- **Fauna for ambient life (iNaturalist):**
  - **Allen's squirrel** (*Sciurus alleni*, endemic to north-east Mexico; by far the most observed mammal)
  - Mallards, **black-bellied whistling-ducks**, coots, wood ducks, herons and grebes on the lakes
  - **Great-tailed grackles**, **great kiskadee** ("Luis bienteveo"), **green jay**, white-winged dove, golden-fronted woodpecker, clay-colored thrush
  - Butterflies: **Monarch** (the most observed insect; it passes through in the autumn migration), queen, gulf fritillary, large orange sulphur, giant swallowtail
  - Pond sliders (turtles), garter snakes, whiptail lizards; opossums and raccoons at night

### 5.2 Climate (Monterrey, 1991–2020 normals; [en.wikipedia Monterrey](https://en.wikipedia.org/wiki/Monterrey))

| | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec | Year |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Mean max °C | 22.4 | 23.9 | 27.7 | 31.2 | 33.5 | 35.7 | 35.6 | **36.1** | 32.6 | 29.0 | 24.5 | 21.8 | 29.5 |
| Mean min °C | **10.0** | 12.0 | 15.1 | 18.3 | 21.3 | 23.1 | 23.2 | 23.5 | 21.8 | 18.6 | 13.9 | 10.5 | 17.6 |
| Rain mm | 21.8 | 27.3 | 29.1 | 33.6 | 53.2 | 62.6 | 59.9 | 72.7 | **199.7** | 64.1 | 30.0 | 22.5 | 666.6 |
| Sun hours | 160 | 162 | 181 | 188 | 207 | 223 | 238 | 259 | 184 | 179 | 156 | 139 | 2,276 |

- **Climate type:** semi-arid **BSh**, at about 540 m elevation.
- **Seasons, as I would use them in the game:**
  - **Scorching summer (May–Aug):** 34–36 °C highs and a strong sun. Heat stress; watering matters.
  - **Short, wet late summer and autumn (Sept–Oct):** September alone brings about 30 % of the year's rain, often from tropical storms or hurricane remnants. Hurricane **Gilbert** (Sept 1988) and **Alex** (2010, more than 584 mm in 72 h) flooded the Santa Catarina. Big "storm event" potential.
  - **Mild, dry winter (Dec–Feb):** 10–22 °C, with occasional **cold fronts ("nortes")** that bring sudden drops, frost, sleet and ice (2007, 2009, 2010, 2011). The record low is −7.5 °C. Rare snow: 50 cm in Jan 1967.
  - **Spring (Mar–Apr):** dry, warming and windy. Bloom time for anacahuita, palo verde and retama. The source table's record high of 48 °C is dated April.
- Flowering-time notes are general horticultural knowledge, not park-specific data **[?]**.

---

## 6. History notes (lore seeds)

- **5 May 1900:** the *Compañía Fundidora de Fierro y Acero de Monterrey, S.A.* was founded. Founders and investors included Vicente Ferrara, Antonio Basagoiti (Spain), Eugene Kelly (US) and León Signoret (France), with money from the Milmo, Madero and Garza Sada families ([en.wikipedia Monterrey Foundry](https://en.wikipedia.org/wiki/Monterrey_Foundry)). It was **the first integrated steel mill in Latin America** ([es.wikipedia](https://es.wikipedia.org/wiki/Fundidora_de_Fierro_y_Acero_de_Monterrey)).
- **1900–1901:** the **American Bridge Company** erected Horno Alto No. 1 and its blower house (Sopladores) [MAP desc].
- **1903:** the first tapping ("vaciado") of **Horno Alto No. 1**. The plant opened with about 1,500 workers ([TICCIH México](http://ticcihmexico.org/fundidora-de-fierro-y-acero-de-monterrey-s-a/)).
- **What it made:**
  - rails, wire rod, rebar, structural steel and **train wheels**
  - steel for the **Torre Latinoamericana** in Mexico City ([en.wikipedia](https://en.wikipedia.org/wiki/Monterrey_Foundry))
- **1923:** the Mitsubishi power house was built. **1927–28:** Casa Rosa was built for the director. **1956:** the Lewis combination rolling mill opened.
- **1965–68:** **Horno Alto No. 3** was built, about 70 m tall. At the time it made Fundidora "the oldest company with the most modern technology in Latin America" ([horno3.org](https://www.horno3.org/somos-horno)).
- **1977:** nationalized.
- **9 May 1986:** declared bankrupt and closed after 86 years. About **7,000** workers lost their jobs, a deep wound in Monterrey's identity ([en.wikipedia](https://en.wikipedia.org/wiki/Monterrey_Foundry), [Milenio: "tras su cierre nació la leyenda"](https://www.milenio.com/politica/fundidora-tras-su-cierre-nacio-la-leyenda)).
- **11 Mar 1988:** a presidential decree set the land aside for green areas and culture. **Jul 1989:** the first master plan.
- **1991:** Cintermex opened. **1994:** the Auditorio opened. **1995:** Plaza Sésamo opened. **1998:** the Cineteca and the start of building restorations (1998–2007).
- **Feb 2001:** the park opened as a **Museo de Sitio de Arqueología Industrial** (industrial-archaeology site museum).
- **2001–2006:** Champ Car / CART Grand Prix on a 3.4 km circuit inside the park.
- **2007:** Fórum Universal de las Culturas; Horno 3 became a museum; the Paseo Santa Lucía opened.
- **2024–2026:** the Plaza Sésamo land was reclaimed as green space.
- Today the park hosts about 8.5 million or more visitors a year and festivals like **Pa'l Norte**.

**Lore hooks:**

- The "furnace that lit the night sky".
- Seven chimneys as silent sentinels.
- Ladle cars ("ollas") turned into fountains.
- The director's pink house.
- A workers' school and a workers' neighbourhood (Colonia Obrera) next door.
- A mill that built a nation's rails and first seismic-proof skyscraper.
- A 1986 closure remembered as a collective loss.
- An artificial river reaching back to downtown.
- A former amusement park being returned to nature: a natural "why is there a free plot here" for the player.
