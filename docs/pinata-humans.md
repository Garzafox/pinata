# Making a piñata-garden human

How to make a procedural 3D human for the Viva Piñata–style garden game: a masked person in cloth, rigged and
animated. It distils the humano look test (`/prototype/humano`, commit `fe2988d`), where three variants went through
six rounds of the user's review. Everything lives in `src/pinata/prototype/` on the `prototype/pinata-animals` branch.
The animals have their own doc (`docs/pinata-animals.md`); humans share its setup, baking and tooling, and differ in
everything the user sees.

The steps, in order:

0. [Setup](#0-setup)
1. [Brief and references](#1-brief-and-references)
2. [Body](#2-body)
3. [Clothes](#3-clothes)
4. [Mask and topper](#4-mask-and-topper)
5. [Paint](#5-paint)
6. [Rig and skin weights](#6-rig-and-skin-weights)
7. [Animation](#7-animation)
8. [Thin the meshes](#8-thin-the-meshes)
9. [Stage, route, bake](#9-stage-route-bake)
10. [Review rounds](#10-review-rounds)
11. [Commit](#11-commit)

Then: [pitfalls](#pitfalls) and a [checklist](#checklist). Skin tone and faces: [lessons from the Viva Piñata models](#lessons-from-the-viva-piñata-models).

## The look, in one paragraph

**Not the tile mosaic.** The Viva Piñata humans (`docs/reference/humans/VP`: Leafos, Seedos, Jardinero, Willy
Builder…) are plain cartoon people (skin, thin limbs, big hands and feet) in **soft cloth with flat printed patterns**
(bands, zigzags, triangle hems, stitched patches, fringed edges), wearing an **oversized, hard, crafted mask**, about a
third of their height, with a **topper on a stalk** (a leaf, an egg, a flower) for a silhouette you can read across
the garden. **The mask is the character.** `docs/reference/humans/Art` (secondary) is the Mexican source for the same
idea: tecuani jaguar dance masks, Tlaloc masks, jute fringe, rebozos and sarapes. Paper belongs only where it's real
craft: a tissue-paper fringe skirt, a papier-mâché or talavera mask.

What the user liked: the glazed talavera jar mask (cream glaze, cobalt line-work) with a cempasúchil standing in its
mouth; the huipil's embroidery; the jute fringe round the back of the jaguar mask; big cartoon hands; arms whose
sleeves move with them. What was rejected: the mosaic on people; a busy mask (many spots, many colours); glossy
lacquer on wood; a tin can in three lacquer colours; a lumpy papier-mâché gourd ("amateurish"); a boxy chest; a
smooth ball of hair; a coiled bun; thin ears; thin boots; fused toes.

## Lessons from the Viva Piñata models

Skin tone and face shape have been our weakest results, so we studied the game's own models (the OBJ rips in
`docs/reference/humans/VP/3D`). Leafos is rigged on the shared skeleton in `/prototype/gente`:

- `?variant=leafos` is the game's model.
- `?variant=leafosBare` (`gente/leafos/bare.ts`) is her with no mask or clothes, settled over seven rounds of review.
  Only her lower face (lips, chin, jaw, cheeks) and her lower legs and feet are the game's; the rest is built. Built
  from scratch, every chin, jaw and cheek looked wrong, and so did the feet.

What those rounds taught, for any head built on a real face or modelled from scratch:

- **Join real and built parts as one surface.** Her mesh pieces are closed across their open edges, made distance
  fields (`gente/leafos/meshField.ts`) and joined to the built parts in one smooth union, meshed once. Separate meshes
  showed every join as a lip or a crease. A built part must not pad the real one: the skull cut off above her jaw (in
  front only, or it steps at the nape), the neck ending inside hers.
- **Real parts only where they were meant to show.** Her shin above the trousers' hem is a straight stick; used from
  the knee it looked wrong, used from the hem down it's right.
- **Eyes sit in a flat face.** A ball of skin round each eyeball reads as balls wrapped in skin. Use one flat plate
  across both eyes, fill the hollow out to each temple, keep the lids to the front half of the ball and blend them in,
  and give the lower lid a rise toward the outer corner (a notch of bare eyeball showed there).
- **Trim the head to the face's outline.** From the front the head is a circle from the crown to about the mouth; the
  ears and the temples' and cheeks' sides outside it read as bulk. Below eye level, taper along the jaw rather than
  following the circle into the cheeks; leave the chin alone.
- **Brows and lash lines are geometry, not paint.** Colour painted per vertex (or carved as ridges and coloured)
  came out ragged at the edges; flattened tapered tubes laid on the skin are crisp.
- **Eyes are textured, not painted per vertex.** An iris painted per vertex steps like pixels; uvs running out from
  the eye's front with a small iris texture give a true circle.
- **Lips: full strength, crisp edge, not smoothed.** Smoothing that cleaned up the face flattened the lips, and
  colour softened toward the skin washed them out beside the game's. Colour before the mesh is thinned, and tell the
  thinning to keep the colour, or big triangles smear the lip paint at the corners.
- **Smooth where the grid samples a low-poly mesh** (her face and feet), but not the toes much, or they melt together.

All measurements below are in OBJ units; ×0.035 gives kit units.

**The game never builds a whole face.** All eight models wear a full-head mask, helmet or hat-head. There is no skin
above the lips, and nothing under the clothes: the clothes and mask are the body's surface. Leafos is the only one who
shows any face, and only its lower third.

- **What shows:** lips, a small receding chin, and a jaw that narrows from the face's full width (7.5 at the mask's
  edge) to a point, so the face is V-shaped.
- **What the mask covers:** the nose, brows and cheekbones, which are the hardest parts to get right.
- **Eyes:** big separate glossy balls set in the mask's holes. Each is 3.2 across, 43% of the face's width. Their
  centres are 4.4 apart and only 2.5 above the mouth. A dark liner painted on the mask rings each hole.

So for our figures: cover the difficult planes with the mask, show only the mouth and chin, and make the eyes large
separate pieces in a dark rim. Don't sculpt a whole face under the mask.

**Skin is one flat colour, lit.** Every skin texel on Leafos is `#ffe4c0`. There is no painted shading, blush or
gradient; the only painted feature is the lips (`#d6866b`). The other models are the same flat fills, with at most two
or three close shades. Compared with ours (CIE L\* / chroma):

| | lightness L\* | chroma | hue |
|---|---|---|---|
| VP: Leafos `#ffe4c0`, Fannie `#ffc892`, Ivor `#f8b093`, Diggerling `#f0b39b`, Arfur `#ecab82`, Weedling `#c3a999`, Bart `#c09885` | 66–92 (median 78) | 14–37 (median 28) | 48–79 |
| Ours: `#a86b45` (humano A, mariachi, alebrijero, viejito), `#c58a5e`, `#c68a5e`, `#c98b62`, `#c89478`, `#b27a50`, `#9a6444`, `#8d5a3b`, `#8a573a` | 42–66 (median 56) | 28–37 (median 36) | 55–62 |

Ours are about 20 L\* darker at the same or higher chroma, all at one orange hue. That reads as terracotta rather
than skin under the stage's warm lights. Dark skin is right for many of our characters. The lesson is not to make
everyone light, but:

- **Keep chroma low for the lightness.** VP never goes past about 37, and its darker tones (Bart, Weedling) sit at
  14–20. A mid-brown at L\* 50 wants chroma nearer 20–25 than 37.
- **Vary the hue.** Spread across characters, from pinkish (about 48–52) to yellowish (about 70–79), instead of a
  single orange.
- **Paint the lips a step darker and redder than the skin,** and nothing else.

**Proportions: big ends, thin links.**

| | Leafos (OBJ units) | ratio to her shoulder height (31) | our kit (kit units) | ratio to shoulder height (1.2) |
|---|---|---|---|---|
| Shoulder width | 11 | 0.35 | 0.36 | 0.30 |
| Waist width | 4.5 | 0.15 | about 0.31 | about 0.26 |
| Neck width | 2.4–3 | about 0.09 | about 0.10 | about 0.08 |
| Shoulder to wrist | 11.3 | 0.36 | about 0.46 | about 0.38 |
| Wrist to fingertip | 6.1 | 0.20 | about 0.16 | about 0.13 |
| Crotch height | 17.8 | 0.57 | about 0.70 | about 0.58 |
| Foot length | about 7.9 | 0.25 | | |

Her waist is 0.41 of her shoulder width; ours is about 0.86, nearly straight. Her hands are about half as big again as
ours, relative to size. Leg and arm lengths match ours. The game's cartoon comes from big heads, hands and feet joined
by thin necks, waists and limbs, not from different limb lengths.

## 0. Setup

As for the animals (`docs/pinata-animals.md` §0): the worktree, `pnpm animales` on :3003, `scripts/pinata/shoot.mjs`
and `sheet.mjs`. Files for a character `<name>`:

| File | Role |
|---|---|
| `src/pinata/prototype/<name>/<name>.ts` | body, clothes, mask, bones, skin weights; Node-safe (baked) |
| `src/pinata/prototype/<name>/paint.ts` | the materials: GLSL paint functions of the rest position |
| `src/pinata/prototype/<name>/pose.ts` | `Pose`, clips as pure functions of time, `applyPose`, painted-eye motion |
| `src/pinata/prototype/<name>/<Name>Stage.tsx` + `.module.css` | the scene, views, animation panel, variant bar |
| `src/routes/prototype.<name>.tsx` | the route, `ssr: false` |

Templates: `humano/`, `mariachi/`, and the candidates in `gente/<name>/` (one route, `/prototype/gente?variant=`;
each character a builder, a paint and a pose file registered in `gente/gente.ts` and `gente/looks.ts`). The body kit (joints, hands, feet, sleeves, `Kit`, `skin`, proxies, `SIMPLIFY`,
`Figure<V>`) is `humano/body.ts`, moved out of `humano.ts` for the mariachi (the humano bakes byte-identical). Import it;
don't copy it. The humans' clips (`humano/pose.ts`) and `paintMaterial` / `sleeveBand` (`humano/paint.ts`) are shared the
same way: the mariachi adds only its own clip.

## 1. Brief and references

Pin down, before any code:

- **Mask**: material (painted wood, tin, talavera, papier-mâché), shape, the one feature that makes it read (spout,
  fangs, jar neck), 2–3 colours plus one accent. Keep the face calm: features first, pattern only round the sides.
- **Topper**: what stands on the stalk, and from where.
- **Clothes**: garments as a list (tunic, sleeves, trousers, belt, scarf, skirt…), each with its print.
- **Hair, hands, feet**: bare or gloved, sandals or boots.
- **Motion**: idle, walk, wave, plus the joint check (§7).
- **Variants**: when the direction is open, build 2–3 as `?variant=` on one route and show them as a labelled grid.
  The user picks per part ("the jar from C, the jute from A").

References: the VP folder first, then real references for the craft (search and save to
`docs/reference/humans/<name>/`).

## 2. Body

One pose for everyone, facing +x, y up, feet on y = 0, about 1.75 to the mask's crown. Parts from `paper/sdf.ts`,
meshed per piece with `surfaceNets` through `meshOf(parts, { h, holes })`.

- **Rest pose is a slight A-pose**: the arms hang out from the sides (elbow z ≈ 0.29, wrist z ≈ 0.34), and the
  poses bring them in (`upperarm` x ≈ ±0.14). Rigged with the arms against the body, sleeves fuse to the torso.
- **Hands**: an ellipsoid palm, four finger tubes of three points each (bent toward the palm), a three-point thumb
  forward; `h` 0.0055. The user liked them; keep the proportions.
- **Feet**: heel, arched sole, a ball set back (x ≈ 0.08), instep from the ankle, two ankle bones, and five **toe
  tubes** flattened (`squashed` 0.78) and blended with a small `k` (0.005) so each reads with a crease to the next.
  Mesh the legs at `h` 0.0033: at 0.0055 the toes melt into one lump.

## 3. Clothes

Clothes are grown body parts: `CHEST(g)`, `BELLY(g)`, `HIPS(g)` with `g` the cloth's thickness, trimmed with `cut`
(a hem), `within` (a bib, a strap, a band), `grown` and `unionOf`.

- **Sleeves are separate pieces** (`sleeve()`, `Kit.sleeves`): a round cap on the shoulder joint running down the arm,
  cut square at the hem, riding **only the arm bones**. The shirt gets `shoulders(g)`, a slope from the neck over
  each joint that covers the cap. Blended into the shirt, a sleeve stays pinned at the armpit when the arm rises (the
  user: "the sleeves are tied to the shirt", "the shoulder of the shirt is tied to the main body").
- **Trousers and overalls are one mesh** (hips plus both legs, plus bib and straps). Separate hip and leg pieces
  split at the seat when walking.
- **Legs part below the crotch**: blend each leg tube into the hips with a small `k` (0.02). A wide blend glues the
  two legs together ("the legs stick together below the groin").
- **Tunics are hollow below the waist**: carve an `inside` ellipsoid out of the hem so it's an open edge. A closed
  tunic has a flat bottom that shows between the thighs mid-stride.
- **Layers are grown from the same union as the layer under them, shoulders included**: a scarf, straps or a belt
  built on `CHEST` alone disappear under a shirt that has `shoulders()` ("the shirt goes over the scarf", "the straps
  go through the shoulder").
- **A belt stands clear** of what it binds (radius + 0.015 or so), or it vanishes. **Loose ends** (a knot at the hip,
  two tails, a hanging fringe) read far better than a plain band.
- **Straps on a foot** (sandals): `within(grown(foot, 0.004), band)`, bands of the foot's own surface lifted a little.
  Toruses cut into the foot, and a band taller than ~0.07 climbs the ankle as a flat tab.
- **Long skirts**: tissue fringe as flaps on tiers (`hitSurface` round the skirt), the skirt on the pelvis only, and a
  shorter stride (`legs × 0.7`) so the knees stay under it. Feet showing at the hem is fine.
- A slim waist for a slim figure: shrink `BELLY` and the flare, not the chest.

## 4. Mask and topper

The mask is hard: one rigid piece on the `head` bone, features **carved** into it (sockets, a mouth opening, a grille)
with `holes`, then separate rigid pieces set into them (mirror discs, eyeballs, teeth, tongue). Things to get right:

- **Ears** need real thickness (`squashed` factor ≈ 0.6, not 0.34) and a cup; paint the inside only where the ear
  faces the viewer (`smoothstep(0.66, 0.78, n.x)`), so the mask's colour rims it from the front.
- **Teeth** spread out: fangs at the mouth corners, the lower pair further in. Four clustered teeth read as a comb.
- **Whiskers**: three a side, thin tubes (`strands`).
- **The mask's mouth doesn't move.** A hinged jaw cut into the mariachi's mask, opening on each syllable to sing, was
  rejected ("don't move the mouth like that"; commit c1961b5 has it). Show singing with the head, chest and eyes
  instead, and paint the carved mouth's inside black. Something may move inside it: the mariachi's tongue, on its
  own bone, lifts with the syllables.
- **Eyes that move**: mesh eyes (pupils) can glance like the animals'; painted eyes glance and blink through shader
  uniforms (`uLook`, `uBlink`, driven by `eyesAt(t)` in `pose.ts`). The user asked for eye movement and blinking.
- **Hair under a mask**: combed down flat at the nape, textured with strands (noise stretched along x). A bun reads as
  a ball, a coil as a spiral; both were rejected. Braids are lobed chains with a tapered tuft; the **bow on the front**
  of the braid (check the sign of the offset), tied ~0.03 above the tip. No earrings or other small balls near the
  shoulder: they read as stray geometry.
- **Topper**: on a stalk from the crown, or standing in the mask's opening (the jar's cempasúchil). A flower is a small
  core with petal flaps.

## 5. Paint

No UVs on meshed bodies: every material is `paintMaterial(spec)` in `paint.ts`, with `vec4 paint(vec3 p, vec3 n)`
(sRGB colour + roughness) of the **rest-pose** position, an optional `float bump(vec3 p)` height, an optional
`float metalMask(vec3 p)` (enamel paint on tin), and optional uniforms.

- **Write patterns without branches.** `fill(d)` antialiases with `fwidth`, and derivatives inside a pixel-varying
  `if` are undefined: they drew dashed seams along region edges (the user: "there are some lines in the vase"). Mask
  with `step()` products instead, and keep `fwidth` capped (patterns that wrap through `fract` or `atan` jump).
- **Measure along the curve** on round masks: `u = atan(z, x - cx) * radius`, so round cheeks stay round toward the
  sides instead of stretching.
- **One paint per garment.** A tunic's hem band painted by height landed on the trousers underneath, which show
  mid-stride. Tunic, sleeves and trousers each get their own material key.
- **Limit dark fills by normal** where they sit next to a curve (the grille's slot walls face sideways; the can's
  surface doesn't), or they bleed as black lines ("remove the black lines next to the mouth").
- **Finish**: wood is satin (roughness ≈ 0.6, low environment), never lacquered; talavera is glossy (clearcoat 1);
  tin is metal with its enamel masked out.
- **Colour**: few colours per mask, one accent; complete every pattern all round (whole petals, a back motif that
  closes), since the back gets orbited too.

## 6. Rig and skin weights

One skeleton for all (`BONES` in `humano.ts`): pelvis → spine → chest → neck → head; per side upperarm → forearm →
hand → fingers / thumb, thigh → shin → foot → toes. Bones rest unrotated at their pivots.

Weights (`skin(geo, bones, cloth, blend)`), computed on the **fine** mesh before it's thinned:

1. Per bone, a proxy volume (ellipsoids and tubes) that is 1 on the body's surface; a softmax over the allowed
   bones (τ 0.12).
2. **Clothing is weighted like the body point under it** (`onBody` walks the vertex down the bare body's field), so a
   loose sleeve follows the arm inside it and layers on the same spot (a belt on a tunic, a glove on a cuff) move as
   one.
3. **Diffuse the weights over the mesh** (`blend`: 0.015 on skin, 0.045 on cloth). Without it the handover between
   two bones is a line, and the cloth folds along it at the hip and the knee (the crease the user found in the mesh
   view).
4. Keep the top four.

Rigid pieces (the mask and everything on it) take one bone. Fringe flaps ride a bone in an offset group at `−pivot`.
Braids weight to head, neck and chest; the nape hair rides the head.

## 7. Animation

`pose.ts`: a `Pose` (Euler per bone name, finger curl per side, pelvis lift) and clips as pure functions of time and
amounts (`arms`, `legs`, `body`, `head`, `hands`, `rate`, `eyes`):

- **idle**: breathing, a weight shift, the head looking about, fingers fidgeting.
- **walk**: thighs swing, knees fold through the swing, feet stay near level with a toe push-off, arms counter-swing,
  a double bob, a small chest twist.
- **wave**: the right upper arm out and up, the forearm waving from the elbow, the head tilting toward it.
- **hands** (the joint check): forearms raised, wrists turning and bending, one fist closing while the other opens.
  The user checks joints with it; keep it.
- **swim** and **float** (the park's water): a crawl with the head up, so the mask stays dry, and a tread. The pelvis
  pitches the whole body. The gardener (`jardin/gardener.tsx`) sinks the figure to the water line of each clip.

Axes at rest: +z is the figure's right; rotating about +z swings a limb forward; about −x lifts a right limb out
(+x for the left). Fingers curl about each hand's own axis (`Humano.curl`).

The stage uses the shared animation panel (`paper/AnimPanel.tsx`) with one slider per amount, `?clip=`, and the
figure in `PINATAS`.

## 8. Thin the meshes

`surfaceNets` lays one uniform grid over each piece. After skinning, `Kit` runs every meshed piece through
`simplifyMesh` (`paper/simplify.ts`) with `SIMPLIFY = { error: 0.003, weights: { normal: 2.5 } }`; three.js
primitives (they carry uvs) are left alone. That took the figures from 103–159k triangles to 26–31k with no visible
faceting, since all patterns are per pixel. Check with `?wire=1`.

## 9. Stage, route, bake

Copy `HumanoStage.tsx` and `src/routes/prototype.humano.tsx`: opaque canvas, views `front`, `threequarter`, `side`,
`back`, `face`, `torso`, `legs` (joint close-ups), `withfox` (scale, both in profile at the same depth), `lineup`
(variants side by side); `?variant=`, `?clip=`, `?freeze=1`, `?bar=0` (no bar or panel, for screenshots),
`?wire=1` (mesh only). Register the builder in `paper/bakers.ts`; the stage builds skinned meshes from the baked
geometry and the bone list.

- **No `three/examples` imports in the stage.** After a dev-server restart Vite answered the pre-bundled
  `RoomEnvironment` with `504 Outdated Optimize Dep`, and the whole route failed with "Failed to fetch dynamically
  imported module". The reflection room is built from plain meshes (`roomScene()`).
- **Check the served bake is the new one** after an edit: fetch
  `/__pinata/bake?name=<name>&args=<json>` and list its pieces (keys and triangle counts). The bake plugin was fixed
  for this (`2ead541`), but many sessions share the server; verify before trusting a render.

## 10. Review rounds

The humans went through the user's review, not the builder/verifier loop. Each round:

1. Render stills (`lineup`, `face` per variant, `back`) and **motion strips** with `shoot.mjs …:walk` at the
   `torso` and `legs` views for `walk`, `wave` and `hands`, plus the same with `wire=1`. The user judges motion,
   so show it: cloth that "breaks" or is "tied to the body" only shows mid-wave and mid-stride.
2. Look at every frame yourself first; fix what's plainly broken before sending.
3. Send one or two labelled sheets (`sheet.mjs`), list what changed per variant against their notes, and name what's
   still open.
4. Record their feedback in memory and in this doc's pitfalls.

## 11. Commit

Commit only your own files. The shared files (`paper/bakers.ts`, `PINATAS` in `paper/AnimPanel.tsx`,
`src/routeTree.gen.ts`) usually hold other sessions' uncommitted entries: stage `HEAD` plus your lines only
(`git show HEAD:<file>` → add your lines → `git hash-object -w` → `git update-index --cacheinfo`), and typecheck that
exact state in a throwaway worktree. In zsh, never name a shell variable `path`: it is `$PATH`.

## Props and instruments

From the mariachi (`/prototype/mariachi`): hard props are three.js primitives in their own frame, placed by one matrix
(a guitar is an `ExtrudeGeometry` of its outline plus a `ShapeGeometry` top, a sombrero a `LatheGeometry` profile), rigid
on the bone that carries them: a slung guitar on its own bone off the chest, a trumpet on `handR` (the trumpet
variant is in commit 1c309d1). Thin tubes built with `strands` (strings,
threads, a tassel) need a `uv` attribute, or `Kit` thins them away. A clip that holds or plays a prop reaches it with the
two-bone IK in `mariachi/pose.ts` (`reach`): wrist target, elbow pole and, for a prop in the hand, the hand's wanted
rotation (solved from the prop's rest and playing frames), all in the chest's frame, so the torso may sway freely.

- A `LatheGeometry` profile must run **bottom to top** (as a vase's does), or every face points inward: the sombrero's,
  written from the crown down, was see-through from above.
- A prop that changes place (the guitar, slung in front or on the back) rides a bone of its own (`new Kit([bone])`, a
  child of the chest) that the stage turns; anything that lies on the body (the strap) is built once per place, rides
  the chest, and is swapped as the prop passes the side.
- Moving a prop is done by hand, not by the prop alone: the hands reach for grips fixed on it, carry it and let go,
  blended over the clip by how firmly they hold (`mariachi/sling.ts`: reach, swing, settle). A clip that needs the
  prop somewhere (playing needs the guitar in front) stands its arms easy until the prop gets there.

## Pitfalls

Look
- No tile mosaic on people. Paper only where it's the real craft (tissue fringe, papier-mâché, a piñata costume).
- A busy mask reads as mess; features first, a few spots round the sides, one accent.
- Wood matte, talavera glossy, tin metal with matte enamel.

Body and clothes
- Rig in a slight A-pose; sleeves as their own pieces under a shoulder slope.
- One mesh per pair of trousers or overalls; small blend between the legs.
- Tunics hollow below the waist; one paint per garment.
- Anything lying on the shirt is grown from the same union, shoulders included; belts stand clear.
- Toes: short flattened tubes, small blend, a fine mesh; the ball of the foot set back.
- Skin only where it shows: `K.bareArms(sleeveUntil)` and `K.bareLegs(hemY)` mesh skin from just inside the cuff or
  hem down. Skin cut inside a sleeve rides the arm bones only (`bareArms` does this): a share of the chest held
  its top back as the arm rose, and a wedge of skin hung into the armpit under the sleeve (the mariposa, the
  luchador). A strap over the shoulder rides the chest alone, for the same reason. Skin under cloth is weighted apart from the cloth, and at a bend it comes through it (the viejito's knee
  mid-stomp; the user: "why are we colouring geometry we can't see").
- Taller, shorter, rounder or child figures are the one adult kit scaled on the stage (`Motion.size` in
  `gente/special.ts`); build, paint and IK stay in kit coordinates. A child needs more than scale: a mask ~1.3× the
  adults', chunkier hands and feet. Set the scale after binding the skeleton, or its inverse bind matrices cancel it.
- Straps follow the surface (`within(grown(…))`), never toruses through the foot.
- No stray small spheres near the body (earrings, beads) unless they're clearly attached.

Rig
- Cloth weighted from the body under it; weights diffused over the mesh; skin before thinning.

Paint
- Branch-free patterns, capped `fwidth`; measure along the curve; dark fills limited by normal.

Process
- Show motion, not just stills; use `?wire=1` to find hidden or folded geometry.
- Verify the served bake; no `three/examples` in stages; stage only your lines of shared files.

## Checklist

- [ ] Brief (mask, topper, clothes, hair/hands/feet, motion, variants) and references saved
- [ ] Body in the A-pose; hands; five-toe feet at `h` 0.0033
- [ ] Clothes: separate sleeves + shoulders, one-piece trousers, hollow hem, layers on the same union
- [ ] Mask carved, rigid on the head; ears with thickness; topper
- [ ] One paint per garment, branch-free, curve-measured
- [ ] Rig, cloth weights from the body, diffused, top 4
- [ ] Clips idle, walk, wave, hands; eyes glance (and blink if painted); animation panel, in `PINATAS`
- [ ] Pieces thinned (~30k triangles per figure), checked with `?wire=1`
- [ ] Route with `variant`, `view`, `clip`, `freeze`, `bar`, `wire`; registered in `bakers.ts`; served bake verified
- [ ] `pnpm exec tsc --noEmit -p .` passes for your files; no page errors
- [ ] Stills and motion strips reviewed, sheet sent, feedback recorded
- [ ] Committed (own files and own lines only)
