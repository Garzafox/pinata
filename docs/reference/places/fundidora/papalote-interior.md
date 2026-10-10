# Papalote Museo del Niño Monterrey: the interior

The interior of the Papalote Museo del Niño Monterrey (key `papalote`), for the stage's inside view
(`http://localhost:3003/prototype/edificios?b=papalote&inside=1`). The exterior is
`papalote-anatomy.md`; the code is `src/pinata/prototype/edificios/papalote/interior/`.

## What the real museum is

- **A hands-on children's museum**, Papalote's second site (the Mexico City original opened in 1993). It opened on
  15 July 2018 in Parque Fundidora. Its motto is "Toca, juega y aprende" (touch, play and learn), and it calls itself
  the "Papalote Verde" because it's built around environmental education. [El Financiero; Milenio; tusbuenasnoticias]
- **Underground, under a green roof.** Visitors go down three levels through more than 2,500 m² of exhibition space
  (2,575 m² permanent). The site is 9,908 m², the building 8,886 m², the gardens 3,314 m². Two floors are joined by a
  ramp, and the auditorium is 16 m down. The two restored brick naves of the old foundry stand at ground level: the
  **Megapantalla IMAX** nave (north) and the **museum's logo nave** (south, the arched black door under the lime logo).
  [El Financiero; Milenio; tusbuenasnoticias; ArchDaily]
- **Its zones.** The museum has six salas: **Soy** (the body and the mind), **Comunico** (language, radio, TV, the
  press), **Pertenezco** (belonging, from family to the planet: ecosystems, water, recycling), **Comprendo** (science:
  physics, maths, chemistry, geology), **Expreso** (art and creativity) and **Pequeños** (the under-fives). The zone
  themes are Papalote's own, from the Mexico City museum, whose zones share these names. [Players of Life; Milenio;
  Wikipedia]
- **Its exhibits.** There are 74 interactive exhibits on environmental education: microscopes, aquariums, automated
  vehicles and science labs, a fossil collection and a temporary-exhibitions hall. There's also a Taller de Arte y
  Expresión (painting, modelling, drawing, collage). [El Financiero; Milenio; tusbuenasnoticias]
