# The Vestidor's second wardrobe: design

Status: written 2026-09-26 for review. The user asked for more clothes and left the choice to Claude ("you choose").
Builds on [the character builder design](2026-09-26-character-builder-design.md) (the fit contract, parts, baking, the
Vestidor screen) and its step 4, "the rest of the first stock".

## Goal

Every slot gets new pieces, so a gardener can look like far more than a Piñatero or a Curandera, and the wardrobe
learns the three things the first stock never needed: **a dress**, **parts with bones of their own** (a cape, a skirt,
hat ribbons) and **shoes that cover the leg** (boots).

## The pick

From four more characters in `src/pinata/prototype/gente/`, chosen so each slot grows and the pieces mix well:

| Slot | New | From | Notes |
| --- | --- | --- | --- |
| Máscara | Calavera de azúcar | Calavera | the sugar skull, cempasúchil crown, braids with bows |
| Máscara | Alebrije | Alebrijero | the carved dragon-cat, horns, fins, the fiddlehead topper |
| Máscara | Viejito | Viejito | the rosy old man, his straw hat and its ribbons (ribbon bones) |
| Máscara | Luchador | Luchador | the helmet-mask, scaled by 0.82 (`MASK_SCALE`: his cranium to the adult masks' size) |
| Arriba | Camisa de cuadros | Alebrijero | the plaid work shirt, sleeves rolled past the elbow, tucked in |
| Arriba | Camiseta luchadora | Luchador | the white tee with the mask print, rebuilt on the adult torso |
| Abajo | Pantalón de trabajo | Alebrijero | work trousers turned up at the ankle |
| Abajo | Calzón de manta | Viejito | white manta trousers, flowers round the hems |
| Abajo | Short luchador | Luchador | blue shorts with a gold stripe, rebuilt on the adult hips; bare knees |
| Vestido | Vestido de papel picado | Calavera | bodice, ruffled collar, long sleeves, the skirt (on its bone), the marigold sash |
| Zapatos | Botas luchadoras | Luchador | tall laced boots, up the shin |
| Zapatos | Zapatos negros | Calavera | black shoes |
| Zapatos | Descalzo | — | no shoes: the shoes slot becomes optional |
| Encima | Capa luchadora | Luchador | the short satin cape with the star, on a cape bone, rebuilt on the adult torso |
| Encima | Sarape | Viejito | the striped sarape over the shoulder, knotted at the hip, fringed |

Left out, and why: the Viejito's shirt (it hangs loose to mid-thigh, which breaks the tucked-in rule; it could come
back later as a long top that the contract allows to go over the bottom); the Chinelo (its robe and hat want the same
new mechanisms, so it's a cheap follow-up once these land); the Alebrijero's apron (the mandil already fills that
place); every held prop (the veladora, the cane, the gouge; props are still not in v1).

## What the contract learns

### 1. Parts with bones of their own

A part may declare extra bones (a cape's, a skirt's, the hat ribbons'), each with **how it moves**. Today every
character animates such bones in its own clip; the Vestidor instead gives each bone a small motion function of the
clip, its time and the stride (the cape's lift and flutter from the Luchador's clip, the skirt's lagging sway from the
Calavera's, the ribbons' swing from the Viejito's), so it moves with whatever the gardener does.

- The part's builder makes its Kit with those bones, so its pieces are skinned to them (as the characters' are).
- In the browser the shared skeleton stays as it is; a part with bones adds its own under the right parent bone and
  binds its meshes to a skeleton of the shared bones plus its own. Taking the part off removes them. Nothing else in
  the outfit is rebuilt.
- A part's own bones are moved each frame alongside the body's pose; their motion is local to them (a turn in the
  bone's rest frame, under its parent), so the body's pose carries them and the part's motion adds to it.

### 2. Shoes that cover the leg

A shoe may declare how far up the leg it covers. Bare leg skin then stops at the higher of the bottom's hem and the
shoe's top (the Luchador's shorts and boots leave just the knees bare), so no skin is drawn under a boot.

### 3. The dress

The dress slot has existed since the first stock but was empty. A dress declares its sleeve and hem like a top and a
bottom together, and extras must clear it (the layering check covers dresses too).

### 4. No shoes

The shoes slot becomes optional ("Descalzo"); bare feet are the skin the body kit already has.

## Porting rules (as for the first stock)

- Each garment is refitted to the adult body kit and the contract (tucked-in tops, the waistband, the shared extras
  surface), not copied: the Luchador's tee, shorts and cape are built for a child's torso, so they are rebuilt on the
  adult one with his look; his helmet is scaled down to the adult head.
- Every part's main colours become settings: up to four, named on their swatches (as the Sol de barro's now are).
- Before and after shots confirm each part looks as it did on its character; anything that won't come apart cleanly
  is reported, not forced.

## Checks

- The existing checks extend to every new part (builds, skinned, a material per piece, colours declared and used).
- Layering: every new top, bottom and dress lies inside what extras grow from; every new extra's front sits outside it.
- Bones: a part with bones emits them, its pieces are skinned to them, and wearing it and taking it off leaves the
  shared skeleton unchanged.
- Shoes: with boots on, no leg skin below the boot's top.
- The combination screenshots grow to the new stock (a sample, since the full product is in the thousands), plus
  walking shots for the parts with bones.

## Build order (each step committed)

1. The contract: extra bones (build side, browser side, motion), shoe coverage, optional shoes, dresses in the checks.
2. The Luchador's parts (helmet, tee, shorts, boots, cape): they use every new mechanism but the dress.
3. The Calavera's (skull, dress, shoes).
4. The Alebrijero's (mask, shirt, trousers).
5. The Viejito's (mask with hat ribbons, trousers, sarape).
6. The combination and walking shots; the draw-call and triangle cost of the heaviest outfit noted for the user.

## Open for later

- The Viejito's long shirt as a top allowed over the bottom; the Chinelo; the Mariposa's wings (two more bones).
- Colourways or presets built from the new stock, if the palette alone proves slow.

## Built

All six build-order steps landed: the contract's extra bones, shoe coverage and optional shoes, and dresses in the
checks; the Luchador (helmet, tee, shorts, boots, cape); the Calavera (skull, dress, shoes); the Alebrijero (mask,
shirt, trousers); the Viejito (mask with hat ribbons, trousers, sarape); and this task's walking shots, sample and
cost. The wardrobe is 23 parts across six slots, plus barefoot (`vestidor/parts/index.ts`; the full key list is
`scripts/vestidor/check.mjs`'s `EXPECT`).

Walking shots (`node scripts/vestidor/shots.mjs <out> walking`) confirmed the three parts with bones move while
walking: the Luchador's cape, the Calavera's skirt with its sash bow, and the Viejito's hat ribbons (the sarape hangs
alongside them, skinned to the body like ordinary cloth rather than a bone of its own). They also answered the sash
bow's deferred question — the Calavera's dress worn with the Luchador's cape and with the Viejito's sarape, seen from
behind while walking (the OrbitControls camera dragged half the canvas height sideways, its own rotate formula for a
half turn): the bow and its tails stay inside both extras in every frame; the cape's diagonal cut and the sarape's
drape both clear it with room to spare. No poke.

The `cost` mode (`node scripts/vestidor/shots.mjs <out> cost`) opens the interactive page (no `?shot=1`), presses `p`
for the perf panel, and reads its triangles and draw calls:

| outfit | parts | triangles | draw calls |
| --- | --- | --- | --- |
| default | Piñatero: estrella, camisa, pantalon, huaraches, mandil | 28,458 | 17 |
| heaviest | calavera.calavera (mask), calavera.vestido (dress), luchador.botas (shoes), pinatero.mandil (extra, fitted over the dress) | 34,482 | 24 |

The heaviest row is the outfit with about the most pieces: the skull has the most piece keys of any mask (nine and a
fringe), the mandil the most of any extra (six; an earlier measure used the one-key sarape, 31,646 triangles and 20
draw calls, which wasn't the heaviest). Against the parent spec's budget ("roughly 8–12 draw calls", §3): both outfits
run over it, the default at 17 (about 1.4× the top of the range) and the heaviest at 24 (twice it). The gap isn't the
new stock driving the cost up — the default outfit is the original five-part Piñatero, unchanged since the first stock
— so it was already over budget; the six-character wardrobe adds draw calls in proportion to how many pieces an
outfit's parts declare (a dress with a bodice, collar, sash, skirt and sleeve costs more than a plain shirt), not a
new source of overhead. Triangle counts stay modest either way (in the tens of thousands, well under six figures), so
frame time is unaffected; the gap is draw calls, i.e. batching, which this task did not attempt to close (out of
scope: it's the shot mode's job to measure the cost, not the build's job to cut it here).
