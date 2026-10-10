# Pista de Hielo Fundidora: anatomy

The park's ice rink, open all year, inside the old **Edificio Motores**. This was the motor hall of the Molino 46",
whose steel stack stands on the green 71 m east of it. This doc is the part list behind
`src/pinata/prototype/edificios/pista/blueprint.ts`. Researched 2026-10-10.

**Confidence tags:**
- **[OSM]** measured from OpenStreetMap.
- **[SAT]** read off the Esri satellite.
- **[PHOTO]** estimated from a photo.
- **[SRC]** stated by a source.
- **[?]** a guess.

## What it is

- **A closed hall, not an open-sided canopy.**
  - Its walls are cream concrete-block panels in a rust-red steel frame.
  - A red frieze of V-bracing runs round the top, under a flat roof with a parapet.
  - Two cream penthouses stand on the roof.
  - There's no ice to be seen from outside. [PHOTO w01, w03, w04]
- **Not seasonal.** OSM's `leisure=ice_rink` node 3786619606 ("Pista de Hielo Fundidora") is tagged `seasonal=no` [OSM]. Posta and Telediario describe sessions all year in the "Edificio Motores (46)" [SRC]. Sources: [Posta](https://www.posta.com.mx/nuevo-leon/buscas-un-plan-diferente-asi-se-disfruta-el-hielo-en-parque-fundidora-/vl2044337), [Telediario](https://www.telediario.mx/comunidad/pista-hielo-parque-fundidora-cuanto-cuesta-entrada).
- **Inside** (w02): the rink with its white boards, under a steel-truss ceiling with hanging lamps. A red-railed mezzanine runs round at least two sides, on red columns.
- **What the player does there: walk round only.**
  - The hall is closed, so its inside isn't modelled.
  - The paving round it is walkable: the north forecourt, the east apron and a 1.5 m walk along the south and west faces.
  - **Could the rink be walkable?** Not from outside: no side is open, so the ice can't be seen or reached through the walls. Going onto the ice would mean an interior: a door at the glass entrance into the hall, the rink (about 45 × 22 m [?]), its boards and the mezzanine round it. Skating physics (low friction on the ice) would be new to the walker. Leave it for the user to ask for.

## Sources

