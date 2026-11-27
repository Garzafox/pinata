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

## The three parts (revised after the user's review, 2026-10-10)

The user knows the building: "Nave Lewis is one big building but in reality it has 2 large left and right wings and a
small center section. There have been exhibitions like Egypt and Mesoamerican, but also weddings." So the hall is three
rooms, each shut off from the next by a real wall up to the roof:

- **How the exterior shows them.** The roof's 16 alternating segments run unbroken from gable to gable, so the outside
  doesn't mark the split. The centre is where the 2007 additions meet the hall:
  - the main entrance box on the south side (u −26 … −4)
  - the Domo's link and tubes on the north side (u −18.4 … −0.6)

  The centre spans both, u −37.3 … 0.7 (38 m, about 1,300 m² inside). That's small next to the wings, as El Norte's
  1,835 m² Lobby is next to the 2,800 m² Ala Acero. Its two walls stand between trusses, a column bay either side of the
  entrance box. I found no published plan to measure them against.
- **The walls between them.** They are 0.3 m thick and reach the roof:
  - **High shed:** wall to the eaves' line (10.6 m), closed above it to the ceiling. A doorway 6 m wide and 4.6 m tall.
  - **North aisle:** wall to its ceiling (5.8 m). A doorway 3 m wide and 3.2 m tall.

  Each exhibition dresses its doorway on the centre's side: a temple pylon for Egypt, and pillars under a stepped-fret
  frieze for Mesoamerica.
- **The centre (the Lobby):**
  - the main doors from the south entrance box, with the red-brown entrance pavers and topiary pots carried in
  - the information desk
  - the taquilla, and a museum shop selling replicas
  - the hanging NAVE LEWIS sign and a turning sign drum pointing to the two wings
  - the tunnel north to the Domo
  - a bronze plaque on a lectern to the Molino de Combinación Lewis (1956–1981), the one trace of the mill kept inside.
    The earlier flywheel and roll stands were invented, so they're gone.
- **The west wing (Ala Acero), Egypt.** This is the Egyptian half of **"Isis y la Serpiente Emplumada"** (Fórum
  Universal de las Culturas, 2007): Egypt and pre-Hispanic Mexico side by side in the renovated Nave Lewis, 350 pieces
  over 3,300 m². Zahi Hawass prepared the Egyptian half. As a darkened exhibition hall:
  - windows blacked out, dark floor and walls, a night-blue ceiling with gold stars, spotlights with visible beams
  - the pylon and two red-granite obelisks at the way in
  - two seated colossi with striped headcloths and the double crown
  - a gold funerary mask turning in its case
  - three gold anthropoid coffins in vitrines
  - a model of the Giza plateau (the three pyramids, the sphinx, the Nile)
  - a **walk-through tomb**: a façade with glyph columns, an antechamber with a gilded shrine, canopic jars and two black
    and gold ka guardians, and a burial chamber with a red-granite sarcophagus. Its walls are painted and its ceiling
    starred, as in the Valley of the Kings.
  - Anubis at the tomb's door, a sphinx, three hieroglyph walls, ten vitrines (canopic jars, scarabs, ushabtis,
    jewellery), and friezes along the walls
- **The east wing (Ala Maestranza), Mesoamerica.** The exhibition's other half, in daylight:
  - two Olmec colossal heads (La Venta, San Lorenzo)
  - a Maya stela (Copán) with its altar
  - a model of a stepped temple (Kukulcán) with its stair and shrine
  - the Aztec Sun Stone, standing
  - a Chac Mool
  - ten codex screens zig-zagging down the aisle
  - nine vitrines of jade, clay and figurines
- **A wedding at the east wing's end.** Cintermex rents the Nave for weddings, and the user has seen them. It sits behind
  white pipe-and-drape (u 84 … 118.6), by the wing's own east doors (Acceso Maestranza), with an arch of flowers at the
  drapes' opening. It has 13 round tables in white with gold chairs, a dance floor, the couple's table before a flowered
  backdrop, a three-tier cake, papel picado from the trusses and a star piñata over the dance floor. An event that size
  would take a whole wing, so this is a game's compression. It's kept small, as asked.

