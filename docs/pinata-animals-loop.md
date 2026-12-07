# Making a piñata animal: the agentic loop

This is step 10 of [pinata-animals.md](pinata-animals.md): the loop guide and its history. Read it when you run the
builder loop. Setup, steps 0-9, step 11, the pitfalls and the checklist stay in pinata-animals.md.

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
  Mono araña (a Geoffroy's spider monkey, from the gorila's primate recipe: a 12-bone tail chain, arm IK) in 2
  passes: variants A Geoffroy clásico (the real slim build, the longest arms, a high question-mark tail; rufous with
  black limbs and cap, cream spectacles), B Monito juguete (a 1.3× head, a tight tail spiral; a black coat with a tan
  eye ring), C Mono de fiesta (A with a crest of paper cards and an open tail loop; alebrije colours) → the user kept
  A's shape in all three palettes as permanent variants (AA Geoffroy, AB Negro, AC Alebrije, the panel's Variant
  menu) and C's crest as an optional switch on any of them (`?crest=1`, the panel's Crest toggle; its own mesh
  shown or hidden per frame, so it never rebakes). Clips: walk, idle, eat (a paper fig to an open O), hang by the
  tail from a paper branch. Scene ~11.6k triangles, 9 draw calls. About 0.57 M tokens, ~59 min of loop.
  Canguro (an eastern grey kangaroo) in 2 passes: variants A Canguro rojo (the real red kangaroo, ear tips 2.24, a
  pear body, a long muzzle and heavy tail; rust red with a white muzzle stripe), B Canguito (a toy: a 1.25× head, a
  shorter muzzle, a rounder body, shorter legs, a chunky tail; lavender grey, cream belly, pink ear insides), C
  Canguro de fiesta (A as a mother, a pouch with a joey peeking; a turquoise alebrije) → the user couldn't choose
  between B and B in C's colours and kept both as permanent colour schemes (`?scheme=lavanda|alebrije`, the panel's
  Variant menu) → final pass (B only, the pouch and joey deleted, the alebrije collar made continuous). Leg IK from a
  toe target keeps the long feet planted; clips hop, idle, eat (forward onto the forepaws, three nibbles) and box
  (rears up on the tail, a two-footed kick, jabs). Scene 13.5k triangles, 6 draw calls. About 0.69 M tokens, ~64 min
  of loop.
  Gallina (the hen, the gallo's partner, built from a copy of the gallo: its split beak, hinged wing pieces and eyes,
  with the head parts drawn in the gallo's head units and moved into the hen's) in 2 passes: variants A Gallina
  criolla (a real backyard hen, chestnut with a gold-laced cape), B Gallinita juguete (a round toy, cream with
  turquoise and fuchsia bands), C Gallina pinta de fiesta (A heavier and lower with a fuller upright tail, charcoal
  with cream bars) → from the mix grid the user kept C's shape in A's and in B's colours as permanent variants (CA
  default, CB; the panel's Variant menu, the medusa's pattern) → final pass (C's shape only, palette C and its bars
  deleted, CA's cream breast and belly made one region under a level tile row, no rust line between them). Clips
  walk, idle, eat (pecks at paper grain, the beak opening as a V), flap, and scratch (each foot rakes twice, a step
  back, a peck). Scene ~15k triangles, 10 draw calls. About 0.55 M tokens, ~62 min of loop.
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
- **References**: render approved siblings first (`shoot.mjs` on `/prototype/colibri` and `/prototype/pretztail`) and
  pass them in `refs`; add game screenshots from outside the repo if you have them (don't commit them).
- The loop's builders never commit; you do (step 11).