| File (`images/pista/`) | Source | Looks | Shows |
|---|---|---|---|
| `w01-entrance-ne-corner-north-face-posta.png` (750 × 754) | [Posta, 2025-05-28](https://blob.posta.com.mx/images/2025/05/28/screenshot-2025-05-27-at-60136pm-8ae8410f.png), the rink's own promo frame | **south-west at the north-east corner**: the east face on the left with its board, the north face on the right | The frame and panels up close, and the one-storey cream entrance range with red trim at the north face's east end. The range has the glass doors under a "Pista de Hielo Fundidora" board in a taller block by the corner, a TAQUILLA window under a blue-and-white striped awning, and a second awning. An old rust motor (a compressor) stands on the verge in front |
| `w02-interior-rink-mezzanine-telediario.jpg` (1200 × 747) | [Telediario, 2023-09-03](https://cdn2.telediario.mx/uploads/media/2023/09/03/cuesta-entrada-pista-hielo-parque.jpg) | inside, from the mezzanine | The rink, its boards, the red-railed mezzanine and the cream walls inside (interior only, not modelled) |
| `w03-south-face-from-horno3-crop-commons.jpg` (1400 × 800, a 2× crop) | [Commons "Paquefundidoramty"](https://commons.wikimedia.org/wiki/File:Paquefundidoramty.JPG) (CC BY-SA 3.0), the same photo as `images/chimeneas/aerial-north-from-horno3-…` | **north-north-east from Horno 3**, ~24 m up | The whole south face. It has 14 bays and the red frieze. There's a board near the west end, two small sheds at its foot (by the middle and by the east end) and no range along it. The flat roof and parapet, the two penthouses (the west one inset ~6 m, the east one ~4 m), and a grey duct on the roof. The Molino 40" brick chimney stands in front |
| `w04-east-face-from-auditorio-crop-commons.jpg` (1500 × 900, a 2.5× crop) | [Commons "Parque Fundidora - panoramio (1)"](https://commons.wikimedia.org/wiki/File:Parque_Fundidora_-_panoramio_(1).jpg) (CC BY-SA 3.0), the same photo as `images/chimeneas/molino46-…` | **west-north-west from the Auditorio Banamex** | The east face behind the 46" stack. It has a blue board at mid-height and a red built-up corner column, with the east penthouse over it (an opening, antennas). The entrance range runs along the north face's foot from the north-east corner. The Lewis stack (black) is far behind |
| `satellite-esri-z19-north-up.png` (1280 × 800) | Esri World Imagery z19 tiles, stitched and resampled to 8.54 px/m, north up, centred on the origin; the red outline is OSM's way | down | The roof, the penthouses and their shadows (to the north-west), and the grounds |
| `massing-drone.png`, `massing-drone-vs-satellite.png`, `massing-drone-over-satellite.png` | the stage, variant I, a camera 280 m up with an FOV of 19°, at the same scale and centre as the satellite crop | down | The massing next to the satellite, and laid over it |

**Photos still wanted.** The user can paste their own:
- the whole north face (how far west the entrance range runs);
- the west end;
- the roof's penthouses up close.

Wikimedia Commons had no photo of the hall itself when I searched; its API was also rate-limiting.

## OSM

- **The hall:** way 375275387 (`building=yes`, no name or height). It has 5 nodes, 4 of them corners. In park metres it runs from (168.8, 294.2) to (158.8, 321.8), (211.4, 340.9) and (222.1, 314.0). Its area is **1,644 m²**. Its **area centroid is (190.23, 317.67)**, the landmark's `ORIGIN` [OSM].
- **The frame:**
  - The long sides run at bearing 110.4° (north) and 110.0° (south), so the blueprint uses 110.2° (`info.ts` `U`). `V` (bearing 200.2°) points to the south face.
  - The footprint is a 56.4 × 29.2 m rectangle, u ±28.2, v ±14.6 [OSM].
- **The rink node:** `leisure=ice_rink` node 3786619606 is at (190.8, 316.1), 1.6 m from the centroid. So this hall is the rink.
- **README:** "Pista de Hielo (roofed ice rink) at +40, +229 E/N of Horno 3", that is park (196, 315). That fits.
- **The satellite against OSM:** the satellite's roof sits ~6 m east and ~4 m south of OSM's outline. That's the imagery's misregistration plus the roof's parallax: the south wall shows as a ~5 m band, so the photo was taken from the south. The relative positions (penthouses, sizes) agree. The blueprint keeps OSM's place, since the park's paths are OSM's too.
- **Paths near it (park.json):**
  - A 3 m footway runs along the north face, 2.8–4.2 m off it, from the east path (234.2, 313.8) to (198, 302), where it turns north.
  - A footway loops round the west and south 6–12 m off.
  - A N–S footway runs 17 m east.
  - There's the 7 m service road and lot E6's carports to the south-east.
- **Neighbours, none of them inside the footprint or the paving** (checked against every landmark blueprint's part bounds):
  - the Molino 40" brick chimney at (172.7, 361.6), 32 m off the south face;
  - the Molino 46" steel stack at (260.6, 331.5), 42 m off the east end.

  Both are `edificios/chimeneas`. The round plaza with its pergolas to the north-west and the shade sails to the east aren't any landmark's.

## Parts

All in metres, in the hall's frame (u along, v across, +v south) from the centroid.

### H1 · the hall
- **Walls:** u ±28.2 × v ±14.6, **13.5 m** to the roof. They're cream concrete-block panels.
  - The height comes from w04, scaled by the 46" stack's gallery at 21 m, and from w03, against the 40" chimney. The penthouses' shadows on the satellite, about half the hall's, agree. [PHOTO, SAT]
  - OSM and `heights.ts` had guessed 8 m.
- **The frieze:** a rust-red band of V-bracing round the top, **11.4–13.65 m**, standing 6 cm proud of the walls and lapping 10 cm up over their top [PHOTO w03, w04].
- **Parapets:** 0.55 m tall, 0.3 m thick, on the frieze and 6 cm in from its faces [PHOTO w03].
- **The roof:** flat and pale grey, 6 cm over the frieze's top and inside the parapets. The satellite shows three roof sections divided by joints; the style can paint those [SAT].

### H2 · the steel frame
- **Columns:** rust-red, 0.4 wide and 0.3 deep, 2 cm off the walls, up to the frieze's top.
  - **Along the long sides:** 14 bays of 4.03 m, 15 columns each.
  - **Across the ends:** 7 bays of 4.17 m, 8 columns each. [PHOTO w03]
- **Corners:** each is built up from two columns, one on each face, each 6 cm proud of the other face [PHOTO w04].
- **Over the entrance range:** the north face's columns stand on the range's roof.
- **Girts:** the horizontal red girts in the panels (about 1/3 and 2/3 up) are left for the style to paint.

### H3 · the roof's penthouses
- **The west penthouse:** u −22.0 to −8.0 (6.2 m in from the west end, 14 m long).
- **The east penthouse:** u 11.4 to 24.8 (4 m in from the east end, 13.4 m long).
- **Both:** v −9 to +2 (11 m across, a little north of the middle), **5 m** over the roof, with tops at **18.7 m**. They're cream with red top trim [PHOTO w03, w04, SAT]. w04 shows an opening and antennas on the east one.
- **The duct:** a grey duct (r 0.4) lying on the roof from an air unit against the west penthouse to a round vent 9 m east [PHOTO w03; the drums are a guess, ?].

### E1 · the entrance range (north face, east end)
- **The ticket range:** one storey, u 6.0 to 27.7, 3.3 m deep (v −17.6 to −14.3, lapping 0.3 into the hall), **4.2 m** tall, cream with red trim.
  - How far west it runs is **[?]**: w04 shows it running west from the corner but loses it behind trees.
  - Its depth is capped by OSM's footway, 2.8–4.2 m off the face.
- **The entrance block:** u 21.0 to 27.2, projecting 0.8 m past the range (v −18.4) and **5.6 m** tall. The glass doors (u 22.2 to 26.0, 2.7 m tall) are 6 cm proud of it [PHOTO w01].
- **Awnings:** two blue-and-white striped awnings (2.6 m wide, sloping out 1 m), over the TAQUILLA window (u 17–19.6) and the next window (u 10.5–13.1) [PHOTO w01; their places are a guess, ?].
- **Boards** ("Pista de Hielo Fundidora", the rink's logo, sponsor "mabe"/"ciel"), each within one bay of the frame:
  - over the doors (4.6 × 0.9 at 4.45 m) [w01];
  - on the south face in the second bay from the west end (3.4 × 1.6 at 9.5 m) [w03];
  - on the east face in the fifth bay from the north (3.4 × 1.6 at 7.5 m) [w04].

### G1 · the grounds
- **The paving**, at 10 cm:
  - the north forecourt from u −6 to the east end, out to v −21.6, taking in OSM's footway and its turn north;
  - the east apron, 7.5 m wide;
  - a 1.5 m walk along the south and west faces.

  Lawn and trees beyond stay the park's. The park's own paths reaching it get joined by the park (`parque/joins.ts`). No streets are near, so no kerbs come into it. [SAT, OSM]
- **Two small sheds** on the south face (w03): one by the middle (u 0.5–3.5, 2.6 m tall) and one by the east end (u 20.5–23.6, 3.4 m tall). Each stands between two columns.
- **The old motor** (w01): a rust drum about 3.8 m long and 1.7 m across, lying on a low concrete plinth on the verge east of the entrance (u 33.5, v −17). It could become a prop later.

## The silhouette from the garden

- **Distance:** the garden (park (0, 0)) is **370 m** to the north-north-west, past the near range (250 m), so from home it's always the far version.
- **What you see:**
  - the north face (the entrance range at its east end, low and mostly hidden by the loop path's trees) and the west end, obliquely;
  - a long cream box with a red frieze line under its top;
  - the two cream penthouses over it, the eastern one nearly at the end.
- **From the stage's garden view** it reads as a low, wide block about 2.5 times as long as it is tall.

## The massing (variant I)

- 71 parts (46 of them the frame's columns).
- **1,064 triangles** (the stage's HUD).
- `checkBlueprint` reports **0** problems.
- The landmark's own rules, each proven with a seeded break:
  - `flushFaces` (no two boxes flush in one plane): it caught the entrance block pushed back into the range's back plane, and the two sheds set overlapping at one height.
  - `pavingMeets` (the forecourt takes in the footway, and the paving meets every face and the doors): it caught the forecourt pulled back 3 m, and the south walk pulled in.
- The drone shot sits on OSM's outline. The penthouses and the entrance range keep the satellite's relative places.

## Open questions

1. **The entrance range's length.** Is it only at the east end (as built, u 6–27.7), or along the whole north face?
2. **The ice.** Keep the rink "walk round only" (as built), or later an interior with the ice and the mezzanine?
3. **Signs.** Print the sponsors (mabe, ciel) on the boards, or just "Pista de Hielo Fundidora"?
4. **The old motor.** Keep it in this landmark, or make it a park prop?
5. **The roof.** Paint the satellite's three roof sections and the girts, or keep it plain?
