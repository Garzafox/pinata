# Arena Monterrey: the building, part by part

This is the part list for **Arena Monterrey**, tier **L** (see `docs/pinata-buildings.md`). The player **walks round it
and onto its aprons** (the user, 2026-09-29): the hall is solid, and the west plaza, the ground under the roof's
overhang, the east plaza and the parking lots are walkable. The interior (the bowl, for the card arena of
`docs/game-vision.md`) is a later project. Every Arena style should build all of **A1–A5**, laid out from the shared
blueprint (`src/pinata/prototype/edificios/arena/blueprint.ts`).

Confidence tags: **[OSM]** measured from OpenStreetMap (±1–3 m); **[SRC]** stated by a cited source; **[PHOTO]** read
off the user's photos; **[SAT]** read off the user's satellite crop; **[?]** a guess. Heights are scaled from the photos
against OSM's 123 m span. Treat every height as [?] until the user confirms.

## Sources

### The user's photos (sent in chat on 2026-09-29; to be saved in `images/arena/`)

The files aren't in the repo yet. The names below are the ones to save them under.

| # | Name | Viewpoint | What it shows |
|---|---|---|---|
| 1 | `west-face-from-lot.jpg` | ground, from the parking lot west of the arena, looking east | The whole **west end**: the white **arch** fascia springing from the ground at both corners and spanning the full width; the **mirror-glass end wall** under it; two glass **drums**; the "ARENA MONTERREY" letters; "TAQUILLA" over the ticket booth; the black-and-white **logo emblem** high on the north half; steel crowd barriers and a lamp post in front. The height scale: the arch rises about 26 m over its 123 m span. |
| 2 | `west-drum-hdr.jpg` | ground, HDR, low on the plaza, looking at a drum | A **drum** close up: a rounded glass tower, its long side running out from the end wall, mirror panels on a square grid; the white arch band behind; **dark louvres** high on the glass beside it; "ARENA MONTERREY" in white letters underlined by a white bar; the ticket canopy on thin posts; **globe lamps**; blue "ENTRADA BALCÓN 2" signs; the paving's joints. |
| 3 | `dusk-from-nw.jpg` | high, north-west, at dusk, looking south-east (Cerro de la Silla behind) | The **roof as a smooth pale shell**, its ribs faint on the north slope; the arch's thick white edge overhanging the glass (its underside shows); a drum with a **flat white cap** that overhangs it; the compass rose; Cintermex's lit, striped barrel roof behind to the south. At night the glass glows warm from inside and the arch reads white. |
| 4 | `drone-west-compass.jpg` | drone, over the west plaza, looking east | The best layout reading: the arch over the whole west face; both drums **projecting well forward** from the glass, each capped white; the letters centred between them; the **Taquilla**, a white booth with a flat white roof, against the glass; the **compass rose** inlaid in the plaza (terracotta star, black and grey rays, a chequered rim, degree marks 225, 270 "O", 315, so the plaza is on the **west**); **red-brown paving bands** at the plaza's south side. |
| 5 | `aerial-nw-cerro.jpg` | high, north-west, looking south-east | The whole building in its block: the vault running east–west with **ribs down its north slope** to the ground; the west plaza; **a tall black pylon with an arched top** and the arena's logo at the north-west, by Av. Fundidora; Cintermex to the south. |
| 6 | `satellite.png` | a map crop, north up | The plan: the roof's **curved bands and about 10 ribs** (their ends tick past the north and south edges); **two pill-shaped white caps on each end** (the drums), longer on the west; the compass rose west of the building; parking lots north (to Av. Madero) and south (to Acceso 2); **a row of trees along each long side**; the big paved **east plaza** out to the park's fence; the pylon's long shadow at the north-west. |

### Web

