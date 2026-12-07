---
name: pinata-animal
description: Make or revise a procedural 3D piñata animal (Viva Piñata–style) in the pinata prototype — SDF body, tile-mosaic paper with relief, eyes, outline flaps, rig, walk cycle, dev-server baking, and the builder loop (the builder sends the user a link to each variant; the user's pick ends it). Use when the user asks for a new piñata animal (burro, monarca, gallo…), changes to the fox/colibrí/burro models or their paper, or to run the agentic loop. Not for humans (pinata-human).
---

# Piñata animal

The full process, with every step's recipe, constants and pitfalls, is `docs/pinata-animals.md`. Read it before
changing anything; this file is the short version. The loop guide (step 10) is `docs/pinata-animals-loop.md`.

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
7. **Animation**: a pose type, clips as pure functions of time and amounts (`walkPose(t, headYaw, amount)`),
   `FROZEN`, `applyPose`. Required clips (the doc's step 7 has each one's recipe):

   | Animal | Clips |
   |---|---|
   | every animal | a way of moving (walk, swim, slither, fly), an idle, **eat**, and one that suits it (the burro's trot, the xolo's play bow) |
   | birds, flightless ones too | walk (or hover) and **flap** |
   | swimmers (tiburón, koi, manta) | swim instead of walk |
   | snakes (cascabel) | slither instead of walk, and a coil |

   Two of them are easy to miss, and failing either fails the step:
   - **Eat: the mouth visibly opens** (except the colibrí: it sips with its beak shut, no tongue). A jaw bone weighted to the lower lip and chin and a dark interior behind the
     lips; the camera sees through the gap where the real animal has no cheeks, and teeth never poke through the lips.
     The opening is the drawn mouth itself: never a second opening beside a mouth line painted on the face (the
     conejo's ω).
   - **Flap: the wings leave the body.** They lift off the flanks, open, beat and fold back, so plan them at step 2 as
     rigid hinged pieces (the gallo's `wingPieces`, `wingRig`, `flapPose`); a wing sculpted into the body can't move.

   **Every animal gets the animation panel** (`paper/AnimPanel.tsx`): an `AnimSpec`, `useAnimControls`, `advance()`
   in `useFrame`, `<SceneStats>`, `?clip=` on the route, and the animal in `PINATAS`. Template: the burro.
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
   - The gate: `node scripts/perf/animals.mjs /prototype/<name> variant=A variant=B …` (or `--all`) counts the GL draws of each
     page, as `<SceneStats>` does, and FAILs above 27.5k triangles or 16.5 draw calls (budget +10%).
   - validateSearch takes literals only: inline `variant`, `palette`, `view` and `clip` as
     `z.enum([...] as const satisfies typeof VARIANTS)` with `import type`; never a value import from the builder or
     the Stage, which would put the builder, three and R3F in every page's route tree; `node scripts/routes/eager.mjs`
     checks it.
10. **Loop**: shoot sibling references with `node scripts/pinata/shoot.mjs`, then run
    `Workflow({ scriptPath: "scripts/workflows/pinata-animal-loop.js", args: {…} })` (args in `docs/pinata-animals-loop.md`; `bird: true`
    for a bird, so every variant gets a flap render).
    There is **no verifier**: the user is the judge.
    - The builder makes 2–3 genuinely different variants (`?variant=A|B|C`), checks its own renders, and the run
      **pauses** (`paused: true`) with `links` (one live URL per variant, e.g.
      `http://localhost:3003/prototype/<name>?variant=B`, each with its one-line idea), comparison `sheets` and
      `knownIssues`; the run also returns each variant's gate counts (`perf`, with `triangles` and `calls` on each link).
    - **Three different bodies, not one body three times**: A the real animal, B a toy (big head, short legs, round
      body), C a third body plan that is still the SAME animal (another breed, subspecies, sex or build of it, or a
      clearly different proportion family). Never brief C as "A's shape with…" (prouder, a longer neck, streamers):
      the user found A and C too similar on most animals. Never brief C as a cousin species either: the user dropped
      every C that was another animal (muskox for the bison, frigatebird for the booby, echidna for the platypus:
      "looks like another animal") and kept the ones that still read as it (harpy eagle, bumblebee). The fiesta look
      belongs to the palette, which fits any shape. Each shape must read as a different model in silhouette on the
      side-view sheet at thumbnail size.
    - Shape and colours are separate (`?palette=`): `?variant=B&palette=C` shows B's shape in C's colours, and the
      mix sheet shows every pairing. The user usually picks this way (koi, cascabel, oso, xolo, pato).
    - Every switch the user chooses with (`?variant=`, `?palette=`, `?stage=`) also has a menu in the animation
      panel: the user picks in the panel, and a URL-only option reads as missing ("I don't see all the colours", the lobo).
    - "Corrections first (leaning X)" is not a pick: keep every shape and palette until the user says keep.
    - **Send the user the options**: every link as a clickable markdown link with its idea, the sheets (SendUserFile)
      including the mix sheet, the known issues, and a note that any shape opens in another variant's colours;
      `PushNotification` if they're away. Then stop and wait: don't pick, score or rank the variants for them.
    - The user decides. Relaunch with `{ ...args, ...result.resumeArgs, pick: { variant, palette?, notes } }`: the
      builder collapses to the pick, applies the notes, renders every view, and the run ends (`done: true`). That ends
      the verification; no score, no fix rounds.
    - Only if the user asks for another set of options, add `directions` to that relaunch: new variants branch from the
      pick and it pauses again. A revision of an existing animal passes `task` (what the user asked for).
11. **Capture**: look at the final renders yourself (`scripts/pinata/sheet.mjs`), orbit and reload the live page, check no
    `variant` or `palette` switch is left in the code, commit only your own files, send the user the final link and sheet,
    add the run to the loop history in `docs/pinata-animals-loop.md`, record their feedback in memory and in the doc's pitfalls.

## Ground rules

- Work in `~/Code/portfolio-pinata` (branch `prototype/pinata-animals`), never the main checkout. Other sessions may
  share the worktree.
- Dev server: `pnpm animales` (:3003). Don't restart a running one mid-loop.
- `pnpm exec tsc --noEmit -p .` must pass; CSS Modules only, never Tailwind; files marked PROTOTYPE.
- The user's taste so far: soft continuous forms (no cubes), the tile mosaic with relief (no shells or strip
  textures), fluff only at the outline, features sculpted in, slim eye rims.
- Proportions: the real animal's anatomy in the silhouette, stylised in the head, eyes and paper; but the feet stand
  under the body's mass even where the real animal's sit further back (the pato), and signature features are sized
  from the photos, not the brief's adjectives ("huge" ears came out too big on every xolo). Predators are sleek with
  small, cool eyes and a flat mouth, not cute and plump (the tiburón).
