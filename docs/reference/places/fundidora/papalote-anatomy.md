# Papalote Museo del Niño: the building, part by part (draft)

This is the part list for the **Papalote Museo del Niño Monterrey** (Iñaki Echeverría; opened 2015; LEED Platinum), tier
**L** (see `docs/pinata-buildings.md`). The user (2026-09-29): "Papalote Museo del Niño: underground, with a green
roof"; its extent is **"Naves + roof"**: the two brick naves as its entrance halls, plus the green roof, its skylights and
the sunken courts. The player **walks up onto the green roof** (a lawn, with railed skylights); the naves are solid, and
there's no interior. Every style builds all of **P1–P6** from the shared blueprint
(`src/pinata/prototype/edificios/papalote/blueprint.ts`).

**Status:** the blueprint is written from the user's photos (u01–u20), six web photos and renders (w01–w06), the Esri
satellite and OSM. Its massing (variant I) waits for the user's OK on the layout, and on **the underground question**
(below). The parts still marked [?] are listed at the end.

Confidence tags: **[OSM]** measured from OpenStreetMap (±1–3 m); **[SRC]** stated by a cited source; **[PHOTO]** read off
a photo; **[SAT]** read off the satellite crop; **[?]** a guess.

## Sources

### The user's photos (saved in `images/papalote/`, 2026-09-29)

| File | Viewpoint | What it shows |
|---|---|---|
| `u01-google-satellite-labelled-north-up.webp` | Google satellite, north up, labelled | **The extent.** "Megapantalla IMAX Papalote Monterrey" is the long nave OSM 431291252; "Papalote Museo del Niño – Monterrey" is nave 431291254; the heart-shaped faceted skylight south of it and the thin leaf-shaped one west of the IMAX nave are the museum's roof lights; the round south of the big skylight is "Juegos para niños" (an indoor playground); "Niños CONARTE" (431291250) and "Muscera" (431291255) east of them are other museums. |
| `u05-truly360-ninos-conarte-horno3-behind.webp` | ground (Nov 2018), the plaza east of the naves, looking south-east | Niños CONARTE's grey-brick nave with yellow louvres, Horno 3 behind; a fountain of stepping stones; the red-railed channel on the concrete-and-terracotta paving. Context, not ours. |
| `u06-truly360-papalote-logo-gable.webp` | ground, in front of the museum nave's east gable, looking west | **The logo gable.** Red brick, pilasters, a round-arched black double door, two windows each side, "PAPALOTE · MUSEO DEL NIÑO / MONTERREY" in lime green round the butterfly-kite logo high on the gable; terracotta roof sheets, flagstone paving, a green banner. |
| `u07-truly360-plaza-nave-clerestory.webp` | ground, by the museum nave's north-east corner, looking north | The flagstone plaza; the IMAX nave's long south side with a raised **monitor** along its ridge; **steps and a red rail rising west** between the naves (left); a round planter. |
| `u08-truly360-small-nave-gable-steps.webp` | ground, on the east plaza, looking west [?] | A nave's gable (arched black door, two windows; I read it as the IMAX nave's east gable [?]), wide **concrete steps** at its left rising west, a railed edge over them; concrete squares framed in terracotta bands; the museum nave with its monitor and banner at the right. |
| `u09-truly360-plaza-red-channel-rails.webp` | ground, the east plaza, looking north-east | The **red-railed water channel**: a narrow rill in the paving, low red pipe rails along both sides, red hoops over it; the concrete squares in terracotta bands; a round tree planter and a flag pole; the logo gable at the left. |
| `u10-truly360-ninos-conarte-yellow-side.webp` | ground, the path between Niños CONARTE and the Muscera, looking west | The channel and its rails running on along the path in front of Niños CONARTE; the Muscera's sign. Context. |
| `u11-truly360-2018-construction-toward-horno3-cerro.webp` | ground (2018), west of the museum nave, looking south-east | The museum nave's west gable standing clear on the ground; the **green roof's concrete edges rising from the ground as a ramp** (right); Horno 3 and the Cerro de la Silla beyond. |
| `u13-aerial-naves-orange-roofs-toward-horno3-cerro.png` | aerial, from the north-west, looking south-east | The naves' orange roofs with their monitors, the Centro de las Artes and Niños CONARTE, the Muscera's white box, the white skylight at the right; Horno 3 and the Cerro beyond. |
| `u15`–`u20` interiors | inside | The atrium under a triangulated space-frame glass roof, three levels of white curving balconies, the wood-decked dinosaur court, the Mauriciosaurus under a faceted skylight. |

