# Character builder (the Vestidor): design

Status: approved in conversation on 2026-09-26; this document is for review before implementation.
Context: [`docs/game-vision.md`](../../game-vision.md). The player is a gardener when exploring the garden, and the
gardener comes from a character builder. Until now the gardener is a fixed character, the Piñatero from the `gente`
studies (`src/pinata/prototype/gente/`).

## Goal

Players make their own gardener by mixing and matching a **mask**, **garments** (top, bottom or dress, shoes, an extra
layer), **colours** and a **body shape**, and that gardener is who walks the jardín.

Decisions taken with the user:

- Everything is customisable in v1: mask, clothes, colours, body shape.
- Masks are **picked from a set** (no mask maker; one may or may not come later, so nothing is designed around it).
- Clothes are **mixed and matched per garment**, not whole outfits.
- Approach: a **new wardrobe system with a fit contract, stocked by porting garments from the existing characters** one
  at a time. The existing `gente` characters stay untouched for now, and may later be rebuilt as presets of these parts.

## What exists (and the obstacles it sets)

Every human shares one body kit (`src/pinata/prototype/humano/body.ts`): one A-pose adult (facing +x, y up, feet on y = 0,
about 1.75 to the crown), one skeleton (`BONES`), and `Kit`, which collects skinned pieces (`add`, `cloth`, `sleeves`,
`rigid`, `fringe`, `bareArms(sleeve)`, `bareLegs(hem)`, `neck`, `done`). Garments are separate meshes grown from the body's
SDF parts by a thickness and skinned from the body under them (`Kit.cloth`), so in principle any garment fits any body.
Each character is then one builder (`gente/<name>/<name>.ts`) plus its paint (`gente/<name>/paint.ts`: GLSL functions of
the rest position, drawn in the browser) and motion (`pose.ts`: its own clip, stride, grip, `size` scaling).

Obstacles, from surveying the code:

- The builders are monoliths (the Piñatero's is one 210-line function; the Curandera's is split into local functions),
  with file-local constants (hems, sleeve lengths).
- Skin cut-lines depend on each outfit's hems (`bareArms(SLEEVE_UNTIL)`, `bareLegs(hem)`), and so does paint GLSL.
- Layering only works when a layer is grown from the same union as the layer under it.
- Colours are GLSL literals, and some are baked into geometry (fringe flaps, ribbon vertex colours).
- Some characters add bones (the Luchador's cape, Sancho's jaw and hat).
- Poses and IK assume each character's own prop (`grip`, the Piñatero's stick axis).
- `buildGente` merges pieces by key, so two parts can't share a key unless they share a material.

## Design

### 1. Slots and the fit contract

| Slot | Examples (first stock) | Declares |
| --- | --- | --- |
| Mask | star piñata, barro-negro sun, sugar skull, luchador helmet, Viejito | rides the head bone, with any hair or hat that belongs to it |
| Top | striped shirt, embroidered blouse | sleeve length: none, short, elbow, long |
| Bottom | trousers, enredo skirt | hem height: shorts, knee, calf, ankle |
| Dress | the Calavera's printed dress | fills top and bottom together |
| Shoes | huaraches, boots, bare feet | how far up the leg it covers |
| Extra | apron, rebozo, cape | worn over everything |

- **Layers** are fixed thicknesses over the body: bottom, then top, then extra, each grown from the same union as the
  layer under it. A top always covers the waistband and an apron always sits over the shirt, in any combination.
- **Skin** is cut to what's worn: bare arms from the sleeve's end, bare legs from the hem or the shoe's top. Skin under
  clothes is never drawn (it pushes through at the joints).
- The contract's constants (layer thicknesses, the sleeve and hem heights) live in one module shared by every part.

### 2. Parts

A part is a small module: a builder that makes its meshes on the shared kit, its paint, and its declarations (slot, sleeve
length or hem, extra bones such as the cape's). Its hard-coded colours become three parameters (primary, secondary,
accent) passed as uniforms, so recolouring needs no rebuild. Colours baked into geometry (fringes, ribbons) become shades
of those parameters.

First stock, ported from the existing characters, about 2–3 per slot: the Piñatero's star mask, shirt and apron; the
Curandera's sun mask, blouse, enredo skirt and rebozo; the Calavera's skull and dress; the Luchador's helmet, cape and
boots. The exact list is confirmed garment by garment while porting; anything that won't come apart cleanly is reported,
not forced.

**Body shape:** four presets (average, tall, round, kid) through the existing `Motion.size` scaling. A kid's mask is
relatively bigger, as the Luchador's is now.

**Not in v1:** held props (the Piñatero's stick, the Curandera's herbs; later, as another slot) and moving mask parts
(Sancho's jaw). Masks are rigid.

### 3. Baking and combining

Each part is baked once on the dev server by the existing bake pipeline (`paper/bake.ts`, `useBaked`; a few seconds a
part, cached on disk per arguments and source), and skin once per sleeve-and-hem combination (a small set). In the
browser the chosen parts are loaded and drawn together on one skeleton, as `GenteModel` does now. A new combination
appears in well under a second; changing one garment loads only that part. Budget: roughly 8–12 draw calls and a
triangle count similar to the current Piñatero.

Built: an outfit is drawn whole or not at all — the first one appears once all its parts and its skin have loaded (the
panel says "cargando…" meanwhile), and a change keeps the old outfit until the new one has. Once drawn, the Vestidor
fetches ahead everything one click away (`vestidor/fetchAhead.ts`: every row's ◀ and ▶, the row just stepped first,
extras fitted over a skirt or dress last, two requests at a time; dev server only), so a click on any row swaps in about
a frame instead of waiting on a bake (1–3 s a part, ~40 s for the mandil fitted over the enredo). Bakes are cached per
the builder's sources, so an edit to a part, the body or the kit makes them all cold again: `node
scripts/vestidor/warm.mjs` (the dev server running) bakes every part, every fitted extra and every reachable skin
variant ahead (94 requests, ~40 s cold); `scripts/vestidor/shots.mjs` takes the screenshots, `check.mjs` the checks.

### 4. The builder screen: `/prototype/vestidor`

- The gardener on a slowly turning plinth (drag to spin, zoom to the mask). One row per slot with ◀ ▶ and the part's
  name; colour chips under it (primary, secondary, accent) from a Saner-style palette; body-shape buttons; Idle / Walk.
- On phones, portrait, with the controls in a sheet under the model.
- A **Sorpréndeme** button picks a random outfit.
- The perf panel shows what the outfit costs.

**Saving:** the chosen gardener is kept in the browser (localStorage, wrapped in try/catch, falling back to a default
outfit), and the jardín draws that gardener instead of the Piñatero. A **Vestidor** button in the jardín goes there and
back. When the game gets real saving, this moves into it.

### 5. Checks

- A headless run dresses the gardener in every combination of the first stock, screenshots each, and reports any that
  fail to build or show skin through clothes.
- Before and after shots confirm each ported part looks as it did on its original character.

### 6. Build order (each step committed)

1. The contract and part format, and the skin variants.
2. Port the Piñatero's and the Curandera's parts; show them combined.
3. The Vestidor screen.
4. The rest of the first stock.
5. The jardín uses the player's gardener.

## Open for later

- Whether the old `gente` characters get rebuilt as presets of these parts.
- A props slot; moving mask parts; a mask maker (only if wanted).
- Real saving (with the rest of the game's progress).
