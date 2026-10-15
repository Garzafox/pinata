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
10. [Render, show, pick: the agentic loop](#10-render-show-pick-the-agentic-loop)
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
  - `scripts/workflows/pinata-animal-loop.js` — the builder loop: variants as links, the user picks (step 10).
- Files for a new animal `<name>`:

  | File | Role |
  |---|---|
  | `src/pinata/prototype/<name>/<name>.ts` | the model: parts, face, paint, rig, poses; Node-safe (it's baked) |
  | `src/pinata/prototype/<name>/<Name>Stage.tsx` | the scene: materials, rig, eyes, flaps, animation, views |
  | `src/pinata/prototype/<name>/<Name>.module.css` (+ generated `.d.ts`) | page styles; CSS Modules only, never Tailwind |
  | `src/routes/prototype.<name>.tsx` | the route, `ssr: false` |
  | `src/pinata/prototype/paper/bakers.ts` | register the builder |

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

A **builder** agent edits, renders and checks its own renders; there is **no verifier**. The builder makes 2–3
variants, the run hands the user a live link to each, the user picks, and the pick ends the verification. Run it with
the Workflow tool:

```
Workflow({ scriptPath: "scripts/workflows/pinata-animal-loop.js", args: {
  animal: "donkey", repo: "/Users/gerardogalan/Code/portfolio-pinata",
  route: "/prototype/burro", routeFile: "prototype.burro.tsx",
  views: ["side", "threequarter", "front", "withfox"],
  scratch: "<scratchpad>/burro",
  refs: ["<approved sibling renders>", "<real-animal photos>"],
  brief: "<step 1>", lessons: ["<pitfalls>"],
  directions: ["<optional: what the variants should try>"],
  task: "<optional, a revision: what the user asked to change>",
  bird: false /* true for a bird: every variant gets the flap clip and a flap render */ } })
```

Defaults: `variants: 3`, `round: 1`, `bird: false`.

- **Variant pass** (every launch without a `pick`). The builder makes 2–3 genuinely different takes behind a
  `variant` build argument (`?variant=A|B|C`, each baked separately), renders every view, the face and the open mouth
  per variant (and the wings open mid-flap for a bird), makes side-by-side comparison sheets, and fixes whatever its
  own renders show broken. The run **pauses** (`paused: true`) with `links` (`{ variant, idea, url }`, the URL being
  `http://localhost:3003<route>?variant=<V>`), `mixUrl`, `sheets` and `knownIssues`.
- **Three shapes, not one shape three times.** C used to be "A plus something": A carried prouder, A with a longer
  neck, A heavier, A with streamers or a crest (the venado, garza, mono, gallina, pavorreal, camello, alce and flamenco
  in this history), and the user found A and C "too similar a model" again and again. The colours carry the fiesta
  look (any palette goes on any shape), so the shapes must differ as bodies: A the real animal; B a toy (a big head,
  short legs, a round body); C a third body plan, a different real breed, subspecies, sex or build of the same animal
  (the toco toucan, the black swan, the red fox, the wild boar, the ghost crab, the harpy eagle, the bumblebee), or a
  deliberately different proportion family (long and lean against A's short and heavy). Never brief C as "A's shape
  with…". The test: on the side-view comparison sheet at thumbnail size, every shape reads as a different model in
  silhouette (outline, proportions, posture); if two read alike, the builder redoes one before the run pauses.
  But C stays the animal the user named: in the fourth batch the user dropped every C that was a cousin species (the
  muskox for the bisonte, the frigatebird for the bobo, the beaded lizard for the komodo, the eared quetzal, the giant
  ground sloth, the mouse opossum) and said the platypus's echidna "looks like another animal" (it became its own
  animal, the equidna).
- **Shape and colours apart.** The user mostly takes one variant's shape in another's colours (the koi, cascabel,
  oso, xolo and pato picks), which used to cost a pass to see. So each variant's colours are a `palette` build
  argument of their own, defaulting to the variant: `?variant=B&palette=C` is B's shape in C's colours, and the
  builder shoots a mix grid (the threequarter view, shapes across, palettes down, `round<N>-cmp-mix.png`). Markings
  are placed relative to the parts (tile rows, a part's own axis), so every pairing looks painted on purpose.
- **Show the user.** Send every link as a clickable markdown link with its one-line idea, the sheets
  (`SendUserFile`, the mix grid among them), the known issues and a note that any shape opens in another variant's
  colours (`?variant=<shape>&palette=<colours>`); a `PushNotification` if they're away. Don't pick, score or rank for them:
  wait for their decision.
- **Final pass.** Relaunch with `{ ...args, ...result.resumeArgs, pick: { variant, palette?, notes } }` (`palette`
  when the user took another variant's colours). The builder collapses to the pick (deletes the other variants and
  both switches), applies the notes, renders every view and a contact sheet,
  and the run ends (`done: true`, with the final link). No score, no fix rounds: anything more the user wants after
  that is a new request.
- **More options.** Only when the user asks for another set, relaunch with the pick *and* `directions`: the builder
  collapses to the pick, makes new variants of it, and the run pauses again.
- **Why no verifier** (dropped 2026-09-26): the user's pick outranked it anyway and often differed (tiburón, cíclope,
  tecolote below); its fix rounds plateaued around 6.5 while costing ~0.5 M tokens each, traded one defect for another
  (tortuga, cerdo), and once walled in a mouth the user wanted open (xexook).

The notes below describe the old builder/verifier loop and are kept as history.

- **Scoring was calibrated to the approved siblings**: they score about 7–7.5, so 7 means "as finished as them, show
  the user"; polish items didn't hold a score below 7. The old rule (8/10 with an empty must-fix list) was almost never
  met: a fresh verifier always finds something, and scores wandered ±0.5 after round 2, so every run used all its
  rounds.
- **Stopped** at `target` with no blocker left, on a **plateau** (the best of the last two rounds is under 0.5 above
  the best before them), or after `rounds`. A revision starts from an earlier report: `seed` (the verify object),
  `before` (its images), `scores` and `startRound`. Expect roughly 25 minutes and 400 k tokens per fix round; a
  variant round costs more (an estimate: more renders, not 3× the code).
- **History** (the old loop: 8/10 with no must-fix, no variants): burro 6 → 7 in 4 rounds, colibrí 6 → 7.5 in 3, fox
  5 → 7.5 in 3, ajolote 5 → 6.5 in 4, jaguar 5 → 6.5 in 4 and v2 6 → 6.5 in 4, llama 5.5 → 7 in 4 then 8 after 2
  head-only rounds, caballo 5.5 → 7 in 4, v2 6 → 6.5 in 4 and v3 (a revision: variants, the user picked B + C's tail, then fixes) 6.5 → 7 in 4, monarca 6 → 6.5 in 4, carnero 6 → 7 in 4, conejo
  6.3 → 6.5 in 4 (after a hand-built v0). Tortuga 5 → 6 → 6.5 → 7 in 4, then flat (7, 7, 6.5, 6.8) over 4 more: from
  round 4 each builder traded one defect for another. Cerdo (old loop) 5.5 → 6 → 6.5 → 6.5 → 7 → 7 → 7 → 6.5 in 8:
  round 5's ears were the best and were lost chasing the must-fix list; restored by hand after the run. Vaca (old loop, from a burro rename) 5.5 → 6 → 7 → 7 → 7 → 7 → 6.5 → 6.8 in 8:
  flat from round 3; round 8 lengthened the legs with a warp and read leggy and calf-like.
- **History** (v3, this loop): cocodrilo 6 → 6.2 → 6.5 → 7, approved in 4 rounds (variants, user picked A → fix →
  variants the verifier asked for, on the front view → fix); about 2 hours and 1.55 M tokens. The variant round costs
  about as much as a fix round (~33 min, ~0.5 M). The front view's jump came partly from the round-3 variants trying a
  higher front camera, so check a view's framing hasn't changed before reading its score as progress.
  Xexook (a hydra alebrije from the user's own papier-mâché figure: mantis-shrimp body, clam head, three goblin-shark
  heads) 6 → 6.5 → 6.5 → 7 → 6.5 in 5 rounds (variants, the user took B's head colour onto the verifier's C with
  notes → fix → fix → claw-only variants the verifier asked for, A → fix), not approved: ~2 h 55 min and 1.94 M tokens.
  The claws ate three rounds; the last fix laid them flat and they read as a second pair of legs.
  The user then rejected its open mouth (see the slit pitfall): a seeded mouth revision (3 fix rounds, 6.5 → 7.5 → 7)
  rebuilt it with the tortuga's jaw, but the verifier, told "nothing shows through", called round 6's see-through gape
  a blocker and round 7 walled it in; one more builder pass (by hand, no verifier) reopened it and moved the teeth to
  a mesh of their own seated under the lips.
  Cíclope (a neon alebrije from the user's photo) 6 → 6.5 → 6.5 → 6.5, stopped on a plateau (variants: the verifier
  picked C, the user picked A and asked for a wider crest → 3 fix rounds); about 1.6 M tokens, ~1 h 40 min of loop.
  Tiburón (a great white) 6.5 → 7, approved in 2 rounds (variants: the verifier picked the plump A, the user picked
  the slim C and asked for cooler eyes, no grin, the snout tipped up and bolder bands → 1 fix round); about 0.85 M
  tokens, ~57 min of loop. Then by hand: grown 1.16 → 1.4 (see the fox's size under pitfalls).
  Gorila (a silverback knuckle-walker) 5.5 → 6 → 6.5 → 6.5 → 6.5, stopped on a plateau (variants: the verifier and
  the user picked A, the user asked for more muscle in the forearms, triceps and quads, a smaller belly, colour options
  (`?palette=`) and a chest-beat → 4 fix rounds); about 1.9 M tokens, ~1 h 50 min of loop.
  Murciélago (a fruit bat) 5.5 → 6.5 → 6.5 → 6.5, stopped on a plateau (variants: the verifier picked A, the user
  picked A with B's pointed ears made bigger → fix → hang-only variants the verifier asked for, A → fix); about 1.8 M
  tokens, ~2 h 10 min of loop. The flight views were done by round 2; rounds 3–4 all went to the hanging pose.
  Tecolote (great horned owl) 6 → 6.5 → 6.5 → 6.5, stopped on a plateau (variants: the verifier picked A, the user
  picked C, asked for a flatter face and doubted the orange → fix → tuft variants the verifier asked for → fix); about
  1.7 M tokens, ~2 h 5 min of loop. The last round still failed the open beak from front-low; fixed by hand after the
  run (see Birds), with the tuft tips and a nape pinch. The user chose the face colour from swatches rendered on the
  page (`?disc=`): cream, though the verifier had pushed marigold back as the default.
- **History** (v4, no verifier): add each new run here with its passes, what the user picked and their notes.
  Cascabel (a western diamondback, the first animal without legs) in 2 passes: variants A Diamante (chunky, ochre
  with magenta diamonds), B Alebrije (slim, teal with zig-zag chevrons), C Cabezón (plump, ring bands) → the user took
  B's body and head (the girth looked right) with A's texture and asked for a longer body → final pass (+23%, nose to
  rattle 4.44, 27 spine bones). About 0.68 M tokens, ~51 min of loop. Then a clip revision ("snakes need to coil up
  as well and jump"): variants A spiral coil + arrow leap, B defensive pile + strike-lunge, C Slinky stack + hops →
  the user mixed A's coil with B's jump → final pass. About 0.56 M tokens, ~56 min of loop.
  Koi (a nishikigoi hovering like the tiburón) in 2 passes: variants A kohaku (classic carp proportions, red saddles
  and crown), B butterfly sanke (slim, long flowing fins), C chubby showa (short heavy body, black wrapping red and
  white, fuchsia fin edges) → the user took A's body with C's colours → final pass (C's pattern refit to A's longer
  body about the head). At the brief's 2.0–2.3 length it still read smaller than the fox: grown 1.35 (≈ 3.0 long).
  About 0.57 M tokens, ~43 min of loop.
  Oso (an American black bear) in 2 passes: variants A Cub toy (big head, stubby), B Adult oso negro (long level
  barrel, blue-black), C Sierra cinnamon (B's build with a heavier, rounder rump and shoulders, a shorter muzzle,
  cinnamon body, bolder chest V) → the user took C's build in B's colours and asked for rounder ears → final pass (the
  ears rebuilt as sunk discs). About 0.61 M tokens, ~48 min of loop.
  Venado + Cierva (a white-tailed deer, buck and doe) in 2 passes: variants A Cola blanca (an adult buck, open rack),
  B Cervato (a toy-like young deer, big head, ears and eyes, fawn spots, velvet spikes), C Venado de fiesta (A with a
  5-tine rack hung with ribbons, bolder bands, a fringed flag tail) → the user liked B as a *female* deer without
  antlers and wanted a male as well, from C's body but with a less feminine head and a thicker, more muscular neck →
  one final pass that made both (a permanent `sex` build argument, two routes). About 0.67 M tokens, ~46 min of loop.
  Manta (a manta ray flying through the garden air) in 3 passes: variants A Gigante oceánico (long sickle wings,
  curled horns, chevrons along the leading edge), B Reef glider (broader, blunter wings, a chunkier head and wider
  mouth, long straight horns, a round cream collar, rings stepped along the wing), C Arrowhead (narrow dart wings,
  scroll horns) → the user picked B and asked for colour variations with spots on the back → paint-only variants on
  B (Noche charcoal with cream spots, Cobalto, Rosa mexicano) → the user kept Noche's charcoal, dropped the wing
  rings, and asked for more spots in three colours (final: 48 spots in cream, marigold and turquoise, `SPOT_COLORS`).
  About 0.76 M tokens, ~63 min of loop; the two paint passes took under 10 minutes each.
  Pato (a mallard drake) in 2 passes: variants A Pato real (the long low boat body, a long dished spatula bill),
  B Patito juguete (a bigger round head on a short plump body, a short wide bill, bigger eyes and feet), C Pato de
  fiesta (A with a longer upright neck, alebrije colours, a marigold zig-zag on the flank) → the user picked B with
  C's zig-zag, and said every variant's legs sat too far back → final pass (the legs 0.22 forward, under the middle
  of the body; the eat clip's neck bent further to still reach the grass). About 0.52 M tokens, ~27 min of loop.
  Then a revision ("birds need a flapping wings animation", the tail curls off, the tail tip lifted): one pass that
  rebuilt the folded wings as rigid pieces (each the shell between the body with and without its plate, painted with
  the same cells, so the standing duck didn't change) and added a `flap` clip. About 0.33 M tokens, ~24 min.
  Then the bill (the user's wireframe: "I think we can improve the beak geometry"): variants A Limpia (the same
  shape, a clean mesh), B Espátula real (dished, domed, an overhanging edge), C Juguete suave (shorter, puffier) →
  the user picked A → final pass. Bill 5.7k → 2.1k triangles, scene 23.6k → 20k. About 0.44 M tokens, ~35 min.
  Xolo (a xoloitzcuintle, the Mexican hairless dog) in 2 passes: variants A Xolo de piedra (the lean show dog, slate
  grey, head high), B Xolito (toy-like: bigger head and ears, shorter muzzle and legs, terracotta with pink mottles), C
  Xólotl (an ofrenda dog: longer and lower, charcoal, fuchsia ear cups, a marigold crest and petal ruff, tail rings) →
  the user took C's colours on a shape halfway between A and B and found the ears too big in all three → final pass
  (every shape number the A/B midpoint, the ears ~70% of A's height and broad-based). About 0.62 M tokens, ~38 min of
  loop.
  Medusa (a jellyfish floating in the garden air, from a Pacific sea nettle) in 3 passes: variants A Ortiga (the sea
  nettle: a marigold dome with maroon stripes, long twisting arms), B Medusita (a chunky periwinkle moon-jelly toy with
  a fuchsia clover), C Farolito (A's bell in piñata bands with multicolour streamers), all with a cartoon face on the
  bell → the user asked for no face and translucent colour → all three redone faceless with the mouth under the bell
  and a glass mode each (tissue, jelly, lantern), plus a sheet of every shape × palette → the user kept three
  combinations as permanent variants (CA: C's shape in A's colours, lantern; BB, jelly; CC, lantern) and asked for a
  variant dropdown in the animation panel. About 0.77 M tokens, ~52 min of loop.
  Elefante (an elephant, the biggest piñata, shoulder ≈ 2.1; run in a Linux cloud container, see Process) in 2
  passes: variants A Sabana (African: big Africa-shaped ears, one dome, medium tusks, slate periwinkle with fuchsia,
  marigold and turquoise rings), B Elefantito (a toy calf, bubblegum pink), C Asiático de fiesta (twin dome, small
  folded ears, an arched back, a turquoise alebrije with a forehead diamond) → the user took A's head and colours on
  C's body and asked for more belly → final pass (A's whole head, ears, trunk and jaw on C's torso; a belly volume of
  its own, bottom 0.94 → 0.78, with a rounded light patch). A 7-bone trunk curls grass to the opening mouth; ears on
  hinged pieces; a trumpet clip. About 0.66 M tokens, ~63 min of loop.
  Avestruz (a common ostrich, crown 2.77 ≈ 1.45× the fox) in 2 passes: variants A Avestruz real (the photo's
  proportions, Clásico charcoal and white), B Avestruz juguete (plumper, head 1.3×, shorter thicker neck and legs,
  Masai hot pink), C Avestruz de plumas (A's neck and legs under fuller plumage: big skirts, a fanned tail, a neck
  ruff, Alebrije cobalt and marigold) → the user took C's shape in B's colours; "the neck deforms" (the peck pinched
  and kinked it at the base, the collar squashed, the body tipped 37°) and "the legs are too smooth" (bare legs in
  plain colour) → final pass (five neck bones with soft blends, the collar held by one bone, the peck tipping 20° on
  bent hocks; the legs papered with relief, a drumstick into a knobbly hock, scute rows down the shank). About
  0.71 M tokens, ~68 min of loop.
  Garza (a great blue heron, a bird: `bird: true`) in 2 passes: variants A Garza morena (the real proportions, crown
  2.3, slate with rust neck and thighs, a black crown stripe), B Garcita (a toy: crown 1.94, a bigger head, a shorter
  thicker neck, egret white), C Garza de fiesta (A made taller, crown 2.5, a double nape plume, a full bib, 9 lacy
  aigrettes, alebrije colours) → from the mix grid the user kept C's shape in all three palettes as permanent variants
  (CA morena, CB blanca, CC fiesta, the medusa's way) → final pass. A 5-bone neck posed by each segment's absolute
  angle (the head glides level), the bill split along its gape, a paper fish caught, tossed and swallowed head first
  (`strikeFit` aims the strike by forward kinematics), an open wing swapped in for the flap, an `acecho` stalk-and-strike
  clip. About 0.56 M tokens, ~60 min of loop.
  Canguro (an eastern grey kangaroo) in 2 passes: variants A Canguro rojo (the real red kangaroo, ear tips 2.24, a
  pear body, a long muzzle and heavy tail; rust red with a white muzzle stripe), B Canguito (a toy: a 1.25× head, a
  shorter muzzle, a rounder body, shorter legs, a chunky tail; lavender grey, cream belly, pink ear insides), C
  Canguro de fiesta (A as a mother, a pouch with a joey peeking; a turquoise alebrije) → the user couldn't choose
  between B and B in C's colours and kept both as permanent colour schemes (`?scheme=lavanda|alebrije`, the panel's
  Variant menu) → final pass (B only, the pouch and joey deleted, the alebrije collar made continuous). Leg IK from a
  toe target keeps the long feet planted; clips hop, idle, eat (forward onto the forepaws, three nibbles) and box
  (rears up on the tail, a two-footed kick, jabs). Scene 13.5k triangles, 6 draw calls. About 0.69 M tokens, ~64 min
  of loop.
  Mono araña (a Geoffroy's spider monkey, from the gorila's primate recipe: a 12-bone tail chain, arm IK) in 2
  passes: variants A Geoffroy clásico (the real slim build, the longest arms, a high question-mark tail; rufous with
  black limbs and cap, cream spectacles), B Monito juguete (a 1.3× head, a tight tail spiral; a black coat with a tan
  eye ring), C Mono de fiesta (A with a crest of paper cards and an open tail loop; alebrije colours) → the user kept
  A's shape in all three palettes as permanent variants (AA Geoffroy, AB Negro, AC Alebrije, the panel's Variant
  menu) and C's crest as an optional switch on any of them (`?crest=1`, the panel's Crest toggle; its own mesh
  shown or hidden per frame, so it never rebakes). Clips: walk, idle, eat (a paper fig to an open O), hang by the
  tail from a paper branch. Scene ~11.6k triangles, 9 draw calls. About 0.57 M tokens, ~59 min of loop.
  Gallina (the hen, the gallo's partner, built from a copy of the gallo: its split beak, hinged wing pieces and eyes,
  with the head parts drawn in the gallo's head units and moved into the hen's) in 2 passes: variants A Gallina
  criolla (a real backyard hen, chestnut with a gold-laced cape), B Gallinita juguete (a round toy, cream with
  turquoise and fuchsia bands), C Gallina pinta de fiesta (A heavier and lower with a fuller upright tail, charcoal
  with cream bars) → from the mix grid the user kept C's shape in A's and in B's colours as permanent variants (CA
  default, CB; the panel's Variant menu, the medusa's pattern) → final pass (C's shape only, palette C and its bars
  deleted, CA's cream breast and belly made one region under a level tile row, no rust line between them). Clips
  walk, idle, eat (pecks at paper grain, the beak opening as a V), flap, and scratch (each foot rakes twice, a step
  back, a peck). Scene ~15k triangles, 10 draw calls. About 0.55 M tokens, ~62 min of loop.
  Canguro (an eastern grey kangaroo) in 2 passes: variants A Canguro rojo (the real red kangaroo, ear tips 2.24, a
  pear body, a long muzzle and heavy tail; rust red with a white muzzle stripe), B Canguito (a toy: a 1.25× head, a
  shorter muzzle, a rounder body, shorter legs, a chunky tail; lavender grey, cream belly, pink ear insides), C
  Canguro de fiesta (A as a mother, a pouch with a joey peeking; a turquoise alebrije) → the user couldn't choose
  between B and B in C's colours and kept both as permanent colour schemes (`?scheme=lavanda|alebrije`, the panel's
  Variant menu) → final pass (B only, the pouch and joey deleted, the alebrije collar made continuous). Leg IK from a
  toe target keeps the long feet planted; clips hop, idle, eat (forward onto the forepaws, three nibbles) and box
  (rears up on the tail, a two-footed kick, jabs). Scene 13.5k triangles, 6 draw calls. About 0.69 M tokens, ~64 min
  of loop.
  Pavorreal (an Indian peafowl, a bird, with a fifth `display` view of the fan) in 2 passes: variants A Pavo real (the
  real build, crest top ~1.8, a 34-feather train in 3 rows opening to a ~205° fan), B Pavito (a toy: a 1.5× head, a
  short neck and legs, 17 broad paddle feathers), C Pavo de fiesta (A with a longer neck, a train of 39 crepe
  streamers with papel-picado rosettes; alebrije colours) → the user kept A's shape in all three palettes as permanent
  variants (`?variant=real|dulce|fiesta`, the panel's Variant menu), every one on A's train → final pass. The train is
  one skinned mesh of flat cards, two bones per feather (root, mid), its ocelli per-fragment ink in each feather's own
  coordinates (`trainPaper.ts`); the display fans it about the rump with a basis quaternion per feather, then rattles
  it. Clips walk (head-bob), idle, eat (pecks grain, the bill split along its gape), flap and display. Scene ~22–24k
  triangles, 9–15 draw calls. About 0.68 M tokens, ~69 min of loop.
  Jirafa (a giraffe, the tallest piñata: ossicone tips 3.46, withers ≈ 2.0) in 2 passes: variants A Jirafa clásica
  (the real build: the back sloping from the withers, the neck at ~56°; caramel reticulated patches), B Jirafita (a
  toy calf: a bigger head, eyes and ossicones, a shorter neck and legs; marigold and honey on butter cream), C Jirafa
  de fiesta (A with a longer neck and a curled-card mane; jagged alebrije patches on lilac) → from the mix grid the
  user kept A's shape in all three palettes as permanent coats (`?variant=A|B|C`, the panel's Variant menu), then
  asked for "jirafitas as well as baby options that grow into adults": B's shape became the cría, built at its real
  size (0.55 of the adult), with a joven between (`?stage=cria|joven|adulta`, the panel's Stage menu, each stage in
  every coat) and a `grow` clip that pops cría → joven → adulta with paper confetti. The coat is a Voronoi network
  from a seeded Poisson scatter on the mesh (gaps in absolute units, cream lines two tile rows). Clips walk (a pace:
  same-side legs together, a big neck bob), idle, eat (an acacia branch placed by FK at the mouth's reach) and drink
  (the fore legs splay until the hooves reach the ground, then the neck bends to a puddle). Scene ~18.7k triangles,
  7 draw calls. About 0.76 M tokens, ~80 min of loop.
  Rinoceronte (a white rhino, withers ≈ 1.5, front horn tip ≈ 1.4) in 2 passes: variants A Rinoceronte blanco (the
  real build: a hump over the shoulders, a long low head with a wide square lip, a long front horn and a small back
  one; Piedra stone grey with terracotta, marigold and turquoise neck-fold bands, cuffs and horn rings), B Rinocerito
  (a toy calf, a 1.26× head, horn buds; dusty rose), C Rinoceronte armado (the Indian rhino's plates, rims overhanging
  with an undercut from a `plated()` field, studs, one thick horn; deep teal) → the user picked A as it was, shape and
  colours, no notes → final pass (B and C deleted; `plated()` kept for A's neck folds and shoulder fold). Clips walk,
  idle (ear flicks, tail swish, a snort and head toss), eat (the lip on the tuft by FK, three bites at 0.42 rad, then
  chewing) and charge (head down, a trot-gallop, an upward toss). Scene ~25.3k triangles, 6 draw calls. About 0.54 M
  tokens, ~39 min of loop.
  Camello (a dromedary, the llama's camelid head and slit mouth on a jirafa-style body) in 2 passes: variants A
  Dromedario (the real build: a short deep barrel, one soft dome hump, the deep U-neck, long legs on broad two-toed
  pads; caramel), B Camellito (a toy young camel: a 1.3× head, a small round hump, shorter thicker legs; butter cream
  with pastels), C Camello de fiesta (A carried prouder; chocolate with an alebrije saddle blanket and tassels) → "I
  like A and B as a baby camel with all the color variants": A is the adult and B the cría built at its real size
  (0.66 of B's build, ≈ 0.58 of the adult's height; `?stage=adulto|cria`, the panel's Stage menu, no grow clip), every
  palette a permanent coat on both (`?variant=A|B|C`, the panel's Variant menu), C's shape deleted. Grown 1.12 over
  the brief (hump ≈ 2.13) to read bigger than the fox. Clips walk (a pace with a side roll), idle (cud chewing with a
  sideways grind), eat (a thorny twig placed by FK, the jaw open 0.4 rad), kneel (the cush: fore knees first, rises
  hind end first). Scene ~15.5k triangles, 7 draw calls. About 0.70 M tokens, ~40 min of loop.
- **References**: render approved siblings first (`shoot.mjs` on `/prototype/colibri` and `/prototype/pretztail`) and
  pass them in `refs`; add game screenshots from outside the repo if you have them (don't commit them).
- The loop's builders never commit; you do (step 11).
  Toro (the vaca's bull, built from a copy of the vaca: its slit mouth, jaw, graze and build scale, `TORO_SCALE` 1.65)
  in 2 passes: variants A Toro de lidia (the real fighting bull: a morrillo hump, a deep short barrel heavy in front,
  a lean rear, lyre horns ≈ 1.7× the poll; blue-charcoal negro with a cream muzzle ring and a divisa rosette), B
  Torito juguete (a toy: a 1.25× head, stubby horns, short thick legs; colorado terracotta with a brass nose ring), C
  Torito de fiesta (A taller in the hump, horns ≈ 1.9× the poll, crepe streamers off the crest and a streamer tail;
  alebrije cobalt) → "I like C with all the color variants": C's shape only, every palette a permanent variant
  (`?variant=negro|colorado|alebrije`, default alebrije, the panel's Variant menu), the rosette moved to the left
  flank behind the streamers. Clips walk, idle (a head toss), eat (graze), escarbar (paws three times head low, a
  snort, the tail lashing). Scene ~23k triangles, 11 draw calls. About 0.59 M tokens, ~66 min of loop.
  Hipopótamo (a common hippo, the elefante's barrel and feet with the tortuga's jaw as a solid of its own) in 3
  passes: variants A Hipopótamo real (the photos' proportions, withers 1.3, nose–rump 2.9; slate lavender with pink),
  B Hipopotamito (a toy calf: a big domed head, a short round muzzle; bubblegum pink and lilac), C de fiesta (A
  heavier with bigger lip pads; a cobalt alebrije with chevrons) → before picking, "fix the eyes they look bad in all
  of them" (see Eyes in the pitfalls) → a pass on the eyes alone → "Keep A and B as baby hippo, keep A and C color
  variants": the jirafa's way, `?stage=adulto|cria` (A the adult, B the cría rebuilt at its real size, `CRIA_SIZE`
  0.68) × `?variant=real|fiesta` (palettes A and C; the chevrons whole and fewer on the calf), both in the panel, and
  `?view=family` stands the two side by side. Clips walk, idle, eat (grazes a tuft, the reach solved per stage), yawn
  (jaw 1.15 rad, tusks seated in the lip pads when shut). Scene ~17.8k (adult) / 12.9k (cría) triangles, 9–12 draw
  calls. About 1.0 M tokens, ~75 min of builders.
  A batch of ten (2026-10-10/11: paloma, pulpo, ardilla, zopilote, loro, iguana, mapache, pingüino, alacrán,
  armadillo), ten loops launched at once on the one dev server, each builder fetching its own reference photos first;
  the user chose in a temporary chooser page (`public/elegir/`, never committed: every sheet, the variant links, a
  shape × colours grid, "pick one / keep several / more options" and notes, copied back as one message). Picks:
  paloma AB, BB, CB (every shape in B's pastel lavender); pulpo CB, AA, BA, CA, BB, AB (three shapes × two coats);
  ardilla C's plume tail in B's caramel; zopilote CB (the king vulture's head) and AB in B's slate lavender, AB's head
  paint lightened to match B's pink-grey on A's slimmer, more shaded neck; loro C (a scarlet-macaw guacamaya); iguana
  CC, AB, BB, CB, BC, AC; mapache CB (a pastel bandana) and AB; pingüino C's king-tall body in A's Humboldt colours
  (the breast band re-seated from the throat, it had slid down to the flippers on the taller chest); alacrán AA and
  CA; armadillo CB (the three-banded bolita), AB, BB. "Keep several" became one permanent `?variant=<shape><colours>`
  per animal in the panel's Variant menu, with the unused shapes and palettes deleted. Variant passes took 35–48 min
  and 0.39–0.45 M tokens each, final passes 4–9 min and 0.13–0.19 M. With ten builders on one server some bakes
  timed out and left blank ~8 KB frames in the sheets (the armadillo's A): check a sheet's cells before sending it.
  Other sessions' uncommitted lines sat in the shared files (bakers.ts, PINATAS, routeTree.gen.ts), so each animal was
  committed from a detached worktree at HEAD with only its own lines filtered in.
  A second batch of ten (2026-10-11: cangrejo, tucán, cabra, lobo, alce, cisne, flamenco, cardenal, jabalí, zorro,
  the zorro a fresh redo of the first fox with pretztail left as it was), chosen in the same chooser page. Picks:
  tucán, alce and flamenco AC, BC, CC; cabra all nine (both switches kept, the panel's Shape and Colours menus);
  cardenal AD, CD (the builder's extra female palette D only); jabalí AC, BC, CC with AB, BB, CB as crías and zorro
  AA, CA with AB, CB as kits ("make XB variants baby variants", read as every palette-B pairing becomes a baby of its
  shape, each its own build at 0.56-0.62 of its adult, `?view=family`); cangrejo "more options from AB, CB" → a
  second round added a ghost crab → AC, BC, CC in lilac; cisne leaned AA, CA, then "more S in the neck" twice and
  "I don't see the rest of the colours" → BA, BB, BC (the black swan's build in white, pink and black); lobo "stomach
  and legs too thin" → too thick ("the same size as the chest") → between the two → "I don't see all the colours"
  twice → CA, CB, CC. Lessons: (1) the user found A and C "too similar a model" on many animals, C having been
  briefed as "A with a tweak", so step 10 now asks for three body plans; (2) "corrections first (leaning X)" is not a
  pick: deleting the palettes not leaned on made the user ask for them back, twice, and they had to be recovered from
  the pass-1 builder transcripts because nothing was committed yet; (3) a variant the panel can't reach doesn't exist
  for the user: the lobo had its three palettes back but only behind `?palette=`, and the user, who picks in the
  panel, said "I don't see all the colours" until a Colours menu was wired; give every kept switch a panel menu;
  (4) workflow args must be a valid JSON object, a stray brace made seven launches fail at once (args arrived as a
  string). Variant passes took 28-50 min and 0.35-0.46 M tokens each, final passes 9-25 min and 0.14-0.33 M.
  A third batch of ten (2026-10-11: tapir, oso hormiguero, foca, pez linterna, araña, rata, morsa, libélula,
  cobra, delfín), briefed with C as a third body plan from the start (mountain tapir, tamandua, sea lion, goosefish,
  orb weaver, kangaroo rat, an upright bellowing walrus, damselfly, king cobra, orca), and chosen in a new chooser
  page (`public/elegir3/`, git-excluded) with no notes on any. Picks: tapir AA, AB, AC; hormiguero and foca shapes A
  and B in every palette; linterna and araña all nine (both switches kept as Shape and Colours menus, the cabra's
  way); rata BA–CC (the toy and the kangaroo rat; the real brown rat's body dropped); morsa CA, CB, CC (the upright
  walrus); libélula CA, CB, CC (the damselfly); cobra AA, AB, AC; delfín AA, AC. Every animal kept several pairings,
  and twice the C body plan was the only shape kept. Variant passes took 31–44 min and 0.34–0.45 M tokens each, final
  passes 5–14 min and 0.12–0.16 M.
  A fourth batch of ten (2026-10-11: abeja, águila, komodo, quetzal, bobo de patas azules, tlacuache, perezoso,
  bisonte, caracol, ornitorrinco), C briefed as a close species (bumblebee, harpy eagle, beaded lizard, eared quetzal,
  frigatebird, mouse opossum, giant ground sloth, muskox, tree snail, echidna), chosen in `public/elegir4/`. Picks:
  abeja CA (the bumblebee's body in the honeybee's colours); águila AA, CC; komodo AA, AC; quetzal AA; bobo AA, AB,
  AC; tlacuache AA; perezoso and bisonte shapes A and B in every palette; ornitorrinco all nine with "CX looks like
  another animal", so the echidna was split into its own animal (`/prototype/equidna`, its three palettes, a dig
  clip) and the platypus kept A and B; caracol "corrections first: a bum beneath the shell, too long, walks weird" →
  the shell sat down over a foot about 1.6 shells long, a steady glide, all nine pairings kept for the user's pick.
  The user asked to spare their machine: `scripts/pinata/slot.mjs` caps shoot.mjs (3), tsc (2) and Node mesh builds
  (2) machine-wide at nice 10, and shoot.mjs opens at most 4 pages per run (one builder opened 25 WebGL pages at once
  and hit Chrome's context limit). Ten variant passes ran in ~55–64 min with no slowdown reported; final passes took
  8–27 min and 0.14–0.24 M tokens. The scratchpad (renders, builder notes) was wiped while the session sat idle for
  days; keep anything a later pass needs in the repo.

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
