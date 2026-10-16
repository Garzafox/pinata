---
name: pinata-building
description: Use when making or revising anything built for the piñata world (a landmark or hero building like Horno 3, Nave Lewis, Arena Monterrey or the chimneys; a named building; the park's ordinary OSM buildings; or props such as rocks, barrels, crates, benches and lamps), or when the user reports parts that don't connect, rails that miss, stairs that can't be climbed, gaps the player should fit through, flicker from a distance, glass that looks like a wall, or buildings that look blocky. Not for trees or other plants (pinata-flora), animals (pinata-animal) or humans (pinata-human).
---

# Buildings and objects for the piñata world

The full process, with each lesson and where it came from, is `docs/pinata-buildings.md`. Read it before building. This file
is the short version.

## 1. Pick the tier (most buildings are not Horno 3)

| Tier | Examples | Pipeline | Near budget |
|---|---|---|---|
| **P · prop** | barrel, crate, rock, bench, lamp | `paperPiece` (`arboles/pieces/kit.ts`), 2–3 looks, instanced, circle/box collision | 0.3–1.5k |
| **C · city** | the hundreds of OSM houses, shops, warehouses | OSM tags → 4–6 archetypes, painted windows, merged per 64 m chunk, prism far | ~40k for all on screen |
| **N · notable** | Casa Rosa, Centro de las Artes | a light blueprint, massing, one look | 5–15k |
| **L · landmark** | Horno 3, Nave Lewis, Arena, the chimneys | blueprint → massing → style (L by default) → fx → walkable → far and park | ≤ 40k |

- **Unsure what the player does there?** Ask: climb it, go in, or only walk round it. That sets how much of step 6 applies.
- **Named park buildings** (Cineteca, Casa Rosa) stay C until the user promotes them.
- **Many copies of one prop far away:** show the full prop near and impostors beyond, reusing the trees' `parque/impostors.ts` and `impostorTrees.tsx` (pinata-flora §4). Never a simplified mid mesh.
- **Plants go to pinata-flora.**

## 2. The user's bar, in the order they judge

1. **Complete and faithful to the real place.** Gather references first and ask for photos or video. For N and L, write a part list before styling.
2. **Everything connects, and nothing ends in the air:** pipes, arms, trusses, rails into posts, walkways flush with their decks.
3. **When asked to fix a joint, add the structural piece; never move or rotate what's there.**
4. **Lean triangles.** They read the perf panel, so state the count every time.
5. **The building reads as distinct from its machinery,** in colour and in form. Signs are crisp canvas prints (`kit/sign.ts`) and must be legible.
6. **No noise:** no light blotches, no dense stripes or moiré, **no flicker at distance**.
   - Decals sit at least 4 cm proud with a polygon offset.
   - Nothing touching sits flush in the same plane: offset it 6 cm.
   - **Glass with a room behind it** is see-through up close and an opaque tint beyond 45–110 m.
   - **Mirror glass with nothing behind it** is `mosaicMaterial({ mirror: true })`: opaque, its panes on a straight grid. The mosaic's staggered rows make glass read as a stone wall.
7. **Papercraft,** in the spirit of Viva Piñata. Voxels and plain prisms read as "too blocky". Build a requested mix exactly as asked.
8. **They play it:** 8× sprints, every stair, the rides, jumps, and gaps they expect to squeeze through. The walker climbs 45°, so a roof that meets the ground at a shallower angle gets a kerb collider along its foot unless it's meant to be climbed.

Screenshot markup is literal: a red circle is the exact spot.

## 3. Landmark steps (N does 1–4 and 7)

0. **The kit:** `edificios/kit/` holds the parts and kinds, `geometry`, `check`, `massing` and `passes`, Horno 3 L's paper (`mosaic`, `sheet`, `sign`, `paint`), `foil` (the mirror Domo), `water` (pools, weirs and their night lamps) and `spin` (moving parts).
   - **Per building:** the spec passed to `checkBlueprint` (groups, `REQUIRED`, `site`), and `info.ts` with its frame, `FOOTPRINT`, `CAMERAS` and `GARDEN_VIEW`. Take `FOOTPRINT` from `park.json`'s ring minus `parque/geo` `centroid`.
   - **Registering a building:** `types.ts` (`BUILDINGS`, `BUILDING_NAMES`), `views.ts`, `landmarks.ts`, `walk/world.ts`, `walk/rides.ts` and `fx/buildings.ts`.
   - **Never import another building's variant internals** or another session's. Copy them, or move them into the kit.
1. **References and anatomy:** `docs/reference/places/fundidora/<key>-anatomy.md`, with parts, sizes and the silhouette from the garden.
   - Measure the distance from the garden: Horno 3 is 570 m away; Nave Lewis is ~190 m, so its near version is always on screen.
   - Photos pasted in chat aren't on disk. Ask the user to save them into `images/<key>/`, and name them in the anatomy doc.
   - **For the grounds (fountains, plazas, beds), get a satellite top-down** and scale it by a known dimension. Ground photos got Nave Lewis's fountain wrong twice.
   - **Check which way each photo looks** before placing anything from it, using landmarks in frame.
2. **Blueprint:** `edificios/<key>/blueprint.ts`, with `PARTS` from the kit's kinds and roles, in metres, the origin at the OSM centroid.
   - `checkBlueprint` must report **0**. Add a rule for each new class of bug.
   - **Don't add a role.** It breaks every style's exhaustive switches. Use the per-part `paint` or `shine` hints, and extend a kind (`hall.section`, `vessel.axis`) before adding one.
   - **Sheets that meet edge to edge flicker as dashes:** lap them 5–15 cm. The lap rule is Nave Lewis's `porchLaps`; the second building that needs it moves it into `kit/check`.
   - **One owner per part across landmarks:** check the other landmarks' blueprints for anything in your footprint (the Lewis chimney belongs to the chimneys).
   - **Prove every new rule with a seeded break** (a moved or resized part) before trusting it. A rule that measures the wrong part never fires.
   - **A new kind** touches:
     - `kit/parts`
     - `kit/geometry` (`distanceTo`, `boundsOf`)
     - `kit/check` (`pointsOf`, and the `RESTING`, `END_ON` and `SOLID` lists, the sign's wall kinds)
     - `kit/massing` `KINDS`
     - `far.ts`
     - `walk/colliders.ts`
     - every style's exhaustive per-kind map

     `tsc` finds the switches but not the check's lists: a kind missing from those is silently skipped.
3. **Massing:** variant I, compared with the top-down reference in the drone view (key 4). The user OKs the layout.
4. **Style:** by default, build one variant in Horno 3 L's mosaic and palette, from the kit. The user has ended on L for every landmark: Horno 3, the Arena (no round), the chimneys (back to Horno 3's palette) and Nave Lewis (A, L unchanged).
   - Offer a round only if the building needs something L can't give, and ask first. In a round, vary within L (palette, detail, one element), not the technique; the user cherry-picks single elements across variants.
   - **In a round:** one file per letter on the shared `PARTS`, one background agent each, and you commit them all. Show a contact sheet, a table of triangle counts, and a **full link for each variant** (`http://localhost:3003/prototype/edificios?b=<key>&variant=<L>`).
   - Their pick ends the round. **"Go with X" means delete the others.** First salvage the elements the user liked into the kit (D's sphere became `kit/foil`).
5. **Fx:** tag `aPart` and `aRole` (`edificios/fx/tag.ts`), and add the building's night plan to `fx/buildings.ts` **before showing any night shot**. `defaultLight` lights every non-window role like a window: it lit Nave Lewis's mirror Domo in a grid and its pools as glass. Give water `LIGHT.NONE` (kit water lights itself), and take coloured uplights from the night photos with `tint`.
6. **Walkable:** Rapier colliders per kind (`edificios/walk/colliders.ts`). Prove it by driving the gardener: every flight up and down, flood fill, 8× sprints, rails, openings, rides.
7. **World:** `far.ts` gives the far version. Register in `landmarks.ts` and the park's `PLACED`, clear the prism and the footprint, add the zone handoff, and bench before and after. Meshes with `spin` turn in the park too (`Landmark.tsx`).
   - **Layer-1 gate, before committing:** `node scripts/pinata/slot.mjs node node scripts/perf/landmarks.mjs` builds every landmark and interior in Node (~2 s, no browser) and fails on a near version over 40k triangles (L) or 15k (N), a far one over 6k, an interior over 80k, a count that moved from `scripts/perf/baseline.json`, or more draws at the park's worst spot than the baseline's + 2 (the eight landmarks of e582de6 push it from 65 to 114). Warns at 60k (an interior) and 30 meshes. A change the user accepted: run it with `--update` and commit the baseline with the change. It counts triangles and draws, not frames: it doesn't replace the bench, the only source of fps.
   - **Layer-2 view gate, after the bench:** `node scripts/perf/views.mjs <your worktree's own vite server> --tree <worktree>` (~1 min warm; the shared :3003 only warns) counts GL calls, triangles and memory at fixed park views (the cluster and Horno 3 among them) in desk-noon, desk-night and phone-noon, and takes three shoot slots itself: run it directly or under `slot.mjs --count=3 shoot`, never a plain `slot.mjs shoot` (exit 2). It fails on a phone-noon median over 300k triangles or 120 calls, on night drawing more calls over noon than `scripts/perf/baseline.json` allows (6, or a view's own entry) and on a count or the memory past the baseline's tolerance; after a change the user accepted, commit it first (a WIP commit will do), then `--runs=3 --update` on that server and commit the baseline. Details and `--ab` timing: the header of `scripts/perf/views.mjs`.
   - **The zone circle** reaches the farthest part, lots and plazas too. In the city ring it takes in streets, and its walker walks round the park's buildings inside it (`LandmarkZone` `obstacles`). List what falls in the circle.
   - **Ground layers:** the park's near plane follows the camera's clearance (`parque/nearPlane.tsx`), but the stage and low views keep 0.1 m, where plazas, inlays and decals 5–10 cm apart z-fight at 400 m. Lay each layer on its own sheet with a larger `polygonOffset` than the one under it.
   - **Paving to the kerbs:** plazas and lots run out to the surrounding streets' kerbs (`park.json` centreline offset by half width less 0.5 m), and 1 m inside the park fence. `parque/joins.ts` joins the park's paths to the paving (dead ends carried on, slivers under 1.25 m closed).
   - **Shadows:** landmarks cast and take the park's painted building shadows through `Landmark.tsx` (`parque/sunShade.ts`: `castSun`, `addSunShade`). Nothing to do per building. A new prop or city mesh gets both calls.

## 3b. Interiors

`edificios/<key>/interior/index.ts` → a `BuildingInterior` (`edificios/interior/types.ts`), on the stage at `?inside=1`, fitted inside the shell (`&shell=1`), with ceilings hidden from above, paper crowds (`interior/people.ts`) and 10–20 spots. Never empty, things to do, ≤ 60k triangles. Full notes: `docs/pinata-buildings.md` §3.9.

## 4. Before showing anything

- `tsc` shows no errors for edificios, parque, cielo or jardin, and the page logs none.
- `checkBlueprint` reports 0, and each new rule has caught a seeded break.
- You've looked at every screenshot yourself: `scripts/edificios/shot.mjs views|cam|flicker`.
  - In zsh, pass the camera numbers as literal arguments. A `$var` holding them all arrives as one argument, and the shot silently renders empty sky.
  - A phone-emulated park camera follows the gardener and can't be placed, so check the phone path through its logs and `window.__landmarks.<key>.show('far')`.
- The flicker test: 3 nudged frames from 250 m **and from 400 m straight down**, all identical.
- Triangles are within budget: `scripts/perf/landmarks.mjs` passes (step 7), and a new landmark has its tier in `scripts/perf/baseline.json` and is recorded there with `--update`. `scripts/perf/views.mjs` passes on a server serving your tree (step 7), or you have said which view moved and why.
- The walk tests pass.

## 5. Other sessions share the kit

Other building sessions edit `kit/`, the registries and `parque/` at the same time.

- Before editing those, message them (`ListAgents`, then `SendMessage`) and say which files.
- Commit kit changes on their own and promptly, then tell the other sessions.
- Commit only your own paths (`git add` new files, then `git commit -- <paths>`), after checking each diff holds only your hunks. Never stash.
