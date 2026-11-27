# Auditorio Banamex (Citibanamex): the interior

The inside of the **Auditorio Citibanamex** (Auditorio Fundidora 1994–95, Coca-Cola 1995–2007, Banamex 2010–16,
Citibanamex since 2016) for the piñata game's interiors (`src/pinata/prototype/edificios/auditorio/interior/`, stage
`http://localhost:3003/prototype/edificios?b=auditorio&inside=1`). Read it with `auditorio-anatomy.md`, which has the
outside. The interior is laid in the exterior's frame (`auditorio/info.ts`: the fan's centre `CENTRE`, its axis
bearing `AXIS` ≈ −8.9°), in its own (u, v) about the fan's centre (`interior/frame.ts`): **v out along the axis** (the
stage at v ≈ 0, the entrance glass at v ≈ 102), **u across it** (east +).

## Sources

- **IAARQ, "Auditorio Citibanamex"** (https://iaarq.mx/portfolio-item/auditorio-citibanamex/): the 2009 remodel and
  extension, about 20,000 m², for OCESA (Compañía Interamericana de Entretenimiento); **up to 7,000 spectators, all
  with a full view of the stage**.
- **Wikipedia, "Auditorio Banamex"** (https://en.wikipedia.org/wiki/Auditorio_Banamex): opened in 1994 as an open-air
  amphitheatre (23,122); shut about two years and reopened on 22 Sep 2010 **roofed and air-conditioned**, for **8,200**;
  the works added showrooms, a lounge and other recreation areas.
- **Vanguardia, "Auditorio CitiBanamex, un recinto para grandes shows"**
  (https://vanguardia.com.mx/show/auditorio-citibanamex-un-recinto-para-grandes-shows-NMVG3373187): an enclosed,
  air-conditioned hall whose capacity **adapts from about 2,500 to 8,000** with the staging; the **last seat no more
  than about 60 m from the stage**; the zones it names: **Beyond** (nearest the stage), **Platinum** and **Perfiles**.
  (The same page's "42 m, 4,266 seats" belongs to another venue, Pabellón M.)
- Ticketing and listing pages (seatpick.com, ticketx.com, concerts.consequence.net) give 8,000–10,000 and say the seat
  map changes with each show; no official seating chart was found online.
- The outside's photos and plan (`auditorio-anatomy.md`, `images/auditorio/`): the fan opening north from the stage
  house, the entrance block with its full-height dark green fritted glass under the canopy (u03), the stage house
  (44 × 30 × 27 m) at the fan's centre with its back on the service yard (u09).

**Capacity, as checked:** about **7,000 seated** (IAARQ) and **8,200** in the venue's standard configuration
(Wikipedia; ticket sites), down to 2,500 with the hall curtained.

**Tiers, as checked:** no source shows balconies. The hall is the 1994 amphitheatre's **one continuous raked bowl**,
roofed in 2010: a flat floor before the stage (the "luneta", sold as Beyond / Platinum, or standing for concerts),
the rake rising to the back (the "platea", Perfiles), and the boxes and lounge the 2010 works added along the top
[the boxes' place is a guess: the sources name a lounge and Platinum zones, not where they are].

## The rooms (as built)

| Room | Where (v, m from the fan's centre) | Floor | Ceiling | What's in it |
|---|---|---|---|---|
| **Stage house** | v −3.1 … 19.7, ±18.8 (splayed to ±12.1 at the proscenium, short of the side blocks' south faces) | stage deck 1.4 m | 26 m (the fly tower's grid) | the proscenium (an opening 20 m wide, 11 m tall, a gilt frame, the red main curtain drawn open and its valance), the forestage out to v 23.5; black legs and borders on three battens; two trusses on chain hoists (three moving heads, eleven PARs); the backdrop print (28 × 10.5 m: "¡VIVA EL MARIACHI!", the Cerro de la Silla against a sunset, papel picado); the band's riser; backstage the stage door ("ACCESO ARTISTAS", to the loading dock behind), road cases, a costume rack, a mirror table, a star piñata on a fly line; the stage manager's desk in the wings |
| **Stalls (luneta)** | v 23.5 … the rake's foot (47 m along each wedge) | 0.1 m, red carpet | 16.5 m (the hall's) | six blocks of seats in the three middle wedges (red in front, blue behind), a paper audience, the sound desk (FOH) at the back with two engineers, subwoofers on the floor before the stage, the steps up to the forestage each side |
| **Rake (platea)** | five wedges, 47 … 79 m along their middles | 0.45 → 9 m (15°), 36 rows | 16.5 m | blue seats row by row, carpeted aisles between the wedges with step lights; a crowd: paper people in the three front rows, card figures (shirts, heads) above; the line arrays flown either side of the proscenium, the LED side screens, two lighting rings and the mirror ball under the dark ceiling; warm wood-slat side walls with sconces |
| **Cross-aisle** | 79 … 84 m | 9 m | 16.5 m | the boxes (Palcos Platinum: low partitions, little tables, people), the hall's back wall (the drum's inside, plum fabric) with the "auditorio citibanamex" name and the exits over the lobby's mouth |
| **Lobby** | v 84 … 102.4 (the glass), ±14.7 | 0.1 m, pale terrazzo | 13.5 m | the glass doors under the canopy; the taquilla (west) and information (east) along the walls with a queue; two flights up to the **mezzanine** (9 m, v 84 … 88.5) that opens onto the cross-aisle; the photo wall (step-and-repeat) under it; hanging show banners, plants, blue bands, doorways into the side foyers |
| **Side foyers** | round the ring between the drum (84.2 m) and the rim (95.6 m), out to the side walls | 0.1 m, terrazzo | 6.6 m (under the skirt roof) | west: the long bar (back-bar shelves, a neon sign, bartenders, a crowd at it, high tables); east: the merchandise stand (shirts) and the dulcería (popcorn machine); posters and the restrooms on the drum side |

**The way in:** from the north plaza through the glass doors under the entrance canopy (the exterior's
`entrance-glass`, v 102.7), into the lobby. **Fit:** every wall stands 0.3 m or more inside the exterior's: the side
walls 8.6 m in from the fan's flat sides (the side blocks are 8 m deep), the stage house's walls inside its 44 × 30 m
box and short of the side blocks' south faces (its splay), the back ring at 95.6 m inside the rim's 96.3 m, the hall's
back wall on chords at 84.2 m inside the drum, the lobby inside the entrance block; the ceilings under the roof's
undersides (16.5 under the drum's 17, 6.6 under the skirt's 7–11, 26 under the stage house's 27, 13.5 under the entrance's 14).

## In the park (rooms, doors, skins)

- **Rooms (25 boxes)**, from 0.17 m (just over the plaza's paving and terracotta inlay, which run on under the lobby and
  must keep their colliders) to 12 m over the roof: the stage house in two (its back at full width, the splay to the
  proscenium), the stalls in two squared to the axis, the rake, the cross-aisle and the foyers in ten wedges round the
  ring (each in two lengths; corners within 96.1 m of the fan's centre and inside its flat sides), the lobby under the
  entrance block. They take out of the walker's world exactly the fan's shell (rim, drum, roof), the entrance block,
  its glass, the stage house and its frieze; the side blocks, wings, fins, yard blocks, canopy and plaza stay.
- **Doors (2):** the glass doors under the canopy (4 × 3.2 m, through the exterior's glass), and the **stage door** in
  the stage house's back wall (1.8 × 2.4 m at the stage's 1.4 m) onto a **loading dock** (u09's dock block) with steps
  down to the service yard. The L1 / L2 doors under the wings' arches lead into the side blocks, not into the hall, so
  they have no interior.
- **Skins:** invisible collider walls 5 cm inside the exterior's rim, the stage house's sides and back and the glass
  front, so a gardener outside stops at the exterior's surface, not 0.5 m into it at the interior's walls.

## Colours and materials (from the photos of the outside and halls of its kind; the inside's own photos weren't found)

Citibanamex blue (#1f5fae) and red for the brand; Horno 3 L's tile mosaic in: warm wood slats on the hall's walls, a
plum fabric drum, a dark ceiling, red carpet, blue seats (red in front), a black stage house, pale terrazzo and white
walls in the lobby and foyers, the exterior's dark green glass.

## The game's spots

Taquilla (vendor), Módulo de información (npc), Salida a la plaza (door), Foto del recuerdo (activity), Acomodador
(npc), Barra (vendor), Mercancía oficial (vendor), Dulcería (vendor), Palco Platinum (seat), Butaca en luneta (seat),
Ingeniero de sonido (npc), Escenario: el zapateado (activity), Ritmo del mariachi (game), Jefa de escena (npc), Piñata
del camerino (pinata), Acceso artistas (door), Carta de Lotería: El Músico (pickup).

## Still [?]

1. The real seat colours and the lobby's finishes (no interior photos found online): ask the user for photos.
2. Whether the boxes (Platinum) and the lounge sit on the cross-aisle as built, or elsewhere.
3. The proscenium's real size (built 20 × 11 m) and whether the stalls are seated or standing by default.
