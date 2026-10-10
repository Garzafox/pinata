# Cintermex: the interior

The inside of **Cintermex** (Centro Internacional de Negocios Monterrey) for the piñata game's interiors
(`src/pinata/prototype/edificios/cintermex/interior/`, stage `http://localhost:3003/prototype/edificios?b=cintermex&inside=1`).
It is laid in the exterior's frame (`cintermex/info.ts`: u along the halls toward the park, v across them toward the
north; metres from OSM way 30987005's centroid) and fitted inside the exterior blueprint's blocks
(`cintermex/blueprint.ts`). Read with `cintermex-anatomy.md`, which has the outside.

## Sources

- **The official brochure** (Dec 2019), `ocvmty.com.mx/wp-content/uploads/Cintermex-Folleto-Capacidades-y-Planos.pdf`,
  saved as `images/cintermex/brochure-plan-exposiciones.png` and `brochure-plan-convenciones.png`: the halls A1 49.40,
  A2 48.17, B 32, C 37, D 37, E 36, F 37 m wide, all **83 m** deep, clear **12 m** (A1, A2) and 9 m (B–F); the
  **Arcada 19.18 × 244.45 m, 22 m clear**, along the halls' south side, with the halls' entrances ("Entrada Sala A1…F"),
  toilets, first aid, registration modules and the restaurant along it; the convention centre's plan: the **Vestíbulo 2**
  behind the diagonal south-west corner (the red portal's), **Vestíbulo 1** north of it, the salons 201–206 (Gran Salón)
  and 301–309 (Magno Salón, 67 × 60.4 m, 8 m clear) on the second level, a "Balcón" round the vestibules, movable
  partitions ("mampara móvil"), registration points ("Registro").
- **Cintermex's FAQ** (https://cintermex.com/faqs): ground floor (planta baja) halls A1 to H, the restaurant **La Arcada
  1200**, a shop, ATMs, salas MTY 400 and VIP; first level (primer nivel) offices and salas 101–112; second level
  Convenciones 1 (México, E.U.A., Canadá, Europa, Gran Salón 201–206, Oceanía, Antártida) and Convenciones 2 (Gran
  Salón 301–309, La Silla, the terrace). **The Arcada is the main corridor** ("pasillo principal") of the ground floor;
  public toilets by Sala B, first aid in front of Sala C; touch-screen plans and event screens for wayfinding; security
  at every entrance.
- **es.wikipedia, Cintermex** (https://es.wikipedia.org/wiki/Cintermex): Eduardo Terrazas and Antonio Elosúa, opened 25
  Apr 1991; up to 4,000 seated; about 60 events and four million visitors a year.
- **Photos of the Arcada inside** (`images/cintermex/arcada-interior-vault-red-frames-2013.jpg`, Wikimedia CC BY-SA 3.0,
  and `brochure-arcada-interior.jpg`): a tall barrel vault, its skin painted with a **colourful mural** (blues, reds,
  ochres) behind **red lattice arch ribs**; **red lattice columns** up both walls; a **balcony walkway** at about 6 m
  along the side walls on red brackets, with red railings, and a **red bridge** across the vault; a band of clerestory
  windows under the spring; white and pale grey panelled walls with doors at both levels; a **polished stone floor in
  a big diamond pattern** (grey, teal-grey, cream); red benches and bins along the walls; the west end a tall glazed
  gable.
- Expo fairs held there (Expo Tu Casa, the FIL Monterrey book fair, Expo Eléctrica: mundoexpo.substack.com, caniem.org,
  neventum.com): shell-scheme booths of 3 × 3 m modules (the brochure's stand capacities count 9 m² modules), carpeted
  aisles, island stands, a forum stage with rows of chairs.

## The rooms (as built, in the frame's u, v; heights over the ground)

| Room | Where (u, v) | Floor | Ceiling | What's in it |
|---|---|---|---|---|
| **Vestíbulo 2** (the portal lobby) | u −79.3 … −44, v −134.3 … −106.5, its south-west corner cut along the glazed facet | 1.0 (the terrace's level) | 13.3 (double height, behind the portal's glass) | the red-framed glass wall and doors of the facet, the **registration desk** with its queue between stanchions, the expo's welcome banner, potted palms, a hanging paper sculpture, people arriving |
| **Vestíbulo 1** (the west gallery) | u −74.5 … −60, v −106.5 … −24 | 1.0 | 6.7 | the **information kiosk**, touch-screen plans, poster panels of the event, benches, the way north; a broad 3-step flight down to the Arcada |
| **The Arcada** (the central atrium) | u −75.3 … −27.4 (its west glass end to a movable partition), v −22.8 … −4.15 | 0.12 | the barrel vault: springing at 16, crown 25.1 | the red lattice columns and arch ribs, the painted mural vault, **balconies at 6 m** both sides with the **red bridge** between them and a stair up, papel picado strung across, the **Café La Arcada 1200** kiosk with its tables, the **card battle tables**, the entrances to Sala A1/A2 |
| **Salas A1 + A2** (the expo, the partition between them open) | u −124.8 … −27.4, v −3.85 … 83.6 (A1 49.4 + A2 48.2 m wide, 83 m deep plus a service strip) | 0.12 | 12 (the brochure's clear height), a dark space-frame ceiling with light panels | the expo in full swing: islands of 3 × 3 m shell booths with coloured back walls, lettered fascias and counters on carpet, blue carpeted aisles, the **central feature stand** (a turning star piñata on a round dais), the **forum stage** with its screen and rows of chairs, the **raffle wheel** and the **quiz** booth by the entrances, hanging banners, crowds |

The way in is the real main entrance: **the red portal's doors** on the 45° glazed facet at the convention centre's
south-west corner (the exterior's `doors-south`, at the terrace's 1.0 m). From there: the lobby → north up the gallery
→ down the flight into the Arcada → through Entrada Sala A1 or A2 into the expo.

Simplified or left out: the convention centre's upper levels (salons 101–112, 201–206, 301–309, the Magno Salón), the
Arcada east of Sala A2 (closed by a movable partition with the expo's banner), the halls' service corridors, toilets
and loading docks (the docks are painted doors on the north wall), the clerestory band (painted).

## Colours and materials

- Lobby and gallery: white-grey panels, a cream polished stone floor with dark diamonds, red frames on the glass.
- Arcada: pale grey panels, **red** steel (columns, ribs, rails, bridge), the vault a mural in bands of blue, ochre,
  red and teal, the floor a large grey and teal-grey diamond pattern.
- Halls: grey walls and concrete floor, a dark grey space frame overhead, **blue carpet** in the aisles, each booth's
  own carpet, back wall and fascia in bright colours.
