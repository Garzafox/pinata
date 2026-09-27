# Horno 3: the complex, part by part

This is the part list that round 1 of the Horno 3 styles got wrong: it built a tower and a small pavilion, but the real
complex is **longer and has many more pieces**. Every Horno 3 style should build all the parts in **P1–P8**, laid out
from the shared blueprint (`src/pinata/prototype/edificios/horno3/blueprint.ts`).

## Sources

`images/horno3/`:

- **`video/videoplayback.mp4`:** a 107 s drone orbit at dusk. It shows the three stoves with the walkway on top, the tall stack, the museum's offices and solar roof, the sail canopy, and a top-down view over the round garden roof and the hall.
- **`video/videoplayback (1).mp4`:** a 164 s drone flight by day. It covers:
  - the gas-cleaning silos on rust X-legs over a plinth with red doors
  - the Y-shaped twin stack
  - the rust top deck with its four uptake cups
  - the big diagonal downcomer
  - a top-down view of the whole complex
  - the Cerro de la Silla behind
- **`3D/`:** a souvenir-model massing, six angles. It's the best single guide to where the big volumes sit:
  - the skip bridge
  - the furnace with its twin uptake legs
  - the long hall with a two-tier gabled roof
  - the round disc
  - three domed stoves joined by a pipe
  - the dust catcher
  - the tall stack
  - a flat box
- **`image.png`:** night aerial. It shows the hall's length, the round sunflower roof, the skip bridge and the red-lit stoves.
- **`image copy.png`:** night, from the south. It shows the stoves close up, the restaurant terrace under a canopy, and the skip bridge with its glazed elevator.
- **`image copy 2/3/6.png`, `../../images/…`:** the photos used in round 1.
- **Chat references (2026-09-27):**
  - a top-down drone photo (hall, disc, downcomer, Y-stack, standalone lattice tower)
  - the architect's elevation "Muro de riel"
  - the site plan
  - two 1960s photos
  - the louvred hall (ArchDaily)
  - the entrance with the "snack" kiosk and the boulders

  They are copied to `images/horno3/chat/`, and contact sheets of both videos are in `video/sheets/`.

## Where things are (OSM, metres; x east, z south, centred on the OSM footprint)

- **Footprint** (`horno3/info.ts FOOTPRINT`, about 95 × 100 m):
  - a long straight **west edge**, about 104 m, from (−9, 43) to (−49, −53), bearing about 23° west of north
  - a thin **north arm**
  - a wider **south-east block** (x up to 46, z −16 to 30)
- **The round garden roof:** OSM has a round building at **(−47, −1), radius about 15 m**, just west of the west edge.
- **A small annex:** another OSM box at about (−40, 28), from (−19, 19) to (−55, 37), south-west.
- **Orientation of the top-down photos:** the hall lies along the west edge with the disc beside it. The furnace, stoves and stacks stand east of the hall. The skip bridge runs from the furnace top down and outward to the ground (the 3D model and the night aerial show it leaving the complex on the side opposite the hall). The blueprint agent decides the exact placement from the photos and states it in `blueprint.ts`.

## The parts

Heights are estimated from the photos with the furnace top platform at about **70 m**; stairs have about 3 m flights.

### P1 · The furnace tower (rust and black)

- **The shell:**
  - a dark vessel, about 14 m across at the hearth
  - bands and a bustle pipe ring at about 20 m
  - above that, a slimmer shaft
- **The frame:** a braced **lattice frame** around the shell rises to about 70 m, carrying stacked rust-orange **platforms** with yellow and rust **railings** and zig-zag **stairs** on the outside.
- **The top deck:** a rust-brown **top deck** (about 20 × 14 m) with **four uptake cups** (short flared pipes) standing on it, and a small hoist house.
- **The uptakes and downcomers:**
  - **Two tall uptake legs** rise above the top as a pair and join into the "horns" (the 3D model: two parallel pipes with a crossover yoke at the top).
  - The **big downcomer** (about 3 m across) comes off the top and runs **diagonally down** about 45° to the dust catcher (P3). It's the longest single pipe in the silhouette, clear in every drone shot.
