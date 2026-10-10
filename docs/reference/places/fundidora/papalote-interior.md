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

## For the park (later)

- **The park's ground has no holes yet.** Placing this interior in the park needs **the terrain cut** there: the
  park's ground mesh and its near plane, the walk world's ground slab, and the zone's walker, at the two holes above.
  The stage does this for the inside view only.
- **The exterior (option A) raises the green roof 2 m** as a plateau with banks, because the ground couldn't be cut.
  The real roof is flush with the park, and the interior's roof is at 0. With the cut available, the exterior's
  plateau, banks and parapets should come down flush (the anatomy's option B), with the skylights on their rims at 0.
  Until then the shell view (`&shell=1`) shows the exterior's plateau 2 m over the interior's roof.
- **The kit's check reports every part below y 0** ("site: … goes below the ground"). The interior's own check drops
  that report for parts its `cut` rule proves are inside the holes. The kit could take a declared cut in a
  `BlueprintSpec`.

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
