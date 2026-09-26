---
name: pinata-animal
description: Make or revise a procedural 3D piñata animal (Viva Piñata–style) in the pinata prototype — SDF body, tile-mosaic paper with relief, eyes, outline flaps, rig, walk cycle, dev-server baking, and the builder/verifier agent loop. Use when the user asks for a new piñata animal (burro, monarca, gallo…), changes to the fox/colibrí/burro models or their paper, or to run the agentic loop. Not for humans (pinata-human).
---

# Piñata animal

The full process, with every step's recipe, constants and pitfalls, is `docs/pinata-animals.md`. Read it before
changing anything; this file is the short version.

## Steps

1. **Brief** (the loop's input): concept as an original garden creature, silhouette and signature feature, scale vs
   the fox, palette as named regions (body, light muzzle/belly, 2–4 bands, bare parts), face, where fringe is allowed,
   motion, views (`side`, `threequarter`, `front`, `withfox`), and the hard rules from the doc's pitfalls.
   **References before geometry**: search the web for photos of the real animal and save 4–8 of them to
   `docs/reference/animals/<name>/` (side, front, three-quarter, head close-up, plus one in motion). Study proportions,
   head and ear shape, markings and gait from them, write what you took from each into the brief, and pass the paths
   to the loop's builders. Don't start `<name>.ts` until the folder exists.
2. **Geometry**: `src/pinata/prototype/<name>/<name>.ts`, Node-safe. Blended parts from `paper/sdf.ts` (order and `k`
   matter), features placed with `hitSurface` on the plain field then carved, `surfaceNets` at `MESH_H` ≈ 0.011.
   Template: `burro/burro.ts`.
3. **Face**: eye specs + sockets, comma nostrils carved and inked, one smoothed mouth groove with an upper-lip bead
   and an ink line. Never stuck-on meshes. The mouth must be able to **open** (see the eat clip in step 7).
4. **Texture**: regions painted into the voxel grid (one region per tile, bands stepped), `tileMaterial` with
   `RELIEF` (default `?paper=relief`), `bare`/`ink`/`line`/`shade`/`bias` attributes as needed; move plane seams with
   `planeBias`.
5. **Flaps**: sparse outline flaps (silhouette only), thin surface cards for crests and tassels.
6. **Rig**: bones + parents + pivots; softmax weights over part groups (τ ≈ 0.03), knee split, top 4; attach groups at
   `−pivot` for eyes, flaps and cards.
7. **Animation**: a pose type, clips as pure functions of time and amounts (`walkPose(t, headYaw, amount)`, plus an
   idle and one more that suits the animal: trot, swim…), `FROZEN`, `applyPose`.
   **Every animal gets an eat clip, and its mouth visibly opens** (required, easy to miss): a jaw bone in the rig
   weighted to the lower lip and chin, a dark mouth interior behind the lips so the gap reads as open, then head
   dips, jaw opens wide, a few chews, back up. A mouth groove that never parts fails the step.
   **Every animal gets the animation panel** (`paper/AnimPanel.tsx`, required, the user checks motion with it):
   an `AnimSpec` (clips + one slider per motion), `useAnimControls(spec, { hidden: freeze, clip })`, `advance()` in
   `useFrame`, `<SceneStats>` in the Canvas, `{panel}` after it, `?clip=` on the route, and the animal added to
   `PINATAS` so the piñata switcher links to it. Template: the burro.
8. **Baking**: register in `paper/bakers.ts`, load with `useBaked('name', ...args)` (never import `bakers.ts` in a
   page: it drags every builder into the page's JS); every build input is an argument.
9. **Stage + route**: copy `burro/BurroStage.tsx` and `src/routes/prototype.burro.tsx` (opaque canvas, keyed eye
   portal, per-frame eye hide, paper modes, knobs, freeze, `withfox`, the animation panel).
   **Geometry budget** (check it with `<SceneStats>`; aim for ~20–25k triangles and ~15 draw calls in the scene):
   - Eyes are merged by default (`EyeStyle.merge`: 2 draw calls per still eye, 3 with a moving iris). Leave it on and
     set `detail: 0.5, front: true`; only spokes or a lid texture need the per-part eye.
   - Body: `MESH_SIMPLIFY` error about half a mesher cell with the normals weighed 3 (the cerdo's, the vaca's); compare
     against `?mesh=full` side by side before keeping it.
   - A model built at a scale (`VACA_SCALE`) meshes at `MESH_H` × that scale, or it doubles its cells; and a mouth slit
     stays at least 1.5 mesher cells high, or the lips fuse into a curtain when it opens.
   - Small props (a bell): few segments, and parts merged per material.
10. **Loop**: shoot sibling references with `node scripts/pinata/shoot.mjs`, then run
    `Workflow({ scriptPath: "scripts/workflows/pinata-animal-loop.js", args: {…} })` (args in the doc).
    - Round 1 is a **variant round**: the builder makes 3 different takes (`?variant=A|B|C`) and comparison sheets,
      the verifier recommends one, and the run **pauses** (`paused: true`). Show the user the `sheets` and the
      verifier's pick, ask which variant (and any notes), then relaunch with
      `{ ...args, ...result.resumeArgs, pick: { variant, notes } }`. The user's pick and notes outrank the verifier.
    - Later rounds are **fix rounds**: the builder collapses to the winner and fixes at most 5 must-fix items
      (tagged blocker / design / polish); the verifier compares against the previous round's images and names
      regressions. It can ask for another variant round when a design choice is stuck.
    - Stops at 7/10 with no blockers (7 = as finished as the approved siblings), on a plateau (the last two rounds
      under 0.5 above the best before), or after 4 rounds. `userPick: 'never'` skips the pause.
11. **Capture**: review the renders yourself (`scripts/pinata/sheet.mjs`), orbit and reload the live page, check no
    `variant` switch is left in the code, commit only your own files, show the user the sheet and score history,
    add the run to the loop history in the doc, record their feedback in memory and in the doc's pitfalls.

## Ground rules

- Work in `~/Code/portfolio-pinata` (branch `prototype/pinata-animals`), never the main checkout. Other sessions may
  share the worktree.
- Dev server: `pnpm animales` (:3003). Don't restart a running one mid-loop.
- `pnpm exec tsc --noEmit -p .` must pass; CSS Modules only, never Tailwind; files marked PROTOTYPE.
- The user's taste so far: soft continuous forms (no cubes), the tile mosaic with relief (no shells or strip
  textures), fluff only at the outline, features sculpted in, slim eye rims.