- **Wikipedia, "Arena Monterrey"** (<https://en.wikipedia.org/wiki/Arena_Monterrey>): opened 27 Nov 2003, **17,599** seats, about 45,000 m² [SRC]. It's used for concerts, shows and indoor sports.
- **LGZ Arquitectura, the Arena's interior remodel** (<http://www.lgz.com.mx/arq_are.html>): 3,670 m² of corridors and **"four large lobbies, one at each corner"** [SRC]. The four corner lobbies are the four drums.
- **Wikimedia Commons, "Arena Monterrey Exterior.jpg"** (a panorama from the plaza, looking at a drum end-on): it matches photo 2. The drum is much taller than it is wide, and its cap is flat. The glass has dark louvre panels high up [PHOTO].
- No source gives the roof's height, its structure or the architect. I took nothing from the web but facts.

### OSM and the park data

- OSM way **476715983** (`building=yes`, `amenity=community_centre`, `name=Arena Monterrey`), in `edge.json` and `park.json` (`hero: 'arena'`, 39 vertices, 17,483 m²). `scripts/parque/heights.ts` gives it 32 m (a guess).
- Metro Línea 1 station "Arena Monterrey" (node 308521309), on Av. Madero north of the block.
- The Arena is in the **city ring**, outside the park's polygon. `park.json` has **no trees** on its block. The satellite's two tree rows are the city's, so a later pass should place them.

## Where things are

**Frames:** `park.json` uses metres from the garden (x east, z south). The blueprint uses the building's own frame,
centred on the OSM area centroid, which is park **(−395.2, 47.1)**, about **398 m west** of the garden:

- **u** runs along the building toward the east end (bearing **96.7°**, a little south of east). The OSM outline's long
  edges turn 6.69° off east.
- **v** runs across it, positive **north** (bearing 6.7°).
- `x = −395.2 + cos a·u + sin a·v`, `z = 47.1 + sin a·u − cos a·v`, where a = 6.69°.

### The footprint (OSM way 476715983, in u, v)

- **The main rectangle, the roof's plan:** u **−68.0 … 70.1** (138.1 m, the vault's length) by v **−61.5 … 61.2** (122.7 m, its span) [OSM].
- **The west drums:** 9.3–9.5 m wide, reaching out to u −89.4 … −89.8 with round ends (radius about 4.65 m).
  - The **north-west** one spans v 30.2 … 39.7.
  - The **south-west** one spans v −33.5 … −24.2 [OSM].
- **The east drums:** the same width, reaching out to u 79.7 … 79.9.
  - The **north-east** one spans v 30.2 … 39.5.
  - The **south-east** one spans v −31.4 … −22.2 [OSM].
- The drums sit about 30 m either side of the axis, not quite symmetric (a 3 m offset north) [OSM].

### Around it

- **Av. Fundidora** runs north–south about 140–200 m west (u ≈ −140 at the north corner). **Calz. Madero** runs about 120 m north (v ≈ +120). Cintermex is about 300 m south (v ≈ −300) [OSM].
- **The west plaza** is concrete. It spans from the glass to about u −116, between the parking lots (v about −54 … +58) [SAT].
- **The compass rose** is about **32 m across**, centred on the axis between the drums (v ≈ +3) and a little past the drums' tips (u ≈ −97) [PHOTO, SAT].
- **The parking lots:**
  - The **north** lot spans v +61 … +109 and u about −86 … +75.
  - The **south** lot spans v −61 … −130 [SAT].
  - Each has a **row of trees** in a strip along the building [SAT].
- **The east plaza** is concrete. It spans u +70 … +170 and v about −104 … +106. The park's Acceso 3 is at its north-east corner (park OSM way 579371874, at u ≈ +213) [OSM, SAT].
- **The pylon** stands at about **u −93, v +87**, at the north-west corner of the plaza by the north lot's entrance, facing north-west toward the Fundidora and Madero corner [SAT, PHOTO 5, ?].

## The parts

### A1 · The vault (the roof, its arches, its glass ends)

- **What it is:** one **barrel vault** spanning **north–south** (122.7 m [OSM]), its axis running east–west for 138.1 m [OSM]. It springs **from the ground** along both long sides, so the north and south sides are all roof, with no walls [PHOTO 1, 4, 5].
- **The section:** a circular arch rising about **26 m** at its crown to the top of the shell [PHOTO 1, ?]. That gives a radius of about 85 m, and the roof meets the ground at about 44° [?].
- **The shell:**
  - It's pale grey-white metal [PHOTO, SAT].
  - It's about 1.5–2 m thick at its edge: the **white arch fascia** is a thick band framing each end [PHOTO 1–4].
  - **About 10 bays:** ribs run across it (in arches, foot to foot) at about 13 m centres. They're faint from the ground but show in the satellite and on the north slope in photos 3 and 5 [SAT, PHOTO].
