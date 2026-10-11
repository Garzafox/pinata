# Centro de las Artes: the interiors (key `artes`)

What is inside the two naves of the Centro de las Artes (CONARTE, Parque Fundidora), and how the game's interior
(`src/pinata/prototype/edificios/artes/interior/`) lays it out. The shells, their frame and their entrances are in
[artes-anatomy.md](artes-anatomy.md). Stage: `http://localhost:3003/prototype/edificios?b=artes&inside=1` (X or
`&shell=1` ghosts the exterior round it).

Confidence tags as in the anatomy: **[SRC]** stated by a cited source; **[PHOTO]** read off a photo; **[?]** a guess,
made to fit the shell and the game.

## 1. What the sources say

| Fact | Source |
|---|---|
| Nave I (the Nave Taller de Máquinas) holds the salas of the **Cineteca Nuevo León "Alejandra Rangel Hinojosa"**; tickets are bought **at the taquilla** | CONARTE bulletin, 16 Dec 2025 (nl.gob.mx, `20251216_03_espacios_vacaciones_decembrinas.docx`) [SRC] |
| The Cineteca has **Sala 1, Sala 2 and Sala 3**; Sala 2 has a **35 mm projector**; Sala 2 also hosts talks | CONARTE bulletins of 2025–26 (nl.gob.mx: `20260604_03_llegan_titulos_esperados`, `20250922_02_presentaconarte_veintiuno_encuentrodefotogrsfia`); telediario.mx (Ariel films in Sala 3) [SRC] |
| The **Fototeca Nuevo León** is in the same nave: a show on the **planta baja**, another on the **planta superior**; an exhibition opened "en el **lobby de la planta alta** de la Cineteca-Fototeca"; a **Sala de Proyectos** opened in 2025 | CONARTE bulletins, Dec 2025 and Sep 2025 [SRC] |
| The Cineteca keeps a **bookshop** (art, film and culture titles) | tusbuenasnoticias.com, 8 Nov 2024 [SRC] |
| Nave II (the Nave de Vaciados) holds **the galleries** ("las galerías del Centro de las Artes, en su Nave II": a painter's landscapes of Nuevo León in 2026; a 15-year textile-sculpture show in 2025, "más de 100 obras… esculturas, instalaciones, ensamblajes textiles") | CONARTE bulletins, 1 Jul 2026 and 16 Dec 2025 [SRC] |
| The Centro: "2 antiguas naves industriales": a **teatro**, the Fototeca, the Cineteca and **2 galleries**; Nave Dos "is home to a stage"; the Teatro and the exhibition hall are in the Nave de Vaciados | CONARTE (anatomy §1), Lonely Planet, Travesías [SRC] |
| CONARTE runs **workshops** (talleres) with the Centro de las Artes (summer courses) | CONARTE downloads [SRC]; their room is not described [?] |
| Open Tue–Sun 10:00–18:00/20:00, free; film tickets 40–70 pesos | CONARTE bulletins, telediario.mx [SRC] |
| The way in: CdA I's glass doors under a dark canopy in the **west gable** (u04, u12); CdA II's glass doors on its **south side** under "CENTRO DE LAS ARTES" (w04) | the anatomy's photos [PHOTO] |

No floor plan, seating chart or interior photos were found on the web: the rooms' sizes and places below are fitted to
the shell and the sources' room list [?]. Exhibition titles and artists are not used; the prints are the game's own.

Sources:
- <https://www.nl.gob.mx/sites/default/files/2025-12/20251216_03_espacios_vacaciones_decembrinas.docx>
- <https://www.nl.gob.mx/sites/default/files/repositorio/Dependencias/Consejo%20para%20la%20Cultura%20y%20las%20Artes%20de%20Nuevo%20Le%C3%B3n%20%28CONARTE%29/Noticias/20260701_03_centro_artes_exposiciones.docx>
- <https://www.nl.gob.mx/sites/default/files/repositorio/Dependencias/Consejo%20para%20la%20Cultura%20y%20las%20Artes%20de%20Nuevo%20Le%C3%B3n%20%28CONARTE%29/Noticias/20260604_03_llegan_titulos_esperados.docx>
- <https://www.nl.gob.mx/sites/default/files/repositorio/Dependencias/Consejo%20para%20la%20Cultura%20y%20las%20Artes%20de%20Nuevo%20Le%C3%B3n%20%28CONARTE%29/Noticias/20250922_02_presentaconarte_veintiuno_encuentrodefotogrsfia.docx>
- <https://www.telediario.mx/comunidad/cineteca-nuevo-leon-proyectaran-peliculas-nominadas-ariel-2025>
- <https://www.tusbuenasnoticias.com/noticias/arte-y-cultura/2024/11/08/38698-que-hacer-y-que-ver-en-la-cineteca-y-fototeca-en-monterrey>
- <https://www.lonelyplanet.com/points-of-interest/centro-de-las-artes/465324>
- <https://conarte.org.mx/centro-de-las-artes/>, <https://es.wikipedia.org/wiki/Cineteca_Nuevo_Le%C3%B3n> (the anatomy's)

## 2. The layout (frame of `artes/info.ts`: u along the naves toward the east gables, v across toward the north; m)

Both naves' inner skins are brick walls 0.3 thick whose outer faces stand **0.3 m inside** the exterior's walls, cut at
the south aisle's eave less the roof (**9.6 m**, the gables 9.5): the roof over that (the gables' tops, the clerestory
bands at 12.9–15.5 m and 13.7–15.5 m, the trusses at the arcades' columns every 7 m, the undersides) is a ceiling the
stage hides from above. The arcades' columns stand on the nave's two lines (v −10.2 and 11.4 in CdA I; −6.2 and 15.4
in CdA II). The floors are 10 cm over the ground.

### CdA I: Cineteca y Fototeca Nuevo León (inner u −84.15…−14.1, v −20.1…17.3)

| Room | Where | What's in it |
|---|---|---|
| **Lobby** | u −84…−62, the full width; in by the west gable's doors (v −1.8…3.0, lintel at 3.7 m) | pale concrete squares in terracotta bands; the **taquilla** (a teal booth on the south side, its counter facing north, glass over it, a queue); the **dulcería** (pink and orange counter facing south, a candy case, the popcorn machine, shelves of jars, the menu board); the **librería** shelves and a table of books by the doors; benches; four planters; lightbox posters; papel picado across three bays, column to column, and a seven-point **star piñata** hanging on the middle cable over the benches; globe lamps on the columns |
| **Fototeca, planta baja** | u −62…−40, oak floor | four white partitions with framed sepia and black-and-white Fundidora photographs both sides; prints on the south wall; the **Sala de Proyectos** under the planta alta along the north wall (colour prints); the **fotomatón** (photo booth) by the south wall; a bench (the lost Lotería card on it) |
| **Fototeca, planta alta** | a deck at 4.5 m over u −62…−40, v 3…17.3, on three columns and the north wall, railed where open; a steel stair (2 m wide) rising north from v −4.6 to its south edge | the photo contest's colour prints on a partition and the north wall; a bench; the **projection booth** in its south-east corner against Sala 1's west wall, its door on the west, the 35 mm projector (two turning reels) firing through a glazed port (v 5.0–6.2, 5.6–6.4 m up) |
| **Sala 1** | u −40…−14.1, v −8.0…11.4 (walls 9 m, a black lid), door in its north wall near the screen (u −21.6…−19.6) | a stage (0.5 m) and a 15.4 × 6.45 m screen on the east gable showing a still (the burro piñata before Horno 3 and the Cerro de la Silla at sunset, subtitled); 12 tiers 0.3 m high and 1.15 m deep rising west, 12 rows of 25 red seats, aisles both sides (1.85 m) with step lights, a back cross-aisle at 3.7 m; the projector's beam; house lights; an audience about half full |
| **Sala 2, Sala 3** | the south aisle: u −40…−27.2 and −27.2…−14.1, v −20.1…−10.2 (walls 6.2 m, lids), doors off the south corridor | six rows of twelve seats each (teal, mustard), a screen each (a fox piñata under the moon over the chimneys; a colibrí in the garden) |
| **Corridors** | south: v −10.0…−8.2 between Sala 1 and Salas 2–3; north: the north aisle, v 11.6…17.3 | carpet; lightbox posters along the north wall; the usher at Sala 1's door |

### CdA II: galleries, Teatro and Taller (inner u 14.55…83.7, v −16.3…19.05)

| Room | Where | What's in it |
|---|---|---|
| **Foyer and Informes** | in by the south doors (u 58.8…63.2, lintel at 3.6 m); the desk at v −10.6, a panel behind it | "CENTRO DE LAS ARTES · NAVE II" on the panel |
| **Galería 1** | u 14.55…37, the full width | five white partitions and the west gable hung with landscape paintings (the Sierra Madre and the Cerro de la Silla, bright layered mountains); three benches |
| **Galería 2** | u 37…57, the south half | four plinths of soft stacked textile sculptures; the **kinetic sculpture** (a mobile of three arms of bright shapes on a mast, turning) |
| **Teatro de las Artes** | u 40…67.6, v 2.8…19.05 (walls 7.5 m, indigo outside, black inside, a lid), two doors from the foyer | a stage (0.8 m, steps up at its corners) with a painted backdrop (the Cerro at dusk under papel picado), red curtains on a proscenium header, a lighting bar; 15 rows of 21 red seats facing west; a rehearsal (dancers on the stage, a few in the seats) [SRC: the theatre and its stage; 348 seats per CONARTE, modelled 315] |
| **Taller** | u 67.6…83.7, behind a 3.4 m partition (its doorway at v 0…2.65); the SE annex's white chimney rises through its corner | splashed concrete floor; seven easels in a ring round a **turning model stand** with a burro piñata, a canvas on each half painted; the paint table (pots, jars of brushes), the children's table with drawing paper, shelves of paint along the east gable; children's drawings pinned on the Teatro's wall |

## 3. The game's spots

| Spot | Kind | Where | Does |
|---|---|---|---|
| Entrada · Cineteca y Fototeca | door | the west doors | step out to the west plaza |
| Taquilla | vendor | before its counter | buy a ticket for Sala 1 (stubs trade for Lotería cards) |
| Dulcería | vendor | before its counter | palomitas, cajeta, piñata candy |
| Librería de la Cineteca | npc | by the shelves | the bookseller knows where today's wild piñata was seen |
| Piñata de siete picos | pinata | under the star | swing at it, catch the candy |
| Guía de la Fototeca | npc | between the partitions | the photographs' stories, a piñata hidden in one |
| Fotomatón | game | before the booth | four frames with your piñatas |
| Carta de Lotería: La Piñata | pickup | the gallery bench | a lost card for your deck |
| Escalera a la planta alta | door | the stair's foot | up to the gallery and the booth |
| Concurso de Fotografía | npc | the planta alta | vote for a print |
| Cabina de proyección | activity | in the booth | thread the reel, start the film |
| Acomodador | npc | Sala 1's door | the usher shows you in |
| Butaca, Sala 1 | seat | the north aisle, row 6 | watch the film |
| Sala 2 · ciclo de cortos | seat | Sala 2's aisle | the short films |
| Entrada · Centro de las Artes II | door | the south doors | out to the court between the naves |
| Informes | npc | the desk | the shows, the classes, the Teatro |
| Banca de la Galería 1 | seat | before the paintings | sit and look |
| Escultura cinética | activity | before the mobile | push it round |
| Taller de dibujo | game | at the easels | draw the turning burro |
| Escenario del Teatro | activity | on the stage | dance at the rehearsal |

## 4. Not modelled, and guesses

- The real rooms' sizes, the salas' seat counts and the booth's place (behind Sala 1 here; the 35 mm projector is in
  Sala 2 per CONARTE) are fitted guesses [?].
- The Fonoteca and the CONARTE offices; the east gable's glass porch (w01) is outside the cinemas' wall (Sala 1's screen
  stands on that gable).
- The NW and SE annexes' own rooms (only the chimney, which rises inside the nave, is in).

## 5. In the park

`interior/index.ts` gives the park two **rooms**, one per nave: each nave's exterior rectangle less 0.3 m all round, from
the ground (the interiors have no basement) to 31.8 m (12 m over the 19.8 m ridge). Its two **doors** are the real ways
in: the Cineteca's glass doors in CdA I's west gable (4.8 × 3.7 m), and CdA II's under "CENTRO DE LAS ARTES" on its south
side (4.4 × 3.6 m). Each door box runs from 0.45 m outside the exterior's wall, through its glass, to inside the inner
skin, and stands 10.5 cm up, so the plazas' 10 cm slabs outside it stay whole. The floors inside are at the plazas'
height (0.1 m), so the threshold is flush. Not doors: the east gable's glass porch (w01), which stands behind Sala 1's
screen here, and the aisles' arched timber doors, which are shut.
