# Grúa Portal: the gantry crane and its plaza, part by part (draft)

This is the part list for the landmark `grua`: the **Grúa Portal**, the park's official *Valor Histórico* #14 ("an
imposing steel crane that moved materials and ingots in the old foundry, linked to the blast furnaces", the official
map), a big rust-red **gantry crane** on display on a paved plaza **south-east of Horno 3**, by gate A7. Tier **N/L**
(machinery, one look); the player walks round it and over its plaza, and **climbs both its stairs** (the user, after
round 3): the south-east one to the girder's underside (not the ladder on up), the north-east one to its platform. Everything comes from the shared blueprint
(`src/pinata/prototype/edificios/grua/blueprint.ts`, frame in `info.ts`).

**Status:** blueprint written from four web photos (w01–w04), the Esri satellite and OSM; massing (variant I) shown,
then styled straight in Horno 3 L's mosaic (variant L, "Mosaico", 2026-10-10: the user's "apply the texture to all of
them"), the open questions kept at the blueprint's defaults (no grab bucket). Round 3 (2026-10-10, the user's mark on
w01): the north leg frame moved to the girder's north end, the walkway put inside the girder (see "Round 3" below). Open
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
| `w01-from-sw-looking-n.jpg` | Wikimedia Commons, [File:Parque Fundidora Noviembre 2024.jpg](https://commons.wikimedia.org/wiki/File:Parque_Fundidora_Noviembre_2024.jpg) (CC BY 4.0, Dzo22; original 3024 × 4032) | ground, on the park loop **south-east** of the plaza, looking **north-north-west** up the girder (round 3: fitted, the camera ~70 m south of the crane's centre and ~18 m east of its axis; the girder's vanishing point at the photo's right edge, which a south-west viewpoint can't give; the file's name keeps round 1's reading): Horno 3's furnace and its stoves behind on the left, El Lingote's sign under them, the loop in the foreground. 6 Nov 2024 16:25 | **The crane.** The girder: two side lattice girders round a grated walkway, nothing standing over their top chords, its **south end overhanging** toward the camera well past the near legs; the **legs**: tapered lattice legs, wide under the girder, narrowing to **concrete pads**; the **north frame at the girder's north end** (the user's mark: the north-west leg's north chord drops straight from the end to its pad; the north-east leg's truck under the end's railed platform); a small **operator's platform** with railings under the girder at the south-east leg and the **grab bucket** hanging beside it; dark **wheel trucks** at the north-east foot. |
| `w02-under-girder-night.jpg` | Wikimedia Commons, [File:Parque Fundidora por la noche - 4.jpg](https://commons.wikimedia.org/wiki/File:Parque_Fundidora_por_la_noche_-_4.jpg) (CC BY-SA 4.0, ProtoplasmaKid; original 1536 × 2048) | ground, just outside the **north** leg frame, looking **south** along under the girder to gate A7's canopy (its dark block at the east end) | The girder's underside: the walkway's grating, the side girders' bracing, the **trolley** dark near the far frame, the **far (south) frame** (two tapered lattice legs) with the girder running on ~14 m past it; the **north frame** round the camera: its legs at the photo's edges, a railed platform on its east (left) leg, its **sill tie** across the foreground. |
| `w03-from-ne-looking-sw-night.jpg` | Wikimedia Commons, [File:Steel mill Fundidora Park.jpg](https://commons.wikimedia.org/wiki/File:Steel_mill_Fundidora_Park.jpg) (CC BY 2.0, Pato Garza, 27 Mar 2008; original 2228 × 2738) | ground, **south-east** of the crane looking north-west (round 3: Horno 3's skip bridge falls due south from the furnace, and here it rises to the right, so right is north; the file's name keeps round 1's reading): Horno 3 behind it, El Lingote's terrace lit | The girder side on (its bays of N-bracing), the near (**south**) frame on the left with the girder running on past the photo's edge (the overhang), and the **stair**: a zig-zag up that frame's east face to a platform under the girder, a caged ladder by it; the girder's north end on the right, its legs lost in a floodlight's glare and El Lingote's posts. |
| `w04-overhang-end-horno3.jpg` | Wikimedia Commons, [File:Horno 3 - panoramio (3).jpg](https://commons.wikimedia.org/wiki/File:Horno_3_-_panoramio_(3).jpg) (CC BY-SA 3.0, JavierDo, Oct 2013; original 4000 × 3000) | ground, on the loop south-east of the crane, looking north-west at Horno 3 (round 3: the skip bridge rises to the right, as in w03) | The girder's **south end** at the left edge, overhanging: the box lattice ending in an X-braced end frame, no legs under it (round 1 read it as the north end). |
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

- The girder runs along the plaza (both at bearing 353.5°) [OSM, SAT]; w01 looks north-north-west up it from the loop
  south-east of the plaza, Horno 3 behind.
- w03 sees the stair from the south-east (Horno 3's skip bridge, which falls due south from the furnace, rises to the
  right: right is north), on the near frame's east face: the **south-east** leg [PHOTO].
- **The legs (round 3, the user's mark on w01):** the **north frame stands at the girder's north end** (w01: the
  north-west leg's north chord drops straight from the end to its pad, the north-east leg's truck right under the end;
  w02, from just outside it: its legs at the photo's edges, its sill tie across the foreground), so the north end has
  no overhang. The **south frame stands ~15 m in** from the south end, which overhangs (w01's near overhang; w02: the
  girder runs on ~14 m past the far frame, from its frame-top and end heights against the horizon; w04: the south end
  in the air with nothing under it; the satellite's change at u ≈ −16) [PHOTO/SAT, ±2 m]. Round 1 read the satellite's
  34 m "wider middle stretch" as legs at u ±15.5 and w04 as the north end: both wrong for the north frame.

### The grounds (the satellite, `park.json`)

- The plaza is OSM's pedestrian ring, its south edge run out to the loop's north kerb (centreline less 2 m), per the
  brief's paving rule: ~7 m further south than the paving in the image, because `park.json`'s loop lies south of the
  real road.
- The **west retaining wall** 2 m inside the west edge, turning along the south-west edge (the satellite's light strip
  with its shadow line; w01's wall with a grass bank behind) [SAT/PHOTO].
- The **east bench**, a long low concrete block 43 × 2.4 m, 1.6 m from the east legs [SAT/PHOTO].

## The parts (as built in the blueprint)

50 parts (round 3 and its follow-up, the north-east platform; 46 in round 1). Heights from w01 (the near leg against a visitor beside it: ~13 m to the girder) [PHOTO, ±15 %].

| Group | Part (ids) | Size, place | Tags |
|---|---|---|---|
| G1 | girder: two side lattice girders (`girder-w`, `girder-e`) | 62.5 m long, 4 m deep, 0.8 m wide, 9.2 m apart (centres v ±4.6), from 13.5 to 17.5 m up | [OSM] length/bearing, [PHOTO] depth/height |
| G1 | end frames (`end-frame-s/n`) | X-braced lattices across each end between the side girders, the girder's full depth, 0.4 m thick | [PHOTO w01, w04] |
| G1 | walkway deck (`girder-deck`), grating, no railings of its own | inside the girder, between the side girders (8 cm off them) and the end frames, 0.1 thick, its top 16.4 m: a handrail's height (1.1 m) under the top chords, which with the end frames' top beams are its handrails (round 3: w01 shows nothing over the top chords) | [PHOTO w01] |
| G1 | ties across the girder's bottom (`girder-tie-sl/m/nl`) | over each leg frame, the middle (round 1's end ties are the end frames' bottom chords now) | [PHOTO w02] |
| G1 | four lattice legs (`leg-sw/se/nw/ne`) | 4.4 m along u × 1 m across, from 1.4 to 13.5 m, under each side girder: the **south frame at u −16.5** (14.75 m in from the south end), the **north frame at u 28.95**, its legs' outer faces 0.1 m inside the girder's north end (round 3; round 1 had both at ±15.5) | [PHOTO w01, w02, user's mark] place, [PHOTO] form |
| G1 | knee braces (`knee-*-s/n`), 6 | from a leg's sides at 9 m to the girder 5 m along u from the leg: the legs' taper; the north frame's legs only on their inner (south) side, their outer chords standing under the girder's end | [PHOTO w01] |
| G1 | wheel trucks (`truck-*`), 4 | 3.6 × 1 × 1.2 m on the pads | [PHOTO w01, ?] |
| G1 | concrete pads (`pad-*`), 4 | 4.4 × 0.4 × 1.6 m | [PHOTO w01] |
| G1 | sill ties (`sill-tie-s/n`) | a 1 m lattice across between each frame's trucks | [PHOTO w02: the north one across its foreground] |
| G1 | trolley (`trolley`) | 3 × 1.4 m, across between the side girders' bottoms at u −9.5, just north of the south frame, clear of the cab's platform (round 3; round 1 u −6) | [PHOTO w01: the bucket hangs beside the cab's platform; w02: the crab near the far frame] |
| G1 | operator's platform and cab (`cab-deck`, `cab`) | 3.4 × 2.6 m at 11 m, off the south-east leg's inner face; cab 2.4 × 2.2 × 1.9 m | [PHOTO w01, ?] |
| G1 | north-east platform (`ne-platform`) and its stair (`ne-stair-flight-1…3`, `ne-stair-landing-1…2`) | the platform 1.6 × 2.2 m at 10.6 m off the north-east leg's inner (west) face at the girder's north end (u 30.2…31.8, 0.55 m past the end), the top landing of a zig-zag on that face: three flights (u 25.0→30.0, 34°, from the paving well south of the leg; 30.0→26.8, 48°, from a landing at 3.53 m over the north sill tie; 26.8→30.2, 46°, to the platform), the landing under the platform at 7.07 m by the leg's south chord; every landing on a bracket and strut off the leg's chord, railed on its open sides | [PHOTO w01, w02] platform, top flight and landing; [?] the two flights below |
| G1 | stair (`stair-flight-1…4`, `stair-landing-1…4`) and ladder (`stair-ladder`) | four 43° flights in two lines up the south-east leg's east face, landings at each end of the leg, the top one at the girder's underside; the ladder up the east side girder's outer face (7 cm off it) to its top chord, a style running its stiles on over it and down onto the walkway | [PHOTO w03, form ?] |
| G2 | plaza (`plaza`) | OSM's ring to the loop's kerb, and 11 m on in the north along the crane so the north frame's pads stand on it (w01: they do; OSM's ring stops 3–8 m short of them), 0.1 m | [OSM, PHOTO] |
| G2 | west retaining wall (`west-wall`, `west-wall-sw`) | 0.9 m high, 0.4 thick, 40 m + 14 m | [SAT] |
| G2 | east bench (`east-bench`) | 43 × 0.6 × 2.4 m | [SAT] |

**Not built:** the grab bucket under the trolley (it would hang in the air; a style can hang it from the crab), the
loose machinery pieces on the plaza (props), the lamps, the trees, gate A7 (`accesos`).

**Rules** (beyond the kit's): `legsCarry` (each leg's top under its side girder, its foot on its truck), `framesStand`
(round 3: the north frame's legs' outer faces within 0.3 m inside the girder's north end, the south frame's legs 12–18 m
in from the south end, each frame's legs and sill tie at one u, no knee brace reaching past the girder's end),
`flightsClear` (a body climbing any flight clears every truss, beam and box: below), `pavingMeets` (the plaza's south corners on the loop's kerb, clear of Horno 3's paving), `flushFaces` (Prieto's,
copied). Each was proved with seeded breaks (a leg 1 m short, a leg moved 3 m, a truck raised, the plaza cut short, the
plaza pushed into Horno 3's paving, a bench's twin flush; round 3: the whole north frame moved back to u 15.5, the south
frame moved 8 m toward its end, an outer knee added past the north end, the north sill tie moved 2 m): all caught.
`checkBlueprint` reports **0**.

### The drone check

`massing-drone.png`: the girder lies along the satellite's, the same length and bearing, ~4 m west of the image's
girder top and ~4 m east of its shadow (the lean); the walls and the bench sit on the satellite's strips (±2 m); the
plaza runs ~7 m further south than the image's paving (the loop's offset in `park.json`, above).

### The silhouette from the garden

The crane is **661 m** from the garden (park (0, 0)), bearing 159° (south-south-east), 4.7° east of Horno 3's centre
and ~95 m behind it: Horno 3's stoves and stacks hide it from home. It only matters near: a long rust lattice bridge
17.5 m high on four legs, readable from the loop and from Horno 3's plaza.

### The massing's cost

2,904 triangles (the stage's HUD), the lattices open. Tier L styling should stay well under 10k.

## Style L ("Mosaico")

`variants/l.ts`, `variants/l/{kinds,paint,far}.ts`, `night.ts`. Horno 3 L's rust and charcoal papers (copied): the
crane is the furnace's machinery, 150 m off.

- **Lattices** (side girders, end frames, legs, sill ties): real bars on the maquette's lines (`trussMembers`, which
  the walker collides with): square chords, ties and braces thinner and at different depths in their faces; no braces on
  faces under 0.9 m; the girders' top chords bare (the walkway is inside); the end frames' chords 4 cm thinner than the
  girders' they run into, so their faces lie inside those, not flush. Added pieces (style only, so nothing ends in the air): ties
  round each leg at 3 m, at the knee braces' foot and at 10.4 m; bearing plates under the girders where the knees meet
  them; a rust bolster on each truck carrying the leg's full 4.4 m (the leg is wider than its 3.6 m truck); two ties
  under the girder over the cab platform's ends, its four hanger rods; a bracket and a strut off the leg's chord under
  each landing.
- **Walkway and platforms:** a grating sheet whose slots are cut by the grating paper (see-through near, solid once a
  slot would be under ~1.2 px, so no moiré far off), in a frame of edge bars, bearers across the walkway every 2.2 m;
  the platforms' railings (rails into posts); the walkway has none of its own (the top chords are its handrails).
- **Stair:** stringers, bar treads, a handrail and mid-rail each side on posts shared with the landings' railings (the
  landings railed on their far end and outer side); the ladder with rungs and a cage up to the girder's top chord, its
  stiles running on 1 m over it, returning over the chord and dropping onto the walkway's grating.
- **Machinery:** charcoal trucks with two wheels a side; the trolley a charcoal crab with rust end carriages under the
  bottom chords and a hoist drum (no bucket); the cab in rust with a dark mirror-glass window band and a roof cap.
- **Grounds:** the plaza's big pale slabs on their own depth layer; the wall with its coping (the corner run's 6 cm
  higher so the two don't lie flush); the bench with a pale seat; the pads in concrete.
- **Night** (`night.ts`, from w02/w03): the crane unlit, a silhouette before Horno 3's floodlit stoves; lamplight on
  the plaza.
- **Cost:** 10,958 triangles near (with the north-east platform and its stair; 9,464 in round 3, 9,668 in round 1), 5
  meshes. Flicker test clean from 250 m (narrow and 20°
  FOV) and 400 m up.
- **Shots:** `images/grua/L-w01-photo-render.png` (w01 beside the render from its fitted viewpoint),
  `L-w01-north-end.png` (the user's marked spot, photo | render), `L-w01-overlay.png` (the two blended),
  `L-north-end.png` (the end frame from the north-east, the platform under it), `L-ne-platform.png` (the north-east
  stair from inside the frame), `L-oblique-250m.png`, `L-night.png`; `L-stair-east.png` and
  `L-foot-truck.png` are round 1's (the stair and the trucks unchanged but for the south frame's 1 m move).

## Round 3 (the user's marks)

The user's mark (`images/grua/user-markup-01-end-leg.webp`, w01 | our render): a red outline round the girder's far
(right-hand) end in the photo, where a leg frame drops from the girder's end to the ground; ours had both frames 15.5 m
in, overhanging both ends (round 1's open question 1).

- **What the photos say.** w01 is taken from the loop **south-east** of the plaza looking north-north-west (fitted: the
  near end's corners, the feet and the girder's vanishing point at the right edge only fit a camera ~70 m south of the
  crane's centre and ~18 m east of its axis), so its far right end is the **north** end. There the north-west leg's
  north chord stands straight under the girder's end, the north-east leg's truck under the end's railed platform. w02
  stands just outside that frame looking south to gate A7's canopy: the frame's legs at its edges, its sill tie across
  its foreground, and the girder running on ~14 m past the far (south) frame. w03 and w04 are from the south-east too
  (Horno 3's skip bridge, which falls due south, rises to their right): w04's end in the air is the **south** end, and
  w03's stair is on the near, south frame's east face. So: **legs at the north end, a full portal frame like the other**
  (two tapered lattice legs, trucks, pads, a sill tie), **the south end overhanging ~15 m**.
- **What changed.** The north frame moved from u 15.5 to 28.95 (its legs' outer faces 0.1 m inside the girder's end),
  its outer knee braces dropped (they'd reach past the end), its trucks, pads, sill tie and the tie over it with it; the
  south frame from u −15.5 to −16.5 (the photos' ~15 m overhang), the stair, cab and its platform with it (the stair
  stays on the south-east leg, where w03 shows it); the trolley to u −9.5, just north of the south frame (w01's bucket
  beside the cab's platform, w02's crab near the far frame); the plaza run 11 m on in the north so the north frame's
  pads stand on paving, as in w01. A new rule, `framesStand`, holds the layout (4 seeded breaks caught).
- **Railings (checked as asked).** w01's near end is a plain box: its X-braced end frame's top beam is the highest
  member, with nothing over the side girders' top chords, and the grating shows from below just under the top. Ours had
  railings on posts 1.1 m over the girder. Now the walkway lies inside the girder, a handrail's height under the top
  chords (which, with new X-braced end frames across both ends, are its handrails); the ladder runs its stiles over the
  top chord and down onto it. The crane's top is now the top chords (17.5 m; 18.5 with the ladder's stiles).
- **Trolley (checked as asked):** moved, above.
- **Stage view 1** now looks from w01's side (south-east, `info.ts` CAMERAS.close); round 1's was from the south-west,
  which mirrors the photo, and that is why the old pair's right-hand end was the south end.
- **Checks:** `checkBlueprint` 0 (44 parts); 9,668 → 9,464 triangles; flicker clean at 250 m oblique (5° and 20° FOV)
  and 400 m from above; the gardener sent at it from 8 sides in the park, never inside a part.
- **The north-east platform (open question 6; the user: yes).** Built off the north-east leg's **inner** face: w01 (from
  the south-east) shows nothing standing out east of that leg, the platform only a little past the end frame and a
  flight under it seen through the leg, down south to a landing by the leg's south chord; w02 (from the north) has it
  off the east leg's inner side. Heights off w01 against the leg (truck top to girder bottom): the deck at 0.76 of it,
  10.6 m, the landing at 0.47, 7.1 m. The two flights below are hidden (the north-west leg, the trees) and taken as the
  south-east stair's zig-zag, so it reaches the ground [?]; no ladder up from the platform shows, so none. Centred so the
  bottom flight clears the north sill tie (~0.2 m) and the south landing's bracket finds the leg's chord. A first try
  on the leg's east face was dropped: from w01's camera its landings stood out east of the leg, where the photo shows
  trees. `checkBlueprint` 0 (50 parts, `framesStand` passing); 9,464 → 10,934 triangles; flicker clean at 250 m and
  400 m (also aimed at the platform); the gardener never inside a part. (The w01 pair's camera, kept as asked, still
  frames the crane smaller and further right than the photo.)
- **Climbable stairs (the user: both stay climbable, to the top).** The lead drove the real Walker up both: the
  south-east stair reached 13.5 m at 1× and 8×, the north-east one only at 8×; at 1× it stalled on its bottom flight at
  feet ~1.1 m against the north sill tie, which that flight crossed only ~1.8 m up (the walk colliders' ramp runs from
  1 m in off the paving, steeper than the treads' line, so the body met the tie's top). Re-laid without moving the frame,
  the tie or the platform: the bottom flight now starts on the paving 1.75 m south of the leg and runs 5 m north (34°)
  to the landing at 3.53 m, crossing the tie ~1 m over it; the middle flight 48°; the top flight, the 7.07 m landing and
  the platform unchanged. New rule `flightsClear`: a body (capsule 0.3 m round, 1.7 m high) stood on each flight's ramp
  as the walk colliders lay it, every 0.1 m and at either side of its width, keeps clear of every truss, beam and box
  (their full envelopes). The old layout fails it (`ne-stair-flight-1` into `sill-tie-n`, 0.25 m), and so do 3 seeded
  breaks (the bottom flight's foot moved back north, a beam laid across the south-east stair's second flight at head
  height, the north sill tie raised 1 m). The climb (1× and 8×, goals at every flight's ends and landing's middle): both
  stairs to the top at both speeds (13.51 / 10.61 m). `checkBlueprint` 0 (50 parts); 10,934 → 10,958 triangles; flicker
  clean at 250 m (also aimed at the platform); the gardener never inside a part. `L-ne-platform.png` re-shot;
  `L-w01-north-end.png` unchanged where the photo shows (the platform, the top flight, the 7.1 m landing).

## Still [?], for the user's check

1. ~~Do the legs stand ~15 m in from each end?~~ No (the user, round 3): the north frame stands at the north end, the
   south end overhangs ~15 m.
2. Is there **one stair** (south-east leg), or one on a north leg too (w01 hints at landings on the far west leg)?
3. Keep the **operator's platform and cab** under the girder at the south-east leg?
4. Should the plaza stop at the **real road edge** (the satellite, ~7 m short of `park.json`'s loop) or at the loop's
   kerb as now?
5. Hang the **grab bucket** from the trolley in the styled version?
6. ~~Add the railed platform under the north-east end?~~ Yes (the user): built, with its stair (round 3, above). Do the
   two flights below its landing go on to the ground as built, or is it a ladder (hidden in w01)?
