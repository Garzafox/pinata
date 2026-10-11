# Cintermex: the interior

The inside of **Cintermex** (Centro Internacional de Negocios Monterrey) for the piñata game's interiors
(`src/pinata/prototype/edificios/cintermex/interior/`, stage `http://localhost:3003/prototype/edificios?b=cintermex&inside=1`).
It is laid in the exterior's frame (`cintermex/info.ts`: u along the halls toward the park, v across them toward the
north; metres from OSM way 30987005's centroid) and fitted inside the exterior blueprint's blocks
(`cintermex/blueprint.ts`). Read with `cintermex-anatomy.md`, which has the outside. The numbers are in
`interior/plan.ts`.

Revision 2 (2026-10-10). The user reviewed the first version, which had only the expo hall and a short stretch of the
Arcada: "you just added 1 convention room for cintermex and that walkway I circled is really long in reality". Now the
Arcada runs the whole length of the halls. Every exhibition hall (A1 + A2, B, C, D, E, F, G, H) is built at its real
width, and the convention centre has its ground-floor rooms and a second level of salons. Each hall has a different
event on.

## Sources

- **The official brochure** (Dec 2019): `ocvmty.com.mx/wp-content/uploads/Cintermex-Folleto-Capacidades-y-Planos.pdf`,
  saved as `images/cintermex/brochure-plan-exposiciones.png` and `brochure-plan-convenciones.png`.
  - **Exhibition centre:**
    - Halls A1 49.40, A2 48.17, B 32, C 37, D 37, E 36 and F 37 m wide, all **83 m** deep, in a row.
    - Clear height **12 m** in A1 and A2, 9 m in B–F.
    - The **Arcada** (19.18 × 244.45 m, 22 m clear) runs along the halls' south side. "Entrada Sala A1…F" open off it,
      and it is labelled "Arcada 1" (west) and "Arcada 2" (east).
    - Halls **H 44.10** and **G 44.69 × 68.39 m** (10 m clear) sit south of Arcada 2, entered from it
      ("Entrada Sala G/H").
    - Also on the plan: the restaurant **La Arcada** box on its south side, shops **L1–L4**, registration modules,
      first aid, toilets, and loading docks ("andenes") along the north.
  - **Convention centre:**
    - **Vestíbulo 2** is behind the diagonal south-west corner (the red portal's). **Vestíbulo 1** is north of it.
    - Second level (2N, the big plan): Salón México (27.20 × 38.99), E.U.A. (27.50 × 32.56), Canadá (18.95 × 32.56) and
      Europa (12.98 × 25.00); the Gran Salón 201–206 (27.50 × 42.36); Oceanía and Antártida; the **Magno Salón**
      301–309 (67.50 × 60.50, 8 m clear) with **Vestíbulo 3**; salón La Silla and its terrace; the kitchen.
    - Primer nivel (1N): salones 101–113 (7.8 × 7–17 m, 3.8 m clear).
    - Planta baja: salas **MTY 400** and **VIP** (54 m² each, 3.31 m).
- **Cintermex's FAQ** (https://cintermex.com/faqs): the levels are as above.
  - Ground floor: halls A1 to H, the restaurant **La Arcada 1200**, a shop, ATMs, MTY 400 and VIP.
  - First level: offices and salas 101–112. Second level: Convenciones 1 and 2.
  - **The Arcada is the main corridor** ("pasillo principal"), with toilets by Sala B, first aid in front of Sala C,
    touch-screen plans and event screens.
- **es.wikipedia, Cintermex** (https://es.wikipedia.org/wiki/Cintermex): by Eduardo Terrazas and Antonio Elosúa, opened
  25 Apr 1991. It seats up to 4,000 and is listed as a polideportivo (it hosts sports too), with about 60 events and four
  million visitors a year.
- **Photos of the Arcada inside** (`images/cintermex/arcada-interior-vault-red-frames-2013.jpg`, Wikimedia CC BY-SA 3.0,
  and `brochure-arcada-interior.jpg`):
  - A tall barrel vault painted with a colourful mural, under red lattice arch ribs.
  - Red lattice columns up both walls.
  - Balcony walkways at about 6 m along both sides, with red railings and a red bridge across.
  - A clerestory band; white and grey panelled walls.
  - A polished stone floor in a big diamond pattern.
- **Expo fairs held there** (mundoexpo.substack.com, caniem.org, neventum.com): shell-scheme booths in 3 × 3 m modules,
  carpeted aisles, island stands, forum stages.

## The rooms, as built (u, v; heights over the ground)

### The convention centre (u −79.3 … 35.9, v −134.3 … −23.45)

| Room | Where | Floor | Ceiling | What's on |
|---|---|---|---|---|
| **Vestíbulo 2** (portal lobby) | u −79.3 … −44, v −134.3 … −106.5, its corner cut on the facet | 1.0 (terrace) | 13.3 | the red-framed glass and doors, **registration** with its queues, the welcome banner, palms, hanging paper cempasúchil, **the stair up to the second level** along its north wall |
| **Salas MTY 400 / VIP** | u −44 … −36 / −36 … −28, v −134.3 … −127 (off the lobby) | 1.0 | 4.3 | a press conference (rows of chairs, a lectern, a screen); a VIP meeting round a table |
| **Vestíbulo 1** (gallery) | u −74.5 … −60, v −106.5 … −24 | 1.0 | 6.7 | the information kiosk, posters, benches, the doors of salones 101–108, the broad flight down to the Arcada |
| **Salones 101–108** | a row off the gallery's east side, 8.6 m each, 8 m deep | 1.0 | 4.8 | workshops and meetings (rows of chairs or a table, a screen each) [?] the plan puts them on the 1N; built on the gallery's level |
| service core | the rest of the ground floor east of the gallery and lobby | — | — | solid (kitchens, offices, plant, the link to parking E5) carrying the second level |
| **Vestíbulo 3** (2N foyer) | u −44 … −31 west of the Magno Salón, and u −44 … 35.9 between it and the band of salons | 10.0 | 17.8 | coffee break: cocktail tables, a coffee station |
| **Magno Salón** (301–309) | u −31 … 35.9, v −134.15 … −73.5 (66.9 × 60.6) | 10.0 | 17.8 (8 m clear) | a gala dinner: 30 round tables, a band's stage, a dance floor, chandeliers |
| **Gran Salón** (201–206) | u −59.85 … −31.5, v −60 … −23.45 | 10.0 | 17.8 | a congress: a stage and screen, 20 rows of seats |
| **Salón México** | u −31.5 … −6 | 10.0 | 17.8 | a talk: rows of seats, a screen |
| **Salón E.U.A.** | u −6 … 17 | 10.0 | 17.8 | a piñata workshop: six work tables |
| **Salón Canadá** | u 17 … 35.9 | 10.0 | 17.8 | a board meeting: one long table |

The three salons along the Arcada are laid at about 25 × 36 m to fit the block's 95 m (the plan's 27–28 m × 33–39 m).
Left out: Europa, Oceanía, Antártida, La Silla and its terrace (small rooms at the plan's edges), and salones 109–113.

### The Arcada and the halls (floor 0.12)

| Room | Where | Ceiling | What's on |
|---|---|---|---|
| **The Arcada** | u −75.3 (its glass west end) … 148.4 (the park entrance's doors), v −22.8 … −4.7: **224 m** long | the vault, from the spring at 16 | the whole length: red lattice columns in pairs, the mural vault on red ribs, the clerestory, balconies at 6 m both sides the whole way, the red bridge and a stair, papel picado, the café and the card tables, the **restaurant La Arcada 1200**, **first aid** in front of Sala C, the **toilets** by Sala B, a **shop** and an **ATM**, the halls' entrances with their names, and crowds at each door |
| **Salas A1 + A2** | u −124.95 … −27.25, v −4.0/−4.7 … 83.8 | 12 | **Expo Jardín Piñata**: 30 islands of 3 × 3 m booths, the feature stand's turning star piñata, the forum stage and seats, the raffle wheel, the quiz |
| **Sala B** | u −27.25 … 4.17 | 9 | **card tournament** (the Arena's warm-up): 32 tables, players near the door, the judges' desk, the scoreboard |
| **Sala C** | u 4.17 … 40.5 | 9 | **mid set-up** for tomorrow's expo: crates, two forklifts, half-built booths, carpet rolls, taped grid, the crew |
| **Sala D** | u 40.5 … 76.83 | 9 | **concert**: a stage with lattice towers, a light truss, the band, a checkered dance floor, the crowd, the mixing desk, the bar |
| **Sala E** | u 76.83 … 112.18 | 9 | **giant piñatas**: a star, a burro and a flower, 4–5 m, on six plinths |
| **Sala F** | u 112.18 … 148.4 | 9 | **volleyball**: two courts with nets, players, the bleachers (three steps) along the east wall |
| **The south aisle** | u 36.8 … 148.4, v −29.35 … −22.8, two openings off the Arcada | 9.4 | the way to G and H |
| **Sala H** | u 69.6 … 109, v −97.4 … −29.35 | 10 | **Christmas bazaar**: five rows of stalls under striped awnings |
| **Sala G** | u 109 … 148.4 | 10 | **graduation**: a stage and backdrop, 20 rows of seats, families at the door |

The halls B–F are laid at 98.2 % of their widths so that all seven fit the shell's 273 m. G and H are laid at 89 %
(79 m for their 88.8 m), so they fit inside the exterior's `halls-gh` block.

## The way in, and the way round

- **The way in** is the real main entrance: **the red portal's doors** on the 45° glazed facet at the convention centre's
  south-west corner (the terrace's 1.0 m).
- **To the halls:** from the lobby, north up the gallery and down the flight into the Arcada. Then east along it, through
  each hall's entrance; through its two openings into the south aisle for H and G; up its stair to the balconies and the
  bridge.
- **Upstairs:** from the lobby, the stair along its north wall rises 9 m to the second level's foyer, which leads to the
  Magno Salón and the band of salons.

## Colours and materials

- **Lobby and gallery:** white-grey panels, a cream polished stone floor with dark diamonds, red frames on the glass.
- **Arcada:** pale grey panels, **red** steel (columns, ribs, rails, bridge), the vault a mural in bands of blue, ochre,
  red and teal, the floor a large grey and teal-grey diamond pattern.
- **Halls:** grey walls and screed, a dark grey space frame overhead with light panels. Each event has its own floor:
  blue carpet in the expo and the tournament, a green carpet for the piñatas, orange courts, a checkered dance floor.
- **Second level:** a deep red carpet, white walls, gold chandeliers in the Magno Salón.

## In the park

The interior is drawn inside the landmark in the park and walked in place of its solids (`interior/index.ts` `ROOMS`,
`DOORS`).

- **Rooms (13 boxes), each from the ground to about 12 m over the roof above it, inside the outer walls:**
  - three for the convention centre's two levels: north of the facet, east of it, and one along the facet for the
    lobby's cut corner;
  - the Arcada;
  - the park entrance's vestibule;
  - each of the halls A–F;
  - the south aisle;
  - halls H and G.
- **Doors (2):**
  - **The red portal's doors.** These are 14 m wide, from the terrace's 1.0 m up to the 3.4 m transom. The box runs
    through the exterior's glass doors and facet wall in front of the interior's own facet. A threshold slab carries the
    lobby's floor 1 m out to the terrace's paving.
  - **The park entrance at the Arcada's east end.** The exterior's dark granite block holds a vestibule at the podium's
    3 m, with a 21 m-wide flight down to the Arcada through a 7 m doorway in its east end. Its doors are 7 m wide in the
    block's east face, opening onto the podium and the stair up from the running track. Its floor meets the podium's
    edge (u 162.7).
- **The docks' service strip:** a solid block, v 84 … 89.25, behind the halls' north wall. With it the north façade
  stays a wall from the north yard, where the exterior's own block gives way to the interior's parts. The halls are
  83 m deep; the block is 94 m.