Colours:
- **The shell:** Nave Lewis A's palette (the pale grey wall panels, the bronze of 2007, the red-brown pavers), with a pale
  ceiling and steel-blue trusses.
- **Egypt:** deep indigo and dark brown, sandstone, red granite, gold and lapis.
- **Mesoamerica:** warm cream walls, grey stone and basalt, temple red, jade.

## In the park

The interior's `rooms` and `doors` are in `interior/index.ts`.

- **Rooms (5).** Each box keeps 0.3 m inside the exterior's walls. The exterior's solids inside them are walked as the
  interior's instead.
  - **The hall:** u −124.4 to 118.9, v −17.3 to 17.2, from −0.5 m up to 30.5 m (12 m over the 18.4 m ridge).
  - **The three vestibules** in the 2007 entrance boxes, up to 25 m. The exterior's boxes are solid glass, so the
    interior brings their insides as rooms: glass walls on bronze mullions and a doorway in each front.
    - **Main (south) box:** its doorway is at u −13 to −9, east of the globe's pool, opening onto the red paving. It
      lines up with the hall's own door, now at u −16 to −6 with its doorway at u −13 to −9.
    - **West bump:** doorway at v −5 to −1, onto the red paving.
    - **SE box:** doorway at u 105 to 109, onto the lawn.
  - **The Domo's landing block,** up to 21 m. A room behind the north wall's door, with the lower tube's mouth in its
    north wall.
- **Doors (7).**
  - The three vestibule doorways, 4 m wide and 3.2 m tall, each through its glass and the box's.
  - The three hall doors behind them, so you see on into the hall from the plaza.
  - The north wall's door into the landing block.

  All the door boxes start 12 cm up, so the plazas (10 cm) and the red paving (16 cm) stay walkable under them.
- **Thresholds.** The vestibule floors stand 6 cm over whatever lies under them, and extend out under each doorway as an
  apron:
  - main and west vestibules at 0.22 m, over the plaza (0.10) and the red paving (0.16)
  - SE vestibule at 0.10 m, over the lawn
  - the hall at 0.10 m, and the landing block's room at 0.16 m

## Sources

- Official park map, hotspot #1 "Centro de Exposiciones Nave Lewis" ("más de 10,000 m² distribuidos en dos grandes
  salas") and #47, the Domo: <https://www.parquefundidora.org/mapa/>
- Cintermex, Nave Lewis (10,000 m², more than 2,000 guests, the former Lewis combination mill):
  <https://cintermex.com/social/salones-y-jardines/nave-lewis>
- El Norte via vLex, "Da giro Nave Lewis: de expos a bodas" (Lobby 1,835 m², Ala Acero 2,800 m², Ala Maestranza):
  <https://vlex.com.mx/vid/da-giro-nave-lewis-expos-bodas-401055226>
- El Siglo de Torreón, "Apuestan por el arte en el Fórum" (2007; Isis y la Serpiente Emplumada in the renovated Nave
  Lewis, Pharaonic Egypt and pre-Hispanic Mexico, 350 pieces over 3,300 m²):
  <https://www.elsiglodetorreon.com.mx/noticia/2007/apuestan-por-el-arte-en-el-forum.html>
- Herder (an account by the Mesoamerican half's curator, via a search snippet; the page now returns 404): the exhibition
  was opened by the President in 2007, and its Egyptian half was prepared by Zahi Hawass: <https://herder.com.mx/en/node/51757>
- Nave Lewis as a venue for concerts, conventions and weddings: <https://airial.travel/attractions/mexico/monterrey/nave-lewis-O9-45Nua>
- ExpoPlast México 2026 at the Centro de Exposiciones Fundidora (Nave Lewis): <https://www.ntradeshows.com/expoplast-mexico/>
  and <https://www.neventum.com/tradeshows/expoplast-mexico>
- El Financiero, "Cintermex gana concesión de Parque Fundidora" (the Lewis, Mitsubishi and Sopladores naves for events):
  <https://www.elfinanciero.com.mx/monterrey/cintermex-gana-concesion-de-parque-fundidora/>
- The mill's history (Lewis Foundry & Machinery, 1956–1981, to AHMSA) and the exhibitions (Teotihuacan, Einstein): see
  `nave-lewis-anatomy.md`'s sources.
