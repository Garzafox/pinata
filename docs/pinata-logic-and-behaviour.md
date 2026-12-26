# Piñata logic and behaviour

How the piñatas out in the park think and act, how the player catches them, and the garden they live in. It covers
step 3 of the build order in [`game-vision.md`](game-vision.md) §4, card catching, and whatever it needs from steps 2
and 4, the garden and companions. Nothing here is final. This first version records the user's thoughts as given
(2026-09-29). The design is settled in the grilling rounds, and each decision is added below as it's made.

1. [The user's thoughts](#1-the-users-thoughts)
2. [Decisions](#2-decisions)
3. [Later: alebrijes the player breeds](#3-later-alebrijes-the-player-breeds)
4. [Open questions](#4-open-questions)

## 1. The user's thoughts

**Roaming and catching.** Piñatas roam the park freely. You catch one either by **giving it food** or by **fighting
it**.

**Brains.** The behaviour needs either a **state machine** or **behaviour trees**. AI models were considered (the user
named "jev" and "laya", probably JEPA and LLaMA) but they're likely overkill.

**Shared base logic.** All the animals should share some base logic, though it isn't yet clear how that plays out.

**Stats.** Pokémon has speed, attack, defence, health, special attack and special defence. The piñatas need something
different but similar: stats that decide whether a piñata **flees**, **attacks**, or **stays put and waits for more
information** before deciding. The stats should affect how a piñata behaves on the map, not only in a fight.

**Differences between kinds.** Maybe every kind of piñata starts from the same stats, and each kind adds or subtracts
a percentage to make it different.

**Reproduction.** If piñatas reproduce, a child could inherit some percentage from each parent plus some randomness
(±%). Or there could be a small chance of a **mutation** that makes it different from its parents.

**Player-made alebrijes (later).** Players might make their own piñatas or alebrijes by combining different animals.
That would need an AI pipeline that calls the `pinata-animal` skill to produce the result, so it comes later.

## 2. Decisions

**Round 1 (2026-09-29).**

1. **How a piñata decides: utility scoring, with a small state machine underneath.** Each option (flee, attack, wait
   and watch, come closer, eat, wander…) gets a score from the piñata's stats and what it notices, and the best score
   wins. A small state machine drives the body: which clip plays and how it moves. The deciding part sits behind one
   interface (the strategy pattern), so a plain state machine or a behaviour tree can be tried in its place on the same
   piñata, with the same senses and the same body, and switched live. **The one that feels best wins.** A debug panel
   shows the chosen piñata's state, each option's score, what it notices and a log of its transitions with the reason
   for each.
2. **Stats come in two groups.** **Temperament** decides how it acts on the map (for example boldness, curiosity,
   aggression, sociability, appetite). **Body** decides how it fights (for example health, speed, strength,
   toughness). About 4–5 each, and every stat must show on the map. The list may change.
3. **Each kind has its own base stats, and each individual varies around its kind** by ±%. Kinds differ a lot and
   individuals differ a little.
4. **Food or a fight only makes a piñata catchable. A card seals the catch.** The card you win goes into your deck.
   From the deck you can **summon up to X of your piñatas** to help you catch, and later to do tasks still to be
   defined.
5. **The gardener fights or befriends alone at first.** As they catch piñatas, they can summon them to help.
6. **Every individual carries genes from day one. Breeding comes later.** Mutations reuse the colour and shape
   variants already built (the rana's A–D, the mono's palettes, the jirafa's coats…).

**Round 2 (2026-09-29).**

7. **What a piñata notices, first version:** how far you are, how fast you're coming, what you're holding, and others
   of its kind panicking (herds flee together). Perception is a strategy too, so a sight cone and sneaking can replace
   the all-round sense later without touching the brains.
8. **Trust is remembered, and news travels only through witnesses.** Each individual keeps a saved trust in the player.
   Feeding raises it and hitting lowers it. Others change their trust only if they **saw it happen**, or if a piñata
   that escaped **tells them** afterwards, as crows do. That takes two communication stats: **within its kind** (how
   far and how readily news spreads in its own kind) and **between kinds** (whether it heeds other kinds' alarms, and
   passes them on, as real mammals heed birds' alarm calls).
9. **Fighting:** at low health a piñata is **dazed** for a few seconds, which is the moment to throw a card. At zero it
   **bursts** into candy and is lost. Both the health that dazes it and how long the daze lasts differ by kind.
10. **Food comes from the garden and from the park.** Each kind has its favourites.
11. **The cards are Lotería.** They may become a deck of our own in Lotería's look if the arena later needs more
    structure (rarities, families).
12. **Blank cards are limited.** You buy them with candy, and later perhaps make them in the garden. A card played
    while the window is open always catches.
13. **Piñatas appear in a ring around the player**, from each kind's habitat (the lake, the woods, open lawn, paths)
    and its hours. The ones you've dealt with are remembered and come back. Rare named ones that always live somewhere
    come later. On a phone, **10–15 animated piñatas** near you at most, and far away only the ones that matter are
    simulated.
14. **The first version:** the **conejo**, the **gallo** and the **venado**, in the north-west meadow by the plot. It
    covers roaming, reacting, feeding or fighting, the card catch and the debug panel. Summoning comes in the version
    after. **Every kind has a value for every stat** in both groups, temperament and body alike, and each individual
    varies ±% around it, plus mutations. "A timid conejo" only means its base boldness is low.

**Round 3 (2026-09-29).**

15. **The stats.** Temperament: **boldness** (fear versus standing its ground), **curiosity** (comes to look or ignores
    you), **aggression** (attacks when threatened, or unprovoked), **sociability** (keeps to a herd; how far and how
    readily news spreads within its kind), **vigilance** (how early it notices you; whether it heeds and passes on other
    kinds' alarms), **appetite** (how much food wins it over). Body: **health**, **speed**, **strength**, **toughness**.
    Two catching values per kind, tuned by hand: the **health that dazes it** and **how long the daze lasts**.
16. **News is kept per kind and per area of the park** ("the rabbits by the lake are wary of you"). Witnesses and gossip
    change it, newly appearing piñatas start from it, and it fades back to neutral over days. The individuals you've
    met also keep their own trust.
17. **Cheaper from afar:** in the first version, bones posed less often at a distance and simpler meshes (from
    `paper/simplify.ts`) at two or three levels. Vertex-animation textures come when crowds matter (herds, the night).
    Impostors like the trees' only past about 80 m. Every level is measured in the performance panel.
18. **The gardener fights with the piñata bat**, at close range, with a slingshot later. A piñata's hit knocks them back
    and makes them drop the food they hold. The gardener has health, and at zero they faint and wake up at the garden.
19. **Candy buys cards and seeds at a papelería stall in the park**, run by one of the humans and built with the
    building kit.
20. **Feeding:** hold the food out, and it comes if its curiosity and appetite beat its fear; eating from your hand
    raises trust most. Or throw it and step back, which is safer for timid kinds but raises trust less. A piñata is
    catchable once its trust passes its kind's threshold, which takes one visit or several depending on its appetite and
    boldness.

**Round 4 (2026-09-29).**

21. **Attacks come from a shared library of moves**, each tuned per kind: a wind-up you can read, the hit, then a
    recovery that gives you an opening. **Each kind has one or two moves**, and more are added only if play calls for
    them. If long wind-ups make fights too easy, piñatas can **call for help** from others rather than get more moves.
    Summoned piñatas will use the same library, and perhaps the arena's cards will too.
22. **The gardener's health is shown in hearts**, with numbers underneath for tuning. Damage = the move's power × the
    attacker's strength.
23. **A piñata attacks** when aggression × how threatened it feels × its remaining health beats its fear. It feels
    threatened when you come fast, hit it, or hit one of its herd. Some kinds also **defend a territory**, a radius per
    kind (0 for none). Territories are left open to grow: a kind might wander for a while and then settle, or some of a
    group might leave and start a new one elsewhere.
24. **The gardener dodges**: a short dash with a moment where they can't be hit, one button on a phone. Blocking later.
25. **Both types and effects.** Types give strengths and weaknesses. Moves carry effects: knockback, stun, poison over
    time, slowing, knocking down.
26. **The first version's moves.** The **gallo**: a peck flurry (½ heart each) and a flying spur kick (a leap with a
    short flap, 1 heart, knockback); territorial. The **venado**: the buck charges with his antlers (a long wind-up with
    his head lowered, 1½ hearts, a big knockback), the doe rears and strikes with her forelegs (1 heart); neither
    territorial. The **conejo**: a back kick only when cornered (½ heart, knockback), otherwise it flees. All three
    also need **run**, **hit reaction**, **dazed** and **burst** clips, which the `pinata-animal` skill makes one kind
    at a time.

**Round 5 (2026-09-29).**

27. **Types are habitats**, and the list stays open: *agua* (the lake, the canal), *bosque* (the woods), *pradera* (open
    lawn), *cielo* (flyers), *piedra* (the steelworks, the ruins). More come as the map grows: ice (Fundidora's ice
    rink), fossils (the dinosaur bones at the children's museum), a desert. Types are data, never a fixed enum. **Each
    kind gets its type label in the first version.** The table of strengths and weaknesses comes when summoned piñatas
    first fight wild ones.
28. **The night's bad piñatas are turned by spicy candy**, a Mexican take instead of Viva Piñata's sour ones. The
    spicy-candy state is its own type, strong at night and weak at dawn. Its name is still to be chosen.
29. **Calling for help is in the first version, for the gallo:** he crows (the clip exists) and gallos within earshot
    come. Earshot is set by sociability. Other kinds come too if their between-kinds communication is high enough. The
    conejo's call is the herd fleeing together (decision 7).
30. **Territories are fixed in the first version**, but each one is an object in its area of the park (a centre, a
    radius, the group that owns it), kept like the news in decision 16. That way they can later grow, move or split
    once there's a population over time (days, breeding).

**Built (part 1):** the brain, senses, body, herd alarms and population, with the debug panel, on
`/prototype/parque?fauna=1` (`?brain=fsm` for the state machine); code in `src/pinata/prototype/fauna/`, tests with
`pnpm test:fauna`. Plan: `superpowers/plans/2026-09-29-wild-pinatas-brain.md`.

**Seen in the browser (2026-09-29):** conejos walked at watch from 11–13 m and flee once you're closer, running about 12 m before turning to watch; a gallo outside its territory only watches, even at 4 m, and startled it runs at you and stops at 1.1 m; a doe held food comes to 1.2 m; the state machine gives the same reactions by its rules. **Too heavy for now (measured before culling):** with every piñata drawn, even behind the camera, 15 piñatas and the gardener were 634k of the park's ~718k triangles on a desktop with 121–124 draw calls, and 12 on a phone 462k of 532k, against a budget of ~300k triangles and ~120 calls. Piñatas more than 60 m off or off-screen are no longer drawn, under their own perf row (`fauna`). **Re-measured with culling** (walking through the herds for 30 s): at most 6 piñatas drawn at once, about 35k triangles each; on a desktop the park peaks at 395k triangles and 113 draw calls (317k and 84 at rest, piñatas up to 210k), and in phone emulation (12 piñatas) at 360k and 101 (237k and 65 at rest, piñatas up to 217k), 74+ fps on the desktop's GPU. Draw calls are within budget; triangles still peak ~20–30% over it, so the lighter far piñatas (plan 4's level-of-detail half) are still worth doing, but no longer urgent. **With the three levels** (2026-10-17, fauna/lod.ts: the full body to ~16 m, a mid index to ~25 m, a far one beyond, the outline flaps gone past 35 m, on a 1280×800 canvas at 2×; scripts/pinata/lod-shots.mjs has the sheets, today's look beside each level, and the walk-away strips that follow one piñata through its switches). One piñata drawn alone at a forced level, with its eyes, cards and flaps (the ledger's main pass for one frame), at levels 0 / 1 / 2: the conejo 35.8k / 19.7k / 15.2k triangles (7 / 7 / 6 calls), the gallo 23.6k / 13.9k / 7.1k (8 / 8 / 7), the venado 22.5k / 13.2k / 6.0k (7 / 7 / 6), the monarca 24.4k / 15.6k / 8.1k (9 / 9 / 7), the cerdo 20.6k / 16.6k / 7.0k (6 / 6 / 5), the ajolote 32.2k / 14.1k / 9.5k (10 / 10 / 9) and the tortuga 24.6k / 16.1k / 8.6k (10 / 10 / 9), within about 2k from one piñata of a kind to the next (a pose hides different parts); the far level draws one call fewer (the outline flaps are one instanced mesh; the cards stay), the monarca two (its ruff and its tufts are two). **Walking through the herds for 30 s** (`?fauna=1`, every frame drawn twice, as today and with the levels; the perf ledger's `fauna` row, main pass; two runs, the herds differ between loads): the mean went from 76–115k to 38–58k triangles and the peak from 120–182k to 89–123k, with 7–12 piñatas drawn; the calls (23–39 mean, 35–59 peak) stay, bar the flaps'. At rest it went from 18–67k to 5–19k. The peak falls the least because the piñatas that set it stand within 16 m, which the levels leave as they were. In phone emulation (393×852 at 3×, a thinner herd, 2 drawn on average) the mean went from 35k to 19k and the peak stayed at 72–74k. The bench (`?bench=1&fauna=1`; meadow, to Nave Lewis, to the lake, fly-over, cluster) went from 214k / 318k / 324k / 146k / 278k to 186k / 304k / 316k / 145k / 258k (re-run 2026-10-17 on the fixed build), and the `fauna` row's mean in those phases from 45k / 21k / 20k / 0 / 32k to 14k / 6k / 12k / 0 / 13k (peaks 119k / 84k / 77k / 32k / 149k to 37k / 21k / 53k / 22k / 47k). The herds differ between loads (a first run, with 3 to 9 piñatas drawn, had the means going from 43k / 50k / 36k / 0 / 29k to 14k / 14k / 17k / 0 / 18k), so the piñatas are about 6–14k of a 304–316k frame: the two walks stay at or over the 300k target because of the buildings, trees and the shadow pass, which no level of a piñata can bring down. What a far piñata still draws is its eyes (about 7k per conejo), its cards (4.5k) and its nose, which the levels leave as they are: that is #56 and #58, not this.

**The user's first feel (2026-09-29):** no clear difference between the utility brain and the state machine yet. Hard to judge while the gardener can't be hurt and has no food to gather; the comparison waits for feeding (plan 2) and fighting (plan 3).

### Part 2: feeding, trust and the card catch

**Round 1 (2026-09-29).**

31. **Food comes from the park and from your own garden.** You gather it in the park: fruit and seeds under the
    trees, greens on the lawns. And the jardín's editing (sculpting, planting, placing pieces) comes into the park's
    plot, so you grow food there too.
32. **Each kind's foods.** The conejo: trébol and greens from the lawns (favourite), zanahoria later from the garden.
    The gallo: maíz from the plot's comedero (favourite; the preset plot gains one), semillas from the palo verde's
    pods. The venado: bellotas under the encinos (favourite), tunas from the nopales (the nopal gets separate, pickable
    tunas). Each kind has one favourite (trust twice as fast), one or two it will eat, and foods it ignores. The foods
    are papercraft, reusing the árboles page's fruit (acorn, pod, anacahuita berries, sabino cone).
33. **Picking up:** pickups lie on the ground and you pick them with a tap or key, and you can shake a tree or bush to
    drop more (the árboles page's falling, rolling and pick-up motion). The gardener gains the animations this needs.
34. **A full inventory screen** holds your foods and cards (no hotbar).
35. **Trust runs 0–100 and 100 is catchable.** Each bite adds its kind's base amount scaled by appetite, twice as much
    for its favourite, twice again from your hand than from the ground. Boldness decides how close it dares come: a
    timid piñata eats only thrown food at first, and from your hand once trust passes about 50. Scaring it costs
    trust; hitting it (part 3) costs a lot. The numbers are tuned in the panel, which gains a trust bar.
36. **Cards before candy:** you start with 5 blank cards and find more now and then in the park. Candy and buying
    come later.
37. **A caught piñata** folds into its Lotería card in your deck, and also comes to live in your plot.
38. **Saving is in the browser.**

**Round 2 (2026-09-29).**

39. **The save is in IndexedDB**, through a small wrapper of our own (no dependency): one store, each part of the save
    (bag, deck, remembered piñatas, areas, later the garden) under its own key, written in batches every few seconds,
    loaded before the piñatas appear. The outfit stays in local storage.
40. **Part 2 is split.** 2a: feeding, trust and the catch, with food gathered in the park and a comedero added to the
    preset plot; a caught piñata goes to your deck. 2b: the garden in the park (planting, harvesting), and caught
    piñatas come to live in your plot.
41. **The park's day runs on its own:** 24 real minutes a game day, a day count in the save; the slider and the
    dusk/dawn buttons still jump it.
42. **What's in your hand:** a small chip on screen shows it and how many; tapping it (or I) opens the inventory to
    choose; a key or a swipe on the chip cycles through the foods you carry.
43. **Offering and throwing:** new gardener clips (pick up, shake a tree, offer, throw). E picks up or shakes what
    you're next to, holding R offers (the arm stays out while held, the food in the right hand), G throws 3–5 m ahead;
    on a phone the three are buttons by the chip.
44. **Remembered piñatas:** any you've fed, scared or hit, up to about 60, saved with their genes, trust and home, and
    put back in their area before new ones appear.
45. **Areas are 128 m squares** (about 60 over the park), each with a reputation per kind (−100 to +100) that only
    witnesses and gossip change; new piñatas there start at half of it; it fades 20% toward 0 each game day. Named
    zones can be layered on later.
46. **Pickups:** 0–3 fruit under each tree of the right kind, placed the same way every time, back at dawn; shaking a
    tree drops up to 3 more once a day; trébol in patches on the lawns; two blank cards per area per day (one of
    all of them 15 to 40 m from the garden), standing, turning and glowing, on open ground near the paths, with a mark
    at the screen edge toward a card within 40 m that is off the screen. All instanced.
47. **Collisions:** trees get trunks the gardener and the piñatas can't walk through (and a hit box, for shaking now
    and the bat later); piñatas can't walk through each other or the gardener.

**Round 3 (2026-09-29).**

48. **Trunks are solid, piñatas soft:** the gardener slides round trunks; the gardener and piñatas nudge each other
    aside, piñatas give way to each other, and a big one shoves a small one more than the reverse. Knockback from a
    charge comes with fighting (part 3).
49. **At 100 trust a piñata is tame:** hearts over it, it follows you at about 2 m and no longer flees. With a blank
    card in your hand, E next to it (a button on a phone) throws the card: it folds into its Lotería card, which flies
    back to your deck. The window lasts while its trust holds; scaring it closes it; walked away from, it follows until
    it loses sight of you.
50. **The Lotería card:** a number per kind (fixed, like real Lotería, clear of the traditional deck's numbers), its
    name in Spanish (*El Conejo*, *La Cierva*) and a portrait of that individual, rendered from its own model so its
    colours and future mutations show. The deck is a tab of the inventory: a grid of cards; tapping one shows its genes
    and when and where it was caught.
51. **Eating:** from your hand it comes to 1.2 m and takes a bite every ~1.5 s, each bite one food from your hand; a
    thrown food stays where it lands until the nearest interested piñata eats it whole, or the day ends; others of its
    kind nearby notice, and the sociable ones crowd in.
52. **Witnesses when you feed:** a piñata that sees you feed one of its kind gains 25% of that trust, one that sees you
    scare one loses 25%, the area's reputation moves the same way, and one that fled tells the others it meets, by its
    sociability.
53. **Trust in the world:** a small heart meter under a piñata's label while you hold food nearby or it's selected;
    exact numbers in the panel.
54. **The comedero** fills with maíz at dawn; E beside it takes 3 maíz until it's empty for the day; gallos come to
    peck at it on their own.

**Built (part 2a-1):** trust, feeding, pickups, the tame state and the card catch in the simulation, the save
(IndexedDB, `pinata-partida`), the running day and solid trunks, driven from the debug panel on
`/prototype/parque?fauna=1` until part 2a-2's controls; plan `superpowers/plans/2026-09-29-wild-pinatas-feeding-core.md`.

**Seen in the browser (2026-09-30):** shaking six palo verdes and picking up gave 15 seed pods; held out by the gallos,
they were all eaten within 12 s and one gallo went tame (several gallos bite, and each takes a witness's share of the
others' bites — fast, to tune); the tame gallo kept 2–3.5 m behind through a 14 m walk, and the card caught it as El
Gallo (56); a reload kept the bag, the deck and the hour; a trunk stops the gardener walking straight at it (it slides
past at an angle); a tree shakes once a day, again after Next day; Reset save starts a new game. 75 fps, 326k
triangles and 82 draw calls with 30 markers showing; `?bench=1` still finishes at 72–75 fps in every phase.

**Known limits, for later:** gossip passed on at a later meeting (only witnesses lose trust); the sociable crowding in
round food is only the food's pull; food on the ground isn't saved; one tab at a time (two tabs overwrite each other's
save); a tame piñata can't be scared (it never flees), so only a hit closes its window; the gardener stops dead walking
straight into a trunk rather than sliding round it.

**Built (part 2a-2):** the gardener's hands on screen. Her pick, shake, offer and throw clips (`humano/pose.ts`); E (the
useful thing within reach), R held (hold the food out), G (throw it), Q (the next thing in the bag) and I (the
inventory), with the chip at the bottom middle and E / R / G buttons beside it for a phone; the inventory, with the bag
and the Lotería deck, each card with the caught piñata's portrait (rendered once from its own model, kept with the
deck) and its temperament; pickups, food on the ground and everything in flight drawn as papercraft pieces, and the item
in hand carried by the hand bone; the card fold (the caught piñata becomes a card that rises, turns and flies to the
hand); the heart meter under a label while food is held near it or it's selected; the plot's comedero (3 maíz a day,
put back each dawn) and the nopal's tunas; plan `superpowers/plans/2026-09-30-wild-pinatas-hands.md`.

**Seen in the browser (2026-09-30, headless Chrome on the Mac's GPU at 1280×800, with one E press checked in the Browser
pane):** E by the plot's nopal picked a tuna off the pads (the chip's count went up, the pieces hang on the pads and
vanish as they're taken); Q put it in the hand and it sits at the right hand; E by the comedero took 3 maíz and Next
day put them back; a gallo put 4 m from the comedero walked up and ate its three bites; E under the encino shook 1
bellota down, the next E picked it up, and the next two said "Already shaken today"; R held near a gallo with maíz had
it eat all three (trust 0 to 17); G threw the bellota to land exactly 4 m ahead; with the gallo's trust set to 100 by a
dev handle (taming by hand takes days), Q to the blank card and E threw it: "Caught: El Gallo", the card rose and flew
to the hand, and the deck showed it, portrait and all (within 6 s; the frames' longest gap over those 6 s was 33 ms, though
the perf panel showed a 674 ms worst frame once, around a catch, while screenshots were also being taken), with its
genes on tap. The panel has no stand-in buttons. No console errors or page errors in any run. A
phone (375×812, touch): E, R, G and the chip tap, the bag fits (351 px wide) and the deck opens. 60 fps (the display's
cap) in every case; the park at the plot with the pickups drawn was 360–395k triangles and 108–125 draw calls, after a
catch 366–397k and 118–137, under the encino 350k and 93; `?bench=1` finishes in 2 minutes at 60 fps in every phase, at
153–311k triangles and 61–104 calls, and with `&fauna=1` 267–371k and 85–120. **Found and fixed in it:** on a touch
screen the chip's tap opened the bag and the same tap's click, aimed at the bag's backdrop, closed it; the bag now
opens on the click. **Found and fixed after review:** a message shows once and stays gone; R lets go when the window
loses focus or the page is hidden (so the gardener can't stay frozen in the offer pose); the hands sit above the day
panel on phones and tablets (up to 1024 px wide), where the panel's right edge and the row would otherwise overlap; and
in a landmark zone, where the zone carries the gardener, a hand action's clock still runs, so a one-shot ends and E / G
work there, and the held item follows the hand.

**Known limits (2a-2):** inside a landmark zone the hand clips don't show (the actions still work); the comedero's maíz
isn't drawn (the trough always looks full); a card's details lack where it was caught; the portraits are saved inside
the deck, to split out before decks grow.

### Part 2b: the garden in the park

**Round 1 (2026-09-30).**

55. **What 2b covers.** The jardín's editing (sculpting, planting, placing the pieces that exist) comes into the park's
    plot, with crops, harvesting and piñatas living there. Expanding the plot, new objects and the house wait for
    step 2's growing the garden ([`game-vision.md`](game-vision.md) §4), which depends on where objects come from.
56. **The preset plot is your starting layout.** The first time you play you get today's preset; after that the plot
    comes from the save (the `'garden'` key decision 39 reserved), and Reset save gives the preset back.
57. **Crops:** zanahoria (the conejo's garden food), maíz (more than the comedero's 3 a day) and cempasúchil (the
    flower the attract loop runs on). Trébol stays a lawn pickup; tree and nopal fruit keep coming from placed pieces.
    More crops come with growing the garden.
58. **Seeds:** you start with some, each harvest gives seeds back, and seed pouches are found in the park. Buying them
    can come with the NPC vendors (step 6).
59. **Piñatas living in the plot have garden wants and a mood.** They are tame, wander the plot, and eat from it. One
    whose wants go unmet turns unhappy and, if it stays unhappy long enough, leaves. Other piñatas can kill one that
    lives in the plot. Keeping it as its card instead takes it out of the plot: to bring it along, or to keep it safe.
60. **The jardín's attract loop comes to the park,** and a piñata that moves in by attraction gets its Lotería card too,
    so the deck is the whole collection. **Levels** gate who is attracted and they must stay to count, and visitors no
    longer all come at once (the jardín's is too easy).
61. **The `/prototype/jardin` page stays as a sandbox** for trying pieces and ground looks, on the same garden code as
    the park (no copies). The park is the game.

**Round 2 (2026-09-30).**

62. **Card or garden.** A new catch goes into the deck. From the deck screen, a card is sent to the garden while you're
    in or near the plot (it steps out of its card into the plot); E with an empty hand next to a resident (a button on
    a phone) folds it back into its card.
63. **Wants of the wild kinds** in the garden: the **conejo** wants a zanahoria patch (2 or more planted), dug ground for
    a burrow (1 m²) and cover (a tree or a nopal near it); the **venado** 2 trees, open flat ground (6 m²) and water (a
    pond of 1 m² or more); the **gallo** keeps its visitor wants (a comedero, a tree, 2 nopales). All are checked by the
    jardín's garden facts (`jardin/facts.ts`).
64. **Mood and leaving.** A resident with unmet wants is unhappy (a sad face, in its panel); after 2 game days unhappy
    it leaves: it walks out of the plot and is wild again, a remembered piñata back in its old area with trust 50, and
    its card turns back into a blank card.
65. **Rivals and killing.** Rivalries are recorded now: in 2b a rival in the plot only lowers mood (an unmet "no rival"
    want). The attacks come with fighting (part 3) and the night's raids with step 7. A piñata killed while living in
    the plot bursts into candy and is gone, card and all, which is why keeping it as a card keeps it safe; whether
    companions faint instead is part 3's decision.
66. **The gardener has levels.** Experience comes from harvesting, a visitor moving in, catching, taming, a resident's
    wants met, and (part 3) defeating piñatas in fights. Each level lets one new kind be attracted. Wild catching is
    open from the start; wild piñatas have **levels** of their own that raise their body stats, so the hard ones are
    hard to tame and fight.
67. **Visitors one at a time:** at most one visitor in the plot; each kind that has noticed the garden gets one chance a
    game day.
68. **Crop timing and yield** (no watering in 2b), tuned in the panel: zanahoria 2 game days, 3 zanahorias and 1–2
    seeds; maíz 3 days, 4 maíz and 1–2 seeds; cempasúchil 1 day to bloom, then it stays in bloom, and harvesting it
    gives seeds but takes the flower. A harvested tile is bare soil again.
69. **Sowing and harvesting are done by hand in walk mode:** with seeds in the hand, E on a free tile of the plot sows
    (a new kneel-and-sow clip); E beside a ripe crop harvests (the pick clip). Edit mode is for shaping the land and
    placing pieces.
70. **Edit mode in the park:** B switches between walking and editing while the gardener is in or near the plot; the
    camera becomes the jardín's orbit camera over the plot; the jardín's keys (E raise, Q dig, F flatten, G smooth, T / C
    walls, X remove, R rotate, 1–4 pieces) apply there, and the hands' keys are off, so the two never clash. Pieces are
    free and unlimited in 2b; costs come with growing the garden.
71. **Wild piñatas come for ripe crops:** it costs you crops, and it's also a way wild ones come to you to be fed and
    tamed. A fence or a guard can come with growing the garden.
72. **Game time only runs while you play.** The save keeps the day and hour, so crops and moods wait while you're away.
    Catching up from the real clock can be decided later.

**Round 3 (2026-09-30).**

73. **Levels unlock garden kinds only,** one per level: 1 the monarca, 2 the gallo, 3 the cerdo, 4 the tortuga, 5 the
    ajolote (it needs a monarca living there). Conejos and venados come to the plot only by being caught, or as wild
    raiders after your crops. New garden and wild kinds are added over time, each on its side.
74. **A wild piñata's level** comes from both its distance from your plot and your gardener level (decision 80 has the
    rule). Each level adds about 10% to its body stats (attack, health, speed) and takes about 8% off the trust each bite
    gives. It shows on its label ("Nv 3"), in the panel and on its card, and a caught piñata keeps it (companions
    levelling up is step 4).
75. **A visit lasts half a game day** (12 real minutes), with its wants in the want chip, then the visitor leaves and
    may come back another day.
76. **Residents eat from the garden:** each eats one of its foods a day from the plot (the comedero, a ripe crop, food
    you throw down), and being fed is one of its wants. The garden kinds without a food list get simple ones: nectar
    from blooms for the monarca, pond and bank food that's always there for the ajolote and the tortuga.
77. **At most 8 piñatas live in the plot** (phones, and room); a bigger plot raises it. More than one of a kind is
    allowed. Breeding (Viva Piñata's romance) comes later.
78. **Seeds to start and to find:** 5 zanahoria, 5 maíz and 3 cempasúchil seeds in the starting bag; about one seed
    pouch per area per day in the park, its seed chosen at random, more likely in higher-level areas.
79. **How a resident shows:** a mood face by its label (happy, fine, unhappy) and, near it, the chip of its unmet
    wants; its panel has the wants as a checklist, the days left before it leaves, its level and genes, and **Guardar en
    baraja** (fold it back into its card); a toast warns a day before one leaves.

**Round 4 (2026-09-30).**

80. **The wild level rule:** level = 1 + (gardener level − 1) + ⌊distance from the plot ÷ 300 m⌋ + a random −3 to +3,
    at least 1. Near home they match you; the park's far corners are about 4 above you, give or take 3. Both divisors
    are in the panel.
81. **Rivals:** gallo and gallo (two roosters), venado bucks (two does, or a doe and a buck, are fine), and cerdo and
    conejo (it churns the ground the conejo burrows in). Everyone else gets along.
82. **Raiders:** by day, while a crop it eats is ripe (zanahoria for the conejo, maíz for the gallo), a wild piñata of
    that kind within about 60 m may come, one raider at a time. It walks in, eats one ripe crop and leaves, and while
    it's there it's a wild piñata like any other (feed it, tame it, catch it). Residents don't react until fighting
    (part 3). A toast: "¡Un conejo se come tus zanahorias!"
83. **Residents sleep:** at dusk they go back to a home spot in the plot (a haunt of their kind) and sleep until dawn;
    eating and mood are counted at dawn.
84. **Levelling up:** a thin experience bar by the day panel, a toast at a new level ("Nivel 3 — el cerdo puede visitar
    tu jardín"), and the level in the inventory. Experience (tuned in the panel): harvest 5, taming 10, a resident's
    wants met for a day 5, a catch 25, a move-in 40, a win in a fight 15 (part 3). Level n needs 100 × n.
85. **2b is split into three plans,** each playable on its own and ending with a browser check. **2b-1, the plot and
    crops:** the jardín's editing in the park (B, the orbit camera, brushes and pieces), the garden saved and reset,
    sowing, growing and harvesting, seeds and seed pouches. **2b-2, residents:** cards sent to the garden and folded
    back, wants, mood, eating and leaving, rivals as mood, the cap, sleep, the panel and the chip, and the attract loop
    with its visitor a day. **2b-3, levels and raiders:** the gardener's experience and levels, levels gating
    attraction, wild levels with their stats and slower trust, and raiders.

**Filled in when writing it up** (the user's to change): the garden kinds' Lotería numbers follow the wild ones (55
El Conejo, 56 El Gallo, 57 El Venado / La Cierva): 58 La Monarca, 59 El Cerdo / La Cerda, 60 El Ajolote, 61 La Tortuga;
an attracted gallo is 56 like a caught one. An attracted piñata's genes are rolled from its kind's base when it moves
in, the way a wild one's are, so its card shows real stats. The `'garden'` save holds the ground's height changes, the
pieces, the crops, the residents, the visitors' state, and the level and experience.

**Built (part 2b-1):** the jardín's editing in the park's plot (B near it, the tools across the top, the camera over the
plot); the garden in the save, with Reset giving the preset back; zanahoria, maíz and cempasúchil sown and harvested by
hand with the kneel-and-sow clip; seeds to start with and a pouch of seeds an area a day; the jardín sandbox on the same
code (the editor, the pieces and the crops are shared); and this plan's path from the garden model to the park.

**Seen in the browser (2026-09-30, headless Chrome on the GPU, 1280×800, `?fauna=1`):** the bag started at 5 zanahoria,
5 maíz and 3 cempasúchil seeds; B 40 m from the plot said "Walk to your garden to edit it", and near it showed the
tools and the plot camera and hid the hands; T and F only chose the Tierra and Aplanar tools (the clock ran on, no dusk,
no flying). A tree placed casts its shadow at once, Q held and dragged dug a second pond, a nopal placed had tunas that
E picked, and the comedero moved with its maíz (what maíz is left in it is kept even when it is taken off the plot and
placed again). The tree, the dug soil, the moved pieces and the crops came back after
a reload, and Reset save gave the preset (six pieces, no crops). Sowing knelt and made a mound ("Sowed zanahoria", the
seeds 5 to 4); after Next day three times at 13:00 the cempasúchil bloomed, the maíz stood with its stalk and the
zanahoria showed a small orange shoulder in its tuft (it is small and green against the grass); E harvested 3
zanahorias with a seed, 4 maíz with 2 seeds and the cempasúchil's 2 seeds. A seed pouch lay 143 m out on the lawn and E
picked it. On a 375 px phone the bar's button entered editing, the tools scrolled sideways, a tap on a tile placed a
tree, and the bag of ten kinds fit in two columns without scrolling. Perf: 60 fps throughout; the plot in view at
the start 368k triangles and 113 draw calls with the perf panel open; `?bench=1` finished (meadow 60 fps, 269k
triangles, 85 calls; to Nave Lewis 60 fps, 366k, 119; to the lake 60 fps, 329k, 103; fly-over 60 fps, 202k, 104; the
worst frame 37 ms). Left for later: on a phone the Piñatas panel covers the garden bar (only the button's edge shows),
as on an 800 px window; the maíz's ear is hard to see at walking distance; picking up a seed pouch says "Picked up
semillaZanahoria" (the item key, not its name).

**Built (part 2b-2):** the registry of every piñata with a card (58–61: the monarca, cerdo, ajolote and tortuga beside the
wild three), the garden's life (up to 8 residents, each eating one of its foods each new day, a mood of happy, fine or
unhappy from its wants, its meal and its rivals, leaving after two unhappy days with a warning the day before, and one
visitor a day that moves in, with a card of its own, once the garden has what it wants), E with an empty hand and the
deck to fold a resident back into its card or send one out, a resident's details (mood, wants, food, rivals, days left,
genes), the shared way of getting about (`jardin/wander.ts`, for the jardín's visitors and the park's residents alike)
and this plan's path from the registry to the park.

**Seen in the browser (2026-09-30, the Browser pane at 778×874 and at 375×812, `?fauna=1`, a fresh save):** after a few
passed days the visitor (a gallo, a monarca, a cerdo) walked in over the plot's edge with its wants over it, the ones it
lacked unmarked; a monarca with the preset's blooms, pond and tree moved in as soon as it was there ("¡La Monarca se
mudó a tu jardín!", card 58 in the deck with its portrait), and a gallo moved in once a second nopal was placed. A resident
went about the plot with 😊 over it, and showed 💤 at 21:00 (all three again 😊 at 8:00). Tapping its chip opened the
details (mood, its wants ✓, "ate this morning", "no rival living here", genes) without the gardener walking off
(`__gardener.goal` stayed null); "Guardar en baraja" folded it back ("La Monarca is back in the deck"), the bag's
"Nada (manos libres)" then E beside it folded it too, and the deck's card "Soltar en el jardín" made it step out at the
gardener's feet (away from the garden the button said "Walk to your garden to send it there" and was off). After the
tree was taken out the monarca was warned ("Monarca will leave tomorrow unless it gets what it wants") and left the
next dawn, its card gone from the deck and a blank card back in the bag; with the comedero gone a cerdo and a gallo did
the same, and the gallo was wild again at trust 50 (the cerdo has no wild life to go back to). The three residents
(and their cards and portraits) came back after a reload, in the middle of the plot (fixed below). On a 375 px phone
the details fit the screen. Perf: 75 fps throughout; with three residents in view the park was 357–369k triangles and
81–91 draw calls (the piñatas row 23 meshes and 64k triangles, against 12 and 28k with none); `?bench=1` finished
(meadow 75 fps, 230k triangles, 75 calls; to Nave Lewis 75 fps, 330k, 111; to the lake 75 fps, 287k, 91; fly-over 75
fps, 177k, 87; the worst frame 36 ms). Found on the way: drawing residents in the same render that starts the game gave
three console errors on every load whose save had a resident (drei's `<Html>` unmounting a root during React's render);
they are drawn a frame later now, and none remain.

**Fixed after the whole-plan review (2026-09-30):** the visitor is one piñata drawn from its arrival to its leaving (the
game's `leaving` names its visit), so when its time is up it walks out from where it stands, and one that was never drawn
(days skipped, a reload after its visit) is just gone, not a phantom crossing the plot; a visit that ran out unseen is
dropped at the next dawn, so skipped days no longer lose the following visitors; a resident or visitor off-screen or
beyond 60 m is not drawn, animated or given a chip (and can't be tapped; it still goes about, so E stays right); after a
reload a resident starts at one of its places, not the plot's middle; a sleeper plays its idle clip, not its last
haunt's; a resident whose card is missing from a save's deck is dropped on load; the picked resident is let go when it's
gone, and chips can't be tapped while editing; a dawn that has someone leave and someone warned says both; `isPinata`
no longer takes inherited names such as "constructor". Rechecked in the browser (127.0.0.1, a fresh save): an ajolote
that didn't move in walked out from its spot at 21:00 (largest step 0.03 m per 50 ms, no jump) and was gone at the edge;
14 days skipped with an unseen visit gave no walker and a visitor on 11 of the days; a reload put a resident on one of
its places (nopal, feeder, tree base, never the middle); with 8 residents 60 fps, 465k triangles and 144 draw calls
(the piñatas row 42 meshes, 119k triangles), 4–6 chips showing near and none from 220 m away; at 21:20 every chip showed
💤 and every resident played idle (the monarca's perch), none eat or crow; no console errors.

**Built (part 2b-3):** the gardener's levels and experience (harvest 5, taming 10, a catch 25, a visitor moving in 40, each
happy resident's day 5; level n needing 100 × n), saved with the game and shown as "Nv N" with a thin bar over the hands'
chip, in the inventory's tabs and in the panel; the garden kinds unlocked one a level (the monarca, the gallo, the cerdo,
the tortuga, the ajolote), so only an unlocked kind visits; wild levels (the rule: how far from the garden a piñata lives,
the gardener's level, give or take 3), each level making its body 10% stronger and its trust 8% slower, on its label, in
the panel's list and details and on its card; the rule's three knobs in the panel, changed live; the raiders (by day a
ripe zanahoria or maíz lies out as food for the wild conejos and gallos within 60 m, one is eaten and the crop goes, said
on the chip); the far areas' second pouch of seeds; and this plan's path from the rule to the park. The five choices made
while planning (the user's to change): the level bar sits over the hands' chip rather than by the day panel (that file has
another session's uncommitted work); "more pouches where the level is higher" is a second pouch in areas of level 3 and up
(600 m or more from the garden); a wild piñata's level is baked into its genes when it appears, its body growing 10% a
level, and the grown body is what a caught card keeps; an attracted piñata's card is level 1 (the garden kinds' own
levels are an open question); experience's amounts are constants in `mundo/levels.ts`, not panel knobs (only the wild
rule is tuned in the panel). Fixed after the whole-plan review: one raid a game day (a conejo no longer eats the whole
bed), a leaver keeps its level, messages said together are joined on the chip (a catch and its level-up), taming gives
experience once per piñata, and the resident's details show its level.

**Seen in the browser (2026-09-30, headless Chrome on the GPU, 1280×800, 127.0.0.1, `?fauna=1`, a fresh save):** the
labels read "Nv N"; with the gardener at level 1 the fifteen piñatas 17–70 m from the garden were level 1 to 4, and
teleported to about 760 m out the real wild ones were level 1 to 6 (the rule, sampled 200 times at 1200 m, gave 2 to 8).
The panel read "Nivel 1 · 0/100 xp" with its three knobs (300 m, 1, 3) under it, and "Nv 1" with its bar sat over the
chip. `__game.xp('moveIn')` three times said "Nivel 2 — el gallo puede visitar tu jardín" and the bar and the panel
("Nivel 2 · 20/200 xp") followed. Over eight days at level 1 only the monarca visited; at level 3 the cerdo came too.
A zanahoria sown already ripe at 11:00 lay out as tagged food at its tile (the crop still in the garden), and a conejo
put 25 m from it came and ate it: the chip said "¡Un conejo se come tus zanahorias!" and the crop was gone; at 22:00 the
food was taken back (the crop stayed), and at 10:00 it lay out again. A caught gallo's card showed "Nv 2" (the wild one's
level). `?bench=1` finished (meadow 60 fps, 153k triangles, 61 calls; to Nave Lewis 60 fps, 311k, 103; to the lake 60
fps, 302k, 95; fly-over 60 fps, 201k, 103; the worst frame 42 ms); no console errors. Not seen: the natural conejos
(55–74 m from the crop) stayed at the edge of the 60 m smell range and didn't come of themselves in a minute, so the raid
was seen with one brought close; the far wild levels were seen by teleporting the gardener, not walking; the raided
crop's food not being drawn lying about (PickupsView skips tagged food) is read from the code, not isolated on screen.

### Part 3: fighting

Part 1's rounds already settled the bones of it: dazed at low health and bursting at zero (9), the bat, knockback and
fainting (18), moves with a wind-up, a hit and a recovery (21), hearts (22), when a piñata attacks (23), the dodge (24),
each kind's first moves (26) and the gallo's call for help (29). These rounds settle the rest.

**Round 1 (2026-09-30).**

86. **Part 3 is built one kind at a time: the gallo, then the venado, then the conejo.** Each kind's slice is the
    whole loop for it; the first one, the gallo's, also builds the shared pieces (decision 115 splits it in three).
87. **The bat is one of the things in your hand**, cycled with Q like foods and cards, **plus a quick-swap key** that
    jumps straight to it. Holding it is a threat piñatas see (decision 7), and you can't offer food and swing at once.
88. **A swing hits only if the bat's hitbox meets the piñata's.** No auto-aim, no lock-on: you aim by where you face
    and when you swing. On a phone you move with a virtual joystick and fight with action buttons (decision 97).
89. **A win is a catch or a burst** (the 15 experience of decision 84). Only dazing it and letting it go isn't one.
90. **Your hearts:** 3 at first, growing with your level (decision 100). They come back slowly on their own out of a
    fight, and faster by eating garden crops. **Fainting** wakes you at the garden with full hearts, an hour later,
    and you lose what you held (never the bat).
91. **The clips:** the piñatas' hit reaction, dazed and moves come from the `pinata-animal` skill, one kind at a time,
    picked from variants on the kind's own page before they go into the park. **The burst is one shared effect for
    every kind:** the paper body breaks into flying pieces with confetti and candy.
92. **Residents fight** (in part 3, the gallo's slice): rivals in the plot fight when they meet, and residents go for
    the wild raiders at their crops.
93. **The gardener grows stronger by better bats, bought with candy at the papelería;** your level only gives hearts.
    A far level-8 venado is a gear check, not a grind.

**Round 2 (2026-09-30).**

94. **A resident beaten in a fight faints and folds back into its card,** blank for a day like a leaver (decision 62):
    it's safe, card and all, but out for the day. **This replaces decision 65's bursting for residents.** Being beaten
    also makes it likelier to leave the garden (decision 103).
95. **The bat's move: one swing that steps in.** The swing starts on the press, and the gardener steps about 1 m into it,
    stopping short of what stands in front. A move input ends the recovery after the strike, and one press during a swing
    is remembered. There is no charge and no smash.
    Decided 2026-12-24: a swing during a sprint keeps the sprint's speed and direction in the wind-up and the strike,
    instead of the step. It uses stamina as the sprint does, and with no stamina there is no running swing. It stops
    short of a piñata, a wall and the water. A swing from a stand or a walk steps as before.
    Changed 2026-12-23: the attack felt slow, and a piñata that ran away was hard to hit.
96. **Desktop controls while the bat is held:** left click swings and click-to-walk is off; WASD moves, a right-button
    drag orbits the camera, and **Space dodges**. The swing goes where the mouse aims. Without the bat, clicking the
    ground walks as now. Changed 2026-12-23: the attack felt slow, and a piñata that ran away was hard to hit.
    Decided 2026-12-23: Space dodges while the bat is in the hand. In all other cases Space jumps.
97. **Phone controls:** a **joystick on the left**, and on the right **swing** (on the press), **dodge**, **E** and
    the **bat/hand swap**; Q, R and G stay on the chip. Tap-to-walk goes on phones, and a second finger's drag orbits.
    Changed 2026-12-23: the attack felt slow, and a piñata that ran away was hard to hit.
    Built 2026-12-23: the right side also has **eat**, and R and G stay beside the chip. A push of the joystick past
    0.9 of the way sprints, as Shift does.
98. **The gallo's work comes in three plans** (decision 115); the shared kit is built first, on the gallo with the clips
    he already has, and his new clips land once they're picked. The papelería comes at the end of the gallo's work.
99. **Candy from a burst** is the kind's base (conejo 3, gallo 5, venado 8) × its level, give or take a little. It
    **scatters on the ground**: you walk over the candies to pick them up, and they vanish after a while.
100. **Hearts in numbers:** 3 at level 1 and one more every 2 levels, up to 8. **C eats the crop in your hand**
     (a new key, and a button on phones): a zanahoria heals ½ heart, a maíz 1, a cempasúchil 1½. Out of a fight a heart
     comes back every game hour. **Fainting drops the stack you held** (never the bat) where you fell; it lies there
     until the next day.
101. **Experience and trust around a fight:** carding a dazed piñata gives the catch's 25 and the win's 15. A wild
     piñata dazed but not carded wakes and flees, its trust at 0, and tells its kind in the area (decision 16).

**Round 3 (2026-09-30).**

102. **The bat hits your own piñatas too:** residents and tame followers, and every hit costs. Learning not to swing
     in your garden, and being careful and prepared when raiders come, is part of the game (decision 113 says what a
     hit costs each).
103. **A beating counts as an unhappy day on the spot and lowers the resident's boldness for good** (a change in its
     genes), and timid residents need more of their wants met to stay happy. One that's often beaten turns timid and
     leaves sooner.
104. **The fight's numbers** (all in the panel): a **swing** has a 0.15 s wind-up, a 0.1 s strike and a 0.35 s
     recovery, and steps 1 m in 0.25 s. Two swings start at least 0.4 s apart, from a stand, a walk or a sprint
     (decided 2026-12-24; before, 0.6 s from a stand and 0.25 s while walking). A level-1 gallo is dazed by about 4 hits, and about 2 more hits past the daze
     line burst him. **Fights last differently for different piñatas:** a buck is harder than a gallo, and a gorilla one
     day harder than a buck (decision 112 gives the ladder).
     Changed 2026-12-23: the attack felt slow, and a piñata that ran away was hard to hit.
105. **Seeing a hit land:** a 60 ms hit-stop on contact, paper scraps and confetti flying from the spot, and a health
     bar under the piñata's label while it's in a fight. The body tearing visibly as health drops comes later, with
     the per-kind clips.
106. **Dodging and being hit:** the dodge is a dash of about 3 m, invulnerable for 0.3 s, with a 0.8 s cooldown and no
     stamina. Being hit knocks you back (by the move), drops what you held (never the bat), and gives 0.6 s when you
     can't be hit again, so a peck flurry can't chain you.
     Decided 2026-12-23: the dodge does not use the sprint stamina. It ends the recovery of a swing, but not the wind-up
     or the strike. A bat hit during the wind-up of a piñata breaks its move (the smash does not exist). The gallo
     attacks on a touch screen too, because the phone controls are built.
107. **The gardener's fight clips are picked from A/B/C variants** on `/prototype/humano`, like the pick, throw and
     shake (decision 116 lists them).
108. **Before his new clips, the gallo stands in with his own:** the peck flurry is his `eat` peck played quickly
     towards you, the spur kick is his `flap` with a leap, a hit is a flash with scraps, and his daze is his idle
     with stars circling. The picked clips replace them in the gallo's second plan.
109. **Playing a card on a dazed piñata:** throw it with R (it flies straight and catches only if it hits the
     piñata's hitbox while it's dazed), or press E within reach. Decision 119: a thrown card that misses is spent.
110. **Rivals and raiders in the plot:** two resident roosters (decision 81) fight when they meet, with the same moves,
     and the loser folds (94, 103). A resident gallo goes for a wild gallo raiding the maíz: if he wins, the wild one
     **flees, beaten** (it never bursts unless you choose it), and if he loses, he folds. **Stepping between two
     fighters stops the fight.**
111. **The papelería** stands by the plot in the north-west meadow: a building-kit booth with papel picado and a
     counter, a menu when you press E at it, and no vendor figure yet. It sells a **blank card for 10 candy**, a **seed
     pouch for 5**, a **reinforced bat for 60** (+30% damage) and a **golden bat for 200** (+60% damage, a 20% faster
     swing; changed 2026-12-23: there is no charge now). A level-1 gallo's burst (about 5 candy) puts a card two fights away.

**Round 4 (2026-09-30).**

112. **How long each kind holds out:** hits of the wooden bat to daze a level-1 piñata: **conejo 2, gallo 4, doe 6,
     buck 9** (bursting takes about half as many again past the daze line). **The buck has +30% health and toughness
     over the doe**, the first difference in body between the sexes, kept in the genes like the rest. Later kinds follow
     the same ladder (the tortuga's shell about 10 hits; a gorilla above the buck), and each level adds its 10% on top.
     The conejo mostly runs, so catching it is the hard part, not hitting it.
     Changed 2026-12-23: the attack felt slow, and a piñata that ran away was hard to hit.
113. **Hitting your own:** each hit on a resident counts as a beating (an unhappy day and its boldness down, 103), and
     the third in a day folds it (94); **a resident never bursts from your hits.** A tame wild follower loses 30 trust
     a hit as now, drops out of tame below 100, and can be dazed or burst like any wild piñata.
114. **Bursting costs you:** others of its kind that see a burst lose a lot of trust (about 60), the area's news for
     that kind drops hard, and **bursting many in an area makes fewer of that kind appear there** for a while. Bursting
     pays in candy, so it has a cost you can read on the map, and it pushes you to walk further.
115. **The gallo's three plans:** **Gallo 1, the kit** (you against him: the bat and its hitboxes with the picked swing
     clips, hearts, the dodge, the new controls, his stand-in moves and daze, the card thrown or pressed, the burst and
     its candy, the win's experience, eating to heal, fainting, and hitting your own); **Gallo 2, him for real** (his
     picked clips: hit, dazed, peck flurry, spur kick and a real run; the crow for help; rivals and raiders fought in the
     plot); **Gallo 3, the papelería** and the bats.
116. **The gardener's clips to pick** on `/prototype/humano`: the swing, the dodge, the hit
     stagger, the faint (a fall; she wakes at the garden) and eating (C), as A/B/C variants on one page. (Changed 2026-12-23: there is no smash.)
117. **What the screen shows in a fight:** your hearts in a row over the chip, above the level bar, with your candy
     beside them (and in the bag's tab); a piñata's health bar under its label, only while it's in a fight, with a mark
     at its daze line. On a phone the right-hand buttons stay clear of the chip.
118. **A hurt piñata that got away heals over a game day,** and today's damage is remembered with its trust: come back
     the same afternoon and it's still weak.

**Round 5 (2026-09-30).**

119. **A thrown card that misses is spent.** Cards are limited, so throwing is a gamble and pressing E up close is the
     safe way. One exception (decision 124): a card at a piñata that is only tired is not spent.
120. **You start with the wooden bat** among your hand items, and older saves get one when they load. The papelería
     sells the better ones.
121. **A piñata that flees gets tired** (decided 2026-12-25: it was very hard to hit one that flees; decision 123
     replaces its numbers and its rest rule). Each kind has a
     breath time for the run at level 1: **conejo 1.5 s, gallo 2 s, venado 2.5 s**, and each level adds 4%. When it
     ends, the piñata is **tired**: it flees at **35%** of its running speed until its breath is full again, which takes
     **8 s** out of danger. A chase is a run from the gardener while they come at it (0.5 m/s as the piñatas hear it),
     or in the 10 s after a hit. An alarm from the herd without a chase takes no breath. The breath comes back when it
     no longer flees, or when it has stopped out of reach; a shorter stop gives a share of it, and it stays tired. A
     daze is not a rest: one that wakes uncaught flees with the breath it had. Attacks and trust do not change, so a
     tired gallo still comes at you at full speed. The signs: it tips nose down, pants, runs with a slower clip, and
     sheds paper drops and puffs. The breath is not saved: a loaded piñata is fresh. The numbers are in
     `fauna/breath.ts` and `fauna/kinds.ts`.
122. **Catching with any hand, and quick slots** (decided 2026-12-25: E and R did nothing with the bat in hand). **E** by a
     tame or dazed piñata throws a blank card from the bag, whatever is in the hand; this goes before the other uses of E.
     **R** with the bat or a card turns to a tame or dazed piñata ahead (within 60° to each side and 8 m) and throws; with
     the bat and no such piñata, no card is spent. The hand keeps what it held, and a dazed piñata stays dazed until the
     card is let go. A press after the wind-up of a swing runs when the swing ends, and the swing that waited to follow is
     dropped. **Quick slots:** 1 is the bat (again: back to what you held), 2 the blank card, 3 the last food held. They
     show on the screen with their counts and take a tap. Q and X stay. A line over the slots says which key catches, only
     when it works; a tired piñata says that it must be dazed first. A focused checkbox, slider or list of a panel does
     not take these keys. The daze times are not changed by this decision.
123. **More breath for each kind, a longer daze and a catch mark** (decided 2026-12-25: they tired too soon, the kinds
     felt the same, and catching was very hard). Each kind has its own values at level 1, and each level adds 4% to the
     breath:

     | Kind | Breath | Rest | Tired speed (share of the run) | Daze |
     |---|---|---|---|---|
     | conejo | 4 s | 7 s | 35% | 8 s |
     | gallo | 6 s | 9 s | 40% | 6 s |
     | venado | 9 s | 12 s | 40% | 7 s |

     The breath does not come back while the gardener follows: within 15 m, or coming nearer. It starts to come back 5 s
     after that, if the piñata does not run. A tame one is not tired. A tired one also rocks from side to side. A paper
     card floats over a piñata that a card catches now (tame or dazed), and a ring round it shows the daze time left. A
     dazed one stays still, with stars. The numbers are in `fauna/breath.ts` and `fauna/kinds.ts`.
124. **A daze keeps the catch** (decided 2026-12-25: a waiting swing burst a piñata that the last hit had dazed). When
     a hit dazes a piñata, the swing that waited to follow does not run. For **0.5 s** after the daze starts, a hit does
     not hurt that piñata. After that, a new press can burst it: the player chooses. Other piñatas get hits as before.
     With a card in the hand, **R** at a piñata that is only tired keeps the card and says that it must be dazed first.
     A throw at nothing, or at a piñata that is not tired, spends the card (decision 119). The guard time is
     `NO_HURT_AFTER_DAZE_SECONDS` in `fauna/hurt.ts`.
125. **A caught piñata is easy to find and to release** (decided 2026-12-25, issue #84). After a catch, a notice shows
     its portrait and name and says that it is a card in the deck. A deck button by the quick slots (M) shows the number
     of cards and of new ones. A card shows its state: in the deck, in the garden or resting. Away from the garden,
     "Llévame al jardín" turns on a green mark with the distance, which goes away at the garden; the blank card mark is
     hidden meanwhile. At the garden, one press (the button, or L) releases the last card caught that can be released,
     and a mark shows where it stepped out. Its panel says what it needs, and that after two dawns unhappy it leaves. A
     resident does not help or fight yet: it lives in the garden and, happy, gives experience each day.
126. **The bat hits what it looks like it hits** (decided 2026-12-25: it was very hard to hit a piñata). The strike uses
     the path of the swing's clip at the time of the swing, in steps of 0.01 s. It does not use the drawn hand, which is
     one or two frames late: at about 25 frames a second, the swing A never reached the front during its strike. The size
     of the outfit's body scales the path too. The swings A and C come down lower, so
     they meet a conejo that stands in front. The numbers of damage, breath and daze do not change.

**Built (part 3, Gallo 1a):** the bat, in the park, by [`superpowers/plans/2026-09-30-wild-pinatas-gallo-bat.md`](superpowers/plans/2026-09-30-wild-pinatas-gallo-bat.md).
The wooden bat is a hand item (X, or quick slot 1, swaps to it and back); the left click is its swing (the gardener's taps
no longer walk while it is held, and the right button orbits the camera) and 💥 is the swing on a touch screen; a press
swings it, with a wind-up, a strike and a recovery, and the gardener steps into it (2026-12-23; before, a charge and a smash). A swing hits only
what the bat's path in the clip sweeps through (each piñata's, resident's and visitor's hitbox, once a
swing), in the look `?golpe=A|B|C` picks (the bat's clips `swingA…swingC`). A hit piñata squashes, holds still for the
hit-stop, throws paper scraps and shows a health bar marked at its daze line; at the line it is dazed (three stars circling
its head, "💫 dazed" on its label, and a re-daze by the next hit if it recovers under the line), and a card catches it,
thrown with R (a miss is spent) or pressed with E, with the win's experience; past the line it bursts, spraying its
paper and confetti and spilling candy that lies about for 90 s and is counted by the level bar (🍬) and saved. A burst costs
its kind's reputation and thins the kind out of the area. A resident hit is a beating (an unhappy day and its boldness
down, the third in a day folding it into its card to rest until tomorrow; a card resting says so and can't go back until
then), the day's visitor hit is sent off, and a timid resident wants cover (a tree or a nopal) in the garden. Hurt piñatas
heal over a game day. The choices made while planning (the user's to change): (1) Gallo 1 is two plans, this one 1a (you
against him) and 1b (him fighting back); (2) the bat's looks are picked in the park with `?golpe=`, not on `/prototype/humano`;
(3) the venado's toughness goes from 1.2 to 0.95 so decision 112's ladder holds; (4) X is the quick swap, 🏏 swaps and 💥
swings on a touch screen, and tap-to-walk stayed on phones until 1b's joystick; (5) hitting the day's visitor sends it off;
(6) a timid resident's extra want is cover; (7) burst candy lies about for 90 s, a hit shows a squash, the hit-stop and
scraps with no colour flash, and a dazed piñata has three paper stars; (8) candy is counted beside the level bar (the
hearts join it in 1b). Fixed in the rounds of review: a piñata at or under its daze line and not dazed is dazed by the next
surviving hit; beatings stick (a happy dawn no longer clears the unhappy days of a resident beaten that day); a strike
lands whole or not at all (on a target that isn't there it changes nothing, and the hit-stop and the once-a-swing mark
come only with a real strike). Fixed after the whole-plan review: only the first hit in a day counts a resident's unhappy day (so a beaten resident is warned, not lost overnight; the third still folds it), tap-to-walk worked on a phone with the bat in hand (until the joystick), the bat's first strike frame sweeps from the wind-up, and the candy shows in the bag's tab too.

**Seen in the browser (127.0.0.1, `?fauna=1`), before the change of 2026-12-23:** X took the bat in hand (the chip read "Bate ×1", the sim's hand `bat`); a left click played `chargeA` then `swingA`
and left the gardener's goal null, held 0.6 s it played `chargeA` then `smashA`, and the right button's drag turned the camera (the
same clips in looks B and C, `?golpe=B` read from the address). At 0.9 m from a gallo each tap took its health down (a green
bar under its label, red under the daze line) and the fourth dazed it: "💫 dazed" on its label, three stars circling its
head, and the chip said a card catches it now; a card thrown with R from 4 m caught it ("Caught: El Gallo", +40
experience, the card in the deck at level 1) and a card thrown at nothing said it was spent. Another gallo hit past its line
burst in confetti and paper scraps ("¡Gallo reventó!" with its candies), the candies lay about in their wrappers, and
walking over them said "+N dulces" and counted them by the level bar. A gallo sent to the garden and hit was hurt twice and
folded the third time ("rests until tomorrow"), its card then read "Resting until tomorrow" and its boldness had gone
from 0.74 to 0.44. On a 375×812 phone the row (E, the chip, R, G, 🏏) fits, 💥 sits above it at the right and a tap on it
swung the bat. `?bench=1` finished (meadow 65 fps, to Nave Lewis 72, to the lake 39, fly-over 38 in the browser pane).
Not seen: the squash and the hit-stop by eye (the hit-stop's frames go by too fast to catch); the three looks only from the
side, where their poses differ little; the right drag only as synthetic pointer events; and the console reader showed no
errors but may not have caught the page's load.

**Built (part 3, Gallo 1b):** the gallo fights back. The design is in
[`superpowers/plans/2026-09-30-wild-pinatas-gallo-fights-back.md`](superpowers/plans/2026-09-30-wild-pinatas-gallo-fights-back.md).

- A confronting gallo starts a move when the gardener is in range. The peck flurry is three pecks of ½ heart from up to
  1.2 m. The spur kick is a leap from 1.2–2.6 m for 1 heart. A red "!" shows over the gallo during the wind-up.
- The damage is the power of the move × the strength of the gallo. After a hit, nothing lands for 0.6 s.
- A hit shoves the gardener back and drops one of the food in the hand.
- The hearts are in a row over the level bar. They are saved. One heart comes back each game hour, 10 s after the last hit.
- Space dodges (3 m). C eats the food in the hand: maíz 1 heart, zanahoria and tuna ½, the other park foods ¼.
  Cempasúchil is not food yet.
- With no hearts the gardener faints and leaves the stack in the hand (never the bat). The gardener wakes at the garden
  one game hour later, with all hearts. The stack lies there until the next day.
- The dodge, hit, faint and eat clips have three looks (`?golpe=A|B|C`).
- On a phone, a joystick at the bottom left walks the gardener, also inside a landmark's zone. A push past 0.9 of the
  way sprints on the legs' stamina. A tap on the ground does not walk.
- 🌀 (dodge) and 😋 (eat, only with food in the hand) are above 💥. 🏃 is above them. On a screen 560 px high or less,
  🌀 and 😋 are left of 💥.
- 🏃, 💥, 🌀, 😋, 🏏, E, R and G press while another finger holds the joystick. A second finger on the ground turns the
  camera. The chip and ? do not respond until the joystick is released.

**Seen in the browser (2026-12-23, headless Chrome, 1280×800, `?fauna=1`):** a peck flurry showed the "!", staggered the
gardener and took 0.57 of 3 hearts. A spur kick from 2.2 m took 1.14 hearts. Without the bat, Space jumped. With the bat,
Space dashed 3 m and the peck did not land. C ate a maíz and gave 1 heart. With no hearts the gardener lay down, the
screen faded, 4 maíz stayed on the ground, and the gardener woke at the garden one hour later with 3 hearts. On a
375×812 touch screen the piñatas did not attack. The levels 2 and 3 gallos of the check hit harder than 0.5 and 1 heart.

**Seen on touch (2026-12-23, headless Chrome, 375×812 with touch, `?fauna=1`):** a tap on the ground did not walk. The
joystick walked, and a push to the rim sprinted. With the joystick held, a second finger used 🏏, 🏃, 💥, 🌀, E, R, G
and 😋 (a maíz gave 1 heart). A gallo pecked and took 0.54 of 3 hearts. With a finger still on the ground, a second
finger that moved on the joystick did not turn the camera (the same move on the chip turned it 14°). Not seen: a real
phone.

### Swimming

The owner asked for swimming on 2026-12-24 (issue 59). The rules below are defaults that the owner can change. The
constants are in `mundo/swim.ts`, and the smallest open water is in `parque/swimMap.ts`.

| Rule | Default |
|---|---|
| Wade | From the shore to 1.5 m into the water, at 0.7 × the walk. |
| Swim | Deeper than 1.5 m, at 0.5 × the walk. The gardener wades again at 1.2 m. |
| Fast swim | Shift swims at 1.6 × the swim. A full stamina bar lasts 5 s. |
| No stamina | The gardener swims at 0.6 × the swim and does not drown. |
| Deep water | No bat, dodge, throw, feed, eat, pick up or jump. The item stays in the bag. |
| Piñatas | A piñata does not start an attack on a gardener who swims. Piñatas do not enter the water. |
| Open water | Water bodies of 1000 m² or more that the land reaches. Smaller pools stay closed. |

The water is painted flat on the ground and has no bed. The body goes down through the ground, which hides the part
under the water. Only the drawn body goes down, so the camera stays above the water.

## 3. Later: alebrijes the player breeds

**The idea (the user).** Players pick two parents but not the result, the way evolution works. Each player gets
something unexpected and their own. An AI pipeline, for example through OpenRouter, would call the `pinata-animal` skill
to make it. Combining parts in the game might not work as well as hoped. Spore's creatures show it can look good, but
that's an experiment to run, not something to assume.

**Arguments against running the skill in the game.**

- **Each animal is hand-built code, not data.** An animal is a 1,400–2,300 line TypeScript file (`rana.ts` 1,928,
  `gallo.ts` 2,265, `oso.ts` 1,435), its own SDF body, rig, regions and clips. The skill writes that code over several
  rounds, and the user's eye picks the variant each time. Without that eye, broken rigs, clipping and blown triangle
  budgets get through.
- **Cost and time.** One animal takes an agent many calls and a lot of tokens: dollars and many minutes per creature,
  not cents and seconds. In a free browser game, someone pays for every egg.
- **Running generated code in the player's browser is unsafe.** The output would have to be data that the game checks,
  never code it runs.
- **Balance.** Stats must come from the parents' genes by fixed rules, never from the model, or they can be gamed.

**Arguments for it.**

- **The wait can be part of the game.** Minutes or hours of generation can be an egg or a cocoon that hatches the next
  day.
- **Players don't type anything.** They choose parents, not prompts, so there's nothing to moderate.
- **It's unique.** No one else gets that creature, which a fixed parts mix can't promise.

**A path that keeps the idea.**

1. **Animals become recipes.** Each animal's code is split into a data recipe (its parts, proportions, palette, eyes,
   pattern) and a shared builder that reads it. That work is needed anyway for parts mixing, for the breeding genes and
   for storing a player's creature on a server as a few KB.
2. **Crossing inside the game first.** Two recipes are crossed with seeded randomness: blend the proportions, take each
   part from one parent or the other, mix the palettes, and a small chance of a mutation. A test page crosses the
   existing animals. It's cheap, and it shows whether the results surprise.
3. **A model only where crossing falls short.** If the crosses look dull, a model (OpenRouter or another) writes a new
   *recipe* inside the recipe's schema, which the game checks against the budgets before hatching it. The model never
   writes code. It's the same idea as the user's, bounded so it's safe and affordable.

## 4. Open questions

Nothing is left open for the first version. These come later, each designed when its version starts:

- **Summoning** (the version after the first): up to X piñatas from the deck, helping catch and later doing tasks.
- **The table of types**, when summoned piñatas fight wild ones.
- **The night:** the spicy-candy piñatas, their type and its name.
- **Territories that change:** wandering, settling, splitting.
- **Breeding, mutations and alebrijes** (§3).
- **Sight cones and sneaking**, if hunting is too easy.
- **Blocking with the bat, the slingshot, and making cards in the garden.**
- **The venado's and the conejo's fight slices** (decision 86): their moves are set (26), their details at their turn.
- **The body tearing visibly** as health drops (decision 105), with the per-kind clips.
- **A fence or a guard against raiders**, and **time catching up** while you're away (decisions 71, 72).
- **The garden kinds' own levels**, when attracted piñatas fight or become companions.
- **Vertex-animation textures** for crowds, and impostors past 80 m.
