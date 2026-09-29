# Plants for the piñata world

Trees, shrubs, cacti, flowers, grasses: anything that grows. This is the long form of the `pinata-flora` skill. It is
what the tree rounds on `/prototype/arboles` and `/prototype/parque` taught (2026-09-26 … 29). The user's verdicts are
in the memory note `pinata-arboles-feedback`.

The rule under everything: **a plant is designed once, at garden quality, and the park draws that same model.** The park
never gets its own cheaper design, and never a simplified copy of it.

## 1. What the user judges, in order

1. **Looks like the garden, made like the piñatas.** SDF tile-mosaic paper (`paper/sdf`, `paper/tileMaterial.ts`) for
   wood and stems, crepe for foliage. The house style is **A, "Flecos de crepé"** (`arboles/variants/a.ts`): rows of cut
   crepe fringe glued round clumps, each row hanging over the one below. **C, "Pompones de crepé"**
   (`arboles/variants/c.ts`), is the kept alternative.
2. **Structure shows.** The user likes seeing branches between the canopy clumps: clumps sit apart, and the limbs, forks
   and trunk show between them. A solid crown that hides the branches was a complaint against A's first pass and D.
3. **No mushroom domes.** A smooth, wide cap on a stalk reads as a giant mushroom. F (honeycomb) was dropped for it. Break
   crowns into clumps, droops and gaps.
4. **Each kind reads as the real plant.** Sabino: a tall drooping column. Encino: a broad dome of crooked limbs. Palo
   verde: no crown, fringe along green zig-zag twigs. Get the silhouette from references before styling.
5. **Lean triangles.** They read the perf panel, so state the count every time.
6. **Rejected before: cheap park-first plants.** Faceted pompom balls, doily tiers and slotted cards "look nothing like
   the garden trees". So were **jarring swaps** between a full tree and a simplified mesh.

## 2. The variant round (every new plant)

The shared stage is **`/prototype/arboles`** (`arboles/Arboles.tsx`), with the contract in `arboles/types.ts`. Don't start
a new route or directory per plant.

- **Contract.** A variant is `variants/<letter>.ts` default-exporting a `TreeVariant { name, blurb, build(kind) }`.
  `build` returns `TreeBuilt { meshes: { geometry, material, part }[], triangles }`, built at the origin with the base at
  y = 0.
- **Every mesh gets a `part`:** `'trunk'` (wood, stems, pads: what stays), `'canopy'` (foliage: shakes, sheds, regrows),
  or `'flowers'`. Untagged means canopy. The animations and the park both read the tags.
- **A new family (shrubs, cacti, flowers) is the first to need other kinds.** Its first round generalises the stage
  once: a `?family=` switch with per-family `KINDS`, `HEIGHT`, `KIND_NAMES` and `SPOT`, with `TreeVariant` and
  `TreeBuilt` unchanged. Trees keep working as they are. Don't add cacti to `TreeKind`: every tree variant would then
  have to build them.
