# Nave Lewis inside: the Centro de Exposiciones

The interior of **Nave Lewis** (key `naveLewis`), for the piñata game's interiors
(`src/pinata/prototype/edificios/naveLewis/interior/`). The exterior's part list is `nave-lewis-anatomy.md`.

## What it is today

- **The building.** It was the **Molino de Combinación Lewis**, a combination rolling mill built in 1956 by Lewis Foundry &
  Machinery (designed by Robert R. Wible). It rolled billets into bar, wire rod and sections until 1981, when its
  machinery went to AHMSA. (The brief called it a "1900s workshop"; the sources say a 1956 mill, so the interior follows
  them.) It was remodelled for the 2007 Fórum Universal de las Culturas into the **Centro de Exposiciones Fundidora**.
  The remodel added the glass entrance boxes under mesh crowns, the curtain glass and the Domo.
- **Size and use.** It has 10,000 m² in "dos grandes salas" (official park map). It's rented by Cintermex for events of
  more than 2,000 guests: weddings, graduations, corporate events. It also hosts trade fairs (ExpoPlast México, 4–6 Aug
  2026, "exhibir maquinaria") and the park's temporary exhibitions:
  - Isis y la Serpiente Emplumada (2007): 350 pieces in 21 themed rooms over 3,300 m²
  - Teotihuacan
  - Einstein (2009)
- **Its three rentable parts** (El Norte, "Da giro Nave Lewis"):
  - **Lobby**, about 1,835 m², behind the main south doors
  - **Ala Acero**, 2,800 m², the west wing toward Blvd. Acero
  - **Ala Maestranza**, the east wing toward Calle Maestranza

I found no published floor plan, seating chart or interior photo with a description. So the hall's inside (where the
partitions stand, what's in each wing) is the game's furnishing of those three parts, in the hall's real shell.

## The shell (from the exterior's blueprint, `naveLewis/blueprint.ts`)

| | Exterior | Interior (inset ≥ 0.3 m) |
|---|---|---|
| Length (u) | −124.7 … 119.2 (244 m) | −124.1 … 118.6 (inner faces) |
| Width (v) | −17.6 (south wall) … 17.5 (north glass wall under the porch) | −17.0 … 16.9 |
| High shed | v −17.6 … 6, gable eaves 11 m, ridge 17.2 m at v −5.8 | ceiling 0.45 m under the roof line: 10.56 m at the walls, 16.75 m at the ridge |
| North aisle | lean-to, 9.2 m at v 6 down to 6.4 m at the glass | ceiling 8.6 m at the column line, 5.8 m at the north wall |
| Column line | the clerestory's face at v 6 | 31 steel columns at v 5.7, one under each truss (every 7.6 m, half a roof segment); clerestory glass over the aisle's ceiling |
| Glass bands | 7 m on the south wall and the gables, 6.2 m on the north wall | the walls' lower 7 m (south, gables) and 5 m (north) are see-through glass; pale panels above |
| Floor | — | polished concrete slabs, 0.1 m |

**The ways in**, at the exterior's real entrances:
- **Acceso principal:** the main south doors, u −20 … −10, inside the main entrance box (u −26 … −4). This is the spawn.
- **Acceso Maestranza:** the east doors, u 101 … 113, inside the SE box.
- **Acceso Blvd. Acero:** the west doors, v −9 … 3, in the west bump.
- **The Domo's tunnel:** u −10.5 … −6.5, 3.4 m tall, in the north wall. It opens into the landing block, on the axis of the
  lower silver tube (u −8.5).

## The rooms

