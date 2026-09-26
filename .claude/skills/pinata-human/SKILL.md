---
name: pinata-human
description: Use when making or revising a human character for the piñata garden prototype (a gardener, a vendor, a villager, anyone with a mask), including its clothes, mask, hands and feet, rig, walk or wave, or when the user reports cloth that breaks, sleeves tied to the body, legs sticking together, lines on a mask, or the humano route failing to load. Not for piñata animals (pinata-animal).
---

# Piñata-garden human

The full process, with recipes, constants and every lesson from the user's reviews, is `docs/pinata-humans.md`.
Read it before changing anything; this file is the short version. Template: `src/pinata/prototype/humano/` (route
`/prototype/humano`).

## The look

Viva Piñata humans (`docs/reference/humans/VP`), **not** the tile mosaic: a plain cartoon person in soft cloth with
flat printed patterns, wearing an oversized hard crafted mask (wood, tin, talavera) with a topper on a stalk. The mask
is the character: calm face, few colours, one accent. Paper only where it's real craft (a tissue fringe skirt).

## Steps

0. **Shared kit**: build on `humano/body.ts` (joints, hands, feet, `sleeve`/`shoulders`, `Kit`, `skin`, proxies,
   `SIMPLIFY`), the clips in `humano/pose.ts` and `paintMaterial` in `humano/paint.ts`. Don't copy them. Props and
   instruments: primitives on a bone, IK to hold them (`mariachi/`, doc §Props).
1. **Brief + references**: mask, topper, garments, hair/hands/feet, motion. Unsure? Build 2–3 `?variant=`s and show a
   labelled grid.
2. **Body**: rest in a slight A-pose (arms out from the sides); big cartoon hands; feet with five flattened toe tubes,
   small blend, legs meshed at `h` 0.0033.
3. **Clothes**: grown body parts. Sleeves are **separate pieces** riding the arm under a `shoulders()` slope. Trousers
   and overalls are **one mesh**, legs blended with a small `k`. Tunics **hollow below the waist**. Anything on the shirt
   (scarf, straps, belt) is grown from the **same union, shoulders included**; belts stand clear, with loose ends.
   Foot straps follow the surface (`within(grown(foot))`).
   Mesh skin only where it shows: `K.bareArms(sleeveUntil)`, `K.bareLegs(hemY)` (skin under cloth pokes through at bends).
4. **Mask**: rigid on the head, features carved, parts set in. Thick cupped ears, spread fangs, eyes that glance
   (painted ones blink via uniforms).
5. **Paint**: `paint(p, n)` of the rest position, **branch-free** (derivatives inside `if` draw seams), measured along
   the curve, **one material per garment**, dark fills limited by normal. Wood matte, talavera glossy, tin metallic.
6. **Rig**: shared skeleton; cloth weighted from the body point under it; weights **diffused** over the mesh (skin
   0.015, cloth 0.045); computed before thinning.
7. **Animation**: idle, walk, wave, and the **hands joint check**; the shared animation panel, in `PINATAS`.
8. **Thin** every meshed piece (`simplifyMesh`, error 0.003): ~30k triangles per figure. Check `?wire=1`.
9. **Stage + route + bake**: copy the humano ones. No `three/examples` imports in stages. Verify the served bake's
   pieces after an edit.
10. **Review**: render stills **and motion strips** (`shoot.mjs …:walk` at `torso`/`legs`, also with `wire=1`), look at
    every frame, send a labelled sheet, list what changed against the user's notes, record feedback.
11. **Commit** only your own files and only your lines of shared files (`bakers.ts`, `PINATAS`, `routeTree.gen.ts`).

## Ground rules

Same as the animals: work in `~/Code/portfolio-pinata`, dev server `pnpm animales` (:3003, don't restart it), `tsc`
passes, CSS Modules only, files marked PROTOTYPE.
