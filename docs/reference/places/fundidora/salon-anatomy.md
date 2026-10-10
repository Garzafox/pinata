# Salón de la Fama del Béisbol Mexicano, part by part (draft)

This is the part list for the landmark `salon`: the **Salón de la Fama del Béisbol Mexicano**, the baseball hall of fame
and museum on the Paseo Santa Lucía's south bank, in the park's south-west tail by **gate A8**. It was designed by
**Daniel López Salgado y Asociados** (built by Maiz-Mier) and opened in **February 2019**, when the hall moved here from
the Cervecería Cuauhtémoc (where it opened in 1973) [SRC]. It is one long range of **red brick** whose blocks end in
**quarter vaults**: the brick honours the old steelworks' buildings and the vaults recall the profile of the **Cerro de
las Mitras** (the architect, in the FAHHO bulletin) [SRC]. Tier **N/L**; the player **walks round it only** (no
interiors, nothing to climb): the blocks are solid, the round plaza, the forecourt and the tip's mirador top are
walkable. Every style builds all of **W1–W3, H1, N1, T1, S1, P1, C1, X1, G1** from the shared blueprint
(`src/pinata/prototype/edificios/salon/blueprint.ts`).

**Status:** the blueprint is written from six web photos (w01–w06), the Esri satellite and OSM; its massing (variant
I, 33 parts, 2,544 triangles) is waiting for the user's OK on the layout. No photos from the user yet. The open questions
are at the end.

Confidence tags: **[OSM]** measured from OpenStreetMap / `park.json` (±1–3 m); **[SAT]** read off the satellite
(rectified per frame, ±2 m; the image leans a little north); **[PHOTO]** read off a photo; **[SRC]** stated by a cited
source; **[?]** a guess.

## Sources

### Saved in `images/salon/` (downloaded 2026-10-10)

