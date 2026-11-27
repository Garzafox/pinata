# Horno 3: the interior (Museo del Acero Horno³)

This doc describes the interior the game builds (`src/pinata/prototype/edificios/horno3/interior/`), based on what's
published about the real museum. The exterior's part list is `horno3-anatomy.md`. This doc covers what's inside its
shells, what's below ground, and how you walk it.

Revision 2 (2026-10-10) follows the user's review: "the horno inside is way too small. Where are the stairs, the
Lingote restaurant, the science museum?" It builds:
- the science museum at full size, on two levels with its helical stair
- the lobby's grand stair down
- a stair up through the furnace's structure
- El Lingote

## What the museum is

- **Museo del Acero Horno³:** the decommissioned Horno Alto No. 3 (built 1965–68, shut 1986), restored 2005–07.
  - Designed by Grimshaw with Oficina de Arquitectura (Rodrigo Maisterrena).
  - Exhibits by AldrichPears Associates; landscape by Surfacedesign; engineering by Atelier Ten.
  - Opened in 2007.
- **Size:** 9,000 m² of new indoor and outdoor exhibition space (Grimshaw, Dezeen), and a building area of 7,150 m²
  (Grimshaw). Atelier Ten gives 15,000 m² overall.
- **Exhibits:** 140 permanent interactive exhibits in 2007 (Secretaría de Cultura, SIC):
  - **99** in the Galería del Acero
  - **41** in the Galería de Historia
  - plus the Show del Horno and the ride to the top
- **Organisation:** "its focus and physical centre is the blast furnace and cast hall" (Grimshaw).
  - Architectural Record lists the parts: a new entry wing, a **new circular Steel Gallery**, the Cast Hall, and
    offices and a café in the old hoist and control rooms.
  - Atelier Ten: "a series of **above and below grade pavilions** were added" for the administration, galleries and
    multipurpose space.
- **Roofs** (Planur-e):
  - about **700 m²** of extensive sedum roof on "the roof of the circular steel structure", a folded surface of
    triangular sections
  - about **1,000 m²** of intensive native-grass roof
  - Together they are "one of the largest green roofs in Latin America".
  - Surfacedesign: the furnace now rises from "a newly created ground plane". The higher roof is a "floating steel
    disk" of sedums with a circular viewing deck.
- **The stair:** a **yellow helical steel stair** with cantilevered treads is the museum's centrepiece.
  - It is suspended on stainless cables whose turnbuckles show in the ceiling.
  - It was prefabricated whole and craned in (e-architect, Ronstan).
  - Expansión says it leads to the upper level.
- **Finishes** (Expansión): the old steel keeps its patina under a clear polyurethane, and the new structures are in
  **black enamel**.
- **The show:** "a pyrotechnic display in the cast hall simulates the furnace in action" (Grimshaw). Wikipedia (es)
  places it on the old casting floor, "with sound, steam, fire and vibrations". The museum now bills it as the
  **Gigante Durmiente** show, every hour (horno3.org).
- **El Lingote:** the restaurant "occupies the museum's top floor, surrounded by wide terraces", with views of the
  furnace, the mountains and the Cerro de la Silla.
  - Northeastern and international cooking: cabrito, arrachera, aguachile.
  - Sources: Posta, Lonely Planet, OpenTable, SIC.
- **Other experiences** (horno3.org, Wikipedia es):
  - science demonstrations
  - workshops: Una Ventana a la Ciencia and the Laboratorio de Innovación (robotics)
  - **Iron Lion** robotics
  - **Reacción en Cadena** (gears, pulleys, catapults; 2023)
  - **Planeta Tierra**, in the old **dust catcher**
  - a **Laberinto de Estufas** among the stoves
  - the **Paseo a la Cima**, by a diagonal elevator to 40 m
  - a shop and a snack bar

## The rooms, and where the game puts them

**Frames:** the exterior blueprint's (metres, origin at the OSM centroid, north −z, east +x, ground y = 0), plus two
local ones:
- **The hall frame** `H(x, y, z)`: the furnace at its origin, x across the hall (ENE), z along it (SSE).
- **The stove-row frame** `R(a, y, b)`: a along the stoves (east), b across them (south).

