# Piñata logic and behaviour

How the piñatas out in the park think and act, and how the player catches them. It covers step 4 of the build order in
[`game-vision.md`](game-vision.md) §4, card catching, and whatever it needs from step 3, companions. Nothing here is
final. This first version records the user's thoughts as given (2026-09-29). The design is settled in the grilling
rounds, and each decision is added below as it's made.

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
- **Vertex-animation textures** for crowds, and impostors past 80 m.
