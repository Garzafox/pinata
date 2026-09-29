---
name: pinata-flora
description: Use when making or revising trees, shrubs, flowers, cacti (nopal, agave), grasses or other plants for the piñata garden (jardín) or Parque Fundidora, when adding plant variants to /prototype/arboles, or when the user reports park trees that swap jarringly, look glitchy in motion, show white mosaic lines, patchy trunks, giant bricks, hidden branches, or crowns like mushrooms. Not for buildings or props (pinata-building), animals or humans.
---

# Plants for the piñata world

The long form, with each lesson and where it came from, is `docs/pinata-flora.md`. Read it before building.

**Core rule:** a plant is designed once, at garden quality. The park draws that same model up close and impostors of it
beyond. It never gets its own cheaper design, and never a simplified copy.

## 1. Garden first, on the shared stage

- **The stage is `/prototype/arboles`.** The contract is `arboles/types.ts`: a variant is `variants/<letter>.ts`
  exporting `TreeVariant { name, blurb, build(kind) }`. Don't start a new route or directory per plant.
  - A new family (cacti, shrubs) generalises the stage once, with a `?family=` switch and per-family `KINDS`,
    `HEIGHT` and `SPOT`. `TreeVariant` stays the same. Don't add it to `TreeKind`.
- **Tag every mesh's `part`:** `trunk` (wood, stems, pads), `canopy` (foliage) or `flowers`. The animations and the park
  read them.
- **Budget per plant:** ≤ ~7k triangles, ≤ 250 ms to build, ≤ 4 meshes.
- **The round:**
  - 10 variants from 10 parallel background agents, one letter each; the controller commits
  - a contact sheet plus a table of triangles and ms
  - the user picks, then you refine or mix

## 2. The look bar

- The house style is **A, crepe flecos** (`variants/a.ts`); C, pompoms, is kept as the alternative.
- The materials are SDF tile-mosaic paper for wood and crepe for foliage.
- **Structure shows** between clumps.
- **No mushroom domes.**
- The silhouette comes from references.

## 3. Moving

- Add the style to `LIVE_STYLES`, and set its chips in `chipStyleOf` (`arboles/motion/settings.ts`).
- The behaviours alive, fell, piñata and harvest work through the part tags.

## 4. Park

| | |
|---|---|
| near | the garden model itself, within 60 m (hysteresis 6 m, cap 24); casts shadows |
| beyond | octahedral impostors (`parque/impostors.ts`); all kinds share 32 MB of atlases |
| swap | a 0.3 s timed fade: alpha-to-coverage, or dither on `?aa=0`; **never a simplified mid mesh** |

- Scale the height fully and the girth by `girthOf` (`treePlace.ts`).
- Materials go through `parkPaper()` (`treePaper.ts`: grout, tile and band fades). Never edit `paper/tileMaterial.ts`.
- **Small plants** (under ~2 m) cull beyond the distance where the impostor is a few px. The full cap of 24 is shared with the trees.
- The first non-tree plant makes `impostorTrees.tsx` and `treeLevels.ts` take a list of kinds. Don't fork them.

## 5. Before showing anything

- `tsc` is clean for `arboles` and `parque`, and the page logs no errors.
- You've looked at every screenshot: the contact sheet, the swap frames, a grove, the fly-over.
- `node scripts/parque/walk.mjs --bench` stays ≤ 300k triangles and ≤ 120 calls.
- The triangles, ms and atlas MB are stated.
- Stage explicit paths only; never stash.