| Room | Real | Game (shell) | Size | Floor |
|---|---|---|---|---|
| **Pabellón de Acceso** | the new entry wing, "small and discreet", black enamel and glass | the entrance box (x −55…−19, z 19…37): taquilla, guide, lockers, shop, furnace model, map; a **grand stair** down through the floor (two flights of 2.4 m with a landing) to level −1 | 35 × 17 m, 7.5 m tall | 0.1 m |
| **Galería del Acero** (science museum) | the circular steel building under the folded sedum roof, 99 hands-on exhibits, partly below grade | the disc (r 14.6 m inside) on **two levels**: level 0 a ring round an octagonal atrium; **level −1** the whole disc, 5.5 m below ground. The **yellow helical stair** (8 flights round the atrium, 7 landings, hung on cables) winds round **Planeta Tierra**'s 3.2 m globe | about 670 + 560 m² | 0.24 / −5.5 m |
| **Galería de Historia** | in the old torpedo-car and rail entry room: 41 exhibits, 1900–1986 | the louvred hall (58 × 24 m, 18 m tall): torpedo car, locomotive, ladle under the overhead crane, vitrines, model, Fundidora's wheels, rails and ingots, timeline, film wall; a **mezzanine** along the west wall at 6 m with its own stair | 1,400 m² + 115 m² | 0.1 / 6 m |
| **Casa de Vaciados**, Show del Horno | the cast house's casting floor in front of the taphole | the **cast floor** at 6 m: taphole, mud gun and drill, runners and spout pouring into the torpedo car, the show's screen on the hearth, bleachers, the café in the old control room; reached by a black-steel winding stair from the hall | about 480 m² | 6 m |
| **Up through the furnace** | the original structure's platforms and stairs (Paseo por el Horno Alto) | a stair from the cast floor to the **tuyere platform** at 11 m round the hearth's north face, under the blowpipes, with peepholes into the fire | about 45 m² | 11 m |
| **El Gigante Durmiente** | the furnace interactive (2017) | the ground ring round the hearth in the octagonal house; panels, tuyeres, bricks, a star piñata | about 350 m² | 0.1 m |
| **El Lingote** | the restaurant on the museum's top floor with terraces | in the **office block**: a ground-floor entrance on the plaza with host and wine, a switchback stair, and the **kitchen** at 5.1 m. A **bridge** into the **dining room**, the glazed terrace room on the stoves' terrace (5 m up, under the flat canopy), with 16 tables, a copper bar and the kitchen pass. Its east end is the **open terrace** facing the stoves and the Cerro de la Silla | block 114 m² a floor, dining room 128 m², terrace 87 m² | 0.1 / 5.12 m |

The cast floor's 6 m height and the tuyere platform's 11 m height are estimates. The torpedo cars run under the cast
floor (they are about 4.5 m tall). Horno 3's real levels aren't published.

## The way in and the tour

1. From the plaza, through the lobby's glass front (its door at x −33, z 37).
2. Take the passage at grade to the science museum's level 0, or the **grand stair** and the passage below grade to
   **level −1**. Then the **helical stair** connects the two levels round Planeta Tierra.
3. From level 0, through the vestibule east into the hall (under the cast floor, by the torpedo car being filled).
4. In the hall, go up the **winding stair** to the cast floor for the show and the café. From there, go up to the
   **tuyere platform**, or along the **mezzanine** and down its **north stair**.
5. Round the hearth at ground level (El Gigante Durmiente).
6. **El Lingote:** its own door on the plaza, south of the office block. Up its stair, through the kitchen and over the
   bridge to the dining room and the terrace.

## Colours and materials

- **Lobby:** black-enamel steel walls, warm grey concrete, the orange "horno³" board, a glass front.
- **Science museum:** pale walls with orange skirting, a teal floor on level −1, a light folded-plate ceiling, bright
  exhibits, the yellow helix.
- **History hall:** the louvred hall's greys, concrete with yellow safety lines, rusty exhibits.
- **Cast floor:** dark steel plate, refractory runners, molten orange-yellow steel, a black hearth jacket.
- **El Lingote:** rust-steel walls, plank floors, dark wood, white cloths, a copper bar, gold ingot lamps.

## What the exterior would need to match

These are reported, not changed: the exterior isn't this interior's to edit.

