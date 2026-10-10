# Grúa Portal: the gantry crane and its plaza, part by part (draft)

This is the part list for the landmark `grua`: the **Grúa Portal**, the park's official *Valor Histórico* #14 ("an
imposing steel crane that moved materials and ingots in the old foundry, linked to the blast furnaces", the official
map), a big rust-red **gantry crane** on display on a paved plaza **south-east of Horno 3**, by gate A7. Tier **N/L**
(machinery, one look); the player **walks round it and over its plaza only**: no climbing (its stair is the crane's own,
shown, fenced off in life). Everything comes from the shared blueprint
(`src/pinata/prototype/edificios/grua/blueprint.ts`, frame in `info.ts`).

**Status:** blueprint written from four web photos (w01–w04), the Esri satellite and OSM; massing (variant I) shown,
then styled straight in Horno 3 L's mosaic (variant L, "Mosaico", 2026-10-10: the user's "apply the texture to all of
them"), the open questions kept at the blueprint's defaults (no grab bucket). No photos from the user yet. Open
questions at the end.

Confidence tags: **[OSM]** measured from OpenStreetMap / `park.json` (±1–3 m); **[SAT]** read off the satellite crop
(0.269 m/px); **[PHOTO]** read off a photo; **[SRC]** stated by a cited source; **[?]** a guess.

## What the brief also asked: the two prisms west of Horno 3

The brief named two OSM buildings just west of Horno 3 still standing as 8 m prisms. **Both are Horno 3's own parts,
already in its blueprint**, so this landmark doesn't build them (one owner per part):

| OSM way | park (x, z) | What it is | Owner |
|---|---|---|---|
| 532336754 | (104.5…146.9, 568.9…587.5), 560 m² | Horno 3's **entrance pavilion** (OSM's south-west annex): `horno3/blueprint.ts` `entrance`, the box (−55…−19, 19…37) in Horno 3's frame, with the "horno³" sign and banners on its south face | Horno 3 |
| 682794960 | a 19-point circle, r 15.7 m, centre (113.3, 548.8), 777 m² | Horno 3's **round garden roof** (the sunflower skylight in the green roof): `horno3/blueprint.ts` `disc` at (−47, −1), r 15 | Horno 3 |

(Horno 3's frame is its hero's area centroid, park (160.0, 550.0).) In the park both prisms are already dropped:
`parque/load.ts` covers every non-city, non-hero building with most of its corners inside a placed landmark's plan, and
Horno 3's plan (park x 88…223, z 487…610) takes in both whole. So the Grúa Portal is **one site** (no `sites` needed):
G1 the crane, G2 its plaza.

## Sources

### Saved in `images/grua/` (downloaded 2026-10-10, the Commons 1280 px thumbnails)

