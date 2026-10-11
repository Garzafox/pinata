# Arena Monterrey: the interior

The inside of **Arena Monterrey** (key `arena`, the shell in `arena-anatomy.md`), built as
`src/pinata/prototype/edificios/arena/interior/` and seen at
`http://localhost:3003/prototype/edificios?b=arena&inside=1`. In the game this is where the **card PvP arena** will be
(Hearthstone-style duels with Lotería decks), so the floor works as both Fuerza Regia's basketball court and a duel stage.

Confidence tags: **[SRC]** a cited source says so; **[CHART]** read off the zone lists that ticket sellers publish
for the seating chart; **[SHELL]** forced by the exterior's measured shell; **[?]** my guess, shaped by how arenas of
this size are laid out.

## Sources

- **Wikipedia (EN), "Arena Monterrey"** (<https://en.wikipedia.org/wiki/Arena_Monterrey>): opened 27 November 2003, **17,599** seats, used for concerts, shows and indoor sports [SRC].
- **Wikipedia (ES), "Arena Monterrey"** (<https://es.wikipedia.org/wiki/Arena_Monterrey>):
  - architect **Grupo Maiz Mier**;
  - "up to 17,599 people seated";
  - the floor's surface "depends on the event";
  - about 3,300 parking spaces of its own [SRC].
- **es-academic's copy of the ES article** (<https://es-academic.com/dic.nsf/eswiki/102200>):
  - its levels are **Cielo, Oro, Platino, General, Administración, Sótano and Cancha**;
  - it has a **palcos (suites) area** [SRC].
  - So the event floor (Cancha) and the service level (Sótano) lie under the plaza [?].
- **Arena Monterrey, "Suites"** (<https://www.arenamonterrey.com/suites>): two suite types, each with private bathrooms, bar stools facing the stage, a lounge, a kitchenette and a minibar [SRC]:
  - **Suite Oro**, for 12 people;
  - **Suite Platino**, for 22 people.
- **The zone lists** (colour-coded seating chart):
  - nts edomex, 2023 (<https://ntsedomex.com.mx/2023/08/03/mapa-arena-monterrey-eventos-donde-comprar-boletos-capacidad-160494/>);
  - mtyconciertos, 2013 (<https://mtyconciertos.blogspot.com/2013/09/zonas-del-arena-monterrey.html>).
  - The zones and their colours [CHART]: **Platino** yellow, **Oro** pink, **Plata** sky blue, **Cancha General** purple, **Butaca** light green, **Luneta** red, **Luneta Especial** orange, **Preferente** dark blue, **Balcón** dark green.
- **La Lista, Megadeth 2026 prices** (<https://la-lista.com/entretenimiento/megadeth-en-arena-monterrey-2026-precios-de-boletos-en-superboletos-para-monterrey-mapa-de-zonas-y-asientos>):
  - Preferente is the dearest of the fixed tiers, then Luneta, then **Balcón**, the cheapest, at the top [SRC].
  - Fans' clips describe the Balcón as steeply raked ("hay como una inclinación"; <https://www.tiktok.com/discover/asientos-balcon-arena-monterrey>).
- **LGZ Arquitectura, the interior remodel** (<http://www.lgz.com.mx/arq_are.html>, from the anatomy): 3,670 m² of corridors and **four large lobbies, one at each corner** (the glass drums) [SRC]. The drums carry the "ENTRADA BALCÓN" boards, so the balcony's stairs rise in them [SRC, anatomy photo 2].
- **Fuerza Regia** (<https://en.wikipedia.org/wiki/Fuerza_Regia_de_Monterrey>): the LNBP team that played at the Arena. Its 2026 home games are at Arena Mobil, but the brief keeps their court here as the game's.
- I found no text description of the seating chart itself; the map is an image on the ticket sellers' pages. Its zones,
  their colours and their prices give the bowl's order:
  - the floor (Platino, Oro, Plata, Cancha General);
  - a lower ring (Luneta, Luneta Especial, Preferente);
  - the suites (Palcos);
  - the upper ring (Balcón).

## The real interior, in short

- **A bowl of two tiers round a rectangular floor.** The lower ring (Luneta round the ends, Preferente along the sides) rises from the floor's edge. A ring of glass-fronted suites stands behind its top, and the steep Balcón climbs over the suites to just under the roof [CHART, SRC].
- **The floor** is about 60 × 30 m [?]:
  - for basketball, the court (28 × 15 m) sits in the middle with courtside seats;
  - for concerts, the stage stands across one end and the floor fills with seated zones (Platino, Oro, Plata) or standing room (Cancha General) [CHART].
- **A centre-hung video board** hangs over the floor from the roof trusses, with **LED ribbon boards** on the balcony's fascia [?, usual for arenas built in 2003].
- **The way in:**
  - the Taquilla is a booth outside the west glass;
  - the doors on the west front lead into the lobby and the concourse ring, with food stands, bars and the official shop;
  - the four corner drums hold the stairs up to the Balcón [SRC].

## As built: fitted to the shell (the arena's frame, `../info.ts`)

The vault spans 122.7 m north–south. Its soffit is 26.2 m high at the crown but only 15.9 m at v ±39 and 5 m at
v ±54 [SHELL], so the bowl is a compact rounded rectangle and everything stays at least 0.3 m under the soffit (the
blueprint's own `insideShell` rule). The stage's ground is the lawn at y = 0, so the floor can't sink below grade the
way the real Cancha and Sótano do. **The floor is at grade, and the bowl rises from it.**

| Zone | Where (t: metres out from the floor's edge) | Level | What's there |
|---|---|---|---|
| Floor (Cancha) | u −29 … 31, v ±16 (8 m corners) | 0.16 m | event floor; Fuerza Regia's court; the card-duel dais and table at centre court; the stage at the east end; Platino chairs at the west end; hoops; the scorer's table |
| Lower bowl | t 1 … 10.6 | 1.0 → 5.2 m | 12 rows (0.80 m treads, 0.35 m risers, 24°); Preferente blue on the long sides, Luneta red round the ends and corners; a 1 m dasher with an LED ribbon |
| Suites ring | t 10.6 … 14.2 | 5.3 m | the cross-aisle (carpet blue) round the whole bowl; the suites' glass fronts at t 14.2 |
| Balcón | t 14.2 … 23.55 | 7.9 → 12.4 m | 11 rows (0.85 m treads, 0.45 m risers, 28°), green; a parapet with an LED ribbon over the suites; its top row 2.8 m under the soffit on the long sides |
| Concourse | glass to the bowl's back (west, u −61.7 … −52.9); the long sides out to v ±54; backstage at the east | 0.1 m | stands, bars, shop, taquilla, papel picado, a Lotería mural on the bowl's back |

How you get round:

- **The way in:** the west glass on the plaza's middle line (the Taquilla's side). The spawn is just inside it, facing east down the **event tunnel**. The tunnel is 7 m wide and runs straight through the bowl onto the floor, under a railed span of the suites ring.
- **Vomitories:** two on each long side (u −8 and 10). Their flights climb from the side concourses up through the Balcón to the suites ring at 5.3 m.
- **The lower bowl** is walked down from the ring.
- **The Balcón** is reached by six railed aisle flights (two on each long side's outer pieces, one in its middle, at s −14.5, 0 and 14.5). Each climbs from the ring's back up a notch in the rows to a level landing among the seats.
- **The stage** has a railed flight from the floor at its north-west.

## Spots

| Spot | Kind | Where |
|---|---|---|
| Entrada poniente | door | the west glass, the way in |
| Taquilla | vendor | booth inside the west glass, north of the doors |
| Acomodador | npc | the tunnel's mouth on the west concourse |
| Tienda oficial | vendor | kiosk on the west concourse, south |
| Tacos al pastor, Elotes y esquites, Aguas frescas | vendor | the north concourse (Hot dogs y nachos, Dulcería and Bar mirror them on the south) |
| Escaleras a Palcos y Balcón | door | a north vomitory's foot |
| Escaleras al Balcón | door | the middle Balcón flight's foot on the north ring |
| Mesa de duelo | game | the card table on the dais at centre court |
| Tiro libre | game | the west free-throw line |
| Locutor | npc | the scorer's table, south touchline |
| Regio, la piñata mascota | pinata | the floor's south-west corner, by the turning star piñata |
| Escenario | activity | on the stage |
| Asiento · Sección 104 | seat | lower bowl, north side, row 4 |
| Palco Platino | seat | the south ring, before a suite |
| Boleto perdido | pickup | the Balcón's top row, east end |
| Carta de Lotería: El Corazón | pickup | the Balcón's top row, north side, west of the middle |

## What moves, and what's printed

- **What moves:** a giant Lotería card (El Corazón / La Estrella) turns over the duel table, and the star piñata mascot turns on its pole. Both use the spin contract.
- **The video cube** is a ceiling, hidden from above. Its four faces are crisp prints: the score, "DUELO DE CARTAS" with two Lotería cards, the piñata cam, and ARENA MONTERREY. LED rings run round it.
- **One canvas atlas:** the court, the board game on the table, the LED ribbons, the stage's LED wall, the stands' boards, Fuerza Regia's banners, the section signs and the Lotería mural are all prints on it.

## Departures from the real thing

- **The floor is at grade** (the real Cancha is below the plaza), and the bowl is smaller than 17,599 seats would need. Both come from fitting it under the vault's low flanks with the stage's ground at y 0 [SHELL].
- **The Balcón is reached from the ring by aisle flights.** The real one is reached from the corner drums' stairs. The drums are outside the interior's shell (the glass end walls), so the way up is inside the bowl.
- **Cut-out people:** 340 sampled over the lower bowl's front eight rows, plus the Platino chairs, the suites, the dais and the concourse: about 620 in all, not 17,599.

## In the park

The interior is drawn inside the landmark within 160 m. The zone's walker swaps the exterior's colliders for the
interior's (`interior/park.ts`), and the exterior is cut away while the gardener and the camera are inside
(`interior/cut.ts`).

- **Rooms:** five boxes stepped under the vault like its section, all between the glass end walls (0.05 m inside the exterior's glass).
  - They reach v ±56.5, ±50, ±38, ±24 and ±10 from the middle line.
  - Each rises from the floor to 12 m over the vault's outer surface at its edge, so the follow camera over the roof still counts as in. The middle box tops out 12 m over the 28 m crown.
  - They stay short of the vault's feet, so its kerb fences at v ±61 stay. The vault's own solid (its arch from glass to glass) has its middle in them and gives way to the interior. Its leaning end pieces over the plazas are outside them and stay.
- **Doors:** the four glass doorways, 3.5 m wide and 3.2 m tall, either side of each front's Taquilla booth and canopy posts:
  - west: Puerta 1 at v −8.6 … −5.1 and Puerta 2 at v 12.2 … 15.7;
  - east: Puerta 3 and Puerta 4 at the same v.
  - Each door box stands on the threshold, 2.4 m deep through the exterior's glass line, from 0.12 m up so the plaza's paving keeps its collider.
  - The interior's glass walls are solid but for the doorways. Each doorway has a dark frame, an ENTRADA · PUERTA board over it, and a threshold slab from the floor out to the glass line, flush with the paving.
- **The way in:** the spawn and the "Entrada poniente" spot are at Puerta 1. The "Entrada oriente" spot is at Puerta 4, on the east plaza by the park's gate.
- **Not doors:** the corner drums (the real Balcón entrances) are outside the glass and stay solid exterior.
