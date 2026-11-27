# Papalote Museo del Niño Monterrey: the interior

The interior of the Papalote Museo del Niño Monterrey (key `papalote`), for the stage's inside view
(`http://localhost:3003/prototype/edificios?b=papalote&inside=1`). The exterior is `papalote-anatomy.md`. The code is
`src/pinata/prototype/edificios/papalote/interior/`.

**Second version (2026-10-10).** The user, on the first: "papalote is very wrong, it's mostly underground and it's
bigger." The first version fitted the museum into the logo nave around a mezzanine. This one digs it in: three levels
down to 15 m round an atrium, under the green roof and well beyond the naves' footprints.

## What the real museum is (the sources)

### The building

- It's **underground**, about 16 m below ground, designed by Iñaki Echeverría [Wikipedia (es); México Desconocido;
  El Financiero]. Visitors go **down three levels** through more than **2,500 m²** of exhibition space [Milenio].
- Reportacero, describing the 2018 opening, says it has **two floors connected by a ramp**. Both statements fit
  three levels round an atrium, with the ramp joining two of the floors.
- The site is **9,908 m²**, the building **8,886 m²** (Transsolar: 9,038 m² gross), the permanent exhibition
  **2,575 m²**, and the gardens **3,314 m²** [El Financiero; Reportacero; Transsolar].
- The architect wanted no monumental building blocking the park's view [SkyscraperCity, quoting Echeverría, 2009].
- Transsolar: "a large part of the new building is underground, yet it still gets plenty of natural light"; an
  existing building (the naves) is insulated and reused; there are photovoltaic panels on the roofs.

### The section (`images/papalote/w05`, ArchDaily 2011; `w06`, Transsolar)

- **Two to three floors under the lawn**, flush with the park.
- **The skylight's glass bulges a little over the lawn** and drops into a **multi-storey atrium**. Its envelope rises
  from the lower floor, curves over the roof's edge, and is railed at the roof (w06).
- The 2011 section beside the naves shows a **sunk court with a water mirror** ("espejo de agua") and a **deep, stepped
  hall going down several levels**, the auditorium. El Financiero's "16 m underground to the auditorium" matches it.

### The atrium (the user's photos `u15`–`u20`, `i01`–`i04`)

- A huge **triangulated space-frame glass roof** (the heart skylight on the green roof).
- **Three levels of white curving balconies** with glass balustrades and **round white columns**.
- **White floors**. On the bottom floor, a **wood-decked dinosaur court**: the **Apatosaurus skeleton ("Einstein")**
  and **round sandpits for fossil digging**.
- Exhibit panels in orange and white, and painted landscape murals on the walls.

### The zones (six salas) [México Desconocido; Players of Life; Milenio]

| Sala | Theme |
|---|---|
| Pertenezco | belonging and caring for the environment |
| Soy | the person: physical, psychological, spiritual, social |
| Comunico | carrying sustainability messages into actions |
| Comprendo | how the planet works; eco-friendly technologies |
| Expreso | art with reused materials |
| Pequeños | play-based learning for the little ones, with reused materials |

### The exhibits

- 74 interactive exhibits (Transsolar: 80) [El Financiero; Reportacero].
- Named in the sources:
  - **microscopes, aquariums, automated vehicles, science labs** [Milenio]
  - a **laser screen**, a **telepresence room** to talk with people in other countries, a **large sculpture** for
    teaching and play, **animal biodiversity rooms**, a **hydroponics room** [Wikipedia (es); México Desconocido]
  - a **Taller de Arte y Expresión** [tusbuenasnoticias]
  - a **fossil collection** with the **Monstruo de Aramberri** (a Jurassic marine reptile, an 18 m pliosaur), fossil
    replicas, and an **apatosaurus** over 150 million years old [Reportacero; Milenio]
  - a **temporary exhibitions hall** [Reportacero], with "Dinosaurios entre nosotros" (dinosaurs and birds)
    [Monterrey Secreto]

### The Megapantalla

- The **MEGA Banorte IMAX** was the first in Latin America with IMAX-3D laser projection, for **more than 360 people**
  [Reportacero; Milenio].