- **The ground over the science museum** (the stage's `ground.holes`): the disc and the lobby's stair well. In the park,
  the lawn and the green-roof berm (a solid collider) must open there too. The berm must not fill the disc's
  footprint, and level −1 sits 5.5 m down under it.
- **Openings the exterior's shells don't have:**
  - the entrance box's back wall at the passage (x −46.4…−43.0)
  - the disc's rim at the passage (south) and the vestibule (east)
  - the hall's west wall at hall z −20 (the vestibule)
  - the office block's south face (El Lingote's door, x 0.2…2.2) and its east face at 5.1 m (the bridge's door)
  - the terrace room's west end (the bridge)
- **The bridge:** the exterior has nothing across the 1.5–2.5 m gap between the office block and the terrace deck.
- **The terrace room:** the exterior's glass box fills the whole terrace deck. The real restaurant has open terraces,
  so the glass should end about 10 m short of the deck's east end (stove-row a ≈ 13.45).
- **The tuyeres:** the exterior's bustle pipe and tuyere stocks are at about 19 m, above the octagonal house's roof.
  The interior's tuyere platform (11 m) and blowpipes come down through that roof.
- **Planeta Tierra** really lives in the old dust catcher (an exterior vessel). The game puts its globe in the science
  museum's atrium.
- **Not built:** the **Laberinto de Estufas** among the stoves (outdoors).

## In the park

`horno3/interior/inpark.ts` holds the rooms and doors the park uses.

**Rooms (15 boxes),** each kept inside its exterior shell's walls:
- the lobby, down to its stair well
- the passage below grade
- the science museum: four boxes turned 45° apart, a star inside the disc's rim, from −5.8 m to 16 m
- the passage at grade and the vestibule
- the hall, up to 40 m
- the octagonal house: two crosses up to 22 m, under the frame's first platform at 23 m, whose collider must stay
- El Lingote's office block, its bridge, and the terrace room (from its floor at 5 m)

**Doors (4):**
- the lobby's glass front
- the passage at grade
- the vestibule into the hall
- El Lingote's door on the plaza

**The green roof:** the walker's berm is solid, so the doors under it drop its prisms, one of them a 98 m² strip. Those
prisms' tops come back as invisible sheets (`GREEN_ROOF_SHEETS`), so the roof is still walked on.

**Ground holes:** the park's walkable ground opens only by whole cells of its 2 m grid. The stair well's hole is
therefore 2.2 m wider each way, under the lobby's floor.

## Sources

- Grimshaw, Horno³ Museo del Acero: https://grimshaw.global/projects/culture-and-exhibition/horno%C2%B3-museo-del-acero/ (also https://www.grimshaw.cn/en/project/horno-3-museu-del-acero/)
- Atelier Ten, Museo del Acero Horno 3: https://www.atelierten.com/projects/museo-del-acero-horno-3/
- Planur-e, Museo del Acero Horno 3 (green roofs: 700 + 1,000 m²): https://www.planur-e.es/articulos/ver/museo-del-acero-horno-3/completo
- Landezine, Steel Museum by Surfacedesign: https://landezine.com/landscape-architecture-steel-museum-by-surfacedesign/
- Architectural Record, "Museo del Acero Horno³": https://www.architecturalrecord.com/articles/8064-museo-del-acero-hornosup3
- Expansión, "Museo del Acero: renacer de un gigante": https://expansion.mx/obras/museo-del-acero-renacer-de-un-gigante
- e-architect, Museo del Acero: https://www.e-architect.com/mexico/museo-del-acero
- Ronstan, the suspended helical stair: https://www.ronstantensilearch.com/horno-3-suspended-helical-staircase-and-cable-railing/
- horno³: https://www.horno3.org/somos-horno, https://www.horno3.org/ciencia-y-tecnologia, https://www.horno3.org/visitanos
- Secretaría de Cultura, SIC (exhibit counts, El Lingote): https://sic.cultura.gob.mx/ficha.php?table=museo&table_id=1197
- Wikipedia (es), Museo del Acero (the six areas, Planeta Tierra in the dust catcher, the Laberinto de Estufas): https://es.wikipedia.org/wiki/Museo_del_Acero
- Wikipedia (en), Museum of Steel: https://en.wikipedia.org/wiki/Museum_of_Steel
- Posta, El Lingote: https://www.posta.com.mx/nuevo-leon/el-restaurante-que-ofrece-una-vista-espectacular-en-fundidora/vl2047277
- Posta, Museo Horno 3: https://www.posta.com.mx/nuevo-leon/museo-horno-3-en-fundidora-ciencia-e-historia-en-monterrey/vl2043929
- Lonely Planet, El Lingote: https://www.lonelyplanet.com/pois/1473992
- Dezeen, "Horno 3 by Grimshaw": https://www.dezeen.com/2008/09/05/horno-3-by-grimshaw/
- Civitatis, the visit: https://www.civitatis.com/en/monterrey/museo-acero-tickets/
