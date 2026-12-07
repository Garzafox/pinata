# Making a piñata animal

How to make a new procedural 3D piñata animal for the Viva Piñata–style garden game, from brief to committed model. It
distils what worked across the fox (Pretztail study), the colibrí and the burro, and what was tried and dropped.
Everything lives in `src/pinata/prototype/` on the `prototype/pinata-animals` branch.

The steps, in order:

0. [Setup](#0-setup)
1. [Brief](#1-brief)
2. [Geometry: one sculpted body](#2-geometry-one-sculpted-body)
3. [Face: eyes, nostrils, mouth](#3-face-eyes-nostrils-mouth)
4. [Texture: paint regions, paper, ink](#4-texture-paint-regions-paper-ink)
5. [Outline flaps and paper cards](#5-outline-flaps-and-paper-cards)
6. [Rigging](#6-rigging)
7. [Animation](#7-animation)
8. [Baking](#8-baking)
9. [Stage and route](#9-stage-and-route)
10. [Render, show, pick: the agentic loop](pinata-animals-loop.md) (own file)
11. [Review and capture](#11-review-and-capture)
12. [Into the game (not done yet)](#12-into-the-game-not-done-yet)

Then: [pitfalls](#pitfalls) and a [checklist](#checklist).

## The look, in one paragraph

**One smooth, continuous body** (a signed distance field of blended round parts, meshed with surface nets) covered in
a **mosaic of small square paper tiles** drawn by a shader, with **per-tile relief** (each tile a small plate lifted at
its lower lip), **colour bands stepped tile by tile**, a little **paper fringe only at the outline**, and a **big
layered cartoon eye**. Features are **sculpted into the body**, never stuck on.

What was tried and rejected, so you don't try it again: rounded cubes and cube piñatas ("blocky"); paper textures on
soft cubes; shell fur and instanced hair cards; paper textures with UV-mapped strips; a strip texture with alpha shells
(read as a floating second layer; strips bigger than the mosaic). See `git log` and `docs/pinata-paper-guide.md`.

## 0. Setup

- Worktree: `~/Code/portfolio-pinata` (branch `prototype/pinata-animals`). Never do prototype work in the main
  checkout. Other sessions may share this worktree: commit only your own files.
- Dev server: `pnpm animales` (Vite on **:3003**). Keep one running; don't restart it mid-loop.
- Tooling (needs the dev server):
  - `node scripts/pinata/shoot.mjs <route> <out-prefix> <name>:<view>[+query]:full|x,y,w,h|walk …` — frozen views,
    3× close-up clips and a 4-frame walk strip; waits for the bake; exits 1 on any page error.
  - `node scripts/pinata/sheet.mjs <out.png> <cols> <width> <images…>` — a labelled contact sheet.
  - `scripts/workflows/pinata-animal-loop.js` — the builder loop: variants as links, the user picks (step 10, in [pinata-animals-loop.md](pinata-animals-loop.md)).
- Files for a new animal `<name>`:

  | File | Role |
  |---|---|
  | `src/pinata/prototype/<name>/<name>.ts` | the model: parts, face, paint, rig, poses; Node-safe (it's baked) |
  | `src/pinata/prototype/<name>/<Name>Stage.tsx` | the scene: materials, rig, eyes, flaps, animation, views |
  | `src/pinata/prototype/<name>/<Name>.module.css` (+ generated `.d.ts`) | page styles; CSS Modules only, never Tailwind |
  | `src/routes/prototype.<name>.tsx` | the route, `ssr: false` |
  | `src/pinata/prototype/paper/bakers.ts` | register the builder |
  | `src/pinata/prototype/paper/kit.ts` | shared vector, smooth, hash and dominant helpers: import them, do not copy them (read the header of the file first) |

  Mark every file `PROTOTYPE` in its header comment. The burro (`burro/`) is the most complete template; the fox
  (`pretztail/`) shows per-pose builds, a separate nose piece and a gallop; the colibrí (`colibri/`) shows unskinned
  hinged parts (wings), a merged lathe (beak) and analytic skin weights.

## 1. Brief

Write it before any code; it's also the loop's input. Pin down:

- **Concept**: the animal as a Viva Piñata garden creature. An original design, not a copy of a game character.
- **Silhouette and proportions**: toy-like, big head, readable from every view. Name the signature feature (the
  burro's ears, the colibrí's gorget) and how it must *not* look ("never flat blades"). The body keeps the real
  animal's anatomy (stylise the head, eyes and paper), with two exceptions the user flagged: the feet stand under the
  body's mass even where the real animal's sit further back (the pato), and signature features are sized from the
  photos, not the brief's adjectives (briefed as "huge", the xolo's ears came out too big in all three variants).
  Give numbers from the references ("ear height ≈ 0.4 of the head"), not adjectives.
- **Scale** against the fox (the burro stands about 1.3× the fox's head height) and the ground convention (feet at
  y = 0, or hovering).
- **Palette as named regions**: one body colour, a lighter muzzle/belly, 2–4 bright band colours, bare parts (hooves,
  beak). Say where bands go (collar, cuffs, girth).
- **Face**: eye size and rim, nostrils, mouth (its rest shape, and how it opens to eat: every animal must).
- **Fringe**: where fluff is allowed (outline only; mane, tassel).
- **Motion**: walk/hover/idle cycle and secondary motion (ears, tail, head); for a bird, the flap (step 7).
- **Views** for review: `side`, `threequarter`, `front`, `withfox` (scale), plus anything special.
- **Lessons**: the hard rules below (see [pitfalls](#pitfalls)); the loop passes them to the builder.

## 2. Geometry: one sculpted body

`paper/sdf.ts` is plain numbers (Node-safe). Space: **+x forward, +y up, +z the animal's left**, units shared with the
fox (its head top is at y ≈ 1.04).

**Parts.** `ellipsoid(name, c, r, k, axes?)`, `tube(name, points, radii, k, front?)` (a chain of round cones),
`squashed(part, c, axis, factor, cup?)` (flatten; optional cupped face). `fieldOf(parts)` blends them **in order** with
`smin(d, part, k)`, so `k` is each part's blend with everything before it, and order matters. Carving is a smooth max:
`-smin(-d, cutter, k)`. Each part also reports `info(x,y,z) → { t, a, r }` (along, around, radius); painting uses it.

Recipe (the burro's `bodyParts()`):

1. Torso tube (+ belly ellipsoid), then neck tube, then head parts in a **head frame** (a centre, a pitch and a scale;
   helpers to go from head-local to body space), then ears, tail, legs.
2. **Blend radii**: 0.08–0.15 for big masses (cranium into jowl 0.15, jowl 0.12), 0.04–0.07 for limbs. Wide blends
   soften creases (the throat latch); too wide melts features.
3. **Legs**: 3-point tapered tubes (hip → knee → pastern), no joint ellipsoids. **Union legs with each other with a
   tiny blend** (the fox's `LEG_UNION_K` 0.008) and only then blend them onto the body, or a web grows between them.
   Cut hoof soles flat with a smooth max against `y`.
4. **Ears with volume**: a tube of ~10 segments with a radius profile (round root, fullest low, soft point), flattened
   only a little (`squashed` ≈ 0.74), optionally bent (a floppy tip). A **cup** is a narrower tube just in front of the
   face, sunk in by an envelope that's zero at root and tip, then subtracted: a real hollow with a raised rim.
5. **Things that follow the body** (a mane along the neck, feet): sample points with `hitSurface(field, from, dir)` on
   the field *without* them, push out along the normal, and build a tube through them.
6. **Tips**: a pointed tip is `smin(profile radius, cone radius)` along the tube, extended a little past the last
   control point (the fox's tail and ears).

**Mesh.** `surfaceNets(field, min, max, h)` → positions, normals and an index; **no UVs** (the paper doesn't need
them). `h` (`MESH_H`) is 0.010–0.012: finer holds carved grooves but bakes slower (the fox at 0.010 bakes in about
17 s, the burro at 0.011 in about 2 s). Clamp the bounds tightly (the burro clamps y ≥ −0.04). Thin separate pieces
can be meshed on their own (the colibrí's wings at `h × 0.6`) or built as lathe geometry and merged (its beak).

## 3. Face: eyes, nostrils, mouth

Build features on the **plain field** (before carving) with `hitSurface`, then carve them all in one
`carve(field)` pass: sockets → lips (added) → grooves → nostrils, each evaluated only near its bounding sphere.

- **Eyes**: `hitSurface` from inside the head toward the side-front; the spec is `{ p (sunk a little), n, up, fwd }`.
  Carve a socket sphere so the eye sits in the head, not on it. Place them so **both show from the front**.
- **Nostrils**: small slanted ellipsoids (a comma: a head plus a tail) carved into the muzzle end, darkened by **ink**
  (step 4) with a deeper second band. No separate nose-pad mesh (its edge zig-zags). The fox's domed nose is a
  separately meshed piece (`NOSE_H` 0.003) with the body cut back under it; use that only for a distinct nose.
- **Mouth**: a line of `hitSurface` samples along the muzzle (control rows of head-local x, angle, radius) →
  **resample densely (≈72), smooth (Laplacian passes), snap back onto the surface** (sparse samples lift off and leave
  gaps) → a groove tube sunk slightly in (subtract, small k) plus **one upper-lip bead** just above (add). One
  continuous groove from cheek to cheek reads best; two side grooves or a wrap-around slash don't. The line itself is
  drawn with ink (`line`, step 4), not by painting tiles.
- **The mouth must open** (for the eat clip, step 7; easy to miss). The burro's recipe (`SLIT` in `burro/burro.ts`):
  the groove becomes a **slit**, a thin slab carved in whose mid-surface is the mouth line's own head-local height
  (blended from its samples by nearness across x, z), so it breaks out of the muzzle exactly along the line. Half-height
  ≈ 0.0105 at the lips (two mesher cells keep the lips apart; less and they fuse), growing into a pocket that reaches
  **right across the muzzle** (both sides meet in one mouth cavity, so the open mouth shows through to the far side's
  lips and past them) and **rises as it goes in** (0.4 per unit: the muzzle's inward direction at the line points up),
  ending at the corners. The rise keeps the floor clear of the jaw's skin and lifts the cavity's middle just above the
  lips, so the shut mouth has no straight line of sight through it while a bite (0.42 rad) does. The walls are inked
  by depth under the plain surface (a thin plum rim, then black within ~0.0065, the deepest band drawn flat after the
  lights), so closed it reads as a dark smile line and opened as a hollow. Keep the upper-lip bead. What each part
  fixes, in the order it went wrong:
  - a flat slab cut right across shows the background through the shut mouth from the side; ray test it shut and
    open (rise 0.15 leaks 51 / 196 rays, 0.3 leaks 7 / 125, 0.4 leaks 1 / 88 at a 0.3 rad bite); turning the jaw's
    rest pose up to shut a flat front didn't seal the tip;
  - separate pockets per side, with a solid core between, block the view: the user wants to see through the open
    mouth;
  - a pocket stopped 0.05 under the surface leaves its back wall just behind the lips, where the open jaw stretches
    it into a bulging sheet that reads as **a lump in the mouth** (even near black);
  - a deep pocket run straight in (no rise) floors just above the jaw's curving skin: too thin to mesh, it shows
    cream and white flecks (folded faces, culled);
  - a minimum-wall rule on top, smooth or hard, pinches the lower lip shut at the entrance;
  - the silhouette flaps must skip the whole pocket (`inMouth`), not just a radius round the line.
  Check an open mouth from several angles (the route's `?cam=x,y,z&target=x,y,z` with `?freeze=1&at=<s>`), and ray
  test the rest mesh for see-through before rendering.
- **Keep the closed mouth thin** (the llama, whose head the user had already approved): the slit's two-cell gap reads
  as a half-open grin at rest. Turn the jaw's rest pose up just enough to press the lower lip against the upper
  (`JAW_SHUT` ≈ 2 × `SLIT.h` / the hinge's distance to the lips' front), and narrow the slit toward the corners, where
  the jaw hardly moves (`SLIT.corner`), so the shut pose closes it all along; the eat clip opens it from there.
  With the lips pressed shut like that, the slit can run **right through the muzzle** between the corners (the
  llama): the solid core the burro keeps in the middle shows, open and seen from the side, as a dark ball in the
  mouth; the user wants to see daylight through the gap between the jaws. Keep the floor level with the lower lip and
  let the roof rise as it goes in.

## 4. Texture: paint regions, paper, ink

**Regions.** `REGIONS` (names), `PALETTE` (sRGB bytes), `Paper = { colors, tileW: 0.032, tileH: 0.025, vox: 0.02 }`.
`paint()` walks a voxel grid (`VOX`) over the bounds, finds the nearest part, calls `regionOf(name, info, jit, p)` and
stores one byte per voxel (`Tiles`). `jit = (hash − 0.5) × TILE_H` roughens band edges.

- The shader looks up **one region per tile** (at the tile's centre), so bands step tile by tile. That's the look.
- **Bands that must be whole rings** (hoof cuffs): no jitter, and edges on tile-row boundaries (side-plane rows are
  `TILE_H` tall from y = 0; region cells are `VOX` from the grid's min).
- Use part `info` for part-relative bands (along an ear: `t`; around a torso: `a`), absolute coordinates for
  ground-relative ones (cuffs), a slanted plane in head space for face masks.
- Keep colour edges **off plane seams** (below) and calm where seen at grazing angles (less jitter).

**Paper material.** `tileMaterial(tiles, look, paper, options)` in `paper/tileMaterial.ts`. It projects each fragment
onto the x, y or z plane of the **rest pose** (so it stays glued while skinned), snaps to a loose brick grid of tiles,
picks the plane the surface faces most, gives each tile a value jitter, a darker edge and shingling.

- `look`: `{ shingle 0.7, value 0.2, tilt 0.25, roughness 1 }` + `RELIEF` (`relief 0.5, lift 0.35, bevel 0.12,
  lipShadow 0.15`) for the default `?paper=relief`. Plain `tiles` and the experimental `strips` stay as alternates.
- Options, each needing a vertex attribute on the geometry:
  - `bare: number[]` — regions with plain colour (hooves, beak, feet), no tiles or relief.
  - `ink: Ink` + attribute `ink` (float) — colour bands where `ink < below`, antialiased per pixel (nostrils).
  - `line: true` + attribute `inkLine` (vec4: offset to the line + taper) — a thin, even line finer than the mesh
    (the mouth). A per-vertex scalar distance breaks a thin line into dashes.
  - `shade: true` + attribute `shade` (float) — baked darkening (nostril depth, ear-cup hollows the lights don't show).
  - `bias: true` + attribute `planeBias` (vec3) — nudges which plane wins, per axis.
- **Plane seams** land where the surface faces two planes about equally; three planes meeting makes shards. Use
  `planeBias` to move seams onto tight bends (the burro's forehead bias, `FACE_SPAN`), off band edges (`NECK_BIAS`), and
  to keep tiles on the uncarved surface's plane around a groove (the fox's mouth), so they don't flip across it.
- Tune by eye with `?knobs=relief:0.7,bevel:0.15` (any look key).

## 5. Outline flaps and paper cards

`paper/flaps.ts`. **Outline flaps** (`outlineFlaps(geo, settings, colorAt, dirAt, seed, calm)` → `flapMesh(…, { mode:
'outline' })`) are tile-sized cards built in view space that only appear where the surface is edge-on to the camera:
fluff on the silhouette, nothing face-on. **Surface cards** (`mode: 'surface'`) are fixed cards: a mane crest, a
tassel, wing tabs.

- Sparse is better: keep probability per bone (the burro's `FLAP_KEEP` ≈ 0.05–0.3), lift ≈ 0.3, small jitter.
- `colorAt` returns `null` to skip: no flaps on the face, mouth, eyes (avoid spheres), cream/belly underside, stripes
  (except the tail), hooves. Tops and ear tips get smaller, flatter flaps.
- Thin curled surface cards for a crest; chunky flaps there read as blocks. A forelock must grow from the crest, not
  sit on a stem.
- Flaps and cards ride their **dominant bone** (step 6).
- No outline flaps where the skin is shared between bones (the llama keeps them only where one bone holds ≥ 95%):
  riding one bone rigidly, they float off the skin as a joint bends far (the chest as the neck lowers to graze).

## 6. Rigging

- **Bones**: a list, a parent array and rest pivots (the burro: root, neck, head, two ears, tail, and an upper and
  lower bone per leg; 14). In the stage: `new THREE.Bone()` each, position = pivot − parent pivot, add to parents,
  `new THREE.SkinnedMesh(body, material)`, `body.add(root)`, `body.bind(new THREE.Skeleton(bones))`,
  `frustumCulled = false`.
- **Weights** at build time (the burro's `skinner`): per vertex, the distance to each **part group** (body, neck,
  head, each ear, tail, each leg) → softmax `exp(−(d − dmin)/τ)`, τ ≈ 0.03 → leg groups split between upper and lower
  bone by a smoothstep across the knee → keep the top 4, renormalize (`skinIndex`, `skinWeight`). Special rules: the
  mane takes what it sits on (never an ear); only the nearest leg counts (no webs). The colibrí's analytic smoothsteps
  work for simple chains.
- **Jaw** (required, for the eat clip): a jaw bone, child of the head, hinged **partway along the mouth** a little
  above the slit (the burro's `JAW_HINGE`, head-local x 0.25 of a line running 0.13 → 0.45), so only the front of the
  mouth opens and the sides stay shut back to the corners. Hinged behind the corners, a long mouth line opens into a
  gash down the side of the face and the lower face hangs under it like a sack. The jaw takes the head's weight under
  the slit's mid-surface (a hard step across the slit: the walls are separate surfaces), fading out round the hinge
  (`JAW`). Draw the deepest mouth ink flat, after the lights (the burro stage's `flatMouth`): the opened skin
  stretches into sheets across the mouth, and any shading on them reads as an object inside.
- **Attach groups**: each bone gets a child `Group` at `−pivot`, so anything authored in rest-pose coordinates (eyes,
  flaps, cards, a nose piece) rides that bone exactly.
- Rigid hinged parts (wings) can be plain meshes under a pivot group instead of skinned.

## 7. Animation

- A **pose type** (numbers: bob, breath, neck, nod, head yaw, ears, tail, hips, knees) + a **pure function of time**
  (`walkPose(t)`) + a `FROZEN` pose for screenshots + `applyPose(bones, pose)`; the stage calls it in `useFrame`.
- **Walk** (burro): stride ≈ 1.15 s, diagonal pairs (`LEG_PHASE [0, π, π, 0]`), hip swing ≈ 0.4 rad, knees fold only
  on the forward swing (`max(0, cos)^1.3`), body lowest when the legs spread (so planted hooves stay down), head/ears/
  tail at 2× the stride, a slow breath (≈3.4 s) scaling the root.
- Fox specifics: legs turn out as they fold so none passes through another (check numerically); anticipation on
  head turns; an S-swing tail.
- **Clips**: each is a pure `clipPose(t, headYaw, amount)`; `amount` holds one number per motion (legs, head, tail,
  bob…, 1 = as designed) and a `rate`. Give every animal a way of moving (a walk; a swim for the tiburón,
  koi and manta; a slither for the cascabel), an idle, an **eat** clip, a **flap** for a bird, and one clip that
  suits it (the burro's trot, the ajolote's swim).
- **Eat** (required, easy to miss): the mouth **visibly opens**. Head dips, the jaw opens wide enough that the dark
  interior reads from the side and three-quarter views, a few chews, back up. A groove that never parts fails; check
  it with a close-up at `?clip=eat` (with `?freeze=1&at=<s>` the route holds a key pose). The burro's `eatPose`: three
  bites (open 0.2 rad, snap shut, a short tug tearing sideways), then chewing head-up (open 0.09 rad with a sideways
  grind), over a paper grass tuft (`paper/grass.ts`, shown for this clip only). Check the reach on the skinned mesh
  first: the burro's neck folds into its chest before the mouth reaches bare ground, so it crops a tall tuft; the
  carnero kneels instead. **Angle the head so the front of the mouth meets the food** (the burro's muzzle −0.9 rad,
  down and forward): pointed straight down (−1.15), the opening turned back toward the chest and a wide jaw (0.34
  rad) hung under the face like a sack. Bite as a nibble, not a gape, and keep the tug small enough that the mouth
  stays in the grass. Eat what the animal eats: the ajolote (a carnivore that feeds by suction, no chewing) stalks a
  paper worm, strikes with a wide gape (0.65 rad) while the worm is sucked in head first like a noodle (each bead
  along its own share of the slurp, toward a point inside the mouth that rides the head), then swallows in three
  small gulps.
  **The colibrí is the exception** (the user): it eats without opening its beak or showing a tongue. It hovers at a
  paper trumpet flower (`colibri/flower.ts`), darts in until the beak is deep in the corolla, pumps, backs out and
  glances about; the bird and flower slide back together while it eats so the side view frames both. (A version that
  opened the beak, split into two mandibles on a jaw, and licked it with tongue flicks was rejected.)
  The conejo's mouth opens along the ω's lower edge with nothing carved: the jaw takes the head under that line in a hard
  step, the vertices either side of it are snapped onto it (`snapLips`, so the lips part along the ω's own curve), and
  the one stretched row is inked flat dark as the jaw opens (the `lip` attribute, the stage's `lipInk`), so shut the
  face is exactly the approved one. What failed first: a slit cut under the whisker pads over the chin opened as **a
  second mouth** under the shut ω (the user: "the bunny has 2 mouths"); a slit cut along the ω tore the muzzle's few
  mesher cells into shards and stepped rims. It chews sitting up with a grass blade that slides into its mouth a little
  per chew; the blade is scaled along its length only (scaled whole, it was a hairline).
- **Birds flap** (required for every bird, flightless and ground birds included, easy to miss): a `flap` clip where
  the wings lift off the flanks, open, beat a few strokes (the body bobbing to them) and fold back; the walk, idle and
  eat should stir the wings a little too. A wing sculpted into the body can't do it, so the wings are rigid hinged
  pieces from the start (see Birds in the pitfalls: the gallo's `wingPieces`, `wingRig`, `flapPose`; the pato's).
  Check it at `?clip=flap` from the side and front: wings that never leave the body fail. The user, after the pato:
  "birds need a flapping wings animation".
- **The animation panel is required** (`paper/AnimPanel.tsx`): the user reviews motion with it. `AnimSpec` = the
  piñata's key, its clips, a scrubber duration and one channel (slider) per `amount` key.
  `useAnimControls(spec, { hidden: freeze, clip })` gives the controls and the panel (hidden when frozen, so
  screenshots are clean); in `useFrame` call `advance(anim, dt)` and pose from `anim.clip`, `anim.time` and
  `anim.values`; put `<SceneStats controls={anim} />` inside the Canvas (triangles and draw calls) and `{panel}` after
  it; add `?clip=` to the route; add the animal to `PINATAS` so the piñata switcher links to it. The burro is the
  template. The panel shows in `shoot.mjs` walk strips (they aren't frozen).
  A piñata that keeps several variants (the medusa's CA, BB, CC) passes `variants: { options, value, onChange }` to
  `useAnimControls`: the panel shows a Variant select, the page writes the pick to its route's `?variant=` (replace)
  and swaps the model in the running canvas.
- A happy clip reads from the head (the xolo's play bow): the head lifted with the nose to the sky, the eyes turned up
  and a shut mouth whose line slopes down to its corners read as sad. Keep the head level, looking at the playmate,
  the ears pricked forward, and the mouth open in a pant (the jaw ≈ 0.16 rad, flickering).
- Use `delta`-based damping (`1 − exp(−k·dt)`) for darting heads; reuse vectors in frame callbacks.
- **Climbing** (the cíclope's `climbPose`): the walk's gait pitched upright read as "walking up a wall" (the user).
  What reads as climbing: the chest hugging the bark (pitch a little short of upright, the hind end out), one limb at
  a time reaching up to a hold round the trunk's side, the body waiting, then hauling up in a surge with a roll, the
  elbows and knees bent out. Each foot holds a point on the bark and stays exactly there while the body moves:
  two-bone IK per leg (`reachFeet`, a pole per leg for the bend; front elbows down the trunk, hind knees up). Place the
  trunk from the pitched mesh (it just clears the chest and haunches) and check the holds are within ~75% of a leg's
  length. Make the trunk thin so the hands wrap round it, and turn the animal and its tree so the main camera sees it
  from its side and a little behind: straight from behind the body hides the limbs, and with the tree in front the
  trunk hides the animal. Come down by rewinding the way up.
- **Throwing** (the cíclope's `throwPose`): the climb's foot IK drives it too. Rear up about the hind hips (a `pivot`
  pose field) with the hind feet pinned where they stand, and give the stone to the hand the main cameras see (with the
  far hand the wind-up was hidden). With short arms, wind back out to the side beside the head, not straight back
  (behind the neck). Bend the head back down against the rear so the eye looks where the stone goes.
- **Eye effects** (the cíclope's laser, `chargeEye`): change the shared Eye's iris per frame from the stage (its iris
  group's children: stroma spokes, iris, pupil, glint), and return every colour to the eye's own at rest. Keep the
  iris well darker than the stroma while it heats, or the spokes melt into one disc. On a light background an
  additive glow saturates to white: blend a beam's glow normally, in a saturated colour round a white core.
- An eat clip needs the mouth to reach the food: check it with forward kinematics on the pivots before posing. A
  toy's neck is short for its height (the llama's natural graze stops ~0.5 above the ground; lying the neck flat or
  stretching it read worse), so bring the food up to the mouth: the llama grazes a clump of tall paper grass shown
  only while eating. Scrub exact frames with the animation panel's time input (it pauses).

## 8. Baking

Building a body (sampling the field, meshing, painting, weights, flaps) takes seconds, and the result never changes
between loads, so the dev server builds it once in Node:

- Keep `<name>.ts` **free of browser APIs**; export `build<Name>(...args)`.
- Register it in `paper/bakers.ts`: `name: { build } satisfies Baker<Parameters<…>, ReturnType<…>>`. Add `pack` only
  for results plain data can't carry (the fox's instanced strips: `pretztail/foxBake.ts`), with its way back in
  `UNPACK` in `paper/bake.ts`.
- Load it in the stage: `const model = useBaked('name', ...args)`, typed by the builder's arguments (null until ready).
  **Don't import `bakers.ts` in a page**: it pulls every animal's builder into the page's JS (about 670 KB); `useBaked`
  loads it only when a model isn't baked and has to be built in the browser. Anything the build depends on (eye scale,
  flap settings) must be an argument.
- `scripts/pinata-bake-plugin.ts` caches by a hash of the files the builder runs (the modules exporting its `build`
  and `pack`, and their imports; not `bakers.ts`) + name + args, in memory and `node_modules/.cache/pinata-bake/`, so
  the first load after an edit to that animal (or to `paper/sdf.ts`, `flaps.ts`…) rebuilds. Budget: ~0.5 s to the
  model on screen from cache; keep a fresh bake under a few seconds.
- The format (`serialize` in `paper/bake.ts`): a JSON skeleton plus raw typed arrays, gzipped (4–8× smaller than the
  old base64 JSON: the jaguar 4.9 → 0.9 MB, the vaca 3.6 → 0.4 MB, the fox 10.5 → 1.4 MB), with `skinIndex` and
  `skinWeight` in 8 bits as glTF ships them (weights within 1/255). Other attributes are sent exactly: don't quantize
  one without checking its range and every CPU reader.

## 9. Stage and route

Copy `burro/BurroStage.tsx` and `src/routes/prototype.burro.tsx`:

- `<Canvas flat dpr={[1, 2]} gl={{ alpha: false }} …>` with `<color attach="background">`. Opaque, so partly
  transparent fragments never show the page.
- Lights: ambient 0.6, hemisphere `#ffffff`/`#ffc8a8` 0.7, directional ≈ 2.1 above-right of the camera; OrbitControls
  with damping; a soft radial-gradient shadow plane.
- Views: a config per view (background, camera, target, fov, head yaw); `withfox` renders `<Fox>` alongside at the same
  depth, side by side, so scale reads.
- **Eyes**: `<Fragment key={rig.group.uuid}>{createPortal(eyes, rig.headAttach)}</Fragment>`. A portal keeps its
  first container, so without the key a hot reload or knob change strands the eyes on the old head. Hide the far eye
  **every frame against the live camera**.
- Material by `?paper` (default `relief`), `?knobs=` through `withKnobs`, flaps on unless strips, `?freeze=1` for the
  frozen pose. The Canvas `key` includes view, paper and knobs.
- Route: zod `validateSearch` with `view`, `freeze`, `paper` (default `relief`), `flaps`, `knobs`; `ssr: false`.

## 10. Render, show, pick: the agentic loop

The loop guide and the loop history are in [pinata-animals-loop.md](pinata-animals-loop.md). Read that file when you
run `scripts/workflows/pinata-animal-loop.js`.

## 11. Review and capture

- Look at the final renders yourself (a contact sheet with `sheet.mjs`), check the live page (orbit it; reload after
  an edit; eyes still there?), then send the user the final link, the sheet and the builder's known issues.
- Commit only your files (another session may be working in the worktree), with the passes and the user's picks in
  the message.
- Record the user's reaction and any new rule in memory, and add new rules to the loop's `lessons` and to
  [pitfalls](#pitfalls).

## 12. Into the game (not done yet)

Steps still ahead before an animal is a game asset. Decide them once, for all animals:

- **A shared animal base**: the three models each re-implement `regionOf`/`paint`/`bounds`/vector helpers and skinning;
  extract them (paint, skinner, attach groups, stage scaffolding) before the fourth animal.
- **Runtime format**: baked geometry ships as static binary files (`pnpm pinata:bake` → `public/pinata/*.bin` + `.gz`,
  served by nginx's `gzip_static`); the Dockerfile doesn't run that step yet.
- **Game scale and footprint**: one world scale for all animals, a ground plane, a physics collider (a capsule per
  body) for `@react-three/rapier`.
- **Animation states**: idle, walk, run, eat (the clip is already required, step 7), react/happy, with blends between them; walk speed matched to stride so
  feet don't slide.
- **Performance budget**: triangles per animal (finer `MESH_H` costs), one material per animal, flaps instanced, many
  animals on screen (LOD: coarser mesh and no flaps far away).
  Now: eyes merged by default (`EyeStyle.merge`: 2 draw calls per still eye, 3 with a moving iris, animated lids
  kept per part; pixel-identical), with `detail: 0.5, front: true`; the body simplified to about half a mesher cell
  with the normals weighed 3 (the cerdo, the vaca: ~23k triangles and 15 draw calls in the vaca's scene); small props
  merged per material. Flaps and cards of every bone in one mesh per look (`riggedFlaps` in `paper/flaps.ts`: each
  flap carries its bone, and the mesh reads its bones' world matrices before each draw), not one mesh per bone: the
  burro's 16 flap draw calls became 3 (page 55.6k triangles / 20 calls → 20.4k / 7), the venado 13 → 7, the ciclope
  23 → 12. A new stage passes `{ flaps, look, parent: attach[i] }` per bone and adds the meshes to its rig's group.

## Pitfalls

Shape
- A round thigh (the conejo's haunch) must bulge out as its own blended volume; a groove carved round a barely
  raised ellipsoid reads as a flat coin stuck on the flank.
- Not boxy: soft continuous forms. Nothing floats, nothing clips; limbs blend into the body.
- Features sculpted in (nostrils, mouth), never stuck-on meshes. Build on the plain field, then carve.
- A mouth that can't open: a groove with no jaw bone and no interior behind it. Every animal must eat.
- A hard shell over a soft body (the tortuga): cut the dome flat under the rim with a smooth max against a plane, so the
  lip overhangs with a real undercut, and blend the neck, legs and tail into the soft body under it with a small k.
  Pin the rim's vertices near the cut when simplifying, or its underside shreds. Keep the hood over the neck thin, and
  paint its underside light: head-on, a dark underside either side of the head reads as fins. A neck raised into the
  hood's fillet tears a skin fin when the head moves; keep it clear.
- A mouth slit's half-height is a mesh quantity, not a head proportion: keep it at 1.5 mesher cells or more (the
  vaca's `SLIT_CELLS`). Scaled down with a smaller head, or left as is under a coarser mesh, the gap falls to about one
  cell, the mesher bridges the lips, and opened they stretch into a curtain of dark strips. To see through an open
  mouth, run the slit right through the muzzle in front of the corners (the vaca's `SLIT.through`) and let the shut
  pose (`JAW_SHUT`, the whole gap) close it.
- A mouth slit cut right through the muzzle shows the background from the side; a shallow pocket reads as a lump
  in the open mouth; a cavity right across must rise away from the jaw's skin, enough to seal the shut mouth (step 3).
- The slit and pocket only suit a small bite (burro, llama). A wide gape (the cocodrilo) with it read as two flat
  plates round a dark box with the pocket's core standing up as a pillar, its teeth trimmed away: the user rejected
  it though the verifier scored it 7. Mesh the lower jaw as its own solid (the tortuga's `jaw`): the cut faces are the
  palate and a floor with a tongue, teeth on both jaws seated under the lips (never poking through them), and the
  side membranes only close the corner near the hinge. The camera must see through the front of an open gape (a
  crocodile has no cheeks there); a wall filling it reads as a dark sail. Judge an open mouth against a real
  open-mouth photo, in the user's framings (side and low front).
- A snout over the mouth (the cerdo): hinge the jaw at the mouth's corners (behind them the corners gape as wide as
  the middle, a torn square hole), let it take only the lips back to the corners (further back the jowls swing
  down as a flap), and keep the snout's underside in front of the mouth on the head (nearer the snout than the
  chin: under the disc the slit's plane runs on, and the disc tore open with every bite). Don't move the mouth or
  the chin up to the nose to open it wider; the lips then jut and gape when closed. A deep pocket (the burro's)
  broke out of the pig's small snout as dark blotches.
  The user wants to see through an open mouth side-on: a pocket's floor stretched across the gap reads as an
  object in there, however dark or flat. The cerdo's slit covers everything the mouth line encloses seen from
  above, so the jaws are apart inside the line and joined only at the corners; closed, the lips press together.
- A wide smile round a round head (the ajolote): give the slit only what the jaw's shut turn closes at each point
  (`lipH`: JAW_SHUT × the distance in front of the hinge × the jaw's share, up to two cells), fade the old groove out
  where the slit takes over (it held the lips a groove apart, a dark gap at rest), make the pocket shallower toward the
  hinge (at full depth it broke out under the eye). Where the lips fuse toward the hinge the jaw's partial share still
  tears a few pink shards along the side of the open mouth (widening the weight step there only narrowed the gape). Ink the slit's walls by
  how far in from the line they are across x, z, not by depth under the surface: depth jumps round the rounded lips
  and stepped along the open mouth's stretched triangles as a row of pink teeth. Probe a new slit's field on a few
  vertical lines before rendering: a flipped term in its smooth max (`-smin(smin(-dy, reach - inward), x - back)`,
  each term negated) leaves only the groove, which stretches and passes for a mouth at a glance.
- A separate jaw that swings off a throat that stays put leaves a step under the chin, and the chin's underside turns
  to face forward (a boot, the tortuga). Give the throat's skin a share of the jaw bone under the mouth's surface,
  fading back along the neck, and the same share on the jaw's back face so the seam holds (the tortuga's `THROAT`).
  One flat unlit colour for the mouth's side walls reads as a cardboard wedge from the side: shade them darker toward
  the corners and up under the upper lip (`MEMBRANE_SHADE`).
- Legs: tiny union blend between legs, nearest-leg skinning, or webs grow.
- Male and female read from the head and neck (the venado): the toy head (big eyes in a pale ring, a small
  muzzle, a slim neck) read as a doe even with a rack on it. A buck needs smaller eyes (~0.9 against the doe's 1.08)
  under a brow roll, a thin eye ring, a broader skull, a longer, deeper muzzle with a square jaw, and a neck ~1.6–1.75×
  thicker at the base with a crest and a swollen throat. When the user wants both sexes, keep them as one builder with
  a permanent build argument (`sex`) and a route each, not a leftover `?variant`.
- A heavy animal (the vaca) reads heavy from the barrel's depth, not the legs' length: when the legs look short,
  deepen the belly and brisket (body depth ≈ leg length for cattle) instead of stretching the legs, which reads as a calf.
- Ears need real volume and a real cup.
- Bat ears (the xolo): briefed as "huge", all three variants came out too big (tall and narrow, a fennec's or a
  jackal's); the user wanted them smaller. Brief them about a head-length above the skull, broad at the base and
  splayed in a V; a new `earW` (width over length) keeps them triangles as they shrink.
- Round ears (the oso): a tapered tube read as a tall oval; the user wanted them rounder. A disc flattened front to
  back (the oso's `EAR_DISC`, `EAR_FLAT` 0.62) with its lower half sunk into the crown shows as a round half-disc
  head-on and a round top from the side; the cup is a smaller disc sunk into its front.
- Thin fins and crests (the ajolote's tail): an extruded outline at least 3 mesh cells thick with a rounded edge;
  a crest that starts on the back must grow out of the body as a blended ridge, or it reads as a loose sheet with
  tile shards along the spine. Make it clearly taller than the core it sits on, or the tail reads as a paddle.
- Long hair (a horse's mane and tail): flat ribbon locks lying on the surface (the caballo's `ribbon()`), not round
  tubes (sausages, "inflated commas"). Keep a forelock narrow and clear of the eye rims (a wide one reads as a wig or
  cap); part a tail low (about 60% down) so it reads as one plume, not streamers; band each lock along its own length.
- Horse ears: narrow and tapered to a point; a rounded oval tip reads as a rabbit or a mule.
- Pig ears (the cerdo): broad leaves rooted on the crown's sides with the spine running mostly OUT (head-local ≈
  (0.1, 0.64, 0.76)), the cupped face forward and the top half flopping forward, out and down; head-on they stand out
  sideways like a real pig's. Pitching the spine up and forward made upright cat or fox triangles, and horns from
  behind.
- Real anatomy in the silhouette, stylised only in the head, eyes and paper: check the side view against photos of
  the real animal yourself (the old image-only verifier missed it on the caballo). For hoofed animals: the neck leans
  forward about 45° so the head carries in front of the chest (not perched upright on it), the fore legs stand under
  the chest, the hind legs have a thigh mass down to the stifle and a hock angled back, and the tail falls from the
  croup.
- Size against the fox as it really is: with its tail it's about 3 units nose to tail tip and about 1.9 to its ear
  tips, not just "head top ≈ 1.04". The tiburón, briefed at 1.8–2.1 long, read smaller than the fox in `withfox`
  twice. A shape grown after the fact (the tiburón's `grow()` about the belly) must carry every absolute paint
  number along with it: bands laid on tile rows, a countershade dip, the eye's scale, the jaw's push. Tiles stay the
  fox's size, so a bigger animal gets more tiles, never bigger ones.
- Cute and plump isn't the user's default: for a predator they picked the tiburón's sleek C over the plump A, with
  small, cool eyes and a flat mouth. Brief predators that way.
- A brow shelf over big cartoon eyes (the gorila): each round that grew the eyes lost the brow (a pug or a lemur),
  and each that built a shelf over them read as a cap's visor. Keep the eyes ~1.14, level, sunk under the brow (its
  front ~0.06 ahead of the eyes' front), and make the brow a roll in the mask's colour, not a rim.
- A crown in a cap colour reads as a hat in every shape (a cone as a party hat, a dome as a beanie, a flat top as a
  beret) while its edge runs straight across the forehead: bring the edge down to the brow in a V and back toward the
  nape.
- Use a ruler for big animals: the caballo's `?rider=1` (caballo/Rider.tsx) is a boxy person at real human scale
  (1.1× the withers) seated on a saddle point the model reports, so it follows every reshape. With it the user's
  "the neck is half the body, it needs a bigger butt" became measurable: neck base ≤ 1/3 of the body in profile, a
  back long enough for the rider with room before the croup, the croup level with the withers, the quarters the
  widest part from behind. Give the builder those numbers, not just "real proportions".
- Feathery appendages (gills): filaments on both sides of the stalk from near the root, raked back, so the plume
  reads from off-axis views too (a bare stalk reads as an antenna). Clamp secondary motion so it never swings
  across the eye or face.
- Insects (the monarca): a dark round head needs a neck pinch before the thorax, or head, thorax and a ringed
  abdomen merge into one sausage that reads as a bee. A coiled proboscis wound on a disc reads as a wheel: an open
  coil, small, tucked under the chin. Wings are slabs meshed per side (forewing + hindwing in one field) and hinged.
- Coiled horns (the carnero): an explicit helix whose coil moves outward and whose axis turns forward, so head-on
  it opens like a nautilus rather than reading as ear-muffs. Blend only the stem into the skull: the horn's first
  ring painted over a buried stem makes a red dome, and the fillet there shards; keep skull cells the skull's
  colour. Don't thread an ear through the coil: from the side it hides in the hole and reads as a button.
- Wool as blended lumps (k ≈ 0.03) scallops the outline only where the lumps are broad and seeded along the
  topline first; small even lumps leave the flanks a smooth mass with sliver tiles in the creases.

Texture
- A face patch (a cream muzzle) cut by planes or rows reads as a flat band or rectangle head-on at this tile size
  (the conejo): paint it from the sculpted pads' own distance so its edge follows their lobes.
- Tile size like the fox's mosaic; one region per tile; stepped bands.
- Spots on the mosaic (the manta's back): radius ≥ 0.05 (≥ 2×2 tiles; at 0.046 the region grid, finer than a tile,
  turns them into crosses), a seeded scatter with a minimum gap, kept off the rim seam and band edges; spots between
  narrow rings barely fit, so plan the gaps for them. Colours dealt from a short list (`SPOT_COLORS`), each spot the
  colour its nearest neighbours have least, so no colour clumps. Fuchsia reads too dark on charcoal.
- A collar painted only on the neck and chest parts breaks into patches at the throat (the canguro's alebrije): the
  head's chin and jaw parts win those cells and paint their own under-jaw colour through it. Paint a ring band over
  every part it crosses (the canguro's `wholeCollar`), keeping only the nose out.
- A patch ringed in bands on a curved back (the gorila's saddle): lay its oval in the back's own slope frame and measure
  its side edge round the flank (the skin's turn from the back's up × the back's radius), so the rings keep their
  width. A slice of a 3D ellipsoid, or a normal-angle test alone, smeared the ring down the rump and the flanks.
- No shells or second paper layer; fluff only at the outline, and sparse.
- Mouth and nostrils in ink (`ink`, `line`), not tile-painted (stepped edges).
- Watch plane seams: muzzle tops (≈65° up) and three-plane corners; fix with `planeBias`, and keep colour edges off
  seams.
- Ring bands: no jitter, on tile-row edges.
- A pattern band one tile row tall (breast chevrons, back rings) breaks into scattered tiles: it is thinner than the
  region grid's cells (VOX 0.02 against TILE_H 0.025), so it samples in and out. Make bands two rows (the tecolote's
  CHEVRON and RINGS). Stepped chevron rows on a pale breast read as an alebrije's woven pattern; the user picked a
  cobalt alebrije (`?scheme=cobalto`) over hot-pink, orange and the first brown.
- Plates (tortoise scutes): tile-painted seams tore into shards on the dome's 45–65° slopes; per-fragment seam ink
  (the tortuga's `SEAM_INK`) over the plane changes hides them. A round areola in a thin ink ring reads as a porthole,
  and its stepped fill as an arrow; make the rings follow the scute's own polygon.
- Thin dark lines on a light field (wing veins): tile-painted they step into staircases and broken dashes; draw them
  as per-fragment ink over the tiles (the monarca's `wingInk`), which reads as leaded piping. Keep a pattern's
  signature ratio (a monarch's wing is ~60–65% orange; mostly black reads as a painted lady or a moth).
- Don't build a small animal larger and shrink it (`MODEL_SCALE`): its tiles end up finer than the fox's.
  One that already is (the colibrí, built big and shown at 0.44 beside the fox) needs its simplifier's `error` scaled
  up by as much: at the burro's 0.002 it kept 35k triangles in body and wings; 0.006 (wings with normals weighing
  1.5) keeps 9k and looks the same. Its outline flaps too: sampled over the big built surface at the stage's density
  they came to ~2100 (8 triangles each, ten times the burro's), so its builder keeps half (`FLAP_KEEP`).
- Inked lines on a simplified mesh: weigh the `ink` attribute in the simplifier (the monarca's `WING_SIMPLIFY`,
  `ink: 3`) rather than locking every vertex near the ink edge; locking kept 3× the triangles for the same line.
- The old 0.002 / normals 8 keeps far more than a piñata needs: 0.006 with the normals at 3–4 halves the body
  and looks the same (the cerdo 34k → 16k, the carnero 51k → 23k, the burro 49k → 16.5k), plus eyes at `detail: 0.5`.
  Check what the `lock` pins, too: the burro pinned every shaded vertex (both ear cups) and its whole mouth pocket
  plus a 0.03 band round the mouth line, 4.3k vertices; weighing the shade (4) and ink (3) and pinning only the lips'
  rim within 0.015 looked the same. The jaguar the same way (body 30k → 21k, and its collar, nose and teeth pieces
  16k → 11k), except its toe creases: unpinned, their shade went ragged, so only they stay pinned. The tortuga: the
  normals 8 → 3 and its shell rim's lip unpinned (6.4k vertices), body 46k → 27k. Keep an eye with a `lid` at full
  `detail`: at 0.5 or 0.75 the lid's fewer rows sink its chords into the eyeball and its edge over the white vanishes.
- Don't weigh `planeBias` where the tile plane is switched per vertex (one plane or another, as on the tortuga's
  shell): the simplifier keeps each switch's grid staircase, dense zig-zag bands in the mesh (6k triangles on the
  tortuga) for no change in the paper. A plane switch inside a colour field needs to sit a tile clear of any disc's
  edge (a switch on the edge tears the disc into a crown), and a whole plate on one plane bends a tall plate's rows. Parts with their own
  tile frame (the carnero's horns) need `tileFrame` weighed too (2), or the seam where the world tiles hand over to
  the tube's rows flattens and jumbles.
- Pin only what must not move (the mouth's slit and lips), not every dark vertex: the xexook pinned all ink under
  0.03, and the clam's two hollow valves kept 12k triangles of plain black. Unpinned (the ink weighed at 3) and at
  error 0.01 with normals 3, its body went 44k → 30k and looked the same; at 0.012 the long necks' outlines began to
  kink. Count triangles per dominant bone to find where they go before loosening the error.

Eyes
- Slim single rim (`innerTube: 0` or thin); both eyes visible from the front; far eye hidden per frame against the
  live camera; portal keyed by the rig. Check the glint sits inside the iris in the front view.
- Eyes not too big (the ajolote read bug-eyed at scale 1.3; 1.08 on its wide head). `gaze: 'camera'` aims at the
  view's starting camera, not the live one, so after an orbit the pupils look off (rolled up from above): prefer
  `gaze: 'forward'` with a small `slide`.
- A heavy upper lid (`lid`) whose edge slopes down toward the nose reads angry; keep it level (or the outer corner a
  touch lower) and `cover` ≤ 0.25, or it reads bored (the llama).
- Seat eyes flush: a socket wider than the eyeball shows a shadowed ring of tiles between rim and white, and a
  shallow one lets the white show outside the rim. Fill the face between the eyes (the llama's `stop` part).
- Don't hide an eye that can still be seen: eyes set high on the head show over the crown from three-quarter and above,
  so their hide threshold goes below zero (the ajolote's −0.3); the user saw them vanish while orbiting at 0.15.
- A wider snout in front of side-set eyes hides them head-on (the tiburón's): widen only below the eye line (its
  `SNOUT_WIDE`, a sideways stretch fading out up the head), so the jaw broadens and the eyes still show over it. Widen
  evenly, not more toward the tip: that swelled the cheeks into a bulb with a nub on the end, and the user wanted a
  wedge whose sides run straight from the eyes to the tip (`SNOUT_TAPER` narrows the front at every height).
- Every animal blinks (the gorila didn't, and the user noticed): drive the upper lid through `lidRef` from a pure
  `blinkAt(t)` (every 3–4 s at uneven gaps, the odd double blink, quick down, slower up; open when frozen). A lid
  with `depth` under 1 sits inside the eyeball and never shows when it turns: give it depth 1, turn it up out of sight
  at rest, and colour it like the face so the blink reads as skin.
- Hide a lid (or any part of the eye) with its eye, on the eye's own test, never on a test of its own: the
  cocodrilo's lids had a looser threshold and flickered on and off as the head swung through the walk.
- Eyes on raised mounds (the hipopótamo's turrets): a round knob for a turret with the eye pushed out of its side read
  as a ball on a pedestal in every variant, irises rolled up, and the whole knob tile-painted as a blocky patch (the
  user: "fix the eyes they look bad in all of them"). Make the mound a long low brow blended broadly (k ≈ 0.12) and
  placed from the eye, so the eye sits flush on its curve along the skin's own normal (its upward tilt capped, ≈ 0.15);
  give it a level, slightly sleepy lid (cover ≈ 0.2); paint the ring by distance to the eye (≈ 1–2 tile rows), not
  the whole mound.
- Try head and eye variants early (a `?variant=` switcher on the route, see the prototype/ajolote-heads branch): for
  the ajolote the user picked a smaller, rounder dome head with small beady eyes set back on its sides toward the
  gills, over big eyes on top or on the face.

Face (the llama: the body was done by round 2; every later round went to the head)
- The mouth stops at the muzzle mask's edge; a groove running on across the cheek reads as a duck grin.
- A groove or lip bead built as a tube thinner than the mesher's cells meshes as a zigzag with a dark slot and
  chipped corners; carve them as smooth cross-profiles along the line (the llama's `mouthCarve`) instead.
- Once the body is right, spend the extra rounds on the head alone: re-shoot the same face close-ups at the same
  framing each pass and set them beside the previous pass's, so you compare like with like.
- A split-lip cleft must stop a tile above the mouth groove, or head-on it reads as a tooth gap.
- Tufts (topknot, forelock): a sculpted dome with cards rooted in it standing up and forward; cards scattered flat
  over the brow read as confetti, a straight row as a comb.
- Keep a colour mask's edge (muzzle) curved and off plane seams; a straight edge on a seam tears.

Cyclops eye (the cíclope)
- The fix rounds swung the lids from a round donut (a lens bezel) to a goggle tube to thin flat bands, and each time the
  ball read as a lens pushed through a ring. Give the builder numbers for the cíclope's lids: the eye's opening ≈ 70% of
  the head's height, upper and lower rolls about a third of the ball's radius thick in the middle, tapering to points
  at the corners, the ball's front dome no further forward than the rolls.
- A forward-facing single eye disappears in the pure side view (the head reads as a dome with a visor): let the ball's
  front curve and the iris edge show past the lid line in profile.
- An iris that slides to look around must ride the eyeball's dome, not a flat plane in front of it: slid sideways on a
  plane, its side toward the middle sank under the ball (the user saw it "go behind the rest of the eye"). The
  cíclope's `seatIris` stands it on the ball's surface at the slide, turned to the surface normal (a convex dome lies
  under its tangent plane, so it can't come through), and clamps the slide so the iris stays on the ball.

Bats (the murciélago)
- The wing reads as a bat hand only with the whole skeleton inked: the forearm along the leading edge to a wrist
  knuckle with the thumb claw (about 45% of the half-span), fingers III, IV and V fanning from that wrist to the
  scallop points, V reaching the trailing edge halfway between the wrist and the body. Two stray bars near the tip
  read as a scalloped banner. Ink on the leading edge's tube broke into dashes when simplified; lock its vertices.
  Keep the forearm's ink as thin as the fingers' (a thick one reads as a rod).
- Ear cups painted with tiles tore into pink shards and a floating rim; colour the cup with per-fragment ink by the
  hollow's depth (one smooth rose hollow with a thin lip line) and keep the cup's floor ≥ 3 mesh cells.
- A wing folded rigidly in its own plane can't wrap the body for the hanging pose: it stands off the flanks as two
  rods, and narrowing it gave a bib stuck on the belly. The cloak needs a membrane that bends round the body (finger
  bones folding it, or a hang shape of its own), closing up to the chin with the hem's V at the throat.

Snakes (the cascabel)
- Build the rest mesh straight along +x with a spine chain (27 bones) and pose everything, the display S included:
  the tile rows then run along the body like scales. Lay each pose as a heading-and-lift curve at exact bone lengths.
- The user judged girth and length separately: slim (B's) girth was right, the length too short at ~3.7 nose to
  rattle; 4.4 read as a long snake. Set pattern spacing, pose waves and camera framings as fixed lengths along the
  spine, not fractions of it, so a longer body gets more diamonds rather than bigger ones.
- The wide gape works with the lower jaw as its own solid hinged at the mouth's corners, fangs folded inside the upper
  jaw that swing out as it opens, and a forked tongue through a notch in the lips.
- Snakes coil and jump (the user asked for both after approving the model). Lay a coil on a designed curve
  (`followCurve`) at the exact bone lengths and wind into it from the tail; check turns against each other every
  0.01 s (separation over the sum of the local half-widths ≥ 1). A slim body ~9.6 widths long makes only ~1.2 flat
  turns, not 2–3. The user picked the flat spiral for resting and the strike-lunge from a raised pile as the jump.

Birds (the gallo)
- A bill that is all ink (the pato's) must not be pinned by its ink: `lock = ink < INK_KEEP` kept the whole bill at
  the mesher's full grid (5.7k triangles, a dense sheet in the wireframe next to the simplified head). Pin only the
  gape's cut rim, the mouth's sheets and a cell round the nostrils and nail, weigh the ink 3 (2.1k). Give the
  mandibles a lens cross-section ending in thin edges at the gape: a rounded-box section opened as two thick
  trays. Lay the mouth's roof and floor on the mesh's own cut rim, across the full width.
- Every bird gets a wing flap (the user, on the pato): build the wings as rigid pieces from the start (the gallo's
  `wingPieces`), never sculpted plates, and add a `flap` clip. A folded piece can be cut from the finished body as
  the shell between the field with and without the wing plate, painted with the same cells: the rest pose doesn't
  change, and the flank under it is sunk a hair and painted as flank.
- A drake mallard's black tail curls, built as ribbon rings, read as a torus stuck on the back; the user had them
  removed and the tail tip cocked up instead.
- Duck legs (the pato): a real mallard's legs sit under the rear third, and all three variants built them there;
  the user read that as too far back on the toy. Stand the feet under the middle of the body, then re-check the eat
  clip's reach by forward kinematics (the body tips less, so the neck has to bend further).
- A beak that opens: a carved slit in the field meshes as a dark slot with lip-like edges, never a hairline. Mesh the
  beak whole, then cut the mesh along the gape plane and double the cut's vertices (upper copy on the head, lower on
  the jaw; the gallo's `splitBeak`); draw the closed gape with `line` ink; hinge the jaw just behind the gape so it
  opens as a V, not two parallel sticks. The mouth interior is its own dark geometry and must stay inside both
  mandibles when open (a slab poking past the lower tip reads as a flap).
- A small hooked beak in a flat face (the tecolote): make the lower bill a broad blunt scoop, as wide as the upper at its
  root and ending under the hook, and clip the mouth's floor to it; a long pointed lower cone with the floor running on
  under the hook read from below as a tongue sticking out. Near the corners the gape plane cuts the face's fillet, so
  size the roof, floor and side sheets from the bill's own width, not the gape plane's outline, give the jaw only the
  bill's own fillet (not the chin's feathers beside it), and keep the back wall's wings past the corners on the head:
  otherwise they swing out of the face as a flat dark slab with slivers of sky beside it. Check it from a low front
  camera (`?cam=`), not only side and three-quarter.
- Owl tufts: one broad flat feather blade per side whose tip lobes part only over the last fifth; lobes parting halfway
  up splay into fingers in profile. A sculpted nape mass keeps the back line running from crown to tail (no neck).
- Owl wings that fly (the tecolote's `fly` clip): the folded plate sculpted onto the flank came out of the body and
  became a piece of its own, meshed where it lay (the standing owl unchanged), hinged at the shoulder. Opened, that
  plate is the wrong shape for a wing: bent round the flank it read as a stick, and flattened with a barred paddle
  under its tip the user saw two paddles with a seam. Swap it as the wing starts to open for one open wing drawn in the
  wing's frame (rounded, broadest mid-span, scalloped trailing edge), grown out along its span as it opens and split at
  the wrist (the hand a hair thinner, tucked under the inner piece, so no seam opens). Band it across the wing like the
  folded plate; bands along the span read as a racing stripe. Undo the body's pitch on the open wing so it stays level
  as the body tips forward, and put flight on the root (lift, path, heading, bank) so the legs go with it.
- A long neck bent far (the avestruz's peck) on a few neck bones crumples: it pinched thin and kinked where it left
  the body and the collar band squashed into a sliver (the user: "the neck deforms"). Spread the bend over five or
  more neck bones with soft blends, hold a collar band on one bone so it stays even, and lower the body on bent legs
  rather than tipping it far (37° stood the rump up). At a 20° tip the neck no longer reaches bare ground, so the
  bird pecks a tall tuft.
- Bare legs in plain colour beside a tiled body read as "too smooth" (the avestruz): paper bare skin too, in its own
  colour, and give it anatomy (a drumstick into a knobbly hock, scute rows as tile rows down the shank); only nails
  and bills stay plain.
- A peacock's train (the pavorreal): flat feather cards, two bones each (root, mid), so the closed train droops to the
  ground and the open fan stands straight; the ocelli as per-fragment ink in the feather's own coordinates (tile rings
  crumble); every other feather 0.9 as long, so the eye-spots fall on rings in the open fan; the side feathers rolled
  outward (up to ~1 rad), so the closed train's eye-spots show from the side. Left open at the user's pick: the display
  wings swing out as a plate instead of hanging fanned and drooped at the sides, and from behind the fan reads as an
  olive disc (the real bird shows pale shafts).
- Wattles hang directly under the lower mandible and ride the jaw; hung off the throat behind the beak they read as a
  J-hook or a bib.
- A comb blade is thin head-on; a root as wide as the skull makes an onion with a spike. Points tallest in the middle.
- Sickle tails: ribbons with a rounded-rectangle section (a stadium reads as sausages from behind), a pointed scimitar
  tip, the tip colour on each sickle's own length (a shared world height makes a stripe across the tail), and the
  falls fanned at clearly different angles; parallel falls read as a fence of fingers.
- Wings that open: a plate sculpted into the body can't flap (lifting it tears the skin). Build each wing as rigid
  pieces meshed on their own (the gallo's arm + hand, `wingPieces`), with their own paper grid; lay the folded arm onto
  the flank's own curve (`foldedArm`: a flat plate either sinks into the breast or stands off the rump) and tuck the
  hand under it; open them with a rig (`wingRig`) that also twists the open wing so its face, not its edge, shows
  head-on.

Jellies (the medusa)
- No face: a cartoon face on the bell read wrong to the user ("no face for the jellyfish"), the first animal without
  eyes. The eat clip keeps the real mouth instead, a cross-shaped opening under the bell where the oral arms meet, on
  four lip bones that swing out, with the arms lifting the food to it; check it from below.
- Translucent paper (the user asked for it): the canvas stays opaque and only the medusa's materials blend. Draw the
  arms, streamers and flaps first, then the bell's back faces, a depth-only pass, then its front faces, so the solid
  bell never sorts against itself and nothing flickers as you orbit. Opacity per region (the pattern more opaque than
  the ground, so the design survives), a little per tile, more where tiles overlap, and a fresnel toward the
  silhouette. The glass is a page-side shader patch (`MedusaStage`'s glass), so switching it never rebakes.
- Tentacles as crepe streamers (flat ribbons, the piñata's tails) and oral arms as ruffled ribbons read right. Tips
  curled more than about 1.3 rad read as octopus hooks.
- When the user wants to compare combinations, render a sheet of every shape × palette: they kept three of the nine
  rather than one, as permanent variants with the panel's `variants` dropdown. The garza went the same way from the
  first mix grid (one shape, all three palettes), so a pick from the mix grid may be several cells: pass them to the
  final pass as a permanent `variant` enum instead of collapsing the palette switch. The mono araña went the same way (one
  shape in all three palettes), with a decorative extra they liked on one variant (C's crest) kept as an optional
  switch rather than baked in: build such an extra as its own mesh on its bone so the switch never rebakes.

Growth stages (the jirafa)
- A baby that grows into the adult: blend every shape number from the toy calf's (age 0) to the adult's (age 1)
  and build each stage at its real size (`SIZE` on every layout length, blend, pivot and skin radius), never the
  adult built and scaled down. The mesher's cell, the slit's cells, the ink, the tile rows and the cream line stay
  absolute; the patch gaps shrink as √SIZE so a calf still gets whole patches. Re-fit the eat and drink by FK per
  stage. A grow clip preloads every stage's bake for the coat and pops each one in from the last one's height.

Rendering
- An ivory or white body needs a tinted background (the llama's `#dcebf6`).
- Opaque canvas (`gl.alpha: false`). No `alphaToCoverage` (seams on Chrome/Metal).
- Render scripts must wait for the bake; the first load after an edit is slow. A page load within about 0.5 s of an
  edit can bake the old builder under the new hash (a stale model): wait ~1.5 s after saving before shooting.

Process
- Never touch the main checkout; commit only your own files; don't restart the shared dev server mid-loop.
- The git index is shared too: another session's staged files ride along with a plain `git add` + `git commit`
  (the llama's dbf49dc swept in a mariachi change). Commit with `git commit -- <paths>` when the working tree holds
  only your changes to those files, or build the commit in a private index (`GIT_INDEX_FILE=… git read-tree HEAD`,
  `update-index --cacheinfo` your blobs, `write-tree`, `commit-tree`, `update-ref HEAD <new> <old>`) when a file
  also holds someone else's uncommitted hunk.
  With the private index, read the tree from the parent you commit onto, in the same command: another session
  committed between the venado's `read-tree HEAD` and its `commit-tree`, and the commit's tree reverted their files
  (caught with `git diff --stat HEAD~1 HEAD`, rebuilt on their commit). Afterwards `git reset -q HEAD -- <your paths>`
  so the shared index doesn't show your files as staged deletions. In zsh never name a shell variable `path` (it is
  `$PATH`).
- Many sessions in one worktree change the bake's source hash constantly: a render can show a stale or another
  session's bake. Check the served bake before trusting a render (the llama's builders baked with a fresh loader
  into the server's cache key and re-shot when the server had baked its own copy).
- The dev server used to bake an edited builder from its old code when the request beat the file watcher's event
  (edit, then fetch at once), and cache it under the new source hash. The bake plugin now reloads the builder's files
  and runs each bake in a module runner of its own, and only caches a bake whose sources hash the same after it as
  before, so the first request after an edit reflects it — no need to build with jiti and write the cache by hand.
- In a Linux cloud container (the elefante): `shoot.mjs` and `sheet.mjs` launch Playwright's Chromium with
  SwiftShader (`PINATA_CHROME` overrides the path), about 30 s a page; the animation clock slows under load, so
  record motion one page at a time and for longer than the clip. `localhost:3003` links don't reach the user
  there: send the sheets and short MP4s of each clip (Playwright's `recordVideo`, trimmed and encoded with a full
  ffmpeg) instead. Most image hosts are blocked; the iNaturalist open-data S3 bucket isn't (its metadata tarball
  streams to the photo ids of a taxon).
- Fixing one note at a time can trade one defect for another (the conejo's round 2 haunch and muzzle beat round
  4's; the cerdo's best ears were lost and restored by hand): compare with the best earlier renders, not only the
  last, and keep what the user liked.

## Checklist

- [ ] Brief written (concept, silhouette, scale, regions/palette, face, fringe, motion, views, lessons)
- [ ] `<name>.ts`: parts → plain field → face → carve → surface nets → attributes → skin → paint → flaps/cards
- [ ] Registered in `bakers.ts`; bakes in a few seconds
- [ ] Stage: opaque canvas, lights, views incl. `withfox`, keyed eye portal, per-frame eye hide, paper modes, knobs,
      freeze, animation clips + the animation panel (in `PINATAS`, `?clip=`); a bird has a `flap` clip whose wings
      open and beat
- [ ] Route with `view`, `freeze`, `paper`, `flaps`, `knobs`
- [ ] Sibling reference renders shot; loop run: variant links and the mix grid sent to the user, the user picked
      (shape and palette), final pass done
- [ ] `pnpm exec tsc --noEmit -p .` passes; no page errors; orbit + reload checked
- [ ] Committed (own files only), memory and pitfalls updated, user sent the final link and sheet