| File | Source | Viewpoint (checked) | What it shows |
|---|---|---|---|
| `w01-from-sw-looking-n.jpg` | Wikimedia Commons, [File:Parque Fundidora Noviembre 2024.jpg](https://commons.wikimedia.org/wiki/File:Parque_Fundidora_Noviembre_2024.jpg) (CC BY 4.0, Dzo22; original 3024 × 4032) | ground, the plaza's south-west, looking **north** up the plaza: Horno 3's furnace and its stoves behind on the left (the stoves right of the furnace = east), El Lingote's sign under them, the park road in the foreground. 6 Nov 2024 16:25, the sun in the south-west behind the camera: front-lit | **The crane.** The girder: two side lattice girders under a grated walkway with railings, its **south end overhanging** toward the camera well past the near legs; the **legs**: tapered lattice legs, wide under the girder, narrowing to **concrete pads**; the far (north) frame's two legs, the girder ending just past them; a small **operator's platform** with railings under the girder at the near east leg and the **grab bucket** hanging beside it; dark **wheel trucks** at the north-east foot; the plaza's **west retaining wall** (left) and **east bench** (right). |
| `w02-under-girder-night.jpg` | Wikimedia Commons, [File:Parque Fundidora por la noche - 4.jpg](https://commons.wikimedia.org/wiki/File:Parque_Fundidora_por_la_noche_-_4.jpg) (CC BY-SA 4.0, ProtoplasmaKid; original 1536 × 2048) | ground, under the girder, looking along it (the gate's canopy and its two pylons at the end: probably **south** toward gate A7) | The girder's underside: the walkway's grating, the side girders' bracing, the **trolley** hanging in the span, the far leg frame (two lattice legs with K-bracing), a railed platform on the left; in the foreground a **low lattice tie** across between a frame's feet [?: or a fence]. |
| `w03-from-ne-looking-sw-night.jpg` | Wikimedia Commons, [File:Steel mill Fundidora Park.jpg](https://commons.wikimedia.org/wiki/File:Steel_mill_Fundidora_Park.jpg) (CC BY 2.0, Pato Garza, 27 Mar 2008; original 2228 × 2738) | ground, **north-east** of the crane looking south-west/west: Horno 3 behind it on the right, its skip bridge falling to the left (south), El Lingote's terrace lit | The girder side on (its bays of N-bracing), one leg frame on the left (south) with the girder overhanging past it, and the **stair**: a zig-zag up the leg's east face to a platform under the girder, a caged ladder by it. |
| `w04-overhang-end-horno3.jpg` | Wikimedia Commons, [File:Horno 3 - panoramio (3).jpg](https://commons.wikimedia.org/wiki/File:Horno_3_-_panoramio_(3).jpg) (CC BY-SA 3.0, JavierDo, Oct 2013; original 4000 × 3000) | ground, south-east of Horno 3 by the crane's north end, looking north-west at Horno 3 | The girder's **north end** at the left edge: the box lattice ending in a railed frame. |
| `satellite-top.png` | Esri World Imagery, z19 tiles (`server.arcgisonline.com/.../World_Imagery/MapServer/tile/19/{y}/{x}`, tiles x 116091–116097, y 223426–223432), stitched, north up, 0.269 m/px, scaled and checked by OSM's 62.5 m crane and the plaza ring | straight down; a morning image (shadows fall west-north-west) | The rust girder 62 m long at bearing 353.5°, its **shadow** west of it (the walkway's slats and the frames), the wider middle stretch (~34 m) where the legs stand; the plaza's paving down to the road; the west wall and the east bench strips. |
| `massing-drone.png` | the satellite crop (left) and the massing's drone shot straight down in the same frame (right) | | See "the drone check" below. |
| `massing-from-sw.png` | the massing from w01's viewpoint | | |

**Not found:** no photo from the east side in daylight, none of the west legs close up, no drone oblique, no source for
the crane's maker, date, span or capacity. The user's own photos (any side, the stair, the trucks) would settle most of
the [?] below.

### Text

- Official map, hotspot p14 "14 — Grúa Portal", group Valor Histórico, access A7, lot E7 (parquefundidora.org/mapa,
  the page's embedded `locations` JSON) [SRC]. A UANL book counts "diez grúas, una grúa puente" among the park's 155
  pieces [SRC, unspecific].

### OSM and the park data

- **Way 1262980996**, `historic=monument`, `name=Grúa Portal`: a 10.1 × 62.5 m rectangle, 630 m², long sides at
  bearing **353.5°**, centroid park (232.9, 618.4) [OSM]. Not a building: it isn't in `park.json`'s `buildings`.
- **Way 1262980997**, `highway=pedestrian` area: the plaza, park (215.1…250.8, 594.2…663.7), also `park.json`'s
  `plaza` area [OSM]. Footways run round its edges and down to the loop.
- The park loop (`park.json` path 11, 5 m asphalt, "Boulevard Acero"), south of the plaza: centreline from (322.4,
  663.3) to (168.2, 680.5) [OSM]. **Note:** in the satellite the road runs ~6 m north of that centreline (the plaza's
  south tip meets the road at z ≈ 663 in the image).
- Horno 3's ground paving ends at park x 209.5 (its plaza) and z 579 (its east plaza): 5.5 m clear of this plaza.

## Where things are

### The frame

Origin park **(236.0, 618.0)**, the crane's centre (info `ORIGIN`). The crane's frame: **u** along the girder (bearing
353.5°, toward the north end), **v** across (bearing 83.5°, toward the east side). OSM puts the crane's centre at x
232.9; the satellite's rust girder top at 239.8 and its shadow at 228: the top leans east in the image and OSM traced
between. w01 puts the east legs ~2–3 m inside the east bench, so the crane stands at x 236 [OSM/SAT/PHOTO, ±2 m].

### Orientation (the evidence)

- The girder runs along the plaza (both at bearing 353.5°) [OSM, SAT]; w01 looks north up it with Horno 3 behind (the
  stoves east of the furnace, as Horno 3's blueprint has them), the sun behind the camera in the south-west.
- w03 sees the stair from the north-east (Horno 3 to the right, its skip bridge falling left = south), so the stair is
  on the **south-east** leg's east face.
- The satellite's wider middle stretch is 34 m long, centred on the girder: the leg frames stand at u ±15.5, the girder
  overhanging ~15.7 m at each end [SAT, ±2 m]. w01's long south overhang agrees.

### The grounds (the satellite, `park.json`)

- The plaza is OSM's pedestrian ring, its south edge run out to the loop's north kerb (centreline less 2 m), per the
  brief's paving rule: ~7 m further south than the paving in the image, because `park.json`'s loop lies south of the
  real road.
- The **west retaining wall** 2 m inside the west edge, turning along the south-west edge (the satellite's light strip
  with its shadow line; w01's wall with a grass bank behind) [SAT/PHOTO].
- The **east bench**, a long low concrete block 43 × 2.4 m, 1.6 m from the east legs [SAT/PHOTO].

## The parts (as built in the blueprint)

46 parts. Heights from w01 (the near leg against a visitor beside it: ~13 m to the girder) [PHOTO, ±15 %].

| Group | Part (ids) | Size, place | Tags |
|---|---|---|---|
| G1 | girder: two side lattice girders (`girder-w`, `girder-e`) | 62.5 m long, 4 m deep, 0.8 m wide, 9.2 m apart (centres v ±4.6), from 13.5 to 17.5 m up | [OSM] length/bearing, [PHOTO] depth/height |
| G1 | walkway deck (`girder-deck`), grating, railings all round | 62.5 × 10.6 m, 0.1 thick, top 17.6 m | [PHOTO] |
| G1 | ties across the girder's bottom (`girder-tie-s/sl/m/nl/n`) | at both ends, over each leg frame, the middle | [PHOTO w02] |
| G1 | four lattice legs (`leg-sw/se/nw/ne`) | 4.4 m along u × 1 m across, from 1.4 to 13.5 m, under each side girder at u ±15.5 | [SAT] place, [PHOTO] form |
| G1 | knee braces (`knee-*-s/n`), 8 | from each leg's sides at 9 m to the girder 5 m along u from the leg: the legs' taper | [PHOTO w01] |
| G1 | wheel trucks (`truck-*`), 4 | 3.6 × 1 × 1.2 m on the pads | [PHOTO w01, ?] |
| G1 | concrete pads (`pad-*`), 4 | 4.4 × 0.4 × 1.6 m | [PHOTO w01] |
| G1 | sill ties (`sill-tie-s/n`) | a 1 m lattice across between each frame's trucks | [PHOTO w02, ?] |
| G1 | trolley (`trolley`) | 3 × 1.4 m, across between the side girders' bottoms at u −6 | [PHOTO w01/w02, place ?] |
| G1 | operator's platform and cab (`cab-deck`, `cab`) | 3.4 × 2.6 m at 11 m, off the south-east leg's inner face; cab 2.4 × 2.2 × 1.9 m | [PHOTO w01, ?] |
| G1 | stair (`stair-flight-1…4`, `stair-landing-1…4`) and ladder (`stair-ladder`) | four 43° flights in two lines up the south-east leg's east face, landings at each end of the leg, the top one at the girder's underside; the ladder to the walkway's edge | [PHOTO w03, form ?] |
| G2 | plaza (`plaza`) | OSM's ring to the loop's kerb, 0.1 m | [OSM] |
| G2 | west retaining wall (`west-wall`, `west-wall-sw`) | 0.9 m high, 0.4 thick, 40 m + 14 m | [SAT] |
| G2 | east bench (`east-bench`) | 43 × 0.6 × 2.4 m | [SAT] |

**Not built:** the grab bucket under the trolley (it would hang in the air; a style can hang it from the crab), the
loose machinery pieces on the plaza (props), the lamps, the trees, gate A7 (`accesos`).

**Rules** (beyond the kit's): `legsCarry` (each leg's top under its side girder, its foot on its truck), `pavingMeets`
(the plaza's south corners on the loop's kerb, clear of Horno 3's paving), `flushFaces` (Prieto's, copied). Each was
proved with seeded breaks (a leg 1 m short, a leg moved 3 m, a truck raised, the plaza cut short, the plaza pushed into
Horno 3's paving, a bench's twin flush): all caught. `checkBlueprint` reports **0**.

### The drone check

`massing-drone.png`: the girder lies along the satellite's, the same length and bearing, ~4 m west of the image's
girder top and ~4 m east of its shadow (the lean); the walls and the bench sit on the satellite's strips (±2 m); the
plaza runs ~7 m further south than the image's paving (the loop's offset in `park.json`, above).

### The silhouette from the garden

The crane is **661 m** from the garden (park (0, 0)), bearing 159° (south-south-east), 4.7° east of Horno 3's centre
and ~95 m behind it: Horno 3's stoves and stacks hide it from home. It only matters near: a long rust lattice bridge
18.7 m high on four legs, readable from the loop and from Horno 3's plaza.

### The massing's cost

2,904 triangles (the stage's HUD), the lattices open. Tier L styling should stay well under 10k.

## Style L ("Mosaico")

`variants/l.ts`, `variants/l/{kinds,paint,far}.ts`, `night.ts`. Horno 3 L's rust and charcoal papers (copied): the
crane is the furnace's machinery, 150 m off.

- **Lattices** (side girders, legs, sill ties): real bars on the maquette's lines (`trussMembers`, which the walker
  collides with): square chords, ties and braces thinner and at different depths in their faces; no braces on faces
  under 0.9 m; the girders' top faces left to the walkway. Added pieces (style only, so nothing ends in the air): ties
  round each leg at 3 m, at the knee braces' foot and at 10.4 m; bearing plates under the girders where the knees meet
  them; a rust bolster on each truck carrying the leg's full 4.4 m (the leg is wider than its 3.6 m truck); two ties
  under the girder over the cab platform's ends, its four hanger rods; a bracket and a strut off the leg's chord under
  each landing.
- **Walkway and platforms:** a grating sheet whose slots are cut by the grating paper (see-through near, solid once a
  slot would be under ~1.2 px, so no moiré far off), in a frame of edge bars, bearers across the walkway every 2.2 m;
  the maquette's railings (rails into posts).
- **Stair:** stringers, bar treads, a handrail and mid-rail each side on posts shared with the landings' railings (the
  landings railed on their far end and outer side); the ladder with rungs, a cage, returns into the walkway's top rail.
- **Machinery:** charcoal trucks with two wheels a side; the trolley a charcoal crab with rust end carriages under the
  bottom chords and a hoist drum (no bucket); the cab in rust with a dark mirror-glass window band and a roof cap.
- **Grounds:** the plaza's big pale slabs on their own depth layer; the wall with its coping (the corner run's 6 cm
  higher so the two don't lie flush); the bench with a pale seat; the pads in concrete.
- **Night** (`night.ts`, from w02/w03): the crane unlit, a silhouette before Horno 3's floodlit stoves; lamplight on
  the plaza.
- **Cost:** 9,668 triangles near, 5 meshes. Flicker test clean from 250 m (narrow and 20° FOV) and 400 m up.
- **Shots:** `images/grua/L-w01-photo-render.png` (w01 beside the render from its viewpoint), `L-oblique-250m.png`,
  `L-stair-east.png`, `L-foot-truck.png`.

## Still [?], for the user's check

1. Do the legs stand **~15 m in from each end** (equal overhangs), or nearer one end?
2. Is there **one stair** (south-east leg), or one on a north leg too (w01 hints at landings on the far west leg)?
3. Keep the **operator's platform and cab** under the girder at the south-east leg?
4. Should the plaza stop at the **real road edge** (the satellite, ~7 m short of `park.json`'s loop) or at the loop's
   kerb as now?
5. Hang the **grab bucket** from the trolley in the styled version?
