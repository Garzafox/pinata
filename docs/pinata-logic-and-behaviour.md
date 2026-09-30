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

**Seen in the browser (2026-09-29):** conejos walked at watch from 11–13 m and flee once you're closer, running about 12 m before turning to watch; a gallo outside its territory only watches, even at 4 m, and startled it runs at you and stops at 1.1 m; a doe held food comes to 1.2 m; the state machine gives the same reactions by its rules. **Too heavy for now (measured before culling):** with every piñata drawn, even behind the camera, 15 piñatas and the gardener were 634k of the park's ~718k triangles on a desktop with 121–124 draw calls, and 12 on a phone 462k of 532k, against a budget of ~300k triangles and ~120 calls. Piñatas more than 60 m off or off-screen are no longer drawn, under their own perf row (`fauna`). **Re-measured with culling** (walking through the herds for 30 s): at most 6 piñatas drawn at once, about 35k triangles each; on a desktop the park peaks at 395k triangles and 113 draw calls (317k and 84 at rest, piñatas up to 210k), and in phone emulation (12 piñatas) at 360k and 101 (237k and 65 at rest, piñatas up to 217k), 74+ fps on the desktop's GPU. Draw calls are within budget; triangles still peak ~20–30% over it, so the lighter far piñatas (plan 4's level-of-detail half) are still worth doing, but no longer urgent.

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
    tree drops up to 3 more once a day; trébol in patches on the lawns; about one blank card per area per day, on
    open ground. All instanced.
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
- **A fence or a guard against raiders**, and **time catching up** while you're away (decisions 71, 72).
- **The garden kinds' own levels**, when attracted piñatas fight or become companions.
- **Vertex-animation textures** for crowds, and impostors past 80 m.