- **Budgets per plant:**
  - ≤ ~7k triangles (A's trees are 4.8–6.9k)
  - ≤ 250 ms to build
  - ≤ 4 meshes, one per material
- **Ten variants from ten parallel agents** is how the user asked for them: one background agent per letter, and each
  touches only its own `variants/<letter>.ts` (plus `variants/<letter>/`). The controller commits. They pick several,
  then refine or mix (K and L mixed C's structure with A's flecos). A pick ends the round.
- **Show a contact sheet** (every variant, every kind, the same camera) and a table with triangles and build ms per
  kind. Look at every image yourself first.

## 3. Animation hooks (`arboles/motion/`)

- The four behaviours are `alive`, `fell`, `pinata` and `harvest` (`motion/settings.ts`). They work through the part
  tags: `TreeRig` sways the canopy, fells or bursts it, leaves the trunk standing, and regrows it.
- A style that moves must be in `LIVE_STYLES`, and `chipStyleOf(style, kind)` says whose falling chips it drops
  (`pieces/chips.ts`). Fruit, logs, stumps and confetti are in `pieces/`.
- The gardener chops with `CLIPS.chop` (`humano/pose.ts`). The axe is attached to the `handR` bone by name
  (`arboles/axe.ts`).

## 4. Into the park: the same model, then impostors

The park code is `parque/impostorTrees.tsx`, `impostors.ts`, `treeLevels.ts`, `treePlace.ts` and `treePaper.ts`. Placement
comes from `park.json` (traced from satellite) plus a hand layer.

| Distance | What's drawn | Numbers |
|---|---|---|
| near | **the garden model itself**, `variant.build(kind)`, instanced | within `FULL_MAX` 60 m, `HYST` 6 m, at most `FULL_CAP` 24; casts shadows |
| beyond | an **octahedral impostor** of that model | hemi-oct `GRID` 6×6 frames, albedo + normal/depth, 3-view blend with parallax; all kinds share a 32 MB budget |
| the swap | a timed cross-fade | `FADE` 0.3 s; alpha-to-coverage on MSAA, Bayer dither on `?aa=0` (phones); never a distance band where trees sit half-dithered |

- **Never a simplified mid mesh.** A mid mesh from meshoptimizer or card-thinning merges the crepe into flat cards. The
  user called it jarring, and it was replaced by impostors. `?lod=meshes` keeps the old path only for comparison.
- **The first plant that isn't one of the four trees** makes `impostorTrees.tsx` and `treeLevels.ts` take a list of
  kinds with a build function, instead of importing the four tree `KINDS`. Don't fork them.
- **Small plants get a far cull.** Anything under about 2 m (nopales, shrubs, flowers) drops out beyond the distance
  where its impostor is under a few pixels tall, fading over the same 0.3 s. Otherwise thousands of sub-pixel quads cost
  draws and shimmer for nothing. The full-model cap (24) and the page budget are shared with the trees: split the cap per
  family, don't add a second 24.
- **The impostor memory is shared.** More kinds means smaller frames. State the atlas sizes and MB (the console logs
  them at bake), and ask before going past 32 MB.
- **Scale:** height scales fully (`h / HEIGHT[kind]`), but girth only by `girthOf` (`treePlace.ts` `GIRTH`, a power per
  kind: 0.5 for the sabino, up to 0.8), so big plants don't become "brick tents". Add a random yaw and a ±15% squash and
  stretch per instance.
- **The paper patch (`treePaper.ts`, park only):** `paper/tileMaterial.ts` is shared with the piñatas, so it's never
  edited. The park patches its own copies through `onBeforeCompile`:
  - tile rows grow with scale^`ROWS` (0.5)
  - `K_PX` [2, 6] fades each tile's variation, the grout and the shingling to the mean as tiles shrink on screen, so
    there are no white grout seams
  - `BAND_PX` [4, 16] and `BAND_FAR` 0.3 soften the bark bands toward the palette's mean, so trunks don't read as
    "patchy"

  New plant materials go through `parkPaper()`, and the impostor bake draws the same patched materials.

## 5. Budgets and bench

- The whole park page: ≤ 300k triangles and ≤ 120 draw calls (the phone budget), 60 fps on desktop.
- Run `node scripts/parque/walk.mjs --bench`, with `OUT` in the scratchpad. Report the table, before and after.
- The user's iPhone check is `pnpm test:phoneLAN` with `?bench=1`.

## 6. Pitfalls met, and their fixes

| Symptom | Cause | Fix |
|---|---|---|
| the stage fully reloads on every edit | a page module exporting non-components | keep values in `types.ts`; `Arboles.tsx` exports only its component |
| trees vanish on a style switch | an effect cleanup disposed a world still drawn | dispose only once it's really gone: the `LIVE` set plus a `setTimeout` check (`motion/Motion.tsx`); don't `removeFromParent` |
| black trunks | an eager zero-filled `instanceColor` | fill it with 1 |
| strips invisible from above | winding facing down | check the winding, or `DoubleSide` on thin crepe |
| a shader patch silently does nothing | `.replace` on a line that changed | `swap()` with a `missing` list and a dev warning, as `treePaper.ts` does |
| a grainy checkerboard while flying | a Bayer dither over a distance band | the timed fade (section 4) |
| white seams between tiles | grout thinner than a pixel, aliasing | `K_PX` in `treePaper.ts` |
| crowns hide the branches | clumps merged into one solid crown | separate clumps, limbs visible between them |

## 7. Before showing anything

- `npx tsc --noEmit` shows nothing for `arboles` or `parque`, and the page logs no errors.
- You've looked at every screenshot yourself: the contact sheet, a close-up, the swap (5 frames across the fade), a
  grove from a walking view, and the fly-over.
- The triangles, build ms and atlas MB are stated. The bench is within budget.
- Stage explicit paths only. Never stash or `git add -A`: the worktree is shared.