- **The dinosaurs.** The entrance's centrepiece is a replica of the **Monstruo de Aramberri**, an 18 m pliosaur found in
  Nuevo León. Beside it stand "Einstein", an apatosaurus skeleton, and 19 dinosaurs at scale and semi-scale, some
  animatronic, with marine reptiles of the Jurassic. The atrium is under the triangulated space-frame skylight, with
  three levels of white curving balconies and a wood-decked dinosaur court (the user's photos u15–u20; i01–i04).
  [Milenio; Fever]
- **The Megapantalla IMAX.** It was the first IMAX in Latin America with 3D laser projection, and it's listed as "IMAX
  with Laser". In 2026 it's the only screen in Mexico showing Nolan's *The Odyssey* at full 1.43 : 1. Its films have
  included "Maravillas del cuerpo humano" and "Ciudades del futuro". No source gives its seat count or its screen size.
  [Milenio; IMAX; Infobae; Players of Life]
- **The way in** is the logo nave's east gable: the round-arched black double door on the flagstone plaza (u06). One
  ticket covers the museum and the IMAX. [Milenio; tusbuenasnoticias]

## What we build, and why it differs

The stage's ground can't be cut (the exterior's "underground question", option A: the green roof is a 2 m plateau), so
the interior lives **in the two naves**, under their roofs. The green roof's exterior stays as it is. The museum's
underground floors are folded into the logo nave as a **ground floor with a mezzanine** (the real "two floors joined by
a ramp"). The IMAX nave holds the **Megapantalla** and its lobby. A paved walk on the east plaza joins their east doors.
The naves' ceilings are their own meshes (`ceiling`): hidden from above, a doll's house.

### The museum nave (34.5 × 13.6 m; inner faces a ±16.75, s ±6.25; ceiling 6.45 m)

The zones run from the east door westward. Each zone has its own rubber floor colour and a hanging sign.

| Zone | a (m) | Floor | What's in it |
|---|---|---|---|
| Vestíbulo | 12 … 16.75 | pale wood, a doormat | the **taquilla** (lime counter, glass screen, staff), a bench, the **guía**, "PAPALOTE MUSEO DEL NIÑO" over the door, a **mobile of kites** turning under the trusses |
| COMPRENDO (orange) | 5 … 12 | orange | the **giant gears** (three meshing gears on a plywood board, a crank on its plinth, turning), a science bench with microscopes, the **stair** up to the mezzanine |
| PERTENEZCO (green) | −2 … 5 | green | the **water table** (dams, a lock, paper boats, balls), the **wind turbine** (rotor turning, a pedal bike), **Mi Súper** under the mezzanine (shelves of goods, a gondola with fruit, the till, a mini cart) |
| The block tower | −1.1 … 0.1 | (eight coloured blocks) | eight blocks stepping 0.4 m up to the mezzanine, a rope net |
| EXPRESO (magenta) | −10 … −2 | magenta | the **giant-bubble tub** (a hoop on a pulley, a bubble rising round a kid, bubbles drifting round it), the art table and easels, kids' paintings on the wall, the **slide** down from the mezzanine, the **star piñata** |
| PEQUEÑOS (sky blue) | −16.75 … −10 | sky blue | the **carousel** (alebrije horses, a striped canopy, riders: turning), the ball pit, foam blocks |
| COMUNICO (purple), under the mezzanine | −16.75 … −2 | purple | the **TV studio** (green wall, "NOTICIAS PAPALOTE" desk, a camera, a monitor), the radio desk with its "AL AIRE" lamp, a tin-can telephone |
| The mezzanine (3.4 m) | −16.75 … 6, s −6.25 … −2 | SOY red, the lab yellow | **SOY**: the giant heart, a mirror, a height giraffe; the **Laboratorio**: a bench of flasks, a telescope, a globe; white railings, a lime fascia |

The ceiling is white with the monitor's skylight strip down its middle and white steel trusses every bay. Kites hang
on strings throughout. The brick inside shows the naves' restored walls, and the long walls carry the exterior's
window bays.

### The IMAX nave (52.9 × 13.5 m; inner faces a ±25.95, s ±6.2; ceiling 7.8 m)

- **The lobby** (a 9 … 26, pale wood) has the **dulcería** (a red counter, a popcorn machine, a back shelf of sweets,
  the menu board), the **Tienda Papalote** (shelves of plush toys, kites on the wall, a table of Lotería decks and
  books, the till) and benches. Chrome queue rails lead to the theatre's two doors. Over the lobby hangs the **Monstruo
  de Aramberri** (the pliosaur at about half scale) on cables, with a placard under it. The screen wall's lobby side is
  lime, with "MEGAPANTALLA IMAX" and film posters.
- **The screen wall** (a 9) has a door either side (1.3 × 2.6 m). The **screen** is 9 × 6.65 m (about 1.4 : 1, IMAX's
  1.43), on a black frame, with speakers either side. The picture is an underwater scene with a pliosaur.
- **The theatre** has 15 raked rows (1.25 m deep, each 0.3 m up), each with 17 blue seats between two side aisles
  (about 255 seats), an audience in most of them, step lights at the aisles and dark acoustic panels on the walls and
  ceiling. The top row runs back to the **projection booth**, whose beam reaches the screen.

### The plaza walk

Concrete squares (the exterior's paving) run from the museum's door east along the logo gable, then diagonally across
the plaza (east of the museum nave's corner, west of the round planter) to the IMAX's door.

## Sources

- El Financiero, "Abre Papalote Museo del Niño sus puertas en Monterrey":
  <https://www.elfinanciero.com.mx/monterrey/abre-papalote-museo-del-nino-sus-puertas-en-monterrey/>
- Milenio, "Alista Papalote Museo del Niño su apertura": <https://www.milenio.com/cultura/alista-papalote-museo-del-nino-su-apertura>
- Milenio, "Papalote Monterrey abrirá el 15 de julio": <https://www.milenio.com/cultura/papalote-monterrey-abrira-el-15-de-julio>
- Players of Life, "Papalote Museo del Niño reabre sus puertas en Monterrey": <https://playersoflife.com/monterrey/papalote-museo-reabre-sus-puertas/>
- Tus Buenas Noticias, "Papalote Museo del Niño en Monterrey; cuánto cuesta visitarlo y dónde se ubica" (2024):
  <https://www.tusbuenasnoticias.com/noticias/arte-y-cultura/2024/11/08/38703-papalote-museo-del-nino-en-monterrey-donde-se-ubica-y-cuanto-cobran>
- Wikipedia, "Papalote Museo del Niño" (the zones' themes): <https://en.wikipedia.org/wiki/Papalote_Museo_del_Ni%C3%B1o>
- Fever, the dinosaurs exhibition: <https://feverup.com/m/341894>
- Monterrey Secreto, "Dinosaurios entre nosotros": <https://monterreysecreto.com/dinosaurios-entre-nosotros-papalote-museo-del-nino-monterrey/>
- IMAX, "Mega Pantalla IMAX Papalote Monterrey": <https://www.imax.com/md/theatre/mega-pantalla-imax-papalote-monterrey>
- Infobae (2026), the 1.43 : 1 screen: <https://www.infobae.com/mexico/2026/07/23/esta-es-la-unica-pantalla-imax-en-mexico-que-proyecta-la-odisea-de-nolan-al-100/>
- The museum: <https://www.papalotemty.org.mx/>
- The building: `papalote-anatomy.md` (ArchDaily, Vitro, Transsolar), and the user's interior photos u15–u20 and i01–i04
  in `images/papalote/`.

## Not known, so guessed

- The real zones' floor plan and levels underground; their exhibits beyond the ones the press names. The water table,
  the giant gears, the bubble, Mi Súper, the slide, the block tower and the carousel are the brief's hands-on staples
  (and Papalote's own in Mexico City, the bubble most famously), placed in the zones they belong to.
- The IMAX's seat count, rake and screen size.
