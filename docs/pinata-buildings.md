# Buildings and objects for the piñata world

This is the full process behind the `pinata-building` skill. It covers anything built, as opposed to grown or alive, in the
papercraft piñata world: hero landmarks, ordinary city buildings, and props (rocks, barrels, crates, benches, lamps).
**Trees** have their own round and stage (`/prototype/arboles`, `src/pinata/prototype/arboles/`; memory
`pinata-arboles-feedback`), and so do animals and humans (the `pinata-animal`, `pinata-human` and `pinata-anime-human`
skills).

It was learned on **Horno 3**: 2 rounds, 13 styles and about 20 fix passes, ending at variant **L, Mosaico oxidado** (see
[Horno 3's history](#horno-3s-history)). Most buildings are far simpler than Horno 3, so **first pick a tier**. A tier
sets how much of the pipeline a job gets.

## 1. Pick the tier

| Tier | What | Examples | Pipeline | Near budget | Where |
|---|---|---|---|---|---|
| **P · prop** | a small object, many copies | barrel, crate, rock, bench, lamp, planter | one builder file, 2–3 looks, instanced | 300–1.5k triangles | `jardin/props.ts`, `arboles/pieces/kit.ts` (`paperPiece`) |
| **C · city** | the hundreds of ordinary OSM buildings | houses, shops, warehouses, schools | archetypes from OSM data, procedural, merged per chunk | about 40k triangles on screen for all of them together | `parque/buildings.tsx`, `park.json` |
| **N · notable** | a named building people know but don't climb | Casa Rosa, Centro de las Artes, Cineteca | a light blueprint (≤ 30 parts), one look round | 5–15k | `edificios/<key>/` |
| **L · landmark** | a hero of the park, often walked into, climbed or ridden | Horno 3, Nave Lewis, Arena Monterrey, the chimneys | the full pipeline in §3 | ≤ 40k (Horno 3 L: 31.5k) | `edificios/<key>/` |

- **Tier L:** the user calls something a hero, or it's on the park's hero list (`scripts/parque/heights.ts`, `HEROES`). Ask what the player does there: climb it, go in, or only walk round it and onto its apron. That sets how much of §3.7 applies: a shed nobody enters needs only its solids and apron. A chimney is tier L but tiny: a vessel, bands and a ladder.
- **Tier N:** a named building the player only walks past. Named buildings inside the park (the Cineteca, Casa Rosa, Centro de las Artes) **stay tier C until the user promotes them**; ask when you meet one.
- **Tier C:** everything else with an OSM footprint.
- **Tier P:** anything without a footprint.
- **Promotion:** a tier can be promoted later, e.g. a city building becomes notable once the user cares about it. The data and the kit carry over.

## 2. What the user judges, in order

These come from the user's real verdicts. Nothing else in this doc matters as much.

1. **Completeness and faithfulness to the real place.** Round 1 of Horno 3 had eight styles and no winner, because "all of them missed important parts; the real one is longer and has more parts". The fix was a part list taken from drone video and photos *before* styling. For tiers N and L, gather the references first, and ask the user for photos or video. They have given drone videos, a souvenir model and aerials when asked.
2. **Nothing ends in the air, and everything connects.** Watch for:
   - a pipe hanging from the top
   - cantilever arms pointing at nothing, even where the real building has them
   - a truss stopping in mid-air
   - rails that miss their posts
   - walkways overlapping the decks they join
   - stairs that pass through the flight below

   The user sees all of these, and they read as bugs, not as detail.
3. **Structural sense.** When the user asks to connect two things, add the missing structural piece: a head house on its own trestle, or a landing. **Don't move or rotate the existing structure.** Moving the conveyor to "fix" a joint got "why did you rotate everything? bring it back, just fix the connection".
4. **Lean triangles.** The user reads the perf panel. They praised a 9k build, called 64–67k "too many", and picked a 31k one. State the triangle count every time.
5. **Readable parts:**
   - The building must look distinct from its machinery, in colour and in form. A grey louvred hall against a rusty tower worked, and "no distinction between the building and the tower" sank two styles.
   - **Text must be legible.** A mosaic can't letter a word; print a crisp canvas sign.
6. **No visual noise:**
   - no random light blotches ("pigeon poop")
   - no dense stripes or moiré ("too many stripes")
   - **no flicker from a distance**

   Flicker is always coplanar faces:
   - A decal less than about 4 cm proud of its wall z-fights, so put it about 4 cm out and add a polygon offset.
   - A glass box whose floor or roof sits in the plane of a deck or canopy flickers, so stop it 6 cm short.
   - See-through glass shimmers from afar, because its far wall's tiles slide across the near one. Keep it see-through up close and fade it to opaque tint between 45 and 110 m; the user liked it see-through near. That's for glass with a room behind it.
   - **Mirror glass with nothing behind it** (the Arena's curtain walls) is `mosaicMaterial({ mirror: true })` from the kit: glossy, opaque at every distance, its panes on a straight grid. The mosaic's staggered brick rows made glass read as a stone wall.
   - Ground layers flicker from high up: see §3.8.
   - A cabin parked flush on its stop flickers, so park it 6 cm above.
7. **Style.** It is papercraft in the spirit of Viva Piñata: round, crafted, colourful, made of paper. **Voxel and blocky looks are rejected**, and a plain prism was "too blocky… are they placeholders?". The user mixes across variants ("A's rusty tower, E's greys, B's sign, H's flags"). Build a mix as asked; don't average it.
8. **Playability.** The user *plays* buildings:
   - walks them at 8× speed
   - climbs every stair
   - rides the elevators
   - jumps
   - squeezes through gaps in the lattices

   Report on the level of "a stair I can't use" or "a gap I should fit through": they read as bugs, so test for them in §3.7. The walker climbs 45°, so anything sloping less steeply is walkable whether you meant it or not (§3.8).

The user **reads screenshot markup literally**: a red circle is the exact spot, and a blue line is the exact member. Ask when a mark is ambiguous.

## 3. The landmark pipeline (tier L; tier N takes steps 1–4 and 7)

### 3.1 The shared kit

The generic code lives in `src/pinata/prototype/edificios/kit/`. It was moved out of Horno 3 for Nave Lewis and the Arena, and
Horno 3 re-exports it and builds identically:
- `parts.ts`: the kinds and roles, and the vector and member helpers
- `geometry.ts`: each kind's solid as a distance, its bounds, the vault's arch helpers
- `check.ts`: `checkBlueprint(parts, spec)` and its rules
- `massing.ts`: the plain-card maquette (`KINDS`, `piecesOf`, `buildMassing`)
- `passes.ts`: `openRails`, `joinRails` and `joinWalkways`
- L's paper: `mosaic.ts` (`mosaicMaterial`, with the `glass` and `mirror` options), `sheet.ts` (`Sheet`), `sign.ts` (`signFace` and `signTexture`, for a board or for letters alone over glass) and `paint.ts` (the `Paint` type). L's own palette and per-kind stylers (`horno3/variants/l/paint.ts`, `kinds.ts`) stay Horno 3's.
- `foil.ts`: faceted mirror foil that reflects a painted sky, dimmed at night (`Foil` with `.sphere`, `.tube(…, { windows })` and `.soup`; `foilMaterial`). Nave Lewis's Domo and tubes use it. It was salvaged from a losing variant the user liked.
- `water.ts`: papercraft water for pools, fountains and weirs (`Water` with `.pool` and `.weir`; `waterMaterial({ spots })`), sitting 6 cm under its rim. It has a light shallow band, a darker deep body, cut-paper ripple crests, sun sparkles and a sky and wall reflection. **It lights itself at night** from its list of underwater lamps (`spots`).
- `spin.ts`: moving parts. `splitSpin(meshes, PARTS, pred, { period })` puts a part's triangles into their own mesh carrying `spin` (the contract is in `types.ts`). The stage and the park's `Landmark.tsx` turn it, and hold it still during an intro. Nave Lewis's globe turns once every 50 s.

`far.ts`, `walk/colliders.ts`, `fx/` and `landmarks.ts` take any PARTS list.

**What each building brings:**
- Its `BlueprintSpec` for `checkBlueprint`: groups, `REQUIRED`, `site` (Nave Lewis is ~250 m long, the Arena's lots reach ±180 m), its own `rules`, and `coplanar: true`.
- An `info.ts` with its frame (the axis it turns by, and `N`/`P` from its frame to the world), `FOOTPRINT`, `CAMERAS` and `GARDEN_VIEW`. Take `FOOTPRINT` from `park.json`'s ring minus `parque/geo` `centroid` (the park centres a landmark on its hero's area centroid).

**Registering a building:** `types.ts` (`BUILDINGS` and `BUILDING_NAMES`, the stage's heading), `views.ts`, `landmarks.ts`, `walk/world.ts`, `walk/rides.ts` and `fx/buildings.ts`.

**Never import another building's variant internals, or another session's variant.** Copy the code, or move it into the
kit. Round 1 once imported a tree variant's noise, which broke when that variant was deleted.

### 3.2 References, then an anatomy doc

- **References:** `docs/reference/places/fundidora/images/<key>/`, plus any video. Pull frames with ffmpeg into contact sheets (`fps=1/6,scale=640:-1,tile=4x2`).
- **The part list:** write `docs/reference/places/fundidora/<key>-anatomy.md` (model: `horno3-anatomy.md`). It lists:
  - sources, with what each shows
  - OSM positions
  - the parts by group (P1…), with sizes estimated from the photos
  - the silhouette **from the garden**: measure the building's own distance from the garden, `park.json`'s `origin`. Horno 3 is 570 m off; Nave Lewis is ~190 m, inside the near range, so its near version is always on screen from home. Budget it that way.
- **Unclear placement:** ask, e.g. "is the dome part of Nave Lewis?".
- **For the grounds (fountains, pools, plazas, beds), use a satellite top-down.** Ask the user for one early. Ground photos misjudge plan shapes: Nave Lewis's fountain was built wrong twice from them (a U-shaped pool beside the Domo), then right in one pass from the user's satellite crop (a 55.6 × 21.6 m pool with a raised platform down its middle, north of the nave's east half). Scale the image by a known dimension (the nave's 39 m width, its 15.2 m roof segments), cross-check against OSM footways, and overlay the top-down render on the satellite.
- **Pin down which way each photo looks** before placing anything from it, using landmarks in frame (the Cerro de la Silla, Horno 3, the chimneys). Two of Nave Lewis's aerials both looked from the west, although one was saved as "from the east"; rename the file when it's wrong.
- **Photos pasted in chat aren't on disk.** Ask the user to save them into `images/<key>/`, and name each one in the anatomy doc (file name, viewpoint, what it shows) so the record holds even before they're saved.

### 3.3 The blueprint (shared data, no three.js)

`edificios/<key>/blueprint.ts` exports `PARTS: Part[]`, built from the kit's kinds:

| Kind | For |
|---|---|
| `vessel` | lathe bodies: silos, stoves, chimneys, domes |
| `pipe` | runs of pipe |
| `truss` | open lattices, with `doors` |
| `beam` | struts and legs |
| `deck` | slabs and platforms; rails per edge |
| `stair` | flights, with handrails |
| `box` | blocks |
| `hall` | gabled sheds: clerestory, `doors` |
| `disc` | round skylights |
| `slope` | green roofs and berms |
| `wall` | walls |
| `canopy` | roofs on posts |
| `sign` | legible boards |
| `flags` | banners |
| `rock` | boulders |
| `vault` | barrel vaults springing from the ground, their end arches leaning out over set-back glass ends, ribs (the Arena's roof) |

- **Coordinates:** metres at real scale; the origin is the OSM footprint's centroid; ground at 0; north −z, east +x.
- **Roles:** each part has a material role, e.g. `rust`, `steel`, `grey`, `glass`, `concrete`, `white`, `green` and `accent`. **Don't add a role:** every style has exhaustive per-role switches (L's `far.ts` and `kinds.ts`), so a new role breaks them, and the fx's `aRole` indices would shift. Map new materials onto the existing roles, and give finer tints with the per-part `paint` hint (and `shine` for gloss), which the massing reads. Nave Lewis's brick, corten, bronze mesh, silver, water and terracotta all went this way.
- **Extend a kind before adding one:** a `hall` takes any cross-`section` (Nave Lewis's gable with its lean-to), and a `vessel` lies down with `axis` (its tubes, the stone disc).
- **Vocabulary:** add a kind only when no existing kind fits. Nave Lewis took a `hall` of its own section; the Arena took a new `vault` kind, since a hall's hull would fill the ground under its overhang. A new kind touches ten places:
  - `kit/parts.ts`: its interface and the `Part` union
  - `kit/geometry.ts`: `distanceTo` and `boundsOf`
  - `kit/check.ts`: `pointsOf`, and the `RESTING`, `END_ON` and `SOLID` lists, and the kinds a sign may sit flush on
  - `kit/massing.ts`: `KINDS`
  - `far.ts`: its far piece
  - `walk/colliders.ts`: its collider rule
  - every style's exhaustive per-kind map (Horno 3 L's `STYLE`)

  `tsc` finds the switches and maps, but not the check's lists: a kind missing from them is silently skipped by those rules.
- **The header comment** states the orientation chosen and the evidence for it.

`checkBlueprint` must report **zero problems**. The park's builds skip it (`withoutChecks`, `kit/check.ts`); it runs on the stage pages and in `node --test src/pinata/prototype/edificios/blueprints.test.ts`, which checks every exterior and interior. Its rules, each born from a user report:

| Rule | What it checks |
|---|---|
| `support` | everything is connected to the ground through touching parts |
| `pipe-end` | both ends of a pipe land in a vessel, deck or pipe |
| `member-end` | truss and beam ends meet something |
| `stair-end` | stair ends land on decks or ground |
| `rests` | every deck rests on something |
| `clip` | nothing passes through what it shouldn't; a small allow-list |
| `headroom` | 2.1 m clear over every tread and walkway |
| `stair-rail` / `rail-join` | handrails end in the openings' posts at the same height |
| `walkway` | walkways join their decks |
| `slope` | slopes stay on or above the ground |
| `sign` / `flags` | flush on a wall |
| `site` | everything within the site |

**Sheets that meet edge to edge show as dashes from 250 m** (the T-junction where Nave Lewis's porch roof met its aisle roof). Lap one under the other by 5–15 cm, and add a rule for it (Nave Lewis's `porchLaps`, a per-building rule for now; make it generic when a second building needs it).

**One owner per part across landmarks.** Before placing a landmark, check the other landmarks' blueprints for anything inside its footprint. The Lewis chimney was in both Nave Lewis and the chimneys landmark; the chimneys own it now.

Add a rule whenever the user finds a new class of bug, then fix what it finds. **Prove every new rule with a seeded break**
before trusting it: move or resize a part in a copy of PARTS and see the rule report it. A rule that reports 0 hasn't shown
anything yet. The Arena's first "each drum stands against the glass" rule measured the vault instead of the drum and could
never fire; only the seeded break showed it.

### 3.4 Massing, and the user's check on the layout

`massing.ts` (in the kit) draws PARTS in plain card, one simple piece per kind, with open lattices. Show it as variant **I**
on the stage with the **drone view** (key 4), next to the top-down reference, and get the user's OK on layout and
completeness before any styling. This is where "the hall should be longer" came in.

### 3.5 The style: L's mosaic by default, variants within it

**The house style is Horno 3's L, "Mosaico oxidado"**: the kit's tile-mosaic paper in Horno 3's palette. The user has ended on it for every landmark:
- **Horno 3:** picked L after two rounds.
- **The Arena:** "I dont think we need many variants go with the one we selected for horno 3… texture". There was no round, and it was built straight in L.
- **The chimneys:** "use the texture we chose for other buildings". Their round was three palettes on L's mosaic. The user picked the bright "Piñata" one, then switched to the one in Horno 3's rust palette because "piñata doesn't go as well".
- **Nave Lewis:** picked A (L unchanged) over three other techniques. They kept one element from another variant (D's foil Domo).

So:
- **Start with one variant in L's paper and Horno 3's palette** (the kit's `mosaic`, `sheet`, `sign`), with papers named per building (`<key>/variants/l/paint.ts`) and per-kind stylers of its own.
- **Offer a round only when the building needs something L doesn't settle,** and ask first. In a round, vary within L (palette, detail, one element's treatment), not the construction technique. Expect the user to cherry-pick single elements across variants ("D's sphere"). Carry them over as asked; don't average.

**The stage:** `/prototype/edificios?b=<key>&variant=<L>`. Views: 1 base, 2 plaza, 3 garden, 4 drone. Keys: ← / →.

**Screenshots:** `node scripts/edificios/shot.mjs views|cam|flicker <b> <variant> <out> …` (playwright-core, system Chrome with `--use-angle=metal`; `window.__jardin` holds the R3F state). `views` writes `-close/-mid/-far/-drone`, `cam` takes a placed camera, and `flicker` takes the 3-frame test.
- Pass the camera's six numbers as literal arguments. In zsh a `$var` holding them all arrives as one argument, and the shot silently renders empty sky.

**When a round does run:**
- **The variants:** one file each, `variants/<letter>.ts`, plus helpers in `variants/<letter>/`, **all built on the shared PARTS**.
- **The agents:** one background agent per variant, each writing only its own files and **never committing**; you commit all of them together. Brief them once in `.superpowers/sdd/<plan>/<key>-roundN-brief.md`, with the user's verdicts verbatim, the budget and the §2 bar.
- **Showing it:** a contact sheet (one row per variant, at the base, plaza and garden views), and a table with each variant's name, idea and triangle count. Give **a full link for every variant**, e.g. `http://localhost:3003/prototype/edificios?b=naveLewis&variant=A`, never a bare `?variant=`.
- **After the pick:** the pick ends the round. **"Go with X" (like "keep X" or "delete all, keep X") means delete the others**, including the massing variant; the kit keeps `massing.ts`. Delete only after salvaging the pieces the user liked into the kit, so every style can use them (D's sphere became `kit/foil.ts`). Say which commit still holds the deleted ones.

**Memory:** record the verdicts as a feedback memory, `pinata-<key>-feedback.md`, in the user's memory folder (`~/.claude/projects/-Users-gerardogalan-Code-portfolio/memory/`, indexed in its `MEMORY.md`). Model it on `pinata-horno3-feedback.md`.

### 3.6 Effects: rise, pop-up, night (landmarks, optionally notable)

A variant opts in by tagging every vertex with `aPart` (its part index) and `aRole`, using `tagPart` or `pushTag` from
`edificios/fx/tag.ts`, before merging (the contract is in `edificios/types.ts`). Decorations take their host part; rails
take `accent`; untagged meshes vanish during intros.
- **The night plan** is per building, in `fx/buildings.ts` (Horno 3: an orange tower, red stoves, a white-and-blue skip bridge, amber windows; the looks are `photo` and `storybook`).
- **Write the building's own plan before showing any night shot.** `defaultLight` lights every role that isn't a window as if it were one. It put a window grid on Nave Lewis's mirror Domo (role `bluegrey`), and its pools (role `glass`) glowed like windows; the user asked for the Domo's lighting to go.
  - Give water `LIGHT.NONE`, since kit water lights itself.
  - Take the colours from the night photos. For coloured uplights (Nave Lewis's magenta, pink and blue bands), use `tint` on the `LightSpec` (`fx/plan.ts` `tinted`).
- **A style's own shader** must compose with `patchFx` in both the colour and depth passes. It must read the rest pose for anything position-based, so tiles ride with the pieces as they rise.
- **Sky and time:** `cielo/` (`Cielo`, `useDayClock`, `CIELO.uniforms`).

### 3.7 Walkability (whatever the player can climb)

`edificios/walk/` holds Rapier's `KinematicCharacterController`: a capsule 0.3 × 1.7 m that steps 0.45 m, snaps 0.5 m, climbs 45°, falls and jumps. It runs against colliders built **per kind from PARTS** (`walk/colliders.ts`):

| Part | Collider |
|---|---|
| solids | cuboids and hulls |
| decks | slabs, with a 1.3 m fence per railed edge |
| stairs | a ramp plus rail fences |
| slopes | closed berms, so nothing gets under them |
| lattices a body fits through | their members, as thin cuboids within reach |
| narrow trusses | solid |
| halls and trusses with `doors` | gaps in the solid |

Rides (elevators) are in `walk/rides.ts`, with cabins in `cabin.ts`.

Test it by driving the gardener, not by reasoning about it:
- **The traversal test:** every flight walks up and down, and a flood fill from the plaza reaches every deck meant to be reached. Keep the script.
- **8× sprints:** hundreds of random runs, with none tunnelling, getting stuck, or getting under anything.
- **Rails and openings:** rails block walks and jumps, and every opening the user would expect to fit through lets the capsule pass.
- **Rides and speed:** both directions of every ride, at 1× and 4×.
- **Frame rate:** 60 fps, with the physics cost reported.

Exterior only, unless the user asks for interiors (§3.9).

### 3.9 Interiors

Every landmark that you go into has an interior (2026-10-10, all eight but the chimneys, one agent each; the brief is
`.superpowers/sdd/2026-10-10-interiors/brief.md`). The user's bar: real, **never empty**, and with things to do.
- **Where:** `edificios/<key>/interior/index.ts` default-exports a `BuildingInterior` (`edificios/interior/types.ts`): its
  parts (the walker's colliders, checked by its own `checkBlueprint` spec), a spawn just inside the way in, four views (the
  way in, the main room, a doll's house, the plan), 10–20 spots and `build()`. The stage shows it with `?inside=1` (I), the
  shell ghosted with `&shell=1` (X).
- **Fit:** in the building's own frame, walls ≥ 0.3 m inside the exterior's, floors at the real levels, the way in at a
  real entrance. Its own floor (the stage's ground is lawn).
- **Ceilings** are their own meshes with `ceiling: <underside y>`: hidden while the camera is above them (the doll's
  house), casting no shadow. A roof's trusses that would stripe the floor take `shadow: false`.
- **Lively:** furnished from the research (`docs/reference/places/fundidora/<key>-interior.md`), paper cut-out crowds
  (`interior/people.ts`, ~26 triangles each, a few hundred at most; seat rows as stepped mosaic strips), at least one
  `spin` mesh, crisp prints on one canvas atlas.
- **Spots** (`npc`, `vendor`, `activity`, `game`, `seat`, `pickup`, `pinata`, `door`): a Spanish label and an English line
  of what the player does; walking, E by one shows it (until phase 6's NPCs and games).
- **Budget:** ≤ 60k triangles, ≤ 30 meshes. The eight came to 17–51k and 13–20 meshes.
- **Walk it:** `scripts/edificios/inside.mjs <key> <out.png> ['&speed=8'] w:2000 e …` from the spawn. The agents steered
  their own scripts through `window.__walk`; a hot reload from another session resets the walk.
- **In the park** (2026-10-10, all eight): `Landmark.tsx` builds a landmark's interior within 160 m and draws it inside
  the landmark; the zone's walker (`zone.ts`) loads it and walks its parts in place of the exterior's solids.
  - `rooms`: boxes covering every room from its lowest floor to ~12 m over the roof, inside the exterior's walls. The
    walker drops each exterior solid whose middle falls in one; while the gardener is in one (and until the camera
    follows it out) the exterior's near version is cut away round them (`interior/cut.ts`, `ROOM_PAD` 1.2 m: notch the
    boxes clear of porches and landings, or their paving goes too) and casts no shadow. The boxes are uniforms
    (`MAX_CUTS` 32, the counts too), so every landmark shares one cut program per material kind, and a near version
    or interior is compiled off the frame (`compileAsync`) before it is shown.
  - `doors`: boxes at every real entrance, through the exterior's whole wall, starting just over the paving (~0.12 m).
    The exterior is always cut inside them (you see in), and the walker drops every collider but floors that reaches in
    (by bounds: a long diagonal hull reaching one goes whole; put its walkable top back as a sheet, as Horno 3's
    `GREEN_ROOF_SHEETS`). An exterior entrance that's one solid box (Nave Lewis's) is brought inside as a room.
  - Collider-only skins just inside the exterior's faces stop the gardener pushing into the gap to the interior's walls.
  - Floors run out under each door to meet the paving flush.
  - `ground.holes` open the park's ground (`interior/holes.ts`, four slots) and the walker's ground patch, which drops
    only 2 m cells wholly inside a hole: widen a narrow stair well's hole under a floor, or a lid of ground stays.
  - Test with `scripts/edificios/park-inside.mjs` (`spawn`, `at:`, `go:x,z`, `cam:`); wait for "walker has it" before
    stepping, and expect hot reloads from other sessions to reset a run.

### 3.8 Into the world: far version, placement, zone

- **Far version (`edificios/far.ts`):** derived from PARTS. One vertex-coloured mesh of 3–6k triangles, tagged, keeping the garden silhouette. Near is within about 250 m, with hysteresis and a fade.
- **Registration:** `landmarks.ts` `LANDMARKS` and the park's `PLACED` (`parque/load.ts`). When it's placed, the building's prism and any OSM footprint it covers stop extruding, and trees, grass and paths are cleared from its footprint.
- **A landmark spread over sites** (the chimneys: seven stacks over 420 × 480 m): one blueprint in one frame, placed at a park point (`LandmarkDef.at`, no hero), with `sites` (each site's groups): the park gives each site its own pad (all at the frame's height), tree and building clearing and zone circle (`LandmarkZone` `centre`), the near version is built and dropped by the nearest site and each site hands over from near to far on its own distance (one mesh laid out by site and drawn in groups, one far mesh with a per-site dither: `Landmark.tsx`, `sites.ts`, `addSiteFade` in `fade.ts`; `near` gives the range where `LOD.NEAR` is short, the chimneys' 450 m), `impostor: false` keeps thin stacks as geometry on phones, and `replaces` drops the park's placeholder points.
- **Walking into it:** a landmark zone (`zone.ts`, `ZoneDriver.tsx`, `walk/ZoneWalk.tsx`) hands the park's gardener to the Rapier walker inside a circle around the building, with no pop at the edge.
- **A zone in the city ring:** the zone's circle reaches the building's farthest part, so a landmark with plazas and lots (the Arena's is 224 m) takes in city streets. Its walker now walks round the park's own buildings in the circle (`LandmarkZone` `obstacles`, from `Park.tsx`; canopies are walked under). Check what falls in the circle.
- **Drive the walker up every climbable stair at 1×, not only 8×.** The Grúa Portal's north-east flight crossed a low sill tie. The walk colliders start a flight's ramp 1 m in from a deck at its foot's height, so the ramp met the tie's top, and the walker stalled at 1× while 8× sprints forced through. Grúa's `flightsClear` stands the walker's body along each flight's ramp, as the colliders lay it, against every truss, beam and box. Move it into `kit/check` when a second building needs it.
- **Fit the photo|render camera to the photo before judging the match.** Three of the eight new landmarks' pairs were shot from the wrong side, and so were mirrored: the Archivo's porch, the Grúa Portal's legs, and the Salón's portal, which faced the wrong way altogether. The user's red marks only made sense once the camera stood where the photographer stood, worked out from landmarks in frame.
- **Neighbours' pads share one height** (`parque/load.ts`): each landmark's pad is flat at the roll's height at its own centre, so two whose pads overlap stood 15 cm apart and the higher one showed through the other's paving (Niños CONARTE against the Papalote). Whole landmarks whose pads meet now take one height per group (a site's if any member meets one, else the first placed's). A new landmark next to an old one can shift the old one by a few tenths of a metre; look at the `[parque] … stands at their height` logs.
- **Circle zones take in the sites inside them** as footprint zones do: gate A2 stood inside the Arena's circle, whose walker took over first and walked the gardener through the gate's booth. Send the gardener at every site from several sides once placed.
- **Ground layers from far off:** the park's near plane follows the camera's clearance (`parque/nearPlane.tsx`: half its distance to anything, 0.1 m when walking, ~60–100 m flying at 150–250 m). At a fixed 0.1 m the depth steps reached ~10 cm at 400 m, and Horno 3's plaza (12 cm over the lawn) and Nave Lewis's lapped roof slabs z-fought as stripes and patches from the fly-over. The clearance takes each landmark's height from its blueprint's part bounds, over its pads. Still lay a style's ground in sheets per layer, each with a larger `polygonOffset` (Arena L: plazas, inlays, decals): the stage and the low views keep the 0.1 m near plane. Run the flicker test from 400 m up.
- **Paving meets the streets:** a landmark's plazas and lots run out to the kerbs of the streets round them. Take each edge from `park.json`'s road centreline, offset by its half width less 0.5 m so the paving tucks under the road's edge. The Arena's lots stopped on lawn 8–75 m short of Av. Madero and Av. Fundidora, and the user read it as "roads dont connect cleanly with the pavement of buildings". Where a lot meets the park's fence, stop 1 m inside it. The park then joins its own paths to any landmark's ground paving (`parque/joins.ts`, on the data before the ground map is built): a dead-end path or road pointing at the paving within 25 m is carried on under it, and a path running along it with a sliver of lawn (under 1.25 m) slides under its edge. A wider verge is left, as meant. Roads never move. Paving here means `concrete` decks at ground level.
- **Shadows from the sky:** the real shadow map covers a 60 m patch round the gardener. Every building also casts **painted shadows** (`parque/sunShade.ts`, drawn by `sunShadows.tsx`): a depth map of the buildings alone from the sun, over a square that follows the view, redrawn when the sun or the view moves on or when what the casters draw changes (not on a timer: whoever changes it calls `markSunShade()`, which `Landmark.tsx` does when it shows or hides its far or near version or one of its sites, mounts a near version while it is shown, every 2 s while a spinning mesh is shown, and on unmount, and `buildings.tsx` on mount; a new caster that changes after mount must call it too). The ground and the buildings take them, giving way to the real ones inside the patch. `Landmark.tsx` puts every landmark's near and far meshes on the caster layer (`castSun`) and their materials through `addSunShade` (Lambert or Standard; a material without `lights_fragment_begin` is left alone), so a new landmark needs nothing. A prop or city mesh that should cast or take them gets the same two calls. A near mesh that would cast a shadow nobody sees casts none, real or painted (`edificios/shadow.ts`): what its builder marked `shadow: false` (`kit/sign.ts`'s printed faces), a standing 2-triangle quad that isn't double-sided (any other print; a banner hung off its wall is), and a sheet at most 0.3 m thick lying within 0.3 m of the ground (plaza paving, paths, lawn banks); a thin deck raised above that, a canopy or a spinning mesh keeps casting.
- **Slopes the walker can climb:** the walker climbs 45°. A roof that springs from the ground at less than that (the Arena's vault, 44°) needs a kerb collider along its foot if it isn't meant to be climbed.
- **Performance:** run `/prototype/parque?bench=1` before and after, with worst and p99 columns. The caps are about 300k triangles, 120 calls and 60 fps on desktop, plus the phone bench (`pnpm test:phoneLAN`).
  The Node gate `node scripts/pinata/slot.mjs node node scripts/perf/landmarks.mjs` comes first and takes about 2 s: it fails on a near version over its tier's budget (L 40k, N 15k), a far one over 6k, an interior over 80k, a count that differs from `scripts/perf/baseline.json`, or more landmark draws at the park's worst spot than the baseline's + 2; `--update` records a change the user accepted. It doesn't replace the bench, which is the only source of frame times. The park's 300k / 120 caps sit in `scripts/perf/baseline.json` (`budgets.park`) for the phone at noon only, until the user confirms they apply to desktop too; the view gate (`scripts/perf/views.mjs`), not this one, checks them.
  The view gate `node scripts/perf/views.mjs http://localhost:<your worktree's port> --tree <worktree>` (about a minute, three Chromes, its own three shoot slots: run it directly, not under a plain `slot.mjs shoot`) counts WebGL calls, triangles and GL memory at fixed park views, the cluster (10, 510) and Horno 3 (150, 470) among them, in desk-noon, desk-night and phone-noon. It fails on a phone-noon median over 300k / 120, on night drawing more than 6 calls over noon (or the allowance of that view's own `night-calls-<view>` entry in `scripts/perf/baseline.json`, as Nave Lewis's 9), and on a count or the memory past the tolerance recorded there; that last regression fails when the baseline was recorded clean, its commit is an ancestor of the served tree's HEAD, the server really serves `--tree` (Vite's `/@fs<tree>` answers) and nothing outside `scripts/`, `docs/` and `.claude/` is uncommitted there, and is a warning otherwise (the shared checkout with other sessions' edits): to gate a change, commit it in your worktree and run against that worktree's own server; `--strict` fails it anyway. A change the user accepted is recorded by committing the change first (a WIP commit will do), then `--runs=3 --update` on that worktree's own server (it refuses a dirty tree), then committing the baseline on top. It never gates on time; `--ab=<baseA>,<baseB>` takes every shoot slot and compares frame, GPU and CPU ms of two servers.

## 4. City buildings (tier C)

- **Data:** `park.json` drops OSM's building type. Carry `building=*`, `building:levels`, `roof:shape` and shop/amenity tags through `scripts/parque/build-park.mjs` into `parque/data/types.ts`, then run `check.mjs`.
- **Archetypes:** 4–6 archetypes from type × footprint × height, with Monterrey in mind:
  - a flat-roofed **casa** with a parapet and a water tank
  - a **local** with a roll-up shutter and a painted sign band
  - a **bodega** in corrugated card with a sawtooth or barrel roof
  - a **multi-storey** block with window bands
  - **civic** buildings: school, church, hospital
- **Variety:** seeded per OSM id, so it's stable across builds.
- **Detail:** windows, doors and floor lines are *painted* in the paper per floor. They are not modelled, except for a few protruding pieces: parapet, eaves, awning and tank.
- **Aliasing:** fade fine print to flat colour with distance (§2 point 6), and keep text on a canvas print.
- **Merging and levels:** merge per 64 m chunk into one mesh per material. Levels: near is full trim, mid has no trim, far is today's prism, all through the park's `levels.ts` hysteresis.
- **Budget:** the ~40k is near and mid on screen together; the far prisms are what the park already pays today.
- **The look round:** run it on the park itself with `?buildings=A|B|C` and fixed viewpoints: a street edge, the meadow, and dusk. Screenshots use `scripts/parque/walk.mjs`, which has fixed viewpoints. The spec calls this look round 4 (`docs/superpowers/specs/2026-09-26-fundidora-park-design.md`).
- **Collisions:** prisms block the park gardener through `world.walkable`; no Rapier is needed.

## 5. Props (tier P)

- **Build:** one builder per prop with `paperPiece` (`arboles/pieces/kit.ts`): an SDF shape, simplified to a triangle budget, wrapped in tile-mosaic paper with relief, painted by region. Crepe fringe (`jardin/crepe.ts`) where it helps.
- **Budgets:** rock ~300, crate ~400, barrel ~600, lamp ~800, bench ~1.2k triangles. Build under 100 ms.
- **Where they live:** builders in `src/pinata/prototype/utileria/<prop>.ts`, with their own stage at `src/routes/prototype.utileria.tsx` and `/prototype/utileria?prop=<key>&variant=<L>`. Model the stage on the arboles stage and its `?pieces=1` preview (`arboles/pieces/Preview.tsx`), with the gardener for scale and the same ← / → keys.
- **Showing them:** 2–3 looks per prop on that stage. Ask the setting questions up front, e.g. "steel drums or wooden barrels? This is a steelworks".
- **Drawing:** instanced, one draw call per kind.
- **Hundreds of one prop seen from afar** (park benches, lamps, rocks along the paths): don't make a simplified mid mesh. Draw the full prop near, and an octahedral impostor beyond, reusing the park trees' code (`parque/impostors.ts`, `impostorTrees.tsx`, the swap fade included). See `docs/pinata-flora.md` §4.
- **Placement:** seeded, clear of water, avenues and landmark zones. Draw near the gardener only.
- **Collision** is circles and boxes, widened by the 0.3 m body radius. A lamp blocks at its post only.
  - **In the park:** add them to `world.walkable` (`parque/Park.tsx`) and to the plot's `blocked` (`parque/plot.tsx`).
  - **In the garden:** there's no `world` there. The gardener and visitors are blocked per 1 m tile by `blockedTile` (`jardin/Garden.tsx`), so add a sub-tile shape test there, so a round prop doesn't block its whole tile.
  - **Inside a landmark zone:** use Rapier primitives.
- **Night:** a prop that lights up (a lamp, a lantern) reads `CIELO.uniforms.uNight` (`cielo/uniforms.ts`, 0 by day to 1 at night) for its glow and pool of light. Its cascade switch-on is at dusk, like the landmarks' lamps (`edificios/fx/lamps.ts`).

## 6. Checks before you show anything

- `npx tsc --noEmit 2>&1 | grep -E "edificios|parque|cielo|jardin"` prints nothing, and the page logs no errors.
- `checkBlueprint` reports 0 problems (tiers N and L): on the stage's console and in `node --test src/pinata/prototype/edificios/blueprints.test.ts`. The park skips it, so a quiet park console proves nothing.
- Look at **every** screenshot yourself: the four views and matched reference angles; for tier L, also the joints up close and the night looks.
- **Flicker test:** 3 frames from 250–300 m with small camera nudges, zoomed with a narrow FOV, **and 3 from 400 m straight down** once it's in the park (the ground layers, §3.8). They must match.
- **Phones:** a phone-emulated park camera follows the gardener and can't be placed. Check the phone path through the landmark's logs (its impostor bake) and `window.__landmarks.<key>.show('far')` on desktop.
- Triangles and draw calls are reported, within budget.
- For anything walkable, the traversal and sprint tests (§3.7) pass.
- **Git:** other sessions share the worktree **and stage their own files**, so a bare `git commit` sweeps up their staged work. Commit with `git commit -- <your paths>` after checking each file's diff holds only your hunks. `git commit -- <dir>` skips untracked files, so `git add` new files first. Never stash or restore. The commit trailer is `Co-Authored-By`.
- **Other building sessions:** they edit `kit/`, the registries and `parque/` at the same time. A session committing a kit file by path once took the Arena's uncommitted hunks with it. Before editing shared files, message the other sessions (`ListAgents`, then `SendMessage`) and name the files. Commit kit changes on their own and promptly, then tell them.

## Horno 3's history

The record from the drone videos to L: commits 6ec82c2 (round 1) → b9efcca (the blueprint) → b9518c8 (round 2) → 53360b3 (fx) → 6e40d98 (connections) → c651643/ca710a1 (fixes after the pick) → f0a4406 (only L kept) → c59b044/765e46f/e4b44f1/459c2d2/1a8b639 (walk mode, stairs, jump, Rapier, rails and lattices). The briefs are in `.superpowers/sdd/2026-09-26-fundidora-park/horno3-*.md`.