| File | Source | Viewpoint (checked) | What it shows |
|---|---|---|---|
| `w01-portal-from-forecourt-commons.jpg` | Wikimedia Commons, [File:FACHADA DEL SFBMX.jpg](https://commons.wikimedia.org/wiki/File:FACHADA_DEL_SFBMX.jpg) (1920 px thumbnail of 2000 × 1333) | ground, on the forecourt south-west of the portal, looking north-east: the chimney stands behind the portal's right, the lettered wall runs right (east) with the lawn berm before it | **The entrance.** A tall square brick block (~17 m) cut by a **deep segmental arch** (a brick hood ~5 m deep) over a **glass front** in steel mullions; the **pitcher statue** on a bed of grey stones to its left; the **lettered wall** "SALÓN DE LA FAMA / DEL BEISBOL MEXICANO" (black letters) running right, ~6 m tall, a small door at its start; behind it a **quarter vault** rising to a gable with an **arched window**; the brick **chimney**; the forecourt's concrete with **brick diamonds**. |
| `w02-canal-front-from-north-commons.jpg` | Wikimedia Commons, [File:Salón de la fama del Béisbol Mexicano en Monterrey, Nuevo León..jpg](https://commons.wikimedia.org/wiki/File:Sal%C3%B3n_de_la_fama_del_B%C3%A9isbol_Mexicano_en_Monterrey,_Nuevo_Le%C3%B3n..jpg) (1920 px of 3956 × 2296) | from the canal's north bank, looking south-south-west: the Cerro de las Mitras on the right horizon (west) | **The canal front of the east run**: a long low brick wall with the same lettering along the canal walk; behind it a block with a **big arched window** facing the canal, the **chimney** west of it, a tall block with a curved top and a scatter of **perforations** further right; strip windows in the two-storey wing; the footbridge. |
| `w03-canal-front-jets-from-north-commons.jpg` | Wikimedia Commons, [File:Salón de la fama del beisbol.jpg](https://commons.wikimedia.org/wiki/File:Sal%C3%B3n_de_la_fama_del_beisbol.jpg) (960 × 1280) | the same bank, further west, looking south | The **jet pool** along the canal wall (the park's water ring, not this landmark's), the arched-window block, the chimney. |
| `w04-aerial-from-west-razon.jpg` | La Razón, ["Conoce el icónico Salón de la Fama del Béisbol Mexicano en Monterrey"](https://www.razon.com.mx/deportes/2019/02/20/conoce-el-iconico-salon-de-la-fama-del-beisbol-mexicano-en-monterrey/) (`MOWKX4NIU5CYVLDB56W2WGIPII.jpeg`, 1068 × 712) | drone, west of the round plaza, looking east-north-east: the Cerro de la Silla behind, the canal lower left | **The silhouette from the west.** The **round plaza** (a pale grid paving) with a **slatted pergola** curving round its south rim and the **batting cages** under steel roofs between it and the building; the **perforated west tower** with a vault behind; the **ribbed barrel vault** (the hall) inside brick parapets; the **tallest block** at the hall's east end, its west gable a quarter arc high on the north; the lower curved-top blocks east of it; the **chimney**; the **seating terrace** (white chairs) on the north wing's roof. |
| `w05-aerial-from-nnw-fahho.jpg` | Fundación Alfredo Harp Helú Oaxaca, [Boletín Digital 36](https://fahho.mx/BoletinDigitalFAHHO36.pdf) (March 2024, the hall's 5th anniversary; an image embedded in the PDF, 1276 × 660) | drone, across the canal north-north-west of the building, looking south-east: the Cerro de la Silla behind | **The canal front, whole**: from the east tip (left) the low wall round the tip, the east wing's curved roof, the chimney, the roof-garden wing, the stepped quarter-vault blocks (the tallest in the middle), the long north wing with the seating terrace, the perforated west tower (right). The footbridge in front. |
| `w06-portal-statue-milb.jpg` | MiLB.com, ["Nuevo Salón de la Fama del Béisbol Mexicano"](https://www.milb.com/news/nuevo-salon-de-la-fama-del-beisbol-mexicano-304136394) (1536 × 864, fisheye) | ground, beside the statue, looking north-east at the portal (just before the opening) | The **pitcher statue** close (a stone figure in his wind-up, ~2.8 m), the portal's arch, the lettered wall curving away to the right over the paving, the quarter vault behind it. |
| `satellite-z19.jpg` | Esri World Imagery z19 (0.27 m/px), the stitched tiles, north up, lat 25.6716–25.6740, lon −100.2982 – −100.2942 | north up | The plan (below). |
| `satellite-crop.jpg`, `massing-drone.png`, `massing-vs-satellite.jpg` | the satellite resampled to the massing's drone frame (camera 1,000 m straight down over the origin, fov 10°: 4.57 px/m, 280 × 175 m), the drone shot, and the massing's outlines (cyan) over the satellite | north up | The layout check. |

Not found: a ground photo of the west tower and the round plaza, of the south side's bays, and plans or sections. Photos
from the user (any of those, or the cages and the pergola close) would settle the open questions.

### Text

- [FAHHO Boletín Digital 10 and 36](https://fahho.mx/BoletinDigitalFAHHO36.pdf): the architect, the brick (an homage to
  the Fundidora's buildings), the vaults and the Cerro de las Mitras; "more than a million bricks".
- [La Razón](https://www.razon.com.mx/deportes/2019/02/20/conoce-el-iconico-salon-de-la-fama-del-beisbol-mexicano-en-monterrey/),
  [ESPN](https://espndeportes.espn.com/beisbol/mlb/nota/_/id/2540424/gobierno-de-nl-cede-terreno-para-recinto-de-fama-beisbol-mexicano),
  [Forbes México](https://forbes.com.mx/?p=622205): the programme (permanent and temporary halls, interactive rooms, an
  archive, an auditorium, **batting cages**, a space for the inductions), ~15,000 m² built on an ~8,000 m² plot (the
  sources disagree), opened by the President on 20 Feb 2019.

### OSM and the park data

- **Way 339254027** (`building=yes`, `tourism=museum`, `name=Salón de la Fama del Beisbol Mexicano`): a long band with a
  round end at each side, **7,774 m²**, 214 × 96 m in its bounding box [OSM]. `park.json` gives it 12 m.
- Its **area centroid** is park **(−1190.3, 948.0)**, 1,521 m from the garden (bearing 51° from here) [OSM]: this is
  `ORIGIN`. (The stub's (−1194, 943) was the README's map point.)
- It bends twice along the canal: its edges run at **76.5°** west of local x ≈ 0, **~68.5°** over the bend, **~59°**
  east of local x ≈ 40 [OSM]. The blueprint uses one frame per run (`info.ts` `W`, `M`, `E`).
- Round it [OSM, `park.json`]: the canal and its **jet pool** along the east run's north wall (water rings, the park's);
  footways to the canal walk; two service drives from the street to the south face (local x −30…−18); the **park fence**
  ~45 m south along the street; **gate A8**'s canopy (way 579371857, the accesos landmark's) 75 m south-east of the
  portal, and the **promenade** (a park plaza ring) running from it north-east past the tip.

## Where things are

### Orientation (the evidence)

- **The entrance is on the south-east**, onto the forecourt between the tip and the promenade: the satellite has the
  brick-diamond paving there (E u 75–106, v 30–40), w01 has the lawn berm in front of the lettered wall on the right of
  the portal (the satellite's lawn south of the pale strip) and the chimney behind it.
- **The canal is north.** w02/w03 look south across it (the Cerro de las Mitras on the right is west); w05 looks
  south-east from across it (the Cerro de la Silla behind).
- **The vaults are high on the north (canal) side and sweep down south**: w04's tallest block shows its west gable as
  a quarter arc high on the left (north); the satellite's curved shadow off that gable falls on the hall's roof; w05
  shows those blocks' north walls with the arcs on their west gables. The west tower's vault instead runs across the
  run (the satellite shows its two curved surfaces divided along the cross direction), rising east over the
  perforated west wall (w04, w05). [?] for the east wing and the bays (see the questions).

### The plan (the satellite, rectified; `park.json`)

From west to east (frame coordinates u along, v across, v + south):

- **W** (bearing 76.5°): the round plaza centred W(−91, 0), ~33 m across with its rim [SAT]; the tower and its vault
  W u −72…−46, v −15…1.5 [SAT]; three long grey cage roofs W u −71…−49, v 3–17.5 [SAT]; the ribbed hall W u −46…11,
  v 1.5…20.5 (57 × 19 m, ~14 ribs) [SAT]; the north wing under it W v −12…1.5, the seats on its roof W u −38…−21 [SAT].
- **M** (bearing 68.5°): the tallest block M u 7.5…27, v 1.5…23 (its north part lower, in its shadow on the
  satellite), the second M u 27…45 over the whole width v −11…23 [SAT].
- **E** (bearing 59°): the garden wing E u 40…75, v −4…12 with the **roof garden** (an oval walk, a white dot: a
  fountain or a skylight [?]) [SAT]; the south bays E u 40…68, v 12…30 (three, stepping) [SAT]; the portal E u 68…82
  [SAT, PHOTO]; the east wing E u 75…91, v −4…12 [SAT]; the pale strip (the lettered wing's top) from E(82, 20.5) to
  E(106, 13.5) [SAT]; the tip: a paved terrace with a planter E u 91…105 inside a curved rim (a low wall or ramp) [SAT],
  the lawn south of the strip; the forecourt E u 67.5…106, v 30…40 [SAT].

## The parts (as built in the blueprint)

Sizes in metres; heights from the photos against the doors and the chimney.

| Group | Part (id) | Size, place | Tags |
|---|---|---|---|
| **W1** round plaza | `plaza-circular` | a 24-sided paved disc, r 16.5, 10 cm over the ground (a pale grid of squares to paint) | [SAT, PHOTO w04] |
| | `pergola-anillo-1…4` | a slatted ring on posts round the south half, r 15–17.8, at 3 m | [PHOTO w04], height [?] |
| **W2** west tower | `torre-oeste` | 12 × 16.5 m, 13 m: the perforated brick block (holes in a scatter on its west and north faces) | [SAT, PHOTO w04, w05] |
| | `boveda-oeste` | 18 × 14 m, a vault across the run, 13 m at the tower rising to 18 m at its east wall | [SAT, PHOTO], heights [?] |
| **W3** batting cages | `jaula-1…3` | three steel roofs on posts, 22 × 4.5 m each, at 4.5 m (the nets are a style's) | [SAT, PHOTO w04; the FAHHO bulletin's cage photo, not saved], height [?] |
| **H1** hall | `nave` | 57 × 19 m, brick walls to 11.5 m, a segmental vault to 15 m (ribbed: a style's) | [SAT, PHOTO w04] |
| **N1** north wings | `ala-norte` (W), `ala-norte-m` (M) | two storeys, 8 m (7.5 m over the bend), along the canal side; strip windows | [SAT, PHOTO w05] |
| | `gradas` | 17 × 7 m of white seating on the roof, 1.2 m | [SAT, PHOTO w04] |
| **T1** Mitras | `mitras-1` | 19.5 × 21.5 m: a 24 m north wall, a quarter vault down to 12 m at the south wall | [SAT, PHOTO w04, w05], heights [PHOTO ±3] |
| | `mitras-2` | 18 × 34 m: 19 m north, down to 11 m south | [SAT, PHOTO w05] |
| **S1** east run | `ala-jardin` + `jardin-azotea` | 35 × 16 m, 6.5 m, its roof a garden | [SAT, PHOTO w05] |
| | `bahia-1…3` | 10, 9, 9 × 18 m, 13, 14, 15 m (stepping up to the portal) | [SAT], form [?] |
| | `ala-este` | 16 × 16 m: 14 m north, a quarter vault down to 10 m south (an arched window in its gable or north face, w01/w02) | [SAT, PHOTO], direction [?] |
| **P1** portal | `portal-pilar-o`, `portal-pilar-e`, `portal-cabeza` | two piers 2.5 m and a head 12–17.5 m over a 9 m opening, 18 m deep | [PHOTO w01, w06] |
| | `portal-cuerpo`, `portal-vidrio` | the lobby behind the arch to 12 m, its glass front 6 m back from the face | [PHOTO w01] |
| | `estatua-pitcher` | a stone pitcher in his wind-up, 2.85 m, on the gravel bed west of the walk | [PHOTO w01, w06] |
| | `ala-letrero` + `sign-salon` | the lettered wing, 25 × 5 m, 5.5 m, from the portal to the tip; "SALÓN DE LA FAMA DEL BEISBOL MEXICANO", 12 × 1.8 m | [SAT, PHOTO w01] |
| **C1** chimney | `chimenea` | 2.6 m square brick stack, 28 m, by the east wing's north-west corner | [PHOTO w01, w02, w04, w05], place [?] |
| **X1** tip | `mirador-punta` | a half-round terrace r 11, 3.2 m, against the east wing's east wall, over the canal | [SAT, PHOTO w05], height [?] |
| **G1** forecourt | `plaza-diamante` | concrete (brick diamonds: a style's inlay), 10 cm, from the portal to the promenade's edge | [SAT, PHOTO w01] |

### What the player does there

Walk round it: along the canal walk under the north wings, across the round plaza under the pergola, past the cages
and up the forecourt to the portal and the statue. No interiors, no climbing (the roofs are not reachable). The
mirador's top is not reached in round 1 (no stair yet: a question).

### The silhouette from the garden

The garden is **1,521 m** to the north-east: well outside the near range, so only the far version is ever seen from
home, small and low behind the tail's trees. What reads: the **chimney** (28 m), the **tallest block's north wall**
(24 m) and the second's (19 m), the long two-storey canal front, all red brick. Budget the far piece small (1–2k
triangles) and keep the chimney in it.

### Not part of this landmark

Gate A8's canopy (the accesos landmark); the canal and the jet pool along the north wall (the park's water); the
promenade to gate A8 and the park's paths (they meet the forecourt); the service drives to the south face; the low rim
wall/ramp round the tip and the canal walk; the cages' nets, the hall's ribs, the perforations, the brick diamonds and
the stones of the gravel bed (styling).

## Still [?], for the user's check

1. **The vaults' direction:** are the Mitras blocks' quarter vaults high on the canal (north) side, curving down to
   the south (as built), or high on the east, curving down west?
2. **The east wing:** the same as the Mitras (high north), or high east with the arched window in its east gable?
3. **The south bays:** plain stepped blocks (as built) or each a little quarter vault?
4. **The tip:** a raised mirador (as built), or a terrace at ground level inside a low wall?
5. **The chimney:** by the east wing (as built), or nearer the roof garden?

## Round 2 (variant L, 2026-10-10): the blueprint set to w01

Styling showed the blueprint wrong against w01 (images/salon/L-vs-w01.png), so these were settled from the photo:

1. **Portal:** piers 1.5 m (from 2.5), the head's underside (the arch's crown) at 14.6 m (from 12) in the 17.5 m block; the
   style's segmental arch springs at 12.6 m between the piers over the full-height glass front (its doors' band and black
   canopy at the foot), its soffit 5.8 m deep.
2. **Lettered wall:** still 5.5 m high and 5 m thick, now starting at the portal's east pier (from E(81.3, 26.6) to E(106, 19.6)), its
   face ~1 m behind the portal's front (it was ~7 m); the letters at 2.4 m; a lawn berm (`berma-letrero`) before it,
   30 cm on the forecourt's edge rising toward the tip.
3. **East wing:** its quarter vault rises to the east (question 2 answered): a tall arched window under the high end in each
   gable (south: w01, w06; canal: w02).
4. **South bays:** 4.5, 5 and 5.5 m (from 13–15), set back to v 12…24 (6 m behind the portal's front), a lawn berm
   (`berma-bahias`, 2.2 m against them) before them to the pitcher's bed: the portal block stands clear (question 3).

Still open: from w01's spot the east wing (E u 75…91) is hidden behind the portal, while w01 shows its arched high end
right of the portal over the lettered wall; it may stand further east toward the tip than the satellite read gave.

## Round 3 (the user's marks, 2026-10-10)

The user marked w01 against a render (images/salon/user-markup-01-portal-lettering.webp): the portal's opening far too
narrow (it spans nearly the whole broad block in w01), and the lettering too small on too short a wall. Re-reading w01
against the satellite settled more than the marks:

1. **The portal faces east-north-east, up the forecourt** (rounds 1–2 had it facing south-south-east). In w01 the
   portal's front and the lettered wall meet in a hollow corner at the north pier, one receding, the other coming toward
   the camera, which a south-facing front continued by the wall can't give; the satellite's diamond walk runs along the
   run from the promenade to the red portal block's east end (u ≈ 80), the lawn wedge north of it before the long pale
   strip (the lettered wing's top, v 13–18.5); from there the chimney and the east wing stand right of the portal over
   the wall, as in w01. The block is now u 63–79, v 14.4–33.2 (18.8 m wide, 17.5 m high: w01 reads it a little wider
   than tall), its piers 1.6 m (8 % each, w01), so the opening is **15.6 m** (it was 11 m); the arch springs at 13.4 m
   and crowns at 15.4 m (w01: a flat segment), the soffit 7.8 m deep to the glass front 8 m back. The north pier stands
   behind the lettered wall's face, so the wall's face runs on under the arch as the north reveal (its tall dark door,
   w01). The glass front got w01's **strong mezzanine transom** at 7.6 m (a deep dark band, the user's bar), lighter
   transoms at 4.5 and 11.2 m, six black mullions up to the arch, the canopy over the doors at 3.8 m.
2. **The lettered wing** runs along the run from the portal's north pier to the tip (u 79–106, v 11.5–16), 7.5 m high;
   the letters are a 15 × 2.8 m print (two lines, about as long as the portal is wide), 1.6–4.4 m up, starting 1.8 m
   past the pier; a lawn berm before it from 11 m past the portal to the promenade, the walk south of it.
3. **The east wing** keeps its quarter vault rising east but runs on to u 99 (the satellite's red vault is u 75–91; w01
   puts the arched high end 20 m east of the portal's front), 8.6 m at its foot over the wall to 15 m at its high east
   wall, which carries w01's big segmental arched window (10 m); the canal gable keeps w02's tall arched window, the
   south gable is plain over the wall. The mirador moved east with it (centre E(99, 6), r 6).
4. **The south bays** are 13, 14 and 15 m again (round 1): round 2 lowered them only because w01 seemed to show nothing
   west of the portal's front; with the portal facing the forecourt they stand behind it from there, and the satellite's
   shadows and w05's tall block behind the roof garden say they're tall. A link block (7 m) fills the slot between the
   garden wing and the portal's north pier.
5. The forecourt runs from the glass under the arch out to the promenade; the pitcher's bed of grey stones lies under the
   arch along the south pier and out along the walk's south side, the statue on it 1.6 m out from the front.

The re-shot pair is `L-vs-w01.png` (camera E(104, 1.6, 36) → E(80, 0.2, 16), fov 102, the stage's view 1 now from there);
the marked spots close: `L-r3-portal.png`, `L-r3-lettering.png`. The user's old camera (south-west of the old portal)
now looks at the portal block's south side.

Still open: w01's lettered wall reads nearly parallel to the picture while the portal's front recedes hard, so the
corner may be wider than the right angle built here, or the wall's top may fall toward the tip (the cycad on the berm
makes the wall look only 2–3 m high at w01's right edge); a photo from the forecourt's east end or along the wall would
settle it. The east wing's extra 8 m east is w01's against the satellite's.
