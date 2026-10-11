# Casa Rosa y Archivo Histórico: the director's house, the old general offices and their grounds, part by part (draft)

This is the part list for the landmark `casaRosa`: the **Casa Rosa** (the Fundidora director's house) and the
**Archivo Histórico de Nuevo León** (the Fundidora's old general offices), the administration heritage row south-west
of the park's main body, north of the main walk, with the Archivo's **gravel plaza and its well**. Tier **N** (see
`docs/pinata-buildings.md`). **What the player does there: walks round them only** (no interiors, no climbing): the
buildings are solid; the Casa Rosa's porch, steps, walk and patio and the Archivo's plaza, apron, steps and porch floor
are walkable. Every style builds all of **C1–C3, A1–A3, G1** from the shared blueprint
(`src/pinata/prototype/edificios/casaRosa/blueprint.ts`).

**Status:** the blueprint is written from two good photos of the Archivo (w01, w02), two night photos of the Casa Rosa
(w03, w04: projection mapping on its west front), the Esri satellite and OSM; its massing (variant I) was OK'd with
"apply the texture to all of them" (2026-10-10), and it is styled as **variant L, "Mosaico"** (below). **There is no daytime exterior photo of the Casa Rosa** (none on Commons, Flickr or the news
sites searched); its walls, porch and windows are the satellite's and a guess. The open questions are at the end.

Confidence tags: **[OSM]** measured from OpenStreetMap / `park.json` (±1–3 m); **[SAT]** read off the satellite crop;
**[PHOTO]** read off a photo; **[SRC]** stated by a cited source; **[?]** a guess.

## Sources

### Saved in `images/casaRosa/` (downloaded 2026-10-10)

| File | Source | Looks | What it shows |
|---|---|---|---|
| `w01-archivo-north-entrance-commons.jpg` | Wikimedia Commons, [Archivo General del estado de Nuevo León.jpg](https://commons.wikimedia.org/wiki/File:Archivo_General_del_estado_de_Nuevo_Le%C3%B3n.jpg) (CONARTE / LABNL, CC BY-SA 2.0, 26 Feb 2021, GPS 25.676066, −100.285938, 32 m from the building); 1280 × 853 of 5915 × 3943 | south, at the north face's entrance | The **entrance bay**: red brick, two storeys over a raised basement (small barred windows at the ground), the bay projecting with a **porch on two brick piers** under a flat lintel that is the first floor's balcony, a **stepped gable with a clock** over the parapet, **six steps between brick cheek walls**, brick paving at the foot; bare gravel ground on the right (the plaza). |
| `w02-archivo-north-front-from-nw-historiadores.jpg` | historiadores.org, [Fundidora resguarda la historia](https://historiadores.org/fundidora-resguarda-la-historia/) (`casa-roja.jpg`); 1600 × 900 | south-east, across the plaza from its north-west | The **whole north front**: ~15 bays (7 west of the bay, 8 east), sills of pale stone, a cornice band, a flat parapet ~9.3 m (the man by the steps, 1.7 m, is ~65 px of ~340 px of façade); the clock gable ~10.5–11 m. In front: the **gravel plaza** and a **round brick well** (~3 m, ~0.9 m tall) under a steel rail, an interpretive sign beside it, a pale walk curving east. Large trees round the plaza. |
| `w03-casarosa-west-front-night-mapping-youtube-LGYk1sY6B8U.jpg` | YouTube [Mapping 3d en Casa Rosa, Parque Fundidora](https://www.youtube.com/watch?v=LGYk1sY6B8U) thumbnail; 1280 × 720 | east [?] (onto the front it's projected on) | The Casa Rosa at night under a projection: a flat **two-storey front** with windows in two rows, **eave brackets** in a row under the roof's edge, and on the left a **wing jutting toward the camera** (uplit purple). If the jutting wing is the north-west wing (OSM), the camera looks east at the west front, toward which the event lawn (the "Explanada Casa Rosa") lies [?]. |
| `w04-casarosa-west-front-night-mapping-youtube-EzrjwWKc0PQ.jpg` | YouTube [Mapping 3d en Casa Rosa, Parque Fundidora](https://www.youtube.com/watch?v=EzrjwWKc0PQ) thumbnail; 1280 × 720 | as w03 | The same front, another frame: the wing on the left (uplit red), doors and windows painted over by the projection, a lamp post. |
| `w05-casarosa-interior-corridor-reforma.jpg` | Reforma, [Proyectan museo histórico de la Fundidora](https://www.reforma.com/proyectan-museo-historico-de-la-fundidora/ar1464042) (2018); 960 × 640 | inside | The house's **interior** (a corridor, terracotta tiled floor, wooden doors, a suit of armour): its identity as the house planned as the Fundidora's history museum. No exterior. |
| `satellite-esri-z19-north-up.jpg` | Esri World Imagery z19 (~0.3 m/px), resampled into **park coordinates** at 4 px/m (x east, z south; ticks every 10 m, yellow every 50 m, labelled), 195 × 140 m (park x −290…−95, z 530…670); OSM outlines red, park paths cyan, water blue | north up | The plan (below). Closer crops (8–10 px/m) are in the scratchpad (`sat.py`). The roofs lean ~3 m east and ~3 m south of their OSM outlines (the image is a little off nadir); ground features sit true (the main walk on its OSM line). |
| `satellite-esri-z19-drone-frame.jpg` | the same, at the drone shot's frame and scale (park x −321.8…−48.0, z 506.7…677.9, 4.674 px/m) | north up | For laying over the massing. |
| `massing-drone.png`, `massing-close.png`, `massing-mid.png` | the stage, variant I | | The satellite and the massing's drone side by side (same frame and scale); the Casa Rosa from the south-west; the Archivo across its plaza. |

Also looked at and not kept: Commons panoramio photos round the site (the Paseo de las Naciones, the Paseo Santa Lucía,
the Sierra Madre from the park: neither building in frame); Flickr and Bing image searches for the Casa Rosa (only
unrelated "Casa Rosa"s and Buenos Aires' Casa Rosada); the park's own site (no page for either building). **The user's
photos of the Casa Rosa (any side, by day) are the most useful thing to add**: save them as `images/casaRosa/user-*.jpg`.

### Text

- **Casa Rosa:** built 1927–28 as the residence of the steel company's director; first occupant engineer Melitón Ulmer,
  1929 (the park map's description, `README.md` §2.3) **[SRC]**. Reforma (2018): the director lived in this house inside
  the works, "now known as Casa Rosa", and it was to become the Fundidora's history museum (photos, documents, objects)
  **[SRC]**. The park's TikTok calls it the former residence of the Fundidora's director and an events, art and culture
  space; the **"Explanada Casa Rosa"** next to it hosts the Festival Santa Lucía's open-air cinema and the Piano Sky show
  (Telediario 2023, festivalsantalucia.gob.mx) **[SRC]**.
- **Archivo Histórico:** the Fundidora's old general offices (Oficinas Generales de la Fundidora), holding the state
  archive's historical collection since 2009, ~6 million documents (`README.md` §2.3) **[SRC]**. Milenio (2020,
  headline only): the state's historical archive stays in Parque Fundidora (its photo filed as "la casa de los
  ladrillos") **[SRC]**. The brick, like the
  works' other early buildings, is Ladrillera Monterrey's (INAH, *Boletín de Monumentos Históricos* 47, 2019, on the
  Fuerza Motriz buildings) **[SRC, by analogy]**.

### OSM and the park data

| Feature | OSM | Where (park x, z) | Size |
|---|---|---|---|
| Casa Rosa | way **431291259**, `building=yes`, `name=Casa Rosa`; `park.json` extrudes it 9 m | area centroid **(−233.98, 591.70)** | 579 m²: the main block 22.4 m (south side, bearing **103.4°**) × 23.4 m, the north-west wing 4.8 × 11.5 m jutting west of its north half |
| Archivo Histórico de Nuevo León | way **431291257**, `amenity=library`, `building=yes`; `park.json` 9 m | area centroid **(−150.37, 595.00)** | 1,007 m²: **45.5 × 22.1 m**, long sides at bearing **107.3°** |
| The main walk | way 90091071, `highway=pedestrian`, asphalt, **`width=13.6`**; `park.json` gives it 5 m | its centreline z ≈ 629.5 at the Casa Rosa's walk (x −235) | the satellite's ~13 m grey band (z ≈ 619–633) |
| The footway west of the Archivo | `park.json` path, 3 m | (−140.2, 559.1) → (−169.6, 573.9) → (−177.8, 600.1) → (−186.9, 634.1) | crosses the plaza's north-west corner, then runs 2 m off the Archivo's west face |
| The footway west of the Casa Rosa | `park.json` path, 3 m | (−237.5, 525.7) → (−255.5, 577) → (−285, 663.6) | 9–11 m west of the house |

The landmark's **origin** is the two footprints' combined area centroid, **park (−180.89, 593.79)**. From the garden
(park (0, 0)) the Casa Rosa is **630 m** away (south-south-west) and the Archivo **614 m**: both far beyond the near
range (250 m); only the far version ever shows from home.

## Where things are

### Orientation (the evidence)

- **The Archivo fronts north, onto its plaza.** The satellite puts the gravel plaza and the well (park (−144, 568.5))
  north of it and a bump on its north face at u ≈ +1.3 m (the bay, a little east of the middle: 7 bays west of it and 8
  east in w02). w01 (gravel on the right of the steps) and w02 (the well in front of the bay) agree. Its plan is a **U
  open to the south**: a north range ~11.6 m deep along the whole front, a west wing ~8 m and an east wing ~12 m wide down
  to the south face, trees in the courtyard between them [SAT]. The roof is white and flat with a raised **skylight**
  (striped, ~7 × 6.5 m) over the stair hall just behind the entrance, dark **light-wells** (L-shaped) in the range, rooftop
  plant, and a **red strip along each end** (red end roofs, or brick parapets seen obliquely: [?]).
- **The Casa Rosa fronts south, onto the main walk.** A pale flat **porch roof** runs along its south front (~17 m) and a
  **3 m walk** runs straight down from it to the main walk (park x −236.9…−233.8) [SAT]. Its **tile roofs are hipped**:
  one along the north block (its north-east hip line shows), **two square hips side by side** over the south block (a
  valley between them, north–south), and a **lean-to** of its own over the north-west wing [SAT]. A small pale
  flat-roofed **annex** stands against the north wall (~6 × 5 m), and a pale **patio** lies east of the south block
  (~6.5 × 10.5 m) [SAT]. Pink walls (the name) [SRC]; two storeys under bracketed eaves (w03, w04) [PHOTO].

### The grounds (the satellite; `park.json`)

- **The Archivo's plaza:** bare gravel (decomposed granite) from the building's north face out ~22–30 m, its north tip
  at park (−135, 556), bounded by trees all round; the park's footway crosses its north-west corner. In it, ~16 m north
  of the bay, the **old well**: a round brick curb ~3 m across, ~0.9 m tall, a steel rail over it (w02). Brick paving at
  the foot of the steps (w01); planting beds with agaves along the front (w02, the style's).
- **Round the Archivo:** lawn and trees west (the footway 2 m off the wall), east (dense trees) and south (an open lawn
  down to the main walk, a few trees, no path).
- **Round the Casa Rosa:** trees close round it; the walk south to the main walk; the patio east; bare ground and trees
  north (a dirt clearing at park (−240…−200, 540…565), not this landmark's). The big lawn west, inside the main walk's
  loop, is probably the "Explanada Casa Rosa" [?].

## The parts (as built in the blueprint)

Each building is laid out in its own frame (`info.ts` `CASA`, `ARCHIVO`): u along its long side (east by a little
south), v across it (south by a little west), from its OSM centroid.

| Group | Part(s) | What | Size / where |
|---|---|---|---|
| **C1** | `casa`, `casa-plinth` | the two-storey main block, pink; a darker plinth 10 cm proud | 22.45 × 23.35 m [OSM], 7.2 m to the eaves [?]; plinth 0.7 m [?] |
| C1 | `casa-wing`, `casa-wing-plinth` | the north-west wing, butting on the block's west wall | 4.77 × 11.5 m [OSM], 5.8 m [?] |
| C1 | `casa-annex` | the one-storey annex against the north wall | 6.2 × 5.0 m, 3.4 m [SAT, ?] |
| **C2** | `casa-roof-n-a…d` | the north block's hip (ridge along u), terracotta | over u −9.95…12.5, v −11.1…−0.2; 26° pitch, 0.5 m eaves; ridge 9.8 m [SAT; pitch ?] |
| C2 | `casa-roof-sw-a…d`, `casa-roof-se-a…d` | the south block's two square hips, a valley between them (each runs 0.2 m past the joints, so the sheets cross in valleys) | 11.4 × 12.85 m each; ridge 9.9 m [SAT] |
| C2 | `casa-roof-wing`, `casa-annex-roof` | the wing's lean-to (5.75 → 6.75 m, under the north hip's eaves); the annex's flat roof | [SAT] |
| **C3** | `casa-porch`, `casa-porch-post-1…4`, `casa-porch-roof` | the south porch: its floor 0.5 m up, four posts, its flat white roof (3.7 → 3.6 m) | 16.8 × 2.85 m [SAT]; heights [?] |
| C3 | `casa-steps`, `casa-walk` | three steps down to the walk; the walk straight south to the main walk's kerb (park.json's centreline less 2.0 m) | walk 3 m wide [SAT], ~20 m |
| C3 | `casa-patio` | the paved patio east of the south block | 6.6 × 10.6 m [SAT] |
| **A1** | `archivo`, `archivo-wing-w`, `archivo-wing-e` | the north range and the two wings round the courtyard (open south), red brick | range 45.5 × 11.57 m; wings 8.25 and 12.25 × 10.57 m [OSM, SAT]; parapet 9.3 m [PHOTO w02] |
| A1 | `archivo-plinth`, `archivo-wing-*-plinth` | the raised basement's plinth, 10 cm proud | 1.3 m [PHOTO w01] |
| A1 | `archivo-roof`, `archivo-roof-w`, `archivo-roof-e`, `archivo-roof-end-w`, `archivo-roof-end-e` | the white flat roofs (inset 0.3 m: the parapet's rim shows), the wings' 6 cm over the range's where they lap, the red end roofs 6 cm higher again | ends 4.45 / 2.75 m wide [SAT, ?] |
| **A2** | `archivo-bay`, `archivo-pier-w`, `archivo-pier-e`, `archivo-clock` | the entrance bay: its upper storeys (4.0–9.9 m) on two 0.9 m piers and the wall; the clock gable 3.2 m wide, to 11.1 m | 6.4 m wide, 1.8 m proud, round u +1.0 [SAT, PHOTO w01, w02] |
| A2 | `archivo-landing`, `archivo-doors`, `archivo-steps`, `archivo-cheek-w/-e` | the porch floor 1.2 m up; the dark doors 6 cm proud of the wall; six steps down to the apron between brick cheek walls (1.3 m) | steps 3.2 m wide, 2.9 m run [PHOTO w01] |
| A1, A2, G1 | `archivo-downpipe-1…3` (+ `-hopper`, `-shoe`), `archivo-drain` (+ hopper, shoe), `archivo-bin` | round 3: the cast-iron downpipes, the balcony's drain down the east pier, the green litter bin by the east cheek wall | see Round 3 below [PHOTO w01, w02] |
| **A3** | `archivo-skylight`, `archivo-plant-1…4` | the skylight over the stair hall; rooftop units | 7 × 6.4 × 1.3 m [SAT; height ?]; units 2.2 × 1.4 × 1.1 m [SAT] |
| **G1** | `archivo-plaza` | the gravel plaza (one sheet, 10 cm), the satellite's outline, tucked 0.3 m under the north face end to end | ~1,500 m² [SAT] |
| G1 | `archivo-apron`, `archivo-well` | the brick apron at the steps (6 cm over the gravel); the old well's curb | apron 11 × 6.2 m [?]; well 3 m, 0.9 m [PHOTO w02] |

**56 parts** (16 of them roof sheets: a hip is four canopies, as the kit has no hipped roof), **1,680 triangles** in the
massing. Lean enough for tier N (5–15k when styled).

### The silhouette from the garden

From the garden (~620 m, looking south-south-west) both are low (9–11 m) and mostly hidden by the park's trees: the
Archivo a long flat-topped **red-brick block** with the **clock gable** and the skylight just over its parapet (left), the
Casa Rosa a smaller **pink house under terracotta hips** (right), 80 m apart. Only the far version ever shows from home.

### Not part of this landmark

- **The small red-roofed kiosk** west of the Casa Rosa by the footway (park (−256, 577), ~4 × 6 m): not in OSM; not
  drawn.
- **The well's steel rail** and the **interpretive sign** beside it: props, later.
- **The main walk**, the footways and the lawns: the park's. The park joins its footways to the plaza (`parque/joins.ts`).
- **Cintermex / Holiday Inn** (west, `cintermex`), the **Papalote** (north-east, `papalote`) and **Expedición Amazonia**
  with its pond (south of the main walk): other landmarks or out of scope. No other landmark's parts or paving reach
  this site (checked: the nearest, Papalote's banks, end at park x −47; Cintermex's parts at x −218 lie at z < 450).

## Still [?], for the user's check

1. **Casa Rosa by day:** no exterior photo found. Is it pink stucco with a terracotta hipped roof, two storeys, a porch
   along the south front? (The user's photos would settle the walls, the porch, the windows and the eave brackets.)
2. **The Archivo's courtyard:** open to the south between the wings (the massing), or closed by a south range or wall
   under the trees?
3. **The Archivo's red end strips** on the satellite: red end roofs (the massing) or brick parapets seen at an angle?
4. **The Casa Rosa's walk:** the park draws the main walk 5 m wide, so the walk runs ~8 m further south than on the
   satellite (OSM tags the main walk 13.6 m). Widen the park's main walk here, or leave it?
5. Heights (eaves 7.2, ridges ~9.9, the Archivo's parapet 9.3, the skylight 1.3 m) are estimates; the Casa Rosa's annex
   and patio are read off the satellite only.

The landmark is not placed in the park yet (`landmarks.ts`: "not placed in the park yet"); its footprint, zone and far
version come after the layout is OK'd.

## Variant L, "Mosaico" (round 2, 2026-10-10)

Built straight in Horno 3 L's mosaic (`variants/l.ts`, `l/{kinds,paint,far}.ts`, night plan `night.ts`), on the blueprint
as built, then the entrance rebuilt (below). 6,576 triangles near; checkBlueprint 0; the flicker test clean from 250 m and from 400 m up.

- **Casa Rosa** (no daytime photo: kept plausible and simple): dusty-pink stucco over a deeper pink plinth, a white
  frieze under the eaves with white brackets, two storeys of white-framed windows with sills, the porch door in line with
  the steps and a patio door east; the porch's terracotta floor, white posts with caps and bases, its white flat roof and
  ceiling; real steps. The hips in terracotta barrel tiles (ribs down the slope, from a shader), each sheet laid on its
  own: the end sheets' 2 cm apex edge closed to the ridge's end, and where the hips run past each other (the north hip
  and the south pair at v −0.4, the south pair at u 1.25) each sheet is cut at the middle of the overlap, so they meet edge
  to edge in the valleys and where two sheets share a plane (the north hip's ends and the south pair's outer slopes, the
  south pair's south ends), with no lap; ridge and hip caps ride over the joints.
- **Archivo** (w01, w02): red brick in courses over the dark raised basement with barred windows and a stone water table,
  a corbelled band at the first floor and under the parapet, 7 + 8 sash windows a storey on the front on stone sills under
  soldier-course lintels, the entrance bay on its brick piers with its balcony course and the stair hall's wide window,
  the clock gable stepped twice each side with a crisp clock print (ten past ten), the iron-grille door, six real steps
  between brick cheek walls with stone caps;
  - **The porch, rebuilt after the lead's read of w01** (the first L read flat): the bay now rises 1.0 m proud from the
    ground, and the porch projects 2.4 m in front of it, as wide as the steps and their cheek walls (4.3 m): a brick
    podium (the porch floor, 1.2 m) round the feet of two 0.9 m square piers at its front corners and two pilasters on
    the bay's face, all with band-brick capitals, under a lintel slab (4.0–4.6 m, 15 cm past the porch) carrying the
    balcony's 0.9 m parapet with a stone coping; the doors set 0.3 m back in the bay's face, the porch's insides (its
    back wall, the reveals, the pilasters, the ceiling) in a shaded brick, so the piers frame a dark void; the steps
    (2.4 m, the opening between the piers) arrive at the podium's front between 0.85 m cheek walls in line with the
    piers; the apron runs out to v −18.4; the white flat roofs and red end roofs (the parapet's stone rim laid only
  where no roof lies over it), the skylight's mirror glass, grey plant.
- **Grounds:** the gravel plaza and the Casa Rosa's walk and patio on one depth layer, the brick apron on a second; the
  round brick well with a stone coping and a dark floor.
- Shots: `images/casaRosa/L-photo-vs-render-w01.png` (w01 | render), `L-archivo-plaza.png`, `L-casa-south-porch.png`,
  `L-casa-hips.png`.

## Round 3 (the user's marks, 2026-10-10)

The user's marked pair (`images/casaRosa/user-markup-01-archivo-entrance.webp`: w01 | a render from before the porch
fix 599a9b8). **Both photos look south at the north front, so east is on their left** (the earlier w01 render was shot
from the west, mirrored; the pair is now re-shot from the east, as the photo). Fixed in the blueprint, styled in
`variants/l/kinds.ts`:

1. **Downpipe** (the tall oval): dark cast iron, 15 cm, 0.2 m off the wall (clear of the basement's plinth), a square
   hopper head under the parapet's top (its back 2 cm into the wall), clamps every ~2 m into the wall, a shoe on the
   paving: at the bay's **east** corner (w01's left), and between the 3rd and 4th windows from the bay on each side
   (w02 both, w01 the west one). None at the bay's west corner (w01 shows bare brick there).
2. **The parapet's corner** (the small mark): a corner block over each pier, 6 cm proud of the parapet, rising 0.3 m
   over its coping with two corbelled courses and a stone cap; where each side parapet meets the bay a lower end block
   (0.12 m over the coping, the same cap): corner block → parapet → end block, the photo's step.
3. **Drain and bin**: the balcony's thin drainpipe from a small hopper set into the lintel's east side, down close by the
   east pier (5 cm clear of its capital, two clamps into it) to a shoe on the apron; the dark green slatted litter bin
   (0.58 m, 0.98 m tall, domed lid) on the apron in front of its foot by the east cheek wall.
4. **The pier** (the oval at the right, the west pier): too fat and the porch too wide. Measured on w02, nearly square
   to it (the bay 6.6 m there at ~95 px/m, the door 2.75 m, the man 1.7 m): piers **0.6 m** (were 0.9), the opening
   2.1 m, the porch **3.3 m** over its piers (was 4.3), the doors 1.7 m (were 2.0), the steps 1.9 m (were 2.4). The
   capital is now **stepped** (two corbelled courses, 4 and 9 cm proud); the lintel's face a soldier course under the
   cornice brick. The pier stands free in front of the porch's shaded void.
5. **Cheek walls slope**: each is a brick wedge (a `hall` of its own section, run across its 0.65 m thickness, outer face
   in line with the pier's): level 0.3 m from the porch floor at 1.35 m, then falling with the stair to a 0.6 m upright
   end 10 cm past its foot; the sloping top in brick pavers turned 45° (the photo's herringbone) between brick-on-edge
   rowlocks standing on its edges. The stone caps are gone (the photo's tops are brick).

New rule `pipesMeet` (seeded breaks: hopper 10 cm off the wall, drain hopper moved, shoe lifted 5 cm, pipe 8 cm nearer
the wall, pipe stopped 0.4 m short: each fired). checkBlueprint 0, 79 parts; **6,576 → 7,538 triangles**; flicker clean
at 250 m oblique and 400 m from above. Shots: `L-photo-vs-render-w01.png` (camera park-frame (44.46, 4.2, −21.68) →
(33.79, 3.4, −9.29), fov 60, landmark frame: Archivo u 6.5, v −26 → u 0, v −11), `L-round3-marks.png` (each spot:
photo crop | render).

Then (the user said yes to what w01/w02 show beyond the marks): a sash window in each of the bay's flanks beside the
porch on both storeys (0.85 m wide at the other windows' heights, u −1.45 and 3.45, clear of the balcony's end blocks,
the same stone sill and soldier lintel, a barred basement window under each as along the front); the stair hall's
window over the balcony shrunk to 1.15 × 1.3 m (6.4–7.7 m, its head in line with the upper windows'; was 2.0 × 2.2);
the bottom step a block of its own (`archivo-steps-foot`) running on under the cheek walls, 6 cm past their outer faces
and 0.3 m in front of their ends, the flight of five from its tread. checkBlueprint 0 (80 parts, pipesMeet passing),
**7,538 → 7,698 triangles**, flicker clean at 250 m and 400 m up, the gardener never inside a part; the w01 pair
re-shot from the same camera.
