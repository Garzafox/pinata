---
name: pinata-building
description: Use when making or revising anything built for the piñata world (a landmark or hero building like Horno 3, Nave Lewis, Arena Monterrey or the chimneys; a named building; the park's ordinary OSM buildings; or props such as rocks, barrels, crates, benches and lamps), or when the user reports parts that don't connect, rails that miss, stairs that can't be climbed, gaps the player should fit through, flicker from a distance, or buildings that look blocky. Not for trees or other plants (pinata-flora), animals (pinata-animal) or humans (pinata-human).
---

# Buildings and objects for the piñata world

The full process, with each lesson and where it came from, is `docs/pinata-buildings.md`. Read it before building. This file
is the short version.

## 1. Pick the tier (most buildings are not Horno 3)

| Tier | Examples | Pipeline | Near budget |
|---|---|---|---|
| **P · prop** | barrel, crate, rock, bench, lamp | `paperPiece` (`arboles/pieces/kit.ts`), 2–3 looks, instanced, circle/box collision | 0.3–1.5k |
| **C · city** | the hundreds of OSM houses, shops, warehouses | OSM tags → 4–6 archetypes, painted windows, merged per 64 m chunk, prism far | ~40k for all on screen |
| **N · notable** | Casa Rosa, Centro de las Artes | a light blueprint, massing, one look round | 5–15k |
| **L · landmark** | Horno 3, Nave Lewis, Arena, the chimneys | blueprint → massing → variants → fx → walkable → far and park | ≤ 40k |

- **Unsure what the player does there?** Ask: climb it, go in, or only walk round it. That sets how much of step 6 applies.
- **Named park buildings** (Cineteca, Casa Rosa) stay C until the user promotes them.
- **Many copies of one prop far away:** show the full prop near and impostors beyond, reusing the trees' `parque/impostors.ts` and `impostorTrees.tsx` (pinata-flora §4). Never a simplified mid mesh.
- **Plants go to pinata-flora.**

## 2. The user's bar, in the order they judge

1. **Complete and faithful to the real place.** Gather references first and ask for photos or video. For N and L, write a part list before styling.
2. **Everything connects, and nothing ends in the air:** pipes, arms, trusses, rails into posts, walkways flush with their decks.
3. **When asked to fix a joint, add the structural piece; never move or rotate what's there.**
4. **Lean triangles.** They read the perf panel, so state the count every time.
5. **The building reads as distinct from its machinery,** in colour and in form. Signs are crisp canvas prints and must be legible.
6. **No noise:** no light blotches, no dense stripes or moiré, **no flicker at distance**. Decals sit at least 4 cm proud with a polygon offset. Nothing touching sits flush in the same plane: offset it 6 cm. Glass is see-through up close and opaque tint beyond 45–110 m.
7. **Papercraft,** in the spirit of Viva Piñata. Voxels and plain prisms read as "too blocky". Build a requested mix exactly as asked.
8. **They play it:** 8× sprints, every stair, the rides, jumps, and gaps they expect to squeeze through.

Screenshot markup is literal: a red circle is the exact spot.

## 3. Landmark steps (N does 1–4 and 7)

0. **The kit:** generic code still lives in `edificios/horno3/{blueprint,massing}.ts`. The first new landmark moves it to `edificios/kit/` and re-exports it, so Horno 3 builds unchanged. Make these per-building inputs: `checkBlueprint`'s groups, `REQUIRED` and ±80 m `site`, plus the stage's `CAMERAS`/`GARDEN_VIEW`. Never import another building's or another session's variant internals.
1. **References and anatomy:** `docs/reference/places/fundidora/<key>-anatomy.md`, with parts, sizes and the silhouette from the garden. Measure the distance: Horno 3 is 570 m away, Nave Lewis ~190 m, so its near version is always on screen.
2. **Blueprint:** `edificios/<key>/blueprint.ts`, with `PARTS` from the kit's kinds and roles, metres, origin at the OSM centroid. `checkBlueprint` must report **0**; add a rule for each new class of bug.
3. **Massing:** variant I, compared with the top-down reference in the drone view (key 4). The user OKs the layout.
4. **Variants in parallel:** one file per letter on the shared `PARTS`, one background agent each, and you commit them all. Show a contact sheet and a table with triangle counts. Their pick ends the round; "delete all, keep X" means delete.
5. **Fx:** tag `aPart` and `aRole` (`edificios/fx/tag.ts`), and add the building's night plan to `fx/buildings.ts`.
6. **Walkable:** Rapier colliders per kind (`edificios/walk/colliders.ts`). Prove it by driving the gardener: every flight up and down, flood fill, 8× sprints, rails, openings, rides.
7. **World:** `far.ts` gives the far version; register in `landmarks.ts` and the park's `PLACED`; clear the prism and the footprint; add the zone handoff; bench before and after.

## 4. Before showing anything

- `tsc` shows no errors for edificios, parque, cielo or jardin, and the page logs none.
- `checkBlueprint` reports 0.
- You've looked at every screenshot yourself: `scripts/edificios/shot.mjs views|cam|flicker`.
- The flicker test: 3 nudged frames from 250 m, all identical.
- Triangles are within budget.
- The walk tests pass.
- Stage explicit paths only; never stash.
