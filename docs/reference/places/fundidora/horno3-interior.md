# Horno 3: the interior (Museo del Acero Horno³)

The interior the game builds (`src/pinata/prototype/edificios/horno3/interior/`), from what's published about the real
museum. The exterior's part list is `horno3-anatomy.md`; this doc covers what's inside its shells and how you walk it.

## What the museum is

- **Museo del Acero Horno³:** the decommissioned Horno Alto No. 3 (built 1965–68, shut 1986), restored 2005–07 by
  Grimshaw with Oficina de Arquitectura, exhibits by AldrichPears Associates. It opened in 2007. About 9,000 m² of
  indoor and outdoor exhibition space, about 150 interactive exhibits, aimed at children and young people.
- **Organisation:** "With the furnace as the central organizing hub, the museum consists of a collection of discrete
  elements": a new entry wing, a new circular Steel Gallery, the Cast Hall, and offices and a café in the old hoist and
  control rooms (Architectural Record).
- **Finishes:** the old steel keeps its oxidised patina under a clear semi-matte polyurethane; the new structures are
  in **black enamel**, "to set them apart from their rusty ancestors" (Expansión). A **yellow helical steel stair** with
  cantilevered treads is the museum's centrepiece and leads to the upper level (e-architect, Dezeen, Ronstan).

## The rooms, and where the game puts them

The game's frame is the exterior blueprint's: metres, origin at the OSM centroid, north −z, east +x, ground y = 0. The
hall frame (`H(x, y, z)` in `horno3/blueprint.ts`) has the furnace at its origin, x across the hall (ENE), z along it
(SSE), the hall running from z −70 (north gable) to −12, the hearth's octagonal louvred house round the furnace.

| Room | The real thing | The game (inside which shell) | Floor |
|---|---|---|---|
| **Pabellón de Acceso** (lobby) | "un pequeño y discreto edificio como acceso", new, black enamel and glass; ticket desk, shop | the entrance box (x −55…−19, z 19…37, 8 m): taquilla, info desk and guide, lockers, the museum shop (Tienda horno³), benches; its glass front on the plaza | 0.1 m |
| **Galería del Acero** | a new building on the old steel-slag yard, under a **600 m² green roof**, its roof of **folded steel plates on a circular plan**; interactive: a lift "200 m down" into a coal mine, an open-pit iron mine, *Reacción en Cadena* (gears, pulleys, catapults, 2023), *Una Ventana a la Ciencia* (a lab), *Laboratorio de Innovación* (LEGO robots), *horno³ Planeta Tierra* (the Earth in real time, NASA/NOAA data) | the round room under the sunflower disc (centre (−47, −1), wall r 14.6), reached by a short passage under the green roof from the lobby's north wall; a faceted folded-plate ceiling at 3.05–3.2 m (under the disc's glass at 3.4) | 0.24 m |
| **Galería de Historia** | "en el antiguo cuarto de ingreso de carros torpedos y ferrocarril": Fundidora's 1900–1986 story, old equipment, films, testimonies | the long louvred hall (hall z −70…−12, 24 m wide, 18 m tall): a torpedo car on the rail track, a switcher locomotive, a ladle under the overhead crane, vitrines, a plant model, the timeline frieze, photo walls; reached from the Galería del Acero through a vestibule in its west wall | 0.1 m |
| **Casa de Vaciados** (cast house) and the **Show del Horno** | "frente a la boca del horno": a multimedia show with special effects (real fire, steam, sparks) synchronised with archival film, recreating a casting | the **piso de colada** (cast floor), a steel deck at **6 m** over the hall's south end and round the furnace's north face: the taphole (piquera) with the mud gun and the drill, the main runner and the tilting spout pouring glowing steel into the torpedo car below, the show's screen on the hearth, bleachers for the audience | 6 m |
| **Café** | the old control room is now "un moderno Café" | *El Cuarto de Control*, a glazed room on the cast floor's west side, looking over the taphole | 6 m |
| **El Gigante Durmiente** | an interactive about the furnace (rehabilitated 2017) | the ground ring round the hearth inside the octagonal house, its panels on the walls | 0.1 m |

The cast floor's height is an estimate: the torpedo cars run under it (≈ 4.5 m tall), so 6 m. Real Horno 3's exact
level isn't published.

**What stays outside** (the exterior blueprint's, not duplicated): the inclined elevator up the skip bridge (*Paseo por
la Cima*, the top at ~40 m), the furnace's platforms and catwalks, El Lingote's terrace.

## The way in and the tour

1. From the plaza through the lobby's glass front (its door at x −33, z 37, between the "horno³" sign and the banners).
2. Lobby → its north door (x −41) → a 7 m passage under the green roof → the Galería del Acero.
3. Galería del Acero → its east door → a vestibule through the hall's west wall (hall z −20) → under the cast floor,
   by the torpedo car being filled.
4. North into the open Galería de Historia; up the **yellow stair** (a winding four-flight stair round a square well) or
   the straight west stair to the cast floor at 6 m: the Show del Horno, the bleachers, the café.
5. Down again and round the hearth at ground level (El Gigante Durmiente).

## Colours and materials

- Lobby: black-enamel steel walls, warm grey concrete floor, the orange "horno³" board, glass front.
- Galería del Acero: pale walls, bright exhibit colours (orange, teal, yellow, red), a light folded-plate ceiling.
- Galería de Historia: the louvred hall's greys inside, concrete floor with yellow safety lines, rusty exhibits.
- Cast floor: dark steel plate, refractory runners, molten orange-yellow steel, a black hearth jacket.
- The stair: yellow.

## Where the game's shells and the real building differ (for the park)

- The exterior blueprint has no doorways between these rooms: the passage pierces the entrance box's back wall and the
  green roof, the gallery's doors pierce the disc's rim, and the vestibule pierces the hall's west wall. In the park,
  the exterior's rim, hall wall and green-roof berm colliders would need those openings.
- The green-roof berm is a solid collider in the park; the gallery and its passage sit under it.

## Sources

- Architectural Record, "Museo del Acero Horno³": https://www.architecturalrecord.com/articles/8064-museo-del-acero-hornosup3
- Expansión, "Museo del Acero: renacer de un gigante": https://expansion.mx/obras/museo-del-acero-renacer-de-un-gigante
- horno³, "Somos horno": https://www.horno3.org/somos-horno (the spaces, the 600 m² green roof, Reacción en Cadena, the labs, Planeta Tierra)
- e-architect, Museo del Acero: https://www.e-architect.com/mexico/museo-del-acero (the yellow helical stair, the tessellated roof)
- Dezeen, "Horno 3 by Grimshaw": https://www.dezeen.com/2008/09/05/horno-3-by-grimshaw/
- ArchDaily, "Horno 3 Steel Museum / Grimshaw": https://www.archdaily.com/115031/horno-3-steel-museum-grimshaw (plans and section images)
- Ronstan, the helical stair: https://www.ronstantensilearch.com/horno-3-suspended-helical-staircase-and-cable-railing/
- Wikipedia, Museum of Steel: https://en.wikipedia.org/wiki/Museum_of_Steel
- Civitatis, the visit (the Show del Horno in the old Casting House, the coal-mine lift, Planeta Tierra): https://www.civitatis.com/en/monterrey/museo-acero-tickets/
- Milenio, what to do at Horno 3: https://www.milenio.com/politica/comunidad/museo-del-acero-horno-3-en-monterrey-que-hacer-y-cuanto-cuesta