### Already on disk (renamed; the old names in brackets)

| File | What it is | What it shows |
|---|---|---|
| `r01-render-aerial-from-ssw.png` [`image copy.png`] | render, aerial from the south-south-west | The green roof between the brick naves with orange roofs; the big faceted white skylight (a heart / crescent) over a sunken atrium; the thin boomerang skylight; planted beds and paths over the roof. |
| `r02-render-2011-aerial-from-sw-spiral-tower.png` [`image copy 2.png`] | render (2011, ArchDaily's "papalote-aereo") | An early scheme: a flat skylight and a curved one, and a **spiral lattice tower** (never built). |
| `r03-render-2011-court-looking-se-cerro.png` [`image copy 3.png`] | render (2011, ArchDaily's "exterior1-con-cerro"), looking south-east | An early scheme: a sunken court with water channels, a ramp down, a skylight strip of glass bays, a nave at the court's edge, the tower. |
| `p01-museo-east-gable-logo.png` [`image copy 4.png`] | photo, the museum nave's east gable | The logo gable (as u06), by day, with its plaza. |
| `i01-atrium-space-frame-apatosaurus.png` [`image.png`] | photo, the atrium (Wikimedia Commons, "Papalote Museo del Niño en Monterrey.jpg", Agencia Informativa Conacyt, CC BY 4.0, 2018) | The atrium under the space-frame glass roof, balconies, the Apatosaurus. |
| `i02-mauriciosaurus-under-faceted-skylight.png` [`image copy 5.png`] | photo, interior | The marine reptile under a faceted diamond-grid skylight. |
| `i03-mauriciosaurus-skylight-balconies.png` [`image copy 6.png`] | photo, interior | The same, from below. |
| `i04-atrium-apatosaurus-sandpit.png` [`image copy 7.png`] | photo, interior | The atrium's sandpit and the space frame. |
| `satellite-esri-z19-north-up.jpg` | Esri World Imagery z19 (0.27 m/px), north up, centre 165 m W / 70 m N of Horno 3, ±80 m, OSM buildings in red, 10 m ticks | The plan: the naves, the two skylights, the lawn and beds, the court, the round. |

### Web (downloaded 2026-09-29)

| File | Size | Source | What it shows |
|---|---|---|---|
| `w01-drone-from-ne-looking-sw.jpg` | 160 KB | Vitro Architectural Glass, project page (<https://projects.vitroglazings.com/papalote-museo-del-nino-monterrey>, image "sequence 0100280517still001.jpg"), resized to 1000 px through images.weserv.nl | **The built roof from a drone**, north-east of the museum nave looking south-west (Casa Rosa at the top): the big skylight nearly flat and triangulated on a **white rim that stands ~2 m over a grass bank** on its south-east; the gravel yard between it and the nave; the leaf skylight in the lawn; white winding paths with rails, planted beds; the court between the naves' west ends with white walls and a **white fin with the butterfly logo**; the Juegos round (a red drum with a planted middle in a radial pink-and-white plaza) and the red channel. |
| `w02-big-skylight-from-nw-looking-ese-horno3.jpg` | 88 KB | Vitro (as above, "…Monterrey 4.jpg") | The big skylight at eye level: **flat triangulated glass**, a light stone border ~1 m wide, flower beds, a **steel railing** round it; Horno 3 (left) and the Cerro (right): it looks east-south-east. |
| `w03-leaf-skylight-from-n-looking-se-cerro.jpg` | 121 KB | Vitro ("…Monterrey 3.jpg") | The leaf skylight: a **faceted glass hump** (~0.6–1 m) in a pale stone surround; the roof's railings and paving beyond; the Cerro de la Silla: it looks south-east. |
| `w04-render-2014-aerial-from-ssw.jpg` | 174 KB | ArchDaily 2014, "Museo del Niño, Papalote Verde Monterrey / Iñaki Echeverria" (<https://www.archdaily.com/es/750596/>) | The late scheme, as built: the heart skylight and the leaf, the roof garden, the white court by the IMAX nave. |
| `w05-sections-2011.jpg` | 120 KB | ArchDaily 2011 (<https://www.archdaily.com/es/02-104201/>), "corte-papalote" | Three sections: the lawn **flush with the park** over two to three levels underground (~16 m), a skylight bulging ~2–3 m over the lawn, a court sunk beside the naves, a water mirror. |
| `w06-skylight-section-transsolar.jpg` | 80 KB | Transsolar (<https://transsolar.com/projects/monterrey-papalote-verde-museum>), graphics 1 | The skylight's section: two floors under the roof slab, the glass envelope rising from the lower floor and curving over the roof edge, a **railing** at the roof's edge by it. |

- **Facts [SRC]:** 16 m underground to the auditorium; ramps, stairs and lifts (El Financiero, "Museo Papalote ahorrará energía con techos verdes"); site 9,908 m², built 8,886 m², permanent exhibition 2,575 m², **gardens 3,314 m²** (El Financiero, "Abre Papalote Museo del Niño sus puertas"); a double-layer glass dome with an outer membrane; LEED Platinum (Vitro, Transsolar); the roof garden represents Nuevo León's ecoregions, with the UANL; restored brick naves, new building mainly underground (ArchDaily, Designaholic). Papalote says it stands "justo frente a Niños CONARTE, Museo de Cera y junto a la Cineteca" (papalotemty.org.mx).

### OSM and the park data

- **Node 3786619600** (`tourism=museum`, "Papalote Museo del Niño"), park **(−20.9, 499.2)** (181 m W, 51 m N of Horno 3), on the big skylight. No footprint.
- **Way 431291252** (`building=yes`): the **IMAX nave**, 52.9 × 13.5 m, bearing 108.5°, area centroid park **(−13.3, 440.5)**.
- **Way 431291254** (`building=yes`): the **museum nave**, 34.5 × 13.6 m, bearing 109.2°, centroid park **(−3.1, 477.3)**.
- **Way 431291255**: the **Muscera** (wax museum), park (27…64, 480…504), grey roof. **Way 431291250**: **Niños CONARTE**, park (34…98, 451…486). Not Papalote's (u01, the user): they stay park buildings.
- **Way 90091052** (`amenity=fountain`, `natural=water`, r 7.8 m) at park (2.4, 542.4), inside footway ring 90091063 (r ≈ 13.7): this is the **Juegos para niños** round (u01), not a fountain: Papalote's (the user). `park.json` draws it as water today.
- **Way 718973976** (`leisure=garden`, "Jardín de Especies Nativas"): its east lobe (park x −52…+7, z 448…534) is Papalote's roof garden; its inner edges trace the two skylights. The Jardín proper is west of footway 91115418; the roof stops 1.5–4 m east of that path.
- **Footways:** 91115410 runs straight west between the naves along the IMAX frame's v ≈ 18.5 m, from the east plaza to the junction by the Jardín (−49, 448): the ramp and the roof path. 30988097 is the walk from the round north-north-east to the east plaza. 91115398 (south of the Centro de las Artes I) is **the boundary with the artes landmark**: nothing of Papalote's north of it. 91115418 and 91115360 skirt the roof's west.
- Way 551744924 (a small fountain north-east of the IMAX nave) is the park's.

## Where things are

**Frame (`info.ts`):** the origin is park **(−10, 490)**, the middle of the whole; x east, z south, ground 0. The
blueprint writes plan points in park coordinates, or in the IMAX nave's frame `uv` (u along the naves, bearing 108.5°,
from its centroid; v across them, southward): the IMAX nave spans u ±26.45, v ±6.75; the museum nave u 4.1…38.6,
v 24.9…38.4 (18.2 m between them).

### Around it (the satellite)

- **West:** footway 91115418 (the Jardín's east edge), 1.5–4 m outside the roof's foot.
- **South:** the Juegos round's plaza (r 17 m) and the paths radiating from it.
- **East:** the walk (30988097, ~7 m of paving), the Muscera, Niños CONARTE.
- **North:** footway 91115398 and, beyond it, the Centro de las Artes I (the artes landmark).

## The parts (as built in the blueprint)

### P1 · The naves

- **The IMAX nave** (Megapantalla IMAX): a brick hall on OSM 431291252, **eaves 8 m**, a monitor 5.2 m wide along its
  ridge (u07, u13), ridge **12.3 m** [PHOTO, ?]. Terracotta roof sheets (four per nave), 6 cm over the hall, 0.4 m past
  the eaves and 0.3 m past the gables, the monitor's two lapping 0.1 m past its ridge.
- **The museum nave:** brick on OSM 431291254, eaves **6.8 m**, monitor 4.8 m wide, ridge **11.1 m** (u06: the door
  3.3 m, the gable's corners 7 m, its peak 10.5 m) [PHOTO].
- **The logo** on the museum nave's east gable, 6.1 m up, 5.2 × 4.2 m (u06, p01).

### P2 · The green roof

- **The lawn plateau**, 2,230 m² at **2.0 m** (the underground answer, option A below), round the skylights.
- **Banks** down to the park's paths on the west, south and east: 15 stretches of two planar triangles each, from a
  0.3 m kerb at the foot to the plateau's crest, **13–20°**. On the south-east the crest runs under the big skylight's rim,
  so the rim's white face stands over the bank (w01).
- **Parapets** where the plateau drops 2 m to the court and the forecourt: white walls 1.1 m over the roof (w01's white
  walls), five of them.
- **The roof path** (OSM 91115410 on the roof): 3 m wide, 0.15 m over the lawn, from the ramp's head west to the west bank.
- **The gravel yard** between the big skylight's notch and the museum nave (the drone, the satellite), and a **white vent
  wall** south of the nave's west end (the drone: a white wall with round vents).

### P3 · The skylights

- **The big skylight** [SAT]: a heart, **45 × 28 m**, its notch round the gravel yard, over the atrium (i01, u15–u20);
  nearly flat triangulated glass (w02) 0.3 m over a white **rim** 0.8 m wide and 0.45 m over the lawn, **railed**.
- **The leaf skylight** [SAT]: **22 × 9 m**, its point to the north-west, a faceted hump (w03) 0.6 m over its rim, railed.

### P4 · The court and the ramp

- **The court** between the naves' west ends [SAT]: at ground level (option A), **u −17…0, v 6.5…16.5** (17 × 10 m),
  a planted bed, walled by the plateau's parapets on its west and south; the **white fin** (6 m tall) at its east side
  with the butterfly logo facing east (w01).
- **The ramp:** along OSM's footway, 4 m wide, from the plaza (0.16 m) west up to the roof (2.0 m) over 13.8 m (**7.6°**;
  the photos show steps, u07, u08), its parapets rising with it.
- **The forecourt** west of the museum nave's west gable, at ground level (u08, u11), walled by the plateau on its west
  and south.

### P5 · The plazas

- **One paving** (0.1 m): between the naves, round their east gables to the **east plaza** (flagstone by the gables,
  concrete squares in terracotta bands further out, u07–u09), out to footway 91115398, Niños CONARTE and the Muscera, and
  **the walk** down to the round, joining the banks' foot.
- **A round planter** by the logo gable (u07, u09).
- **The red channel:** a rill from the Juegos drum across its plaza and up the walk to the east plaza, **low red rails**
  along both sides and **five red hoops** (u09, u10; the satellite's red line).

### P6 · The Juegos para niños round

- A **round plaza** of 17 m (radial pink-and-white paving), a **blue ring** of 10.5 m, the **red drum** (r 7.8 m, 1.2 m)
  and its **planted oculus** (r 2.6 m) (w01, u01, the satellite; OSM 90091052).

### Not part of Papalote

- The **spiral lattice tower** of the 2011 renders: never built (not in w01, u13 or the satellite).
- The Jardín de Especies Nativas west of footway 91115418 (flora); the fountain 551744924; Niños CONARTE and the Muscera;
  the Centro de las Artes north of footway 91115398.

## The underground question

The real museum is 16 m down: its atrium, its courts and its ramps sink below the lawn, which lies flush with the park
(w05). A landmark can't cut the park's ground today, and I haven't changed the park or the kit. The options:

- **A. A raised roof (built).** The lawn is a plateau 2 m up with gentle banks down to the park's paths; the court and
  the forecourt stay at ground level between its parapets and the naves, so they read as "sunken" by 2 m. The skylights
  stand on their rims over the lawn. It's faithful to the drone on the south-east (the rim's white face ~2 m over the
  bank) and to u11 (the roof's edges rising from the ground), it needs no park or kit change, and it's fully walkable
  today. It loses the courts' depth (2 m, not 8–16 m) and the roof sits 2 m over the park instead of flush.
- **A+. A higher mound (3–4 m).** Deeper courts, but the banks get twice as long (they'd reach past the park's paths on the
  west, where only 2–4 m is free), and the naves' walls get buried deeper.
- **B. Sunk courts (a park, kit and walk change).** The lawn flush with the park, and the court (and a view down through
  the skylights) cut 6–8 m below y 0. It needs: the kit's check to allow parts below the ground inside a declared cut;
  the park's ground mesh and its near plane to open a hole there; the walk world's ground slab (one slab at y 0) to
  leave a hole; the far version and the impostor to draw below 0. The most faithful, and the most work, across shared
  files.
- **C. Painted depth.** A with a dark "well" painted into the court floor and the skylights' glass (a style's job).

**My recommendation: A now** (it's built and walkable), with **C** in the style round, and **B** later only if the user
wants to walk down into the courts or look down into the atrium.

## For the walk test (later, at the walkable step)

The walker must prove:
- **Up onto the roof** from every side: the west bank from footway 91115418 (and from the path junction by the Jardín
  onto the roof path), the south bank from the round's plaza, the east bank from the walk, and the ramp from the plaza
  between the naves; and back down each.
- **The ramp** up and down at 1× and 8×, between its parapets, and its foot's 6 cm step off the paving.
- **The parapets** block walks and jumps off the plateau into the court and the forecourt (a 2 m drop), and the
  skylights' railings keep the walker off the glass (a flood fill from the plateau must never reach a glass deck).
- **The kerbs:** the banks' 0.3 m foot, the roof path's 0.15 m and the rims' 0.45 m (railed) are stepped or blocked as
  meant.
- **The court and the forecourt** are reachable at ground level (from the plaza, along the museum nave's north side) and
  nowhere else; nothing traps the walker in the gap between the ramp's south wall and the museum nave (4.4 m).
- **8× sprints** over the banks' triangle seams, with no snagging and no tunnelling under a bank.
- **The Juegos drum** (1.2 m) blocks; its plaza and the red channel's rails and hoops (0.45 m and 0.95 m) are walked
  round or stepped as the pipes' colliders make them.

## From the garden

The garden (park (0, 0)) is **490 m north** (bearing 359° from the building). From home you look south over the trees at
the **IMAX nave's long north side** (12.3 m at the monitor's ridge) and the museum nave's roof behind it; the roof (2 m),
its skylights and the round are out of sight. It's past the near range, so the garden sees the far version: the naves'
brick and terracotta and their monitors carry the silhouette.

## Still [?], for the user's check

1. **The underground question** (above): A, A+, B or C?
2. **The access to the roof:** the photos show **steps** rising west between the naves (u07, u08); the blueprint has a
   ramp there (walkable; a style can draw steps on it). Steps or ramp? And are there more ways up (w01 shows white paths
   with rails winding down to the court)?
3. **The court's depth and shape:** the satellite shows white walls and a planted floor between the naves' west ends; how
   deep it is and whether the fin with the logo stands there are read off one drone still.
4. **The heights** of the naves (IMAX eaves 8 m, museum eaves 6.8 m) and their monitors, from u06 and the drone.
5. **u08:** I read it as the IMAX nave's east gable with the steps at its left; it could be the museum nave's west gable.
6. **The big skylight's east lobe:** a tree hides its east edge in the satellite (x ≈ +5 m in park terms is a guess).
7. **The Juegos round:** the drum's height (1.2 m) and whether its top is a roof or glass.
