---
name: pinata-anime-human
description: Use when making or revising an unmasked, anime-faced human for the piñata garden, especially one rebuilt from a reference game model (an OBJ rip in docs/reference/humans), or when a human's face looks unpretty, eyes look like balls wrapped in skin, the hairline reads as a helmet, skin pokes through clothes, clothes change the body's shape, or legs and feet show a seam. Not for masked humans (pinata-human) or animals (pinata-animal).
---

# Piñata anime human

Template: `src/pinata/prototype/gente/leafos/` (`leafos.ts` rig + real parts, `bare.ts` body/head/hair/outfit,
`meshField.ts` mesh→SDF and rays, `paint.ts` painted eyes and mouth), route `/prototype/gente?variant=leafosF3`
(`&undress=1`). Measurements and review history: `docs/pinata-humans.md`, "Lessons from the Viva Piñata models".
Setup, baking, shoot/sheet tooling: as in pinata-human.

## Core principle

Take from the game model only what holds up close: the outfit (mesh and textures), the feet below the ankle, the joint
positions. Build the rest, and join real and built parts in ONE smooth SDF union meshed once.

## The settled recipe (what F3 uses)

`bare.ts` still carries every round's options. Build only this path; the right column was tried and rejected:

| Part | Use | Rejected |
|---|---|---|
| Head | One smooth heart shape: skull, `lowerface`, `chin`, sides drawn in by `heartClip` (the `heart` face) | her real lower face blended into a built skull; eye plate + temple fills; trimming to the face's circle; cheek pieces |
| Eyes | Painted in a shader on a skin patch (`eyePatches` + `paintedEyeMaterial`, which draws the lash line too), glance and blink via uniforms | eyeballs in sockets under lids, with the `lashes` strips and `eyeball`; iris painted per vertex |
| Mouth | Painted on a skin patch (`mouthPatch` + `paintedMouthMaterial`) | her real lips; built lip ellipsoids or tubes |
| Brows | Tapered strips laid on the skin (`brows`) | ridges coloured per vertex |
| Hair | `lockHair`: thin scalp layer thinning to nothing at the opening, tapered locks with soft points, bang tips forming the hairline, locks tucked in; crease + shine shading (`shadedLocks`) | one smooth cap (helmet, a shelf at the fringe); spiky separated locks |
| Body | SDF parts on her measurements; hands built, but the gloves replace them when dressed | shrinking the body under the clothes |
| Outfit | `fittedPositions` (uniform push, extra over the shoulders) + `uncovered` (skin under cloth removed, 2 rings kept at hems) | pushing each vertex to a set distance (layers fight) |
| Legs/feet | Built to the ankle, fuller calf and ankle (`chunky`), her real feet below y≈2.6, a built heel, heel smoothed | her real shins from the hem (a ring shows); a big heel (reads as a ball) |
| Stage | An Undress switch swapping a separate undressed body (`bareNude`) | hiding cloth over a body with no hands |

For a new character, share this pipeline (move the generic parts out of `leafos/`) rather than copying it; measure her
joints, skin colour and cut heights off her own mesh.

## Quick fixes

| Symptom | Fix |
|---|---|
| Seam where real meets built | Same union; the built part a little larger than the real part's closed cut |
| Blotches on real low-poly parts | `relax` near them, not on lips or toes |
| Lip or paint smears at corners | Colour before `simplifyMesh`, colour weighted in the thinning |
| Skin through cloth mid-stride | `uncovered`; never take the body in |

## Review rounds

Offer 2–3 variants per question on `?variant=`. Every round: front + three-quarter face close-ups beside the game model,
walk/wave strips, the Undress view for joints. Read screenshot markup literally (a drawn circle = trim to it; marks =
exactly there) and ask when a reference is ambiguous. Drop losing variants when the user picks; record feedback in
memory.