- **The ends:**
  - Each end's arch **leans out**: the satellite shows the roof's west edge bowing west. The crown stands about 4 m further out than the feet [SAT, ?].
  - The **glass end wall** stands a little behind the feet, under the arch. The arch's white underside overhangs it, about 6 m at the crown [PHOTO 3, ?].
- **The glass:**
  - It's **mirror glass** on a square grid of panels, reading sky-blue by day and near black in the drone shot [PHOTO].
  - A few **dark louvre panels** sit high on it [PHOTO 2].
- **Style note:** the arch fascia is the building's signature from every side and from the garden (see below), so a style must keep it crisp and white.

### A2 · The four drums (the corner lobbies)

- **Where:** a pair on each end, about 30 m either side of the axis. Each runs straight out from the glass end wall: about **28 m** on the west (the entrance side) and **16 m** on the east [OSM].
- **Plan:** a pill, 9.3 m wide, with a round outer end (radius 4.65 m) [OSM].
- **Height:** about **15 m**, clearly under the arch where it passes over them [PHOTO 1, 4, ?].
- **Cladding:** mirror glass on the same grid as the end walls.
- **The cap:** a **flat white cap** overhangs it a little [PHOTO 3, 4].
- **What they are:** the four "large lobbies, one at each corner" [SRC], with the balcony entrances ("ENTRADA BALCÓN 2" signs on their flanks) [PHOTO 2].

### A3 · The west front (the entrance side)

- **The main sign:** "**ARENA MONTERREY**" in white capitals on the glass, underlined by a white bar. It's centred between the drums, about **23 m wide** with 2.2 m letters, at about 11 m [PHOTO 2, 4, ?].
- **The Taquilla:**
  - The ticket booth is a **white box with a flat white roof**, about 10 m wide and 5–6 m deep, against the glass on the axis [PHOTO 4].
  - A flat canopy on thin posts shades its windows [PHOTO 2].
  - "**TAQUILLA**" is lettered on the glass just above it [PHOTO 1, 4].
- **The entrance signs:** blue "ENTRADA BALCÓN" boards on the drums' flanks [PHOTO 2].
- **The logo emblem:** black and white, high on the glass's north half [PHOTO 1]. It's small; a style can print it.
- **Street furniture** (props, tier P, later): globe lamps on posts and steel crowd-control barriers [PHOTO 1, 2].

### A4 · The pylon

- **What it is:** a tall **black slab with an arched top**, carrying the arena's logo (a crown emblem) at its head [PHOTO 5].
- **Size:** about **12 m wide, 26 m tall and 1.5 m deep** [?].
- **Where:** at the plaza's north-west corner, facing the Fundidora and Madero corner [SAT, ?].
- **Ask the user** where it faces and what's on its face.

### A5 · The ground

- **The west plaza:**
  - It's pale concrete, with the **compass rose** inlaid: a terracotta star with black and grey rays, a chequered rim and degree marks [PHOTO 4].
  - **Red-brown paving bands** run at its south side, and a matching strip at its north [PHOTO 4, SAT].
- **The ground under the overhangs:** paved, and walkable up to the glass and the Taquilla.
- **The east plaza:** a big concrete apron out to the park's fence and Acceso 3, with a row of **blue** fixtures along the east face (bike racks or barriers) [SAT, ?].
- **The parking lots** (north and south): asphalt with painted bays and yellow islands [SAT].
- **The tree strips** along the building's long sides: the city's trees go here later [SAT].

## From the garden

- **Distance:** the garden is **398 m east** of the centroid, at a bearing of about 97° from it, so it looks almost straight down the axis at the **east end**. That's outside the landmarks' near range (250 m), so the garden sees the far version or the impostor.
- **The silhouette:** a low, wide **arch**, 26 m high and 123 m across, its white fascia over dark glass, with the two short east drums in front. It's about 3.7° high from the garden, a little higher than the park's trees at mid-distance. Nave Lewis (190 m off) and the NW meadow's trees stand between.
- **Budget:** near ≤ 40k triangles. Most of the building is the vault, so a style's triangles go into its fascia, glass grid and ribs.

## Open questions for the user

1. **The east end:** no photo shows it. Is it the same as the west (glass under the arch, two drums), and is there an entrance or a sign there?
2. **Do the end arches lean out** (the satellite's bowed edge)? And how far does the arch overhang the glass?
3. **The pylon:** where does it face, and is it a screen, a logo, or both?
4. **The long sides:** does the vault really reach the ground, or does it stand on a low wall or a louvre band?
