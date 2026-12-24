# The piñata game: vision and goals

What the piñata game is meant to become, what's been decided so far and what's still open. The piñata models
(`docs/pinata-animals.md`, `docs/pinata-humans.md`) are the cast; this is the game they're for. Everything lives on the
`prototype/pinata-animals` branch. Nothing here is final: the direction is still being found, one prototype at a time.

1. [The vision](#1-the-vision)
2. [Setting: Monterrey, starting at Parque Fundidora](#2-setting-monterrey-starting-at-parque-fundidora)
3. [The loops](#3-the-loops)
4. [Build order](#4-build-order)
5. [Decided so far: the garden (`/prototype/jardin`)](#5-decided-so-far-the-garden-prototypejardin)
6. [Performance](#6-performance)
7. [Open questions](#7-open-questions)

## 1. The vision

A papercraft piñata world set in Monterrey. You tend a garden that draws piñatas in, go out into the city to find and
catch the ones that won't come to you, fight alongside them, and play the cards you've collected against other players.

The influences: Viva Piñata (the garden, the attracting, the look), Palworld (creatures that fight and work with you),
Pokémon (catching and collecting), Hearthstone (card battles), Call of Duty Zombies (things that come at night), Stardew
Valley and Animal Crossing (a home to build up), Minecraft (shaping the ground), The Sims, Factorio, Fallout and The
Elder Scrolls. That's several games' worth, so the work is choosing what each loop takes from which, and building them
one at a time (§4).

## 2. Setting: Monterrey, starting at Parque Fundidora

An open world based on Monterrey. It starts with Parque Fundidora (about 144 ha), the old steelworks turned park, and
could grow into other parts of the city later.

The park research is in [`reference/places/fundidora/`](reference/places/fundidora/README.md): map sources, a working
OpenStreetMap query and its data (`osm.json`), the park zone by zone, its surroundings and skyline, flora and climate,
history (lore seeds), and reference images. Its section 3 lists open green areas with no attractions, as candidates for
the player's home plot:

- **Zona Oriente**, the former Parque Plaza Sésamo: 9.3 ha on the east edge, being turned back into public green space.
  The biggest open ground, with a story of land given back to the people.
- **The north-west meadow** by gate A3: about 3.4 ha of open lawn.
- **The south woodland**: about 3.7 ha of dense grove between Horno 3 and Av. Constitución.

The park is laid out at real scale on `/prototype/parque` (spec: `superpowers/specs/2026-09-26-fundidora-park-design.md`):
the home plot is in the north-west meadow (Zona Oriente is kept free for later plans), the whole main body is walkable,
the paths, water, buildings, chimneys and gates come from OpenStreetMap, the trees and lawns from a satellite trace with a
hand-edited layer, and the city and mountains stand round it at their real bearings. Buildings and trees are
placeholders until the look rounds; Horno 3, the chimneys, Nave Lewis and Arena Monterrey get papercraft models of their
own. Sources to credit are listed in [`credits.md`](credits.md).

## 3. The loops

- **The home garden** (Viva Piñata, Stardew Valley). A plot on park land with no attractions. You shape the ground,
  plant and build, and some piñatas come to you when you meet their needs: they visit, say what they want, and move in.
- **Search and catch** (Pokémon, Palworld). Other piñatas won't come to the garden; they live out in the park and have to
  be found and caught, by feeding them or fighting them, and a Lotería **card** seals the catch ([`pinata-logic-and-behaviour.md`](pinata-logic-and-behaviour.md)).
- **Companions** (Palworld). Your piñatas help you, fight alongside you and work the garden. Fights are real time, not
  turn-based.
- **Habitats.** Each kind of wild piñata lives somewhere of its own: the lake, the woodland, a desert garden, the ice
  rink, the dinosaur museum. New habitats bring new kinds to find.
- **The town** (Animal Crossing, Stardew Valley). The buildings can be entered, and NPC humans live and work in them:
  vendors, neighbours, the museum's staff. It's where garden objects come from, alongside harvests and catches.
- **Night** (Call of Duty Zombies). Piñatas turned bad by spicy candy come out at night, and corrupted areas around the
  map are there to be explored and **won back**.
- **The card arena** (Hearthstone). Once you have enough cards, they become a deck for battles in an arena, first
  against an AI, then against other players. Arena Monterrey sits right next to Fundidora.
- **Multiplayer.** Visiting each other's gardens, trading cards and piñatas, and PvP in the arena.

## 4. Build order

Each step should be playable before the next starts. The character builder, flora, buildings and physics aren't steps of
their own: each gets built when a step needs it (flora and building pieces in step 2, physics in step 3's fighting).

| Step | What | Status |
| --- | --- | --- |
| 1 | **Walk the park**: the gardener, a camera, one area of Fundidora from the real map, its landmarks on the horizon | the real park walkable at 1:1 (/prototype/parque: the NW meadow plot, OSM paths, water, buildings, satellite trees, placeholders for looks); next: the look rounds, then riding the caballo |
| 2 | **Garden and attract**: shape a plot, plant and build, meet a piñata's needs and it moves in; progress saves. Then **growing the garden**: expanding the plot, more objects to place, and a house | prototyping (§5): the garden in the park, edited, saved and grown; piñatas living in it, sent from the deck or visitors that move in; the gardener's levels unlock the garden kinds, and wild piñatas raid ripe crops — part 2b of [pinata-logic-and-behaviour.md](pinata-logic-and-behaviour.md); next: growing the garden (expansion, objects, a house) |
| 3 | **Card catching**: rarer piñatas out in the park, caught with cards | prototyping: wild conejos, gallos and venados you can feed by hand or by throwing, tame and catch into a Lotería deck ([pinata-logic-and-behaviour.md](pinata-logic-and-behaviour.md)); the bat (part 3, Gallo 1a: dazing, carding and bursting the gallo); the gallo fighting back (Gallo 1b: his moves, hearts, the dodge, fainting, and the phone's joystick and buttons); next: the gallo's own clips (Gallo 2) |
| 4 | **Companions**: piñatas that follow you, work the garden and fight with you in real time | not started; tame piñatas already follow you, and step 3's fighting gives them moves |
| 5 | **Habitats**: more wild kinds, each in a habitat of its own (the lake, the woodland, a desert garden, the ice rink, the dinosaur museum) | not started |
| 6 | **Interiors and NPC humans**: enterable buildings (your house, a shop, a museum) with townspeople and vendors living and working in them | not started |
| 7 | **Night and corruption**: piñatas turned bad by spicy candy, corrupted zones, and winning a zone back | not started |
| 8 | **The card arena vs an AI**: the Lotería deck's battle rules, played against an AI opponent | not started |
| 9 | **Multiplayer**: visiting gardens, trading cards and piñatas, PvP in the arena (needs a server, a project of its own) | not started |

Multiplayer comes after the arena, as a step of its own: a card game needs an AI opponent anyway (for playing alone and
for testing its rules), the rules can be settled offline before a server is involved, and multiplayer reaches past the
arena into saves, visits and trading, so it's added once what it connects is stable. Until then the single-player state
is kept easy to move to a server (the save is already a few keyed, JSON-shaped records).

Some steps lean on each other. Garden objects need a source (shops, crafting, harvests or catches): if it's shops, part
of step 6 comes before growing the garden, so the first objects come from harvests and catches. Some habitats are
interiors (the dinosaur museum), so steps 5 and 6 overlap. Each new step gets its own grilling round before its plan,
as the catching parts did.

The stack stays what the piñatas are built in: the browser, React Three Fiber, the procedural paper pipeline.

## 5. Decided so far: the garden (`/prototype/jardin`)

Seven prototype rounds, each committed with its verdict (`git log -- src/pinata/prototype/jardin`). Run it with the
dev server on port 3003 (`pnpm jardin`, or open `/prototype/jardin` on a running `pnpm animales`).

**Building: ready-made pieces, not voxels.** Round 1 compared ready-made pieces on a grid against Minecraft blocks, on the
plot only and across the whole park. Blocks clash with the round papercraft piñatas, so they're out. Pieces sit on a 1 m
grid.

**The pieces are papercraft**, made like the piñatas: a Talavera pot of cempasúchil that sprouts, buds and blooms into
crepe pompoms, a crepe-fringed tree, a nopal with tunas, and a grain feeder.

**The ground is sculpted like clay**: a soft round brush raises, digs, flattens and smooths it (round 2; the first round's
tile-by-tile raising felt blocky).

**The first attract loop works** (round 2). Plant cempasúchil and let it bloom; a monarca flies in, a bubble says what it
wants (3 cempasúchil in bloom, a pond, a tree), and if it gets them during its visit it moves in, with papel-picado
confetti. Otherwise it leaves and comes back later. Monarchs really pass through Monterrey in autumn and are recorded in
the park.

**The ground's look** (rounds 2–7):

- The colours of the round-2 mosaic: three greens in patches, the odd pink or yellow piece.
- On flat ground, pointed-oval pieces: **Briznas** (flowing blades, each folded down the middle) on a desktop and
  **Flecos** (rows of cut-paper fringe) on a phone, where Briznas costs too much (§6).
- Walls (steep ground) are **Tierra** by default: paper soil under a toothed grass fringe, like Minecraft's dirt. The
  player can paint them **Cantera** instead with a brush: a mosaic of irregular cantera stones, like Breath of the Wild's
  cliffs. It's a surface the player chooses, the way Viva Piñata has surface types.
- Dug ground is soil, never grass.
- Paper grass tufts and little crepe flowers on top, real shadows, and rolling hills out to the horizon with no border
  to see.
- Tried and dropped: slope patterns (Teselas, Escamas), terraces, height bands, leaf scales, a crepe-card lawn, painted
  ground.

**The player is both** (decided after round 7): a Viva Piñata-style **cursor** in garden edit mode, and a **gardener**
character when exploring or walking round the farm. The gardener is made in the **Vestidor** (`/prototype/vestidor`):
a mask, a top or a dress, a bottom, shoes and an extra layer, each recoloured, on one of four body shapes, mixed and
matched from parts ported from the `gente` characters (the Piñatero's and the Curandera's so far). The outfit is kept
in the browser until the game saves properly.

**Want bubbles must stay small.** On a phone, the bubble listing a passing piñata's wants covered most of the screen;
it's now a chip of small icons, with the full list in the panel (round 8).

**Five piñatas come to the garden** (round 8), each noticing it for its own reason and wanting its own things: the
monarca (cempasúchil in bloom, water, a tree), the gallo (a comedero, a tree, nopales), the cerdo (a mud wallow, a
comedero, level room), the ajolote (a deep pond, a tree by the water, a monarca living there) and the tortuga (a sandy
bank, cantera by the water, quiet). Visitors that don't get what they want leave and come back later.

**Walk mode** (after round 8): the garden opens as the gardener — your own, dressed however you like in the Vestidor —
walking where you tap or with WASD, into the hills round the plot; B switches to editing with the cursor. Walking up
to a resident shows its name.

## 6. Performance

The target is a phone: an iPhone 14 Pro draws around 500k–1M triangles (`docs/metrics.md`), but in practice pixels,
draw calls and shadows run out first.

The 2026-10-15 performance review ([docs/perf-review-2026-10-15.md](perf-review-2026-10-15.md)) lists what to
optimize next; progress on it is tracked on the GitHub project
[Piñata performance](https://github.com/users/gggfox/projects/5).

**Testing on a phone:** `pnpm test:phoneLAN` starts a dev server the phone can reach over the Wi-Fi (port 3004) and
prints the addresses to open on it. The garden has a performance panel (P, or its × on a phone): fps, frame times,
GPU and CPU ms (where the browser can time them), triangles and draw calls per pass (the frame's own camera, the shadow
map, the buildings' shadows), shader-compile stalls, pixel ratio, memory in MB (GPU, canvases, against the phone's
~1.5 GB), and a breakdown by what's drawn. `?bench=1` runs a benchmark by itself (a busy garden, the camera orbiting it,
each setting timed including sculpting) and ends on results to copy.

**What the phone taught us** (iPhone, September 2026):

- A floor of ~37–40 fps however few objects: the pixels. The ground's pattern is worked out per pixel, so the canvas
  is capped at 1.5× on phones (Pixels 1×/1.5×/2× under Look) and antialiasing is off there (`?aa=1` to compare).
- Sculpting fell to 10–15 fps when every brush frame rebuilt and re-sent the whole ground and all the grass; now only
  the touched patch goes to the GPU, at most 30 times a second.
- A full garden fell to 27–33 fps from draw calls and shadows: pieces are instanced (one draw per kind), only pieces
  cast into the shadow map, which redraws only when something changes, and the piñatas and the gardener get blob
  shadows. A filled garden is now ~45–48 fps in walk mode.
- The piñatas are now the biggest cost (~60% of the triangles once the visitors come): simpler models for far or small
  piñatas are the next win when more of them are on screen.
- The benchmark on the iPhone (busy garden, 1.5×, ~250k triangles, ~90–100 draw calls), the same in Chrome and
  Safari: **Flecos 59–60 fps in every phase, sculpting included** (p95 frame 20 ms). **Briznas 60 fps at first, then
  ~35 and ~30 fps** in the last two phases, likely the phone heating up after ~1.5 minutes: Briznas does ~6× Flecos's
  work per pixel. So Flecos is the phone default and Briznas the desktop one.

## 7. Open questions

- ~~Tarot or Lotería~~: **Lotería**, decided 2026-09-29 (it may become a deck of our own in Lotería's look if the arena
  needs more structure). Food from the garden is one link between the loops. See
  [`pinata-logic-and-behaviour.md`](pinata-logic-and-behaviour.md).
- **Where the home plot is**: Zona Oriente, the north-west meadow, or the south woodland (§2).
- **How the loops connect**: what the garden gives you for going out, what catching needs from the garden, what the
  night threatens.
- ~~Saving~~: in the browser (IndexedDB), built with catching's part 2a; later, what multiplayer needs from a server.
- **Where garden objects come from**: shops (NPC vendors), crafting, harvests, catches, or a mix (step 2's growing the
  garden, step 6).
- **How interiors work**: a separate scene loaded on the way in, or rooms inside the park itself (step 6; the Arena's
  inside waits on it).
- **How a corrupted zone is won back**: beating its sour piñatas, planting sweet flora, bringing candy, a companion's
  ability, or a mix (step 7).
- **The house**: where it stands on the plot, whether it's built from pieces like the garden, and what's inside.