- **Cantilevered arms:** small rust truss arms (triangular brackets) stick out of the frame at two or three levels.

### P2 · The skip bridge (rust lattice)

- A long inclined **box truss**, about 70 m, running from the furnace top down to the ground at about 55°, with the skip track and a stair along it.
- Since 2007 a **glazed diagonal elevator** runs inside or along it (a blue-lit glass band in the night photo).
- It's the second big diagonal of the silhouette, opposite the downcomer.

### P3 · The dust catcher and gas cleaning (dark grey)

- **The dust catcher:** a big vertical vessel, about 10 m across and 25 m tall, with a **conical bottom** and a domed top, where the downcomer lands.
- **The gas cleaning:** beside it, **two or three smaller cyclone silos with conical bottoms** stand on **rust X-braced steel legs** over a **concrete plinth with red doors** (the day drone video).
- Connecting pipes run between them.

### P4 · Three hot-blast stoves (dark charcoal)

- **Three tall domed cylinders in a row**, each about 9 m across and about 40 m tall, with ring bands.
- A **railed walkway on top** joins them and runs over to the furnace platform (a long catwalk bridge at about 42 m).
- They sit on a steel deck over the **restaurant terrace** (El Lingote): a glazed floor under a flat canopy roof, lit orange at night.

### P5 · The stacks

- **The tall stack:** slender, about 3 m across, about 75 m tall, the tallest thing after the uptake horns, with a ladder.
- **The Y-stack:** a thicker stack that splits into **two cylinders side by side** at the top (the "twin cap"), about 60 m.
- **A rust lattice stair tower,** about 45 m, with a small hut on top, stands beside the stoves (the day drone video).

### P6 · The museum hall (grey louvres, distinct from the rusty structure)

- **The hall:** a **long gabled hall** along the west edge, about **90 × 28 m**, walls about 16 m, clad in **horizontal grey metal louvres**, with a **two-tier roof**:
  - a pitched main roof
  - a raised clerestory ridge along the middle
  - the gable end fully louvred, like a barn
- **The office block:** a lower **flat-roofed block** between the hall and the stoves: blue-grey walls, a band of windows, and **solar panels** on the roof.
- **The entrance pavilion:** a **dark glass-and-louvre box**, about 8 m tall, the museum entrance, on the plaza side.
- **The sign:** a legible orange **"horno³"** sign, and colourful **banners and flags** at the entrance.

### P7 · The round garden roof and the green roof

- **The disc:** a **round sunken courtyard**, radius about 15 m, roofed by a **radial "sunflower" skylight** (white radial ribs over glass, a round white centre), at (−47, −1).
- **The green roof:** a sloped **green-roof lawn** wraps it and rises toward the hall.

### P8 · The ground around it

- A paved **plaza** on the entrance side.
- A white **tensile sail canopy** (the "snack" terrace).
- The **muro de riel:** a low wall of **rusty vertical rails**, about 3 m, along the plaza (see the architect's elevation).
- A few **boulders**.

### P9 · Optional

- **A standalone rust lattice tower** on the plaza to the north-east: a tall truss about 30 m, like a skip-bridge section standing alone.

## What the silhouette must say from the garden (570 m, NNW)

- the furnace frame with its **horns**
- **two big diagonals**: the skip bridge on one side, the downcomer on the other
- **three fat domed stoves** in a row
- **two stacks**, one slim and tall, one with a twin cap
- the **long low grey hall**, clearly separate in colour and form from the dark and rusty steelwork

## Style feedback from round 1

See memory `pinata-horno3-feedback`. In short:

- **Tower:** A's rusty tower (rust, pipes, rails) was liked, but fix disconnected pipes.
- **Hall:** E's shades of grey worked, with fewer stripes. The hall must read as separate from the tower.
- **Sign and flags:** B's and H's sign is legible; keep H's flags.
- **Paper texture:** C's cardboard feel, without the white blotches.
- **Budget:** lean. B's 9k was praised, and 64–67k was called too many.