- **Lobby** (u −44.9 … 8.3, ~2,000 m²; movable partitions 5 m tall at each end, with 9 m openings and the aisle open):
  - the red-brown entrance paving (the exterior's pavers carried in)
  - topiary balls in white pots by the doors, as outside
  - the information desk
  - a big hanging sign (NAVE LEWIS · Centro de Exposiciones) and a turning four-sided sign drum
  - the taquilla and the park shop against the south glass
  - a rolled-steel coil on a cradle
  - granite benches
  - a café in the north aisle
  - the Domo's tunnel mouth in a bronze frame
- **Ala Acero** (u −124.1 … −44.9): the mill's heritage show, along the high shed's middle (v −2), as the mill line ran.
  The drive is a green motor, the **flywheel** (4.8 m, it turns) on two bearing pedestals and the axle, and the pinion
  stand. Then come **three roll stands** (two housings, two rolls, a crosshead each) on a 25 m **roller table** with a
  **hot bar**. A yellow **overhead crane** runs on runways along the south wall and the columns. The rest of the wing:
  - stanchions and a red rope round the mill line, and a plaque
  - four freestanding **history panels** (1900, 1903, 1956, 1968, 1981, 1986, 1988, 2007)
  - a **hand-cranked mill** for visitors
  - in the aisle: a **casting ladle** on its cradle, an **ore cart** on a short track, stacked **I-beams**, and the
    **park's maqueta**
  - banners from the trusses (ACERO, LEWIS, 1956, MOLINO)
- **Ala Maestranza** (u 8.3 … 118.6): a fair, as the trade fairs and the park's events fill it.
  - **Stands:** 14 against the south glass and 22 on a back-to-back island, each with a back panel, a side panel, a
    counter in its colour, a printed fascia and goods. Red and blue carpets run down the aisles.
  - **In the aisle:** a food court (6 food stands, 10 tables with stools), two **card-trading tables**, a **Lotería
    table** with its gritón, and the **kids' corner** (a checkered mat, a star **piñata** that turns).
  - **On the east gable:** the **stage** (1 m, two flights), its backdrop, speakers, a lighting truss on two towers and a
    band. In front of it: 8 rows of red folding chairs in two blocks and the sound desk.
  - Papel picado strung from truss to truss.
- **The roof:** steel trusses (a tie, two rafters, posts and diagonals) on every column, a head beam along the column line,
  and a high-bay lamp under each truss.

Colours: Nave Lewis A's palette for the shell (the pale grey wall panels, the bronze of 2007, the red-brown pavers), a pale
ceiling, steel-blue trusses, the mill's machinery in an old machine green, iron, corten and rust, and bright fair colours.

## Sources

- Official park map, hotspot #1 "Centro de Exposiciones Nave Lewis" ("más de 10,000 m² distribuidos en dos grandes
  salas") and #47, the Domo: <https://www.parquefundidora.org/mapa/>
- Cintermex, Nave Lewis (10,000 m², more than 2,000 guests, the former Lewis combination mill):
  <https://cintermex.com/social/salones-y-jardines/nave-lewis>
- El Norte via vLex, "Da giro Nave Lewis: de expos a bodas" (Lobby 1,835 m², Ala Acero 2,800 m², Ala Maestranza):
  <https://vlex.com.mx/vid/da-giro-nave-lewis-expos-bodas-401055226>
- El Siglo de Torreón, "Apuestan por el arte en el Fórum" (2007; Isis y la Serpiente Emplumada in the renovated Nave
  Lewis, 21 rooms over 3,300 m²): <https://www.elsiglodetorreon.com.mx/noticia/2007/apuestan-por-el-arte-en-el-forum.html>
- ExpoPlast México 2026 at the Centro de Exposiciones Fundidora (Nave Lewis): <https://www.ntradeshows.com/expoplast-mexico/>
  and <https://www.neventum.com/tradeshows/expoplast-mexico>
- El Financiero, "Cintermex gana concesión de Parque Fundidora" (the Lewis, Mitsubishi and Sopladores naves for events):
  <https://www.elfinanciero.com.mx/monterrey/cintermex-gana-concesion-de-parque-fundidora/>
- The mill's history (Lewis Foundry & Machinery, 1956–1981, to AHMSA) and the exhibitions (Teotihuacan, Einstein): see
  `nave-lewis-anatomy.md`'s sources.