- It shows 1.43 : 1 (Nolan's *The Odyssey*, 2026) [Infobae]. IMAX lists it as "IMAX with Laser".
- OSM names the north nave "Megapantalla IMAX Papalote".
- No source says whether the theatre is in the nave or under it. The nave is 13.5 m wide, too narrow for a 360-seat
  IMAX above ground. The 2011 section's deep stepped hall and "16 m to the auditorium" point **down**. So it's **sunk
  under its nave**, entered from the nave at ground.

### The way in

The logo nave's east gable, the round-arched black double door under the lime logo (`u06`), is the museum's door at
ground. No source shows an entrance down through the court. The 2011 sections show the court as a light court with a
water mirror, so the court isn't the way in here.

## What we build

### Levels

| Level | Floor | What |
|---|---|---|
| Ground | 0 (naves 0.17) | the **logo nave's vestíbulo** (taquilla, guía, Tienda Papalote, the lift's glass shaft, a kite mobile turning, the **grand stair down**); the **IMAX nave**: the Megapantalla's lobby (dulcería, queue, usher, the stair down) and **Dinosaurios entre nosotros** (a tyrannosaur on a turntable, a triceratops, a feathered bird-dinosaur); the **green roof** over the museum, flush with the park, its **heart skylight** (faceted glass on a white space frame, railed) and its **leaf skylight** |
| Nivel 1 | −5 | north wing under the logo nave: **COMUNICO** (TV studio, radio desk with "AL AIRE", telepresence wall) and **EXPRESO** (the art workshop: tables, easels, the kids' pictures); main body: **SOY** (the giant heart, mirrors, the height giraffe), PERTENEZCO's corner (the recycling station, the sustainable city's model, a Twister of the zones), the **tunnel of colours**, the biodiversity tree with monarchs circling; the west wing under the leaf: **PEQUEÑOS** (the carousel and its riders, the ball pit, foam blocks); the atrium's balcony; the head of the **ramp** |
| Nivel 2 | −10 | **COMPRENDO** (the giant gears turning, the wind turbine with its pedal bike, the robot cars racing round their table, the microscopes' lab); **PERTENEZCO** (the water table with boats, the round aquarium with its fish circling, the hydroponic racks under grow lights, **Mi Súper**); the atrium's balcony; the stair and the **slide** down into the court |
| Nivel 3 | −15 | the **atrium**, 15 m to the skylight: the **wood-decked dinosaur court** with **Einstein** the apatosaurus and two **fossil sandpits**, the **Monstruo de Aramberri** swimming overhead (turning); the **cafetería**, the **giant bubble** (bubbles drifting round it), the **star piñata**, the **gran escultura** (a climbing sculpture of coloured hoops), the **Lotería gigante** |
| Megapantalla | −3.3 → −10.5 | from the lobby a stair down to the **cross-aisle** at −3.3; **15 raked rows of 24 seats (360)** step down 0.45 m each to the front floor at −10.5; side aisle stairs; the **13.4 × 9.4 m screen** (1.43 : 1); speakers; the projector's ports in the back wall and its beam |

### Plan (uv: u along the naves from the IMAX nave's centroid, v across, south)

- Nivel 1 runs from under the logo nave (u 4.6…38.1, v 25.4…37.9) south under the green roof to v 79, between u −6
  and 36 (its south-east edge following the roof's).
  - Its west wing (u −24…−6, v 38…54) lies under the leaf.
  - About **2,000 m²** a level, about **4,700 m²** in all (the atrium's void taken out), plus the theatre (about
    520 m²).
- **The atrium's void** (22 × 16 m) runs through Niveles 1 and 2 under the heart skylight's opening (28 × 21 m).
- **The ramp** runs from Nivel 1 to Nivel 2 along the east wall (19 m at 15°, 3 m wide), through a railed slot in
  Nivel 1's floor.
- **The grand stair** goes from the vestíbulo down to Nivel 1 (5.2 m in one flight).
- **The atrium's stair** goes from Nivel 2's balcony down to the court, with **the slide** beside it.
- The theatre's pit is u −21…8, v −9…9, under the IMAX nave and a little beyond its walls.

### The ground's cut

`ground.holes` gives two holes:

1. The museum's whole plan (Nivel 1's outline).
2. The theatre's pit with the lobby's stairwell.

The stage's lawn and walkable ground open there. Everything over the holes is the interior's own, as ceilings:

- the green roof's slab at 0 (the lawn on top, white underneath: Nivel 1's ceiling), with the skylights' openings;
- the slabs under the naves' floors;
- the green strips over the theatre outside the IMAX nave's walls;
- the naves' floors (0.17) and everything standing on them.

So the doll's house looks straight down into Nivel 1, through the atrium to Niveles 2 and 3, and into the theatre.
The cut's rim is soil-coloured, from the lawn down to the slabs.

## In the park (2026-10-10)

The interior is placed in the park (`index.ts` `rooms`, `doors`; the park's ground and the zone walker's ground patch
open over `ground.holes` while it's drawn).

### Rooms (13 boxes, squared to the naves)

| Boxes | What they cover |
|---|---|
| 1 | The logo nave inside its brick (y −15.4 to 23), with the north wing of Nivel 1 under it |
| 3 | The museum's main body (u −6 to 36, v 38.6 to 60), its south part and its far-south part under the green roof (to 12 m over it) |
| 1 | The west wing under the leaf skylight (from Nivel 1) |
| 5 | The slivers along the diagonal walls, including the ramp's foot |
| 1 | The IMAX nave inside its brick, from the theatre's floor (−11) to 24 m |
| 2 | The theatre's strips beyond the nave's long walls (below ground only, to −1.3) |

### Doors (2)

- The logo gable's arched door: 2.6 × 3.4 m.
- The IMAX nave's east door: 2.4 × 3.2 m.

Both boxes stand 12 cm up, so the exterior's plaza paving (0.1 m) is never dropped, and both are 1.5 m deep through the
brick and its pilasters. The interior's floors run out through each doorway as a tongue onto the paving, a 7 cm step.

### The ground's holes

- Hole 1 is the museum's whole plan.
- Hole 2 is the theatre's pit **with the whole IMAX nave**. The zone's walk ground is a 2 m grid that only opens where
  whole triangles fall inside a hole. The lobby's 3.4 m stairwell alone left a lid of ground over the stair, and the
  walker stopped halfway down. The nave's floor is the interior's own, so the hole can take all of it.

### The exterior (option B)

- **The change:** `papalote/blueprint.ts` `ROOF` went from 2 to **0.3**. The green roof now lies flush with the park,
  as a 0.3 m lawn kerb.
- **What follows from it:**
  - The old banks lie flat at the same height out to their foot.
  - The parapets, the ramp (now 0.16 to 0.3 m), the roof path, the yard, the vents and the skylights' rims stand on
    the roof at the heights they had over the lawn.
  - The L variant draws it unchanged in form, with no edit of its own.
- **Checks:** checkBlueprint is 0. The flicker test (3 nudged frames at 250 m oblique and 400 m straight down) is
  clean.
- **The interior's surfaces sit just under the exterior's:**
  - The interior's roof is at 0.2 and its skylights are flat glass at 0.25, both under the exterior's lawn (0.3) and
    rims (0.75).
  - From outside, the exterior covers them.
  - In the rooms, the exterior is cut away and they take over.

### The interior's stand-ins for exterior parts

The rooms drop every exterior collider whose middle falls inside them, so a few exterior parts are kept as the
interior's own (`blueprint.ts` `kept`):

- **The plaza's paving.** It is one collider whose middle is in the logo nave, and its outline runs through the nave.
  It's walked at 0.1 m with the grand stair's well cut out (the exterior's would put a lid on it). The interior
  doesn't draw it; the exterior does.
- **The vents' wall.** The interior draws it with the roof.
- **One flat bank triangle** by the east plaza.

### Not yet done

- The plaza walk the stage had between the doors is gone; it would have doubled the exterior's paving.

### Shared code that should change

- **`kit/check.ts`:** it reports every part below y 0. This building's `cut` and `below` rules stand in for that until
  a declared cut lands; another session is adding `cuts` to `BlueprintSpec`.
- **`walk/colliders.ts`:** it turns a pipe of radius ≤ 0.1 that sits low into a fence from y 0. Underground handrails
  use radius 0.11 to get round it; another session is fixing this.
- **`interior/park.ts` `withInterior`:** it drops a whole exterior collider when only its middle falls in a room. A
  single big paving deck that runs through a nave goes entirely, so this building has to keep its own copy.

## Sources

- Wikipedia (es), "Papalote Museo del Niño (Monterrey)": <https://es.wikipedia.org/wiki/Papalote_Museo_del_Ni%C3%B1o_(Monterrey)>
- México Desconocido, Escapadas, "Papalote Museo del Niño Monterrey":
  <https://escapadas.mexicodesconocido.com.mx/atractivos/diversion-en-papalote-museo-del-nino-monterrey/>
- Reportacero, "Inauguran Papalote Museo del Niño en Parque Fundidora" (2018): <https://reportacero.com/papalote/>
- El Financiero, "Abre Papalote Museo del Niño sus puertas en Monterrey":
  <https://www.elfinanciero.com.mx/monterrey/abre-papalote-museo-del-nino-sus-puertas-en-monterrey/>
- Milenio, "Alista Papalote Museo del Niño su apertura": <https://www.milenio.com/cultura/alista-papalote-museo-del-nino-su-apertura>
- Milenio, "Papalote Monterrey abrirá el 15 de julio": <https://www.milenio.com/cultura/papalote-monterrey-abrira-el-15-de-julio>
- Players of Life, "Papalote Museo del Niño reabre sus puertas en Monterrey": <https://playersoflife.com/monterrey/papalote-museo-reabre-sus-puertas/>
- Tus Buenas Noticias (2024): <https://www.tusbuenasnoticias.com/noticias/arte-y-cultura/2024/11/08/38703-papalote-museo-del-nino-en-monterrey-donde-se-ubica-y-cuanto-cobran>
- Transsolar, "Papalote Verde Museum": <https://transsolar.com/projects/monterrey-papalote-verde-museum>
- ArchDaily (es), "Museo del Niño, Papalote Verde Monterrey / Iñaki Echeverria": <https://www.archdaily.com/es/750596/>
- SkyscraperCity, the Papalote Verde thread: <https://www.skyscrapercity.com/threads/monterrey-fundidora-museo-papalote-verde-e-c.1009167/>
- Wikipedia (en), "Papalote Museo del Niño" (the zones' themes): <https://en.wikipedia.org/wiki/Papalote_Museo_del_Ni%C3%B1o>
- Fever, the dinosaurs: <https://feverup.com/m/341894>; Monterrey Secreto, "Dinosaurios entre nosotros":
  <https://monterreysecreto.com/dinosaurios-entre-nosotros-papalote-museo-del-nino-monterrey/>
- IMAX: <https://www.imax.com/md/theatre/mega-pantalla-imax-papalote-monterrey>; Infobae (2026):
  <https://www.infobae.com/mexico/2026/07/23/esta-es-la-unica-pantalla-imax-en-mexico-que-proyecta-la-odisea-de-nolan-al-100/>
- The museum: <https://www.papalotemty.org.mx/>
- On disk: `images/papalote/w05-sections-2011.jpg`, `w06-skylight-section-transsolar.jpg`, the interiors `u15`–`u20` and
  `i01`–`i04`, and `papalote-anatomy.md`.

## Not known, so guessed

- **The real plan of each level, its depths and where each zone is.** No plan has been published.
  - Levels are placed at −5, −10 and −15 (three levels to about 16 m).
  - Zones go where their exhibits fit round the atrium.
  - The extent follows the green roof.
- **The giant gears, the water table, the bubble, Mi Súper, the slide and the carousel** are Papalote staples (the
  Mexico City museum's, the bubble most famously) and the brief's. The sources name the microscopes, aquarium, robot
  vehicles, labs, telepresence, hydroponics, large sculpture, art workshop and fossils.
- **The theatre's position under its nave**, its rake and its screen's size.
