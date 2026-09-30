# Wild piñatas, part 2a-2: the gardener's hands. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace part 2a-1's debug-panel stand-ins with the real controls:
- **Keys and buttons:** E picks up, shakes a tree, takes the comedero's maíz, or throws a card at a tame piñata. R held holds food out, G throws it, Q cycles what's in the hand, and I opens the inventory. A phone gets the same as buttons by an in-hand chip.
- **Animation:** each action is played by the gardener with a new clip, and the item sits in the right hand.
- **Drawing:** pickups, food and anything in flight are drawn in paper; shaken fruit falls from the crown, and picked-up food hops to the hand.
- **The deck:** a caught piñata's card rises and flies to the hand, gets its own portrait, and shows in the inventory's Lotería deck.
- **The plot:** it gains a comedero that gallos peck at, and a nopal whose tunas you pick.
- **Trust:** a heart meter under the label shows it.

**Architecture:**
- **Pure (tested with `node --test`):**
  - `mundo/controls.ts`: what E does here, and cycling the hand.
  - `mundo/motion.ts`: falls, hops and tosses.
  - `mundo/feeding.ts`: the hands. It plays the clips on `GardenerState.act`, fires each effect at its moment in the clip, and keeps the flights.
  - Small additions to `Pickups` (heights, extra spots), `FaunaSim` (food with bites and tags), `Partida` (the comedero) and `Card` (portraits).
- **Clips:** the four in `humano/pose.ts` are checked by a Vite-loaded script.
- **The gardener:** `jardin/gardener.tsx` plays `act` and carries `hold`.
- **Drawing and UI:** `parque/foodPieces.ts`, `PickupsView.tsx`, `Portraits.tsx`, `CardFlight.tsx` and `Hands.tsx`.
- **The plot:** `parque/plot.tsx` places the comedero and hangs the tunas.

**Tech Stack:** TypeScript 7 (strict), React 19, @react-three/fiber 9, drei, three 0.186, the repo's SDF paper kit (`arboles/pieces/kit.ts`), Node 26's test runner, Vite `ssrLoadModule` for the clip checks, plain CSS modules.

**Spec:** [`docs/pinata-logic-and-behaviour.md`](../../pinata-logic-and-behaviour.md), part 2: decisions 32–34, 42, 43, 46, 49, 50, 53 and 54 (the controls, the hand, the inventory, the fold, portraits, the heart meter, the comedero). It builds on part 2a-1 ([`2026-09-29-wild-pinatas-feeding-core.md`](2026-09-29-wild-pinatas-feeding-core.md)).

## Global Constraints

- **Plain CSS modules, never Tailwind.** Each `*.module.css` gets its `.d.ts` from `node scripts/css-types.mjs`. Stage only this plan's.
- **Pure modules** (everything in `mundo/` and `fauna/` that isn't `*.tsx`) import their siblings **with the `.ts` extension** and bring types in with `import type`. No `enum`, `namespace` or constructor parameter properties. `.tsx` files import extensionless. `humano/pose.ts` keeps its extensionless imports, so Node can't load it; check it with `scripts/humano/check.mjs`, which loads it through Vite.
- **File headers** follow the repo: `// PROTOTYPE — …` with plain-prose comments and doc comments on exported names. No new dependencies.
- **Other sessions have uncommitted work in this worktree:** `parque/Park.tsx`, `parque/dayPanel.tsx`, `humano/HumanoStage.tsx`, `humano/humans.ts` and the `gente` files. Leave `HumanoStage.tsx` alone. Stage `Park.tsx` from a HEAD copy with only this plan's hunks. Stage by explicit path only; never `git add -A` or `.`, never `git stash`. Other sessions commit on this branch too.
- **Commit messages** say what was built and what was verified, in plain prose, and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Checks:**
  - Type-check with `node_modules/.bin/tsc --noEmit -p tsconfig.json`; only this plan's files must be clean.
  - Test with `pnpm test:fauna`. There are 115 tests before this plan and 138 after it.
  - Check the clips with `node scripts/humano/check.mjs`.
- **Links for the user** are whole URLs, e.g. `http://localhost:3003/prototype/parque?fauna=1`.

## File structure

| File | Responsibility |
| --- | --- |
| `humano/pose.ts` (modified) | the clips `pick`, `throw`, `shake` and `offer`; the timings `PICK`, `THROW` and `SHAKE`; a clamped keyed helper |
| `scripts/humano/check.mjs` | the clips' checks: ends standing, the grab, the release, the shake's loop, no knee backwards, no NaN |
| `jardin/gardener.tsx` (modified) | `GardenerState.act` (a hand action on its own clock) and `GardenerState.hold` (the item in the `handR` bone) |
| `mundo/controls.ts` | `chooseE` (catch › pick › comedero › shake), `cycleHand`, `handOf`, `REACH`, `THROW_DIST` |
| `mundo/motion.ts` | falls (with one bounce), hops and tosses: `at(flight, t)`, `step`, `duration` |
| `mundo/pickups.ts` (modified) | `Pickup.y`, and `PickupWorld.extra` (spots that come back each day) |
| `fauna/sim.ts` (modified) | `GroundFood.bites` and `tag`; `place`, `tagged` and `takeTagged`; eating a bite at a time |
| `mundo/partida.ts` (modified) | the comedero (`COMEDERO` 3 a day), saved |
| `fauna/deck.ts` (modified) | `Card.portrait`, kept only if it's an image |
| `mundo/feeding.ts` | the hands: `pressE`, `pressG`, `holdR`, `cycle`, `choose`, `tick`; the flights and what's hidden |
| `jardin/props.ts`, `jardin/pieces.tsx` (modified) | a bare nopal (`nopalLiso`) with `NOPAL_TUNAS`; `pieceMatrix` exported |
| `parque/plot.tsx` (modified) | the comedero and the bare nopal in the plot; `spots.tunas` and `spots.comedero` |
| `parque/foodPieces.ts` | each item as a paper piece (the park's acorn and pod; a new tuna, trébol, ear of maíz, zanahoria; a card) |
| `parque/PickupsView.tsx` | pickups, food on the ground and flights, instanced per item; the held item |
| `parque/Portraits.tsx` | each new card's portrait, rendered from its piñata's model |
| `parque/CardFlight.tsx` | the catch's card rising and flying to the hand |
| `parque/Hands.tsx`, `Hands.module.css` | the chip, E/R/G buttons, the keys, the message, the inventory (bag and Lotería deck) |
| `parque/faunaGame.tsx` (replaced) | builds the hands, hangs the tunas, fills the comedero each dawn |
| `fauna/Fauna.tsx`, `FaunaPanel.tsx`, `Fauna.module.css` (replaced) | the heart meter in place of the icon markers; the panel without its stand-ins |
| `parque/Park.tsx` (modified) | the new pieces wired in |

---

### Task 1: The gardener's hand clips

**Files:**
- Modify: `src/pinata/prototype/humano/pose.ts`. Insert the clip block before `const hash = (n: number) => {`, and replace the `CLIPS` registry (the `export const CLIPS = …` line and the `HumanoClip` type after it).
- Create: `scripts/humano/check.mjs`

**Interfaces:**
- Produces:
  - `PICK = { reach: 0.38, grab: 0.48, end: 0.95 }`, `THROW = { wind: 0.3, release: 0.46, end: 0.9 }`, `SHAKE = { dur: 0.9, shoves: 3 }`.
  - `pickPose`, `throwPose`, `shakePose`, `offerPose`, all registered in `CLIPS` as `pick`, `throw`, `shake` and `offer`.
  - `HumanoClip` excludes them, so the stages' `?clip=` doesn't offer them. That keeps `humano/HumanoStage.tsx`, which another session is editing, untouched.

The clips follow `jumpPose`'s keyed pattern: key poses `{at, rot, curl, y}`, eased between, and each bone scaled by its group. `pick` and `throw` use a clamped phase, so they're played once. `shake` loops on `SHAKE.dur`, and `offer` layers a held-out right arm on `idlePose`. They use `pose.ts`'s own `squat`, `STAND`, `JUMP_GROUP`, `ZERO` and `easeInOut`, which are all defined earlier in the file, so the block must go after `jumpPose`.

- [ ] **Step 1: Write the check** `scripts/humano/check.mjs`:

```js
// PROTOTYPE tooling — Node checks for the humans' clips (humano/pose.ts): the gardener's hand clips (pick, throw,
// shake, offer) start and end where they should, never bend a knee backwards, loop without a jump, and hold no NaN.
// Loads the TypeScript through Vite, as scripts/vestidor/check.mjs does. usage: node scripts/humano/check.mjs
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
let failed = 0
async function check(name, fn) {
  try {
    await fn()
    console.log('ok  ', name)
  } catch (e) {
    failed++
    console.log('FAIL', name, '\n    ', e.message)
  }
}

try {
  const P = await server.ssrLoadModule('/src/pinata/prototype/humano/pose.ts')
  const A = { arms: 1, legs: 1, body: 1, head: 1, hands: 1, rate: 1 }
  const finite = (pose) => Object.values(pose.rot).every((r) => r.every(Number.isFinite)) && pose.lift.every(Number.isFinite) && Number.isFinite(pose.curl.R)
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e
  const same = (p, q) => Object.keys({ ...p.rot, ...q.rot }).every((n) => [0, 1, 2].every((j) => near((p.rot[n] ?? [0, 0, 0])[j], (q.rot[n] ?? [0, 0, 0])[j], 1e-3))) && near(p.lift[1], q.lift[1], 1e-4)
  const standing = P.CLIPS.jump(0, A)

  await check('the hand clips are registered', () => {
    for (const k of ['pick', 'throw', 'shake', 'offer']) assert.equal(typeof P.CLIPS[k], 'function', k)
  })
  await check('pick and throw start and end standing, and hold their last pose past the end', () => {
    for (const [k, T] of [['pick', P.PICK], ['throw', P.THROW]]) {
      assert.ok(same(P.CLIPS[k](0, A), standing), `${k} at 0`)
      assert.ok(same(P.CLIPS[k](T.end, A), P.CLIPS[k](T.end + 5, A)), `${k} held`)
      assert.ok(Math.abs(P.CLIPS[k](T.end, A).lift[1]) < 1e-9, `${k} ends upright`)
    }
  })
  await check('pick bends down (the hips drop) and closes the hand at the grab', () => {
    const down = P.CLIPS.pick(P.PICK.reach, A)
    assert.ok(down.lift[1] < -0.08, `drop ${down.lift[1]}`)
    assert.ok(P.CLIPS.pick(P.PICK.grab, A).curl.R > 0.7)
    assert.ok(down.curl.R < 0.2)
  })
  await check('throw swings the right arm back, then past forward, the hand open at release', () => {
    assert.ok(P.CLIPS.throw(P.THROW.wind, A).rot.upperarmR[2] < -0.5)
    const let_ = P.CLIPS.throw(P.THROW.release, A)
    assert.ok(let_.rot.upperarmR[2] > 1)
    assert.ok(let_.curl.R < 0.1)
  })
  await check('shake loops seamlessly and pushes both arms forward', () => {
    const a = P.CLIPS.shake(0, A)
    const b = P.CLIPS.shake(P.SHAKE.dur, A)
    assert.ok(same(a, b))
    assert.ok(a.rot.upperarmR[2] > 1.1 && a.rot.upperarmL[2] > 1.1)
  })
  await check('offer holds the right arm out forward', () => {
    for (const t of [0, 1.3, 7]) assert.ok(P.CLIPS.offer(t, A).rot.upperarmR[2] > 1)
  })
  await check('no knee bends backwards and nothing is NaN, all through every hand clip', () => {
    for (const k of ['pick', 'throw', 'shake', 'offer'])
      for (let t = 0; t <= 2; t += 0.01) {
        const p = P.CLIPS[k](t, A)
        assert.ok(finite(p), `${k} at ${t}`)
        for (const n of ['shinR', 'shinL']) assert.ok((p.rot[n]?.[2] ?? 0) <= 1e-9, `${k} ${n} at ${t}`)
      }
  })
} finally {
  await server.close()
}
if (failed) {
  console.log(`${failed} failed`)
  process.exit(1)
}
console.log('all ok')
```

- [ ] **Step 2: Run it and see it fail.** `node scripts/humano/check.mjs`. Expected: `FAIL the hand clips are registered` and exit code 1.

- [ ] **Step 3: Insert the clips** into `pose.ts`, just before `const hash = (n: number) => {`:

```ts
// ── the gardener's hands at work: picking up, shaking a tree, holding food out, throwing ───────────────────────────
/**
 * The pick-up's timeline (s): it bends down on planted feet with the right hand reaching to the ground by `reach`,
 * the fingers close on it at `grab` (the thing is taken there), and it stands again by `end`. Played once.
 */
export const PICK = { reach: 0.38, grab: 0.48, end: 0.95 } as const
/** The throw's timeline (s): the arm swings back by `wind`, forward and up to let go at `release` (the thing leaves the
 * hand there), follows through, and it stands again by `end`. Played once, underarm. */
export const THROW = { wind: 0.3, release: 0.46, end: 0.9 } as const
/** The shake: both hands on the trunk, three shoves in `dur` (s); the fruit drops when it ends. */
export const SHAKE = { dur: 0.9, shoves: 3 } as const

/** a keyed one-shot: from STAND through `keys` and back, clamped (not looped) to `end`, each bone scaled by its group */
function keyed(keys: JumpKey[], ease: ((x: number) => number)[], t: number, a: Amounts): Pose {
  const ph = Math.min(Math.max(0, t * a.rate), keys[keys.length - 1]!.at)
  let i = 0
  while (i < keys.length - 2 && ph >= keys[i + 1]!.at) i++
  const k0 = keys[i]!
  const k1 = keys[i + 1]!
  const e = k1.at > k0.at ? ease[i]!(Math.min(1, Math.max(0, (ph - k0.at) / (k1.at - k0.at)))) : 1
  const names = new Set(keys.flatMap((k) => Object.keys(k.rot)))
  const rot: Record<string, Euler3> = {}
  for (const n of names) {
    const g = JUMP_GROUP.find(([re]) => re.test(n))![1]
    const s = STAND.rot[n] ?? ZERO
    const r0 = k0.rot[n] ?? s
    const r1 = k1.rot[n] ?? s
    rot[n] = [0, 1, 2].map((j) => s[j]! + (r0[j]! + (r1[j]! - r0[j]!) * e - s[j]!) * a[g]) as Euler3
  }
  const c = (k0.curl + (k1.curl - k0.curl) * e) * a.hands
  return { rot, curl: { R: c, L: c }, lift: [0, (k0.y + (k1.y - k0.y) * e) * a.legs, 0] }
}

// the pick-up: down on bent knees, the back bowed over, the right arm reaching down and forward, the head kept up
const PICK_DOWN: JumpKey = (() => {
  const rot: Record<string, Euler3> = {
    spine: [0, 0, -0.45],
    chest: [0, 0, -0.25],
    neck: [0, 0, 0.3],
    head: [0, 0, 0.35],
    upperarmR: [0.12, 0, 0.85],
    forearmR: [0, 0, 0.25],
    handR: [0, 0, -0.2],
    upperarmL: [-0.3, 0, 0.3],
    forearmL: [0, 0, 0.5],
  }
  return { at: PICK.reach, rot, curl: 0.05, y: squat(rot, 0.85, 0.35, 0.1) }
})()
const PICK_GRAB: JumpKey = { ...PICK_DOWN, at: PICK.grab, curl: 0.8 }
const PICK_KEYS: JumpKey[] = [STAND, PICK_DOWN, PICK_GRAB, { ...STAND, at: PICK.end, curl: 0.6 }]
const PICK_EASE = [easeInOut, easeInOut, easeInOut]

/** Bending down to pick something up and standing with it in the right hand (PICK's timeline, played once). */
export function pickPose(t: number, a: Amounts): Pose {
  return keyed(PICK_KEYS, PICK_EASE, t, a)
}

// the throw: weight back, the right arm swung behind; then forward and up past the hip, the hand opening; a follow-through
const THROW_WIND: JumpKey = (() => {
  const rot: Record<string, Euler3> = {
    spine: [0, -0.12, -0.05],
    chest: [0, -0.18, 0],
    upperarmR: [0.25, 0, -0.95],
    forearmR: [0, 0, 0.35],
    handR: [0, 0, -0.3],
    upperarmL: [-0.35, 0, 0.45],
    forearmL: [0, 0, 0.4],
  }
  return { at: THROW.wind, rot, curl: 0.6, y: squat(rot, 0.25, 0.05, 0.08) }
})()
const THROW_LET: JumpKey = {
  at: THROW.release,
  rot: {
    spine: [0, 0.08, 0],
    chest: [0, 0.12, 0.04],
    upperarmR: [0.12, 0, 1.25],
    forearmR: [0, 0, 0.15],
    handR: [0, 0, 0.25],
    upperarmL: [-0.3, 0, -0.2],
    forearmL: [0, 0, 0.3],
  },
  curl: 0.05,
  y: 0,
}
const THROW_FOLLOW: JumpKey = { ...THROW_LET, at: THROW.release + 0.14, rot: { ...THROW_LET.rot, upperarmR: [0.1, 0, 1.6], chest: [0, 0.16, 0.06] } }
const THROW_KEYS: JumpKey[] = [STAND, THROW_WIND, THROW_LET, THROW_FOLLOW, { ...STAND, at: THROW.end }]
const THROW_EASE = [easeInOut, (x: number) => x * x, (x: number) => 1 - (1 - x) * (1 - x), easeInOut]

/** An underarm throw with the right hand (THROW's timeline, played once). */
export function throwPose(t: number, a: Amounts): Pose {
  return keyed(THROW_KEYS, THROW_EASE, t, a)
}

/** Shaking a tree: both hands on the trunk at chest height, knees a little bent, shoving SHAKE.shoves times in
 * SHAKE.dur and looping, the body rocking with it. */
export function shakePose(t: number, a: Amounts): Pose {
  const w = Math.sin((t * a.rate * TAU * SHAKE.shoves) / SHAKE.dur)
  const rot: Record<string, Euler3> = {
    spine: [0, 0, (-0.12 - 0.06 * w) * a.body],
    chest: [0, 0, (-0.06 - 0.04 * w) * a.body],
    neck: [0, 0, 0.12 * a.head],
    head: [0, 0, 0.1 * a.head],
    upperarmR: [0.18 * a.arms, 0, (1.35 + 0.12 * w) * a.arms],
    upperarmL: [-0.18 * a.arms, 0, (1.35 + 0.12 * w) * a.arms],
    forearmR: [0, 0, (0.55 - 0.3 * w) * a.arms],
    forearmL: [0, 0, (0.55 - 0.3 * w) * a.arms],
    handR: [0, 0, -0.9 * a.hands],
    handL: [0, 0, -0.9 * a.hands],
  }
  const y = squat(rot, 0.22 * a.legs, 0.08, 0.08)
  return { rot, curl: { R: 0.7 * a.hands, L: 0.7 * a.hands }, lift: [0, y * a.legs, 0] }
}

/** Holding food out in the right hand at arm's length, the palm up, standing still and breathing, the rest idle. */
export function offerPose(t: number, a: Amounts): Pose {
  const idle = idlePose(t, a)
  const b = Math.sin(t * TAU * 0.25)
  return {
    rot: {
      ...idle.rot,
      upperarmR: [0.14 * a.arms, 0, (1.2 + 0.02 * b) * a.arms],
      forearmR: [0, 0, (0.3 + 0.03 * b) * a.arms],
      handR: [0, -1.3 * a.hands, -0.1 * a.hands],
      chest: [0, 0, -0.04 * a.body],
      head: [0, 0, -0.12 * a.head],
    },
    curl: { R: 0.3 * a.hands, L: idle.curl.L },
    lift: idle.lift,
  }
}
```

and replace the `CLIPS` line and the `HumanoClip` type after it with:

```ts
export const CLIPS = {
  walk: walkPose,
  idle: idlePose,
  wave: wavePose,
  hands: handsPose,
  chop: chopPose,
  jump: jumpPose,
  pick: pickPose,
  throw: throwPose,
  shake: shakePose,
  offer: offerPose,
} as const
/** the clips the stages' ?clip= offers; the jump and the gardener's hand clips play wherever CLIPS is looked up
 * (Dressed), driven by a walker */
export type HumanoClip = Exclude<keyof typeof CLIPS, 'jump' | 'pick' | 'throw' | 'shake' | 'offer'>
```

- [ ] **Step 4: Run it and see it pass.** `node scripts/humano/check.mjs`. Expected: seven `ok` lines and `all ok`. Then run `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep humano/pose`; expected no output.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/humano/pose.ts scripts/humano/check.mjs
git commit -m "Humano: the gardener's hand clips — a pick-up (down on planted feet, the right hand reaching, the fingers closing at the grab), an underarm throw (the arm back, then forward past the hip, the hand opening at the release), shaking a tree (both hands on the trunk, three shoves a loop) and holding food out (the right arm at arm's length, palm up) — with their timings, and checks through Vite (they end standing, knees never backwards, no NaN)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The gardener plays a hand action and carries an item

**Files:**
- Modify: `src/pinata/prototype/jardin/gardener.tsx` (the four edits below)

**Interfaces:**
- Produces:
  - `GardenerState.act?: { clip: 'pick' | 'throw' | 'shake' | 'offer'; t: number; dur: number | null }`. While it's set, the gardener stands still and plays the clip at `act.t`, which it advances. A one-shot clears itself at `dur`; a held action (`dur: null`) lasts until the page clears it.
  - `GardenerState.hold?: THREE.Object3D | null`. The gardener puts it in the rig's `handR` bone and takes out whatever was there before.

The jardín and the edificios pages never set either field, so nothing changes for them.

- [ ] **Step 1:** In the header comment, after the line ending `…as it goes. No double jumps.`, add:

```ts
// HAND ACTIONS (the park's feeding, ../parque): while GardenerState.act is set it stands still and plays that clip
// (pick, throw, shake, offer) on the action's own clock, a one-shot clearing itself at its end; whatever the page puts
// in GardenerState.hold is carried in the right hand (the rig's handR bone).
```

- [ ] **Step 2:** In `GardenerState`, after `air?: Jumping`, add:

```ts
  /** a hand action under way: it stands still and plays `clip` on the action's clock `t` (s); a one-shot ends at `dur`
   *  and is cleared then, a held one (`dur: null`: holding food out) lasts until the page clears it */
  act?: { clip: 'pick' | 'throw' | 'shake' | 'offer'; t: number; dur: number | null }
  /** what's in the right hand (placed in the hand bone's frame by the page); null or absent: nothing */
  hold?: THREE.Object3D | null
```

- [ ] **Step 3:** After `const keys = useRef(new Set<string>())` add:

```ts
  /** what's in the hand bone now */
  const held = useRef<THREE.Object3D | null>(null)
```

Replace:

```ts
    // keys walk relative to where the camera looks; a tap's goal otherwise
    let mx = 0
    let mz = 0
    if (active) {
```

with:

```ts
    // what the page put in the hand goes to the hand bone (the rig's bones exist once Dressed has mounted)
    const hand = g.getObjectByName('handR')
    if (hand && held.current !== (s.hold ?? null)) {
      held.current?.removeFromParent()
      if (s.hold) hand.add(s.hold)
      held.current = s.hold ?? null
    }
    // keys walk relative to where the camera looks; a tap's goal otherwise (not during a hand action: it stands)
    if (s.act) s.goal = null
    let mx = 0
    let mz = 0
    if (active && !s.act) {
```

- [ ] **Step 4:** Just before `// on the ground (not in a jump's flight), it eases onto the floor under it`, add:

```ts
    // a hand action: its clip on its own clock, over the walk or idle just set
    if (s.act) {
      anim.clip = s.act.clip
      anim.speed = 0
      anim.time = s.act.t
      s.act.t += dt
      if (s.act.dur !== null && s.act.t >= s.act.dur) s.act = undefined
    }
```

- [ ] **Step 5:** Type-check with `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep jardin/gardener`; expected no output. Then open `http://localhost:3003/prototype/jardin` and confirm the gardener walks and idles as before.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/jardin/gardener.tsx
git commit -m "Jardín gardener: a hand action (GardenerState.act: it stands and plays pick, throw, shake or offer on the action's clock, a one-shot clearing itself at its end) and an item in the right hand (GardenerState.hold, carried by the handR bone); pages that set neither are unchanged

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: What E does, and things in the air

**Files:**
- Create: `src/pinata/prototype/mundo/controls.ts`, `src/pinata/prototype/mundo/motion.ts`
- Test: `src/pinata/prototype/mundo/controls.test.ts`, `src/pinata/prototype/mundo/motion.test.ts`

**Interfaces:**
- Produces:
  - `REACH = { pick: 1.5, comedero: 1.5, shake: 2, catch: 3 }`, `THROW_DIST = 4`.
  - `ReachCtx`, `Action`, `chooseE(ctx) → Action | null`, `cycleHand(bag, current)`, `handOf(bag, hand)`.
  - `P3`, `G`, `BOUNCE`, `HOP`, `TOSS`, `Fall`, `Arc`, `Flight`, `fallTimes`, `fall`, `hop`, `toss`, `duration`, `at(flight, t?)`, `step(flight, dt) → boolean`.

- [ ] **Step 1: Write the failing tests** `mundo/controls.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REACH, type ReachCtx, chooseE, cycleHand, handOf } from './controls.ts'
import { addItem, newBag } from './items.ts'

const ctx = (over: Partial<ReachCtx>): ReachCtx => ({ at: { x: 0, z: 0 }, hand: null, pickups: [], tame: [], trees: [], comedero: null, ...over })

test('nothing in reach does nothing', () => {
  assert.equal(chooseE(ctx({ pickups: [{ id: 'a', x: 5, z: 0 }], trees: [{ t: 1, x: 3, z: 0 }] })), null)
})

test('E picks up the nearest pickup in reach', () => {
  const a = chooseE(ctx({ pickups: [{ id: 'far', x: 1.4, z: 0 }, { id: 'near', x: 0.5, z: 0 }] }))
  assert.deepEqual(a, { kind: 'pick', id: 'near' })
})

test('a pickup comes before the comedero, the comedero before a tree', () => {
  const tree = { t: 7, x: 1, z: 0 }
  const comedero = { x: 1, z: 0, left: 3 }
  assert.deepEqual(chooseE(ctx({ pickups: [{ id: 'p', x: 1, z: 0 }], comedero, trees: [tree] })), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE(ctx({ comedero, trees: [tree] })), { kind: 'comedero' })
  assert.deepEqual(chooseE(ctx({ comedero: { ...comedero, left: 0 }, trees: [tree] })), { kind: 'shake', tree: 7 })
})

test('with a blank card in hand, E throws it at a tame piñata in reach before anything else', () => {
  const c = ctx({ hand: 'carta', tame: [{ id: 4, x: 2.5, z: 0 }], pickups: [{ id: 'p', x: 0.2, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'catch', id: 4 })
  assert.deepEqual(chooseE({ ...c, hand: 'maiz' }), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE({ ...c, tame: [{ id: 4, x: REACH.catch + 1, z: 0 }] }), { kind: 'pick', id: 'p' })
})

test('Q cycles through what the bag holds, round to the start', () => {
  const bag = newBag()
  addItem(bag, 'maiz', 2)
  addItem(bag, 'bellota', 1)
  assert.equal(cycleHand(bag, null), 'maiz')
  assert.equal(cycleHand(bag, 'maiz'), 'bellota')
  assert.equal(cycleHand(bag, 'bellota'), 'carta')
  assert.equal(cycleHand(bag, 'carta'), 'maiz')
  bag.carta = 0
  bag.maiz = 0
  bag.bellota = 0
  assert.equal(cycleHand(bag, 'maiz'), null)
})

test('an emptied stack leaves the hand empty', () => {
  const bag = newBag()
  assert.equal(handOf(bag, 'tuna'), null)
  assert.equal(handOf(bag, 'carta'), 'carta')
  assert.equal(handOf(bag, null), null)
})
```

and `mundo/motion.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { at, duration, fall, fallTimes, hop, step, toss } from './motion.ts'

const close = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`)

test('a fall starts at the crown, lands on its spot, bounces once and comes to rest there', () => {
  const f = fall({ x: 0, y: 5, z: 0 }, { x: 1, y: 0.2, z: 0 })
  const { drop, bounce } = fallTimes(f.from, f.to)
  close(at(f, 0).y, 5)
  close(at(f, drop).y, 0.2)
  close(at(f, drop).x, 1)
  assert.ok(at(f, drop + bounce / 2).y > 0.2)
  const end = at(f, duration(f))
  close(end.y, 0.2)
  close(end.x, 1)
})

test('a fall never goes below where it lies', () => {
  const f = fall({ x: 0, y: 3, z: 0 }, { x: 0, y: 0, z: 0 })
  for (let t = 0; t <= duration(f); t += 0.01) assert.ok(at(f, t).y >= -1e-9)
})

test('a hop and a toss arc up between their ends and take their time', () => {
  const h = hop({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 })
  close(at(h, 0).y, 0)
  close(at(h, duration(h)).y, 1)
  assert.ok(at(h, duration(h) / 2).y > 0.5 + 0.5)
  const t = toss({ x: 0, y: 1, z: 0 }, { x: 4, y: 0, z: 0 })
  assert.ok(duration(t) > duration(h))
})

test('stepping says when it has ended', () => {
  const h = hop({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })
  assert.equal(step(h, 0.1), false)
  assert.equal(step(h, 1), true)
})
```

- [ ] **Step 2: Run them and see them fail.** `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./controls.ts` and `./motion.ts`.

- [ ] **Step 3: Write `mundo/controls.ts`**

```ts
// PROTOTYPE — what the gardener's buttons do (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49 and 54),
// as pure choices the page acts on: E does the most useful thing within reach (throw a blank card at a tame piñata,
// pick up what's lying there, take the comedero's maíz, or shake a tree that bears food); Q cycles what's in the hand
// through what the bag holds. R (hold out) and G (throw) need no choosing.
import { type Bag, ITEMS, type ItemKey } from './items.ts'

/** how near things must be for E (m) */
export const REACH = { pick: 1.5, comedero: 1.5, shake: 2, catch: 3 }
/** how far ahead a throw lands (m) */
export const THROW_DIST = 4

export interface Near {
  x: number
  z: number
}

export interface ReachCtx {
  /** the gardener */
  at: Near
  hand: ItemKey | null
  /** pickups still lying about, with their ids */
  pickups: readonly (Near & { id: string })[]
  /** tame piñatas, with their ids */
  tame: readonly (Near & { id: number })[]
  /** the trees that bear food, with their index */
  trees: readonly (Near & { t: number })[]
  /** the plot's comedero, and whether it has maíz left today */
  comedero: (Near & { left: number }) | null
}

export type Action =
  | { kind: 'catch'; id: number }
  | { kind: 'pick'; id: string }
  | { kind: 'comedero' }
  | { kind: 'shake'; tree: number }

const dist = (a: Near, b: Near) => Math.hypot(a.x - b.x, a.z - b.z)

function nearest<T extends Near>(from: Near, list: readonly T[], reach: number): T | null {
  let best: T | null = null
  let d = reach
  for (const o of list) {
    const e = dist(from, o)
    if (e <= d) {
      d = e
      best = o
    }
  }
  return best
}

/** what E does here, or null for nothing in reach: a card thrown at a tame piñata first (with a blank card in hand),
 * then the nearest pickup, the comedero's maíz, the nearest food tree to shake */
export function chooseE(c: ReachCtx): Action | null {
  if (c.hand === 'carta') {
    const w = nearest(c.at, c.tame, REACH.catch)
    if (w) return { kind: 'catch', id: w.id }
  }
  const p = nearest(c.at, c.pickups, REACH.pick)
  if (p) return { kind: 'pick', id: p.id }
  if (c.comedero && c.comedero.left > 0 && dist(c.at, c.comedero) <= REACH.comedero) return { kind: 'comedero' }
  const t = nearest(c.at, c.trees, REACH.shake)
  if (t) return { kind: 'shake', tree: t.t }
  return null
}

/** the next thing to hold (Q, or a swipe on the chip): through what the bag holds, in the bag's order, round to the
 * start; null when it holds nothing */
export function cycleHand(bag: Bag, current: ItemKey | null): ItemKey | null {
  const held = ITEMS.filter((k) => bag[k] > 0)
  if (!held.length) return null
  const i = current ? held.indexOf(current) : -1
  return held[(i + 1) % held.length]!
}

/** what the hand holds, kept to what the bag still has (an emptied stack leaves the hand empty) */
export const handOf = (bag: Bag, hand: ItemKey | null): ItemKey | null => (hand && bag[hand] > 0 ? hand : null)
```

- [ ] **Step 4: Write `mundo/motion.ts`**

```ts
// PROTOTYPE — small things moving through the air (docs/pinata-logic-and-behaviour.md, decisions 33 and 43): fruit
// shaken down from a crown falls to where it will lie and bounces once; a pickup hops up into the gardener's hand; a
// throw arcs from the hand to where it lands. Pure: each is a start, an end and a clock, and `at(t)` says where it is.
export interface P3 {
  x: number
  y: number
  z: number
}

/** gravity for falling fruit (m/s²), and how much of its speed a bounce keeps */
export const G = 9.8
export const BOUNCE = 0.3
/** how long a hop into the hand and a throw's flight take (s), and how high their arcs rise (m) */
export const HOP = { dur: 0.42, rise: 0.7 }
export const TOSS = { dur: 0.55, rise: 1.2 }

export interface Fall {
  kind: 'fall'
  from: P3
  /** where it comes to rest (y: the ground there) */
  to: P3
  t: number
}

export interface Arc {
  kind: 'arc'
  from: P3
  to: P3
  t: number
  dur: number
  rise: number
}

export type Flight = Fall | Arc

/** a fall from `from` straight down onto `to`: the drop's time, then one bounce */
export function fallTimes(from: P3, to: P3) {
  const h = Math.max(0, from.y - to.y)
  const drop = Math.sqrt((2 * h) / G)
  const up = Math.sqrt(2 * G * h) * BOUNCE
  return { drop, bounce: (2 * up) / G, up }
}

export const fall = (from: P3, to: P3): Fall => ({ kind: 'fall', from, to, t: 0 })
export const hop = (from: P3, to: P3): Arc => ({ kind: 'arc', from, to, t: 0, dur: HOP.dur, rise: HOP.rise })
export const toss = (from: P3, to: P3): Arc => ({ kind: 'arc', from, to, t: 0, dur: TOSS.dur, rise: TOSS.rise })

/** how long the flight takes (s) */
export function duration(f: Flight): number {
  if (f.kind === 'arc') return f.dur
  const { drop, bounce } = fallTimes(f.from, f.to)
  return drop + bounce
}

/** where the flight is at its clock `t` (clamped to its end) */
export function at(f: Flight, t = f.t): P3 {
  if (f.kind === 'arc') {
    const k = Math.min(1, Math.max(0, t / f.dur))
    return {
      x: f.from.x + (f.to.x - f.from.x) * k,
      y: f.from.y + (f.to.y - f.from.y) * k + Math.sin(k * Math.PI) * f.rise,
      z: f.from.z + (f.to.z - f.from.z) * k,
    }
  }
  const { drop, bounce, up } = fallTimes(f.from, f.to)
  const k = Math.min(1, drop > 0 ? t / drop : 1)
  // falling, it drifts from under the crown to where it will lie
  const x = f.from.x + (f.to.x - f.from.x) * k
  const z = f.from.z + (f.to.z - f.from.z) * k
  if (t <= drop) return { x, y: f.from.y - 0.5 * G * t * t, z }
  const b = Math.min(t - drop, bounce)
  return { x, y: f.to.y + up * b - 0.5 * G * b * b, z }
}

/** moves the flight's clock on by `dt`; whether it has ended */
export function step(f: Flight, dt: number): boolean {
  f.t += dt
  return f.t >= duration(f)
}
```

- [ ] **Step 5: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 125`, `ℹ fail 0`.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/mundo/controls.ts src/pinata/prototype/mundo/controls.test.ts src/pinata/prototype/mundo/motion.ts src/pinata/prototype/mundo/motion.test.ts
git commit -m "Mundo: what E does within reach (a card at a tame piñata with a card in hand, then the nearest pickup, the comedero's maíz, a food tree to shake), Q cycling the hand through the bag, and things in the air (a fall from the crown with one bounce, a hop to the hand, a toss)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Hanging pickups, the comedero's grain, and portraits in the save

**Files:**
- Modify (whole files below): `src/pinata/prototype/mundo/pickups.ts`, `src/pinata/prototype/fauna/sim.ts`, `src/pinata/prototype/mundo/partida.ts`, `src/pinata/prototype/fauna/deck.ts`
- Test (whole files below): `mundo/pickups.test.ts`, `fauna/feeding.test.ts`, `mundo/partida.test.ts`, `fauna/deck.test.ts`. Each gains one test at its end.

**Interfaces:**
- Produces:
  - `Pickup.y?` (height above the ground) and `PickupWorld.extra?: Pickup[]` (always there, back each dawn).
  - `GroundFood.bites` and `GroundFood.tag?`. `FaunaSim.place(food, x, z, bites, tag?) → id`, `tagged(tag)`, `takeTagged(tag) → bites`. Eating takes one bite, and a food is gone with its last. `throwFood` sets `bites: 1`.
  - `COMEDERO = 3`, `Comedero { day, left }`, and `Partida.comedero`. It is saved under `KEYS`' new `'comedero'`, is full again on a later day, and is refilled by `newDay` and emptied by `reset`.
  - `Card.portrait?: string`. `normalizeDeck` keeps it only if it starts with `data:image/`.

- [ ] **Step 1: Write the failing tests.** Replace each test file with the version below. The only change in each is one new test at the end, plus `COMEDERO` in `partida.test.ts`'s import.

`mundo/pickups.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AREA } from './areas.ts'
import { type PickupWorld, Pickups, SHAKE } from './pickups.ts'

// an encino, a sabino, a palo verde and 60 more encinos far off, over a 2 × 2 area square of lawn
const trees = [10, 10, 1, 6, 30, 10, 0, 9, 50, 10, 3, 5]
for (let i = 0; i < 60; i++) trees.push(20 + i * 3, 200, 1, 6)
const world: PickupWorld = { trees, bounds: { x0: 0, z0: 0, x1: 2 * AREA, z1: 2 * AREA }, lawn: (x, z) => z > 100 && z < 150, open: (_x, z) => z > 100 }
const all = (p: Pickups) => p.near(AREA, AREA, 400)

test('fruit lies only under the trees that bear food, the same way every time', () => {
  const a = new Pickups(world)
  const b = new Pickups(world)
  const fruit = all(a).filter((p) => p.tree !== undefined)
  assert.ok(fruit.length > 20)
  assert.ok(fruit.every((p) => p.tree !== 1))
  assert.ok(fruit.every((p) => (p.tree === 2 ? p.item === 'semillas' : p.item === 'bellota')))
  assert.deepEqual(all(a).map((p) => p.id), all(b).map((p) => p.id))
  assert.ok(fruit.every((p) => Math.hypot(p.x - trees[p.tree! * 4]!, p.z - trees[p.tree! * 4 + 1]!) <= 2.4 + 1e-9))
})

test('trébol grows only on the lawn', () => {
  const clover = all(new Pickups(world)).filter((p) => p.item === 'trebol')
  assert.ok(clover.length > 0)
  assert.ok(clover.every((p) => world.lawn(p.x, p.z)))
})

test('one card an area a day, on open ground, different spots on different days', () => {
  const p = new Pickups(world, 3)
  const cards = all(p).filter((q) => q.item === 'carta')
  assert.ok(cards.length >= 1 && cards.length <= 4)
  assert.ok(cards.every((c) => world.open(c.x, c.z)))
  const areas = new Set(cards.map((c) => `${Math.floor(c.x / AREA)},${Math.floor(c.z / AREA)}`))
  assert.equal(areas.size, cards.length)
  p.newDay(4)
  const next = all(p).filter((q) => q.item === 'carta')
  assert.notDeepEqual(next.map((c) => [c.x, c.z]), cards.map((c) => [c.x, c.z]))
})

test('a pickup is taken once, and back at dawn', () => {
  const p = new Pickups(world)
  const first = all(p)[0]!
  assert.equal(p.take(first.id), first.item)
  assert.equal(p.take(first.id), null)
  assert.ok(!all(p).some((q) => q.id === first.id))
  p.newDay(1)
  assert.ok(all(p).some((q) => q.id === first.id))
  assert.equal(p.take('nothing'), null)
})

test('a food tree shakes once a day, a tree bearing nothing never', () => {
  const p = new Pickups(world)
  const drops = p.shake(0)
  assert.ok(drops.length >= 1 && drops.length <= SHAKE)
  assert.ok(drops.every((d) => d.item === 'bellota'))
  assert.deepEqual(p.shake(0), [])
  assert.deepEqual(p.shake(1), [])
  assert.ok(p.near(10, 10, 3).some((q) => q.id === drops[0]!.id))
  p.newDay(1)
  assert.ok(p.shake(0).length >= 1)
})

test("today's taking and shaking survive a save on the same day only", () => {
  const p = new Pickups(world, 2)
  const f = all(p).find((q) => q.tree !== undefined)!
  p.take(f.id)
  p.shake(f.tree!)
  const saved = JSON.parse(JSON.stringify(p))
  const same = new Pickups(world, 2)
  same.restore(saved)
  assert.equal(same.take(f.id), null)
  assert.deepEqual(same.shake(f.tree!), [])
  const later = new Pickups(world, 3)
  later.restore(saved)
  assert.equal(later.take(f.id), f.item)
})

test('extra spots (the nopal’s tunas) hang where they are put, are taken once, and are back at dawn', () => {
  const p = new Pickups({ ...world, extra: [{ id: 'tuna:0', item: 'tuna', x: 3, y: 1.1, z: 4 }] }, 0)
  const t = p.near(3, 4, 1).find((q) => q.id === 'tuna:0')
  assert.ok(t && t.y === 1.1 && t.item === 'tuna')
  assert.equal(p.take('tuna:0'), 'tuna')
  assert.ok(!p.near(3, 4, 1).some((q) => q.id === 'tuna:0'))
  p.newDay(1)
  assert.ok(p.near(3, 4, 1).some((q) => q.id === 'tuna:0'))
})
```

`fauna/feeding.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Areas } from '../mundo/areas.ts'
import { KINDS } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { CATCH_REACH, FaunaSim, KEEP } from './sim.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust } from './trust.ts'
import { utilityBrain } from './utility.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const DT = 1 / 60
const sim = (areas?: Areas) => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 5, brain: utilityBrain, perception: allRound, areas })
const run = (f: FaunaSim, s: number, at: (t: number) => [number, number] = () => [0, 0]) => {
  for (let t = 0; t < s; t += DT) f.tick(DT, ...at(t))
}
const counting = (f: FaunaSim) => {
  const spent: string[] = []
  f.spend = (food) => (spent.push(food), true)
  return spent
}

test('a bold gallo eats maíz from the hand held out, one bite at a time', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.gallo, { x: 4, z: 0 })
  f.hand = 'maiz'
  f.offering = true
  run(f, 12)
  assert.ok(spent.length >= 2, `${spent.length} bites`)
  assert.ok(spent.every((s) => s === 'maiz'))
  assert.ok(w.trust > 0 && w.touched)
  assert.ok(Math.hypot(w.x, w.z) < 1.6)
})

test('held but not held out, it comes close and waits, and nothing is eaten', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.gallo, { x: 4, z: 0 })
  f.hand = 'maiz'
  run(f, 8)
  assert.equal(spent.length, 0)
  assert.equal(w.trust, 0)
})

test('a timid conejo keeps its distance from the hand until it trusts enough', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.conejo, { x: 6, z: 0 })
  f.hand = 'trebol'
  f.offering = true
  run(f, 10)
  assert.equal(spent.length, 0)
  assert.ok(Math.hypot(w.x, w.z) > KEEP.food + 0.5)
})

test('food it ignores draws nothing from the hand', () => {
  const f = sim()
  const spent = counting(f)
  f.population.add(KINDS.gallo, { x: 3, z: 0 })
  f.hand = 'bellota'
  f.offering = true
  run(f, 8)
  assert.equal(spent.length, 0)
})

test('an empty bag empties the hand', () => {
  const f = sim()
  f.spend = () => false
  const w = f.population.add(KINDS.gallo, { x: 3, z: 0 })
  f.hand = 'maiz'
  f.offering = true
  run(f, 8)
  assert.equal(f.hand, null)
  assert.equal(w.trust, 0)
})

test('thrown food is eaten whole by a piñata that wants it, even a timid one far from the gardener', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 40, z: 0 })
  f.throwFood('trebol', 43, 0)
  f.throwFood('bellota', 41, 1)
  run(f, 10)
  assert.deepEqual(f.groundFood.map((g) => g.food), ['bellota'])
  const gain = biteTrust('conejo', w.genes.temperament, 2, false)
  assert.ok(Math.abs(w.trust - gain) < 1e-9, `${w.trust} vs ${gain}`)
  f.clearGround()
  assert.equal(f.groundFood.length, 0)
})

test('the others of its kind that see it fed take a share, and so does its area', () => {
  const areas = new Areas()
  const f = sim(areas)
  const a = f.population.add(KINDS.conejo, { x: 40, z: 0 })
  const b = f.population.add(KINDS.conejo, { x: 43, z: 2 })
  const gallo = f.population.add(KINDS.gallo, { x: 42, z: -2 })
  run(f, 0.5)
  f.throwFood('trebol', 40.5, 0)
  run(f, 3)
  assert.ok(a.trust > 0)
  assert.ok(b.trust > 0 && b.trust < a.trust)
  assert.equal(gallo.trust, 0)
  assert.ok(areas.get('conejo', 40, 0) > 0)
})

test('scaring costs trust, and a hit costs more', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 8, z: 0 })
  run(f, 0.1)
  w.trust = 40
  run(f, 1.5, (t) => [4.2 * t, 0])
  assert.equal(w.intent, 'flee')
  assert.equal(w.trust, 40 - SCARE)
  f.startle(w.id)
  assert.equal(w.trust, 40 - SCARE - HIT)
})

test('a new piñata starts from half of what its area thinks of the gardener', () => {
  const areas = new Areas()
  areas.add('venado', 30, 30, 60)
  const f = sim(areas)
  const w = f.population.add(KINDS.venado, { x: 30, z: 30 })
  run(f, 0.05)
  assert.equal(w.trust, 30)
})

test('a tame piñata follows the gardener and never flees them', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 8, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  run(f, 5)
  assert.equal(w.intent, 'approach')
  assert.ok(Math.abs(Math.hypot(w.x, w.z) - KEEP.tame) < 0.3, `${Math.hypot(w.x, w.z)}`)
  run(f, 1, (t) => [4.2 * t, 0])
  assert.notEqual(w.intent, 'flee')
})

test('a card catches a tame piñata in reach, and nothing else', () => {
  const f = sim()
  const shy = f.population.add(KINDS.conejo, { x: 2, z: 0 })
  const far = f.population.add(KINDS.venado, { x: 20, z: 0 })
  run(f, 0.05)
  far.trust = TAME
  assert.equal(f.catch(shy.id), null)
  assert.equal(f.catch(far.id), null)
  shy.trust = TAME
  const v = f.version
  const caught = f.catch(shy.id)
  assert.ok(caught && caught.kind === 'conejo' && caught.id === shy.id)
  assert.ok(!f.wilds.includes(shy))
  assert.ok(f.version > v)
  assert.ok(CATCH_REACH >= 2)
})

test('piñatas on top of each other ease apart, and a venado shoves the gardener', () => {
  const f = sim()
  const a = f.population.add(KINDS.conejo, { x: 30, z: 0 })
  const b = f.population.add(KINDS.conejo, { x: 30, z: 0 })
  const v = f.population.add(KINDS.venado, { x: 0.2, z: 0 })
  f.tick(DT, 0, 0)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0)
  assert.ok(f.push.x < 0, `${f.push.x}`)
  assert.ok(v.x > 0.2)
})

test('a tame piñata eats nothing: thrown food is left for the others, the hand stays full', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.conejo, { x: 2, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  f.throwFood('trebol', 3, 0)
  f.hand = 'trebol'
  f.offering = true
  run(f, 6)
  assert.equal(f.groundFood.length, 1)
  assert.equal(spent.length, 0)
})

test("an area moves by the witnesses' share of a bite", () => {
  const areas = new Areas()
  const f = sim(areas)
  const w = f.population.add(KINDS.conejo, { x: 40, z: 0 })
  f.throwFood('trebol', 41, 0)
  run(f, 4)
  const gain = biteTrust('conejo', w.genes.temperament, 2, false)
  assert.ok(Math.abs(areas.get('conejo', 40, 0) - gain * WITNESS) < 1e-9)
})

test('a hit costs exactly HIT, though it sets the piñata fleeing', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 5, z: 0 })
  run(f, 0.5)
  w.trust = 60
  f.startle(w.id)
  run(f, 1)
  assert.equal(w.intent, 'flee')
  assert.equal(w.trust, 60 - HIT)
})

test('a tame piñata keeps up with the gardener walking away', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 2, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  run(f, 10, (t) => [-2.2 * t, 0])
  assert.ok(Math.hypot(w.x - -22, w.z) < 4, `${Math.hypot(w.x + 22, w.z)} m behind`)
})

test('food thrown into water lands on the shore, and is eaten', () => {
  const shore: Ground = { walkable: (x) => x < 45, habitat: () => 'pradera' }
  const f = new FaunaSim({ ground: shore, kinds: Object.values(KINDS), cap: 0, seed: 5, brain: utilityBrain, perception: allRound })
  const w = f.population.add(KINDS.conejo, { x: 40, z: 5 })
  run(f, 0.1, () => [30, 0])
  const id = f.throwFood('trebol', 47, 0)
  assert.ok(id !== null)
  assert.ok(f.groundFood[0]!.x < 45)
  run(f, 10, () => [30, 0])
  assert.equal(f.groundFood.length, 0)
  assert.ok(w.trust > 0)
})

test('with nowhere walkable on the way, nothing is thrown', () => {
  const f = new FaunaSim({ ground: { walkable: () => false, habitat: () => null }, kinds: Object.values(KINDS), cap: 0, seed: 5, brain: utilityBrain, perception: allRound })
  assert.equal(f.throwFood('maiz', 3, 0), null)
  assert.equal(f.groundFood.length, 0)
})

test('food set down with several bites is eaten a bite at a time, and taken back by its tag', () => {
  const f = sim()
  const w = f.population.add(KINDS.gallo, { x: 40, z: 0 })
  f.place('maiz', 41, 0, 3, 'comedero')
  run(f, 4)
  const left = f.tagged('comedero')?.bites ?? 0
  assert.ok(left < 3, `${left} bites left`)
  assert.ok(w.trust > 0)
  assert.equal(f.takeTagged('comedero'), left)
  assert.equal(f.tagged('comedero'), null)
  assert.equal(f.takeTagged('comedero'), 0)
})
```

`mundo/partida.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { AREA } from './areas.ts'
import { addItem, newBag } from './items.ts'
import { COMEDERO, KEYS, Partida, SAVE_VERSION, START_HOURS } from './partida.ts'
import { Pickups } from './pickups.ts'
import { Saver, memoryStore } from './store.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const pickups = (day = 0) => new Pickups({ trees: [10, 10, 1, 6], bounds: { x0: 0, z0: 0, x1: AREA, z1: AREA }, lawn: () => false, open: () => true }, day)

test('a new game: starting bag, empty deck, day 0 in the morning', async () => {
  const p = new Partida()
  await p.load(memoryStore())
  assert.deepEqual(p.bag, newBag())
  assert.deepEqual(p.deck, [])
  assert.equal(p.day, 0)
  assert.equal(p.hours, START_HOURS)
})

test('everything saved comes back', async () => {
  const store = memoryStore()
  const p = new Partida()
  addItem(p.bag, 'bellota', 3)
  p.areas.add('conejo', 5, 5, 40)
  p.day = 3
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  const w = sim.population.add(KINDS.conejo, { x: 30, z: 0 })
  sim.tick(1 / 60, 0, 0)
  w.touched = true
  w.trust = 22
  const pk = pickups(3)
  pk.shake(0)
  const saver = new Saver(store)
  p.save(saver, { hours: 14.5, pickups: pk, sim })
  await saver.flush()
  assert.deepEqual([...store.data.keys()].sort(), [...KEYS].sort())
  const q = new Partida()
  await q.load(store)
  assert.equal(q.bag.bellota, 3)
  assert.equal(q.day, 3)
  assert.equal(q.hours, 14.5)
  assert.equal(q.areas.get('conejo', 5, 5), 40)
  assert.equal(q.remembered.length, 1)
  assert.equal(q.remembered[0]!.trust, 22)
  const again = pickups(3)
  again.restore(q.pickups)
  assert.deepEqual(again.shake(0), [])
})

test('an older save starts a new game', async () => {
  const store = memoryStore()
  await store.set('meta', { version: SAVE_VERSION - 1, day: 9, hours: 3 })
  await store.set('bag', { bellota: 9 })
  const p = new Partida()
  await p.load(store)
  assert.equal(p.day, 0)
  assert.equal(p.bag.bellota, 0)
})

test('a new day fades the areas, puts the pickups back and clears the food on the ground', () => {
  const p = new Partida()
  p.areas.add('gallo', 1, 1, 50)
  const pk = pickups(0)
  const f = pk.near(10, 10, 5)[0]
  if (f) pk.take(f.id)
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.throwFood('maiz', 0, 0)
  p.newDay(2, pk, sim)
  assert.equal(p.day, 2)
  assert.ok(Math.abs(p.areas.get('gallo', 1, 1) - 50 * 0.8 * 0.8) < 1e-9)
  assert.equal(pk.day, 2)
  if (f) assert.ok(pk.near(10, 10, 5).some((q) => q.id === f.id))
  assert.equal(sim.groundFood.length, 0)
  p.newDay(1, pk, sim)
  assert.equal(p.day, 2)
})

test('reset empties the save and starts again', async () => {
  const store = memoryStore()
  const p = new Partida()
  addItem(p.bag, 'tuna', 2)
  await store.set('bag', p.bag)
  await p.reset(store)
  assert.equal(store.data.size, 0)
  assert.deepEqual(p.bag, newBag())
})

test('ids never repeat across saves: the next id is past every card and remembered piñata', async () => {
  const store = memoryStore()
  const p = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.population.nextId = 12
  p.deck.push({ id: 20, kind: 'gallo', sex: 'macho', genes: KINDS.gallo.base, number: 56, name: 'El Gallo', caught: { day: 0, x: 0, z: 0 } })
  const saver = new Saver(store)
  p.save(saver, { hours: 9, pickups: pickups(), sim })
  await saver.flush()
  const q = new Partida()
  await q.load(store)
  assert.equal(q.nextId, 21)
})

test('the comedero is full each dawn, and a same-day save keeps what was taken', async () => {
  const store = memoryStore()
  const p = new Partida()
  assert.equal(p.comedero.left, COMEDERO)
  p.comedero.left = 1
  p.day = 2
  p.comedero.day = 2
  const saver = new Saver(store)
  p.save(saver, { hours: 10, pickups: pickups(2), sim: null })
  await saver.flush()
  const q = new Partida()
  await q.load(store)
  assert.equal(q.comedero.left, 1)
  q.newDay(3, pickups(2), null)
  assert.deepEqual(q.comedero, { day: 3, left: COMEDERO })
})
```

`fauna/deck.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newBag } from '../mundo/items.ts'
import { type Card, LOTERIA, cardName, normalizeDeck, tryCatch } from './deck.ts'
import { KINDS } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import { utilityBrain } from './utility.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const sim = () => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })

test('each kind has its Lotería number, clear of the traditional 1–54, and a name by sex', () => {
  assert.ok(Object.values(LOTERIA).every((n) => n > 54))
  assert.equal(new Set(Object.values(LOTERIA)).size, 3)
  assert.equal(cardName('venado', 'hembra'), 'La Cierva')
  assert.equal(cardName('conejo', 'macho'), 'El Conejo')
})

test('a tame piñata in reach becomes a card, taking a blank one from the bag', () => {
  const f = sim()
  const w = f.population.add(KINDS.venado, { x: 1, z: 0 })
  f.tick(1 / 60, 0, 0)
  w.trust = TAME
  const bag = newBag()
  const deck: Card[] = []
  const r = tryCatch(f, bag, deck, w.id, 7)
  assert.ok(r.ok)
  assert.equal(bag.carta, 4)
  assert.equal(deck.length, 1)
  assert.equal(deck[0]!.number, LOTERIA.venado)
  assert.equal(deck[0]!.caught.day, 7)
  assert.equal(deck[0]!.genes, w.genes)
})

test('no card, or a piñata not ready, catches nothing and spends nothing', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 1, z: 0 })
  f.tick(1 / 60, 0, 0)
  const bag = newBag()
  const deck: Card[] = []
  assert.deepEqual(tryCatch(f, bag, deck, w.id, 0), { ok: false, why: 'not-ready' })
  assert.equal(bag.carta, 5)
  w.trust = TAME
  bag.carta = 0
  assert.deepEqual(tryCatch(f, bag, deck, w.id, 0), { ok: false, why: 'no-card' })
  assert.ok(f.wilds.includes(w))
})

test('a saved deck is cleaned: unknown kinds and broken genes dropped, numbers and names from the kind', () => {
  const genes = KINDS.gallo.base
  const deck = normalizeDeck([
    { id: 3, kind: 'gallo', sex: 'macho', genes, number: 1, name: 'x', caught: { day: 2, x: 1, z: 2 } },
    { id: 4, kind: 'dragon', sex: 'macho', genes },
    { id: 5, kind: 'gallo', sex: 'macho', genes: { temperament: {}, body: {} } },
  ])
  assert.equal(deck.length, 1)
  assert.equal(deck[0]!.number, LOTERIA.gallo)
  assert.equal(deck[0]!.name, 'El Gallo')
  assert.deepEqual(normalizeDeck('nope'), [])
})

test('a saved card keeps its portrait, and anything that isn’t an image is dropped', () => {
  const genes = KINDS.conejo.base
  const deck = normalizeDeck([
    { id: 1, kind: 'conejo', sex: 'hembra', genes, portrait: 'data:image/png;base64,AAAA' },
    { id: 2, kind: 'conejo', sex: 'hembra', genes, portrait: 'javascript:alert(1)' },
  ])
  assert.equal(deck[0]!.portrait, 'data:image/png;base64,AAAA')
  assert.equal(deck[1]!.portrait, undefined)
})
```

- [ ] **Step 2: Run them and see them fail.** `pnpm test:fauna`. Expected: 4 failures, from `place` and `COMEDERO` not existing, the extra spots being absent, and `portrait` being dropped.

- [ ] **Step 3: Replace `mundo/pickups.ts`**

```ts
// PROTOTYPE — what lies about the park to pick up (docs/pinata-logic-and-behaviour.md, decisions 33, 36 and 46): 0–3
// fruit under each tree that bears food (bellotas under the encinos, the palo verde's seed pods), placed the same way
// every time; trébol in patches on the open lawns; one blank card an area a day on open ground; and any extra spots the
// page adds (the plot's nopal's tunas, up on its pads). What's taken stays taken until dawn. Shaking a food tree drops
// up to SHAKE more, once a day. Pure data: the view draws `near(...)`.
import { AREA, areaOf } from './areas.ts'
import type { ItemKey } from './items.ts'

/** the park's tree kinds, in ParkData.trees' order (parque/data/types.ts TREE_KINDS) */
export const TREE_KINDS = ['sabino', 'encino', 'anacahuita', 'paloVerde'] as const

/** what each tree kind drops (none: it bears nothing a piñata here eats) */
export const TREE_FOOD: Record<(typeof TREE_KINDS)[number], ItemKey | null> = {
  sabino: null,
  encino: 'bellota',
  anacahuita: null,
  paloVerde: 'semillas',
}

export interface Pickup {
  id: string
  item: ItemKey
  x: number
  z: number
  /** how high it hangs (m above the ground; absent: on the ground) */
  y?: number
  /** the tree it fell from, if any */
  tree?: number
}

/** the most fruit a shake drops */
export const SHAKE = 3
/** the lawn is scanned every LAWN m for trébol patches, a patch at PATCH_CHANCE of the lawn points */
export const LAWN = 8
export const PATCH_CHANCE = 0.12
/** the pickups' grid square (m), for `near` */
const CELL = 16

export const hash2 = (a: number, b: number) => {
  const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
  return h - Math.floor(h)
}

export interface PickupWorld {
  /** four numbers a tree: x, z, kind (an index into TREE_KINDS), height (m) — ParkData.trees */
  trees: readonly number[]
  /** the rectangle to scan for lawns and cards */
  bounds: { x0: number; z0: number; x1: number; z1: number }
  /** open lawn, where trébol grows */
  lawn: (x: number, z: number) => boolean
  /** open, walkable ground, where a card may lie */
  open: (x: number, z: number) => boolean
  /** spots that are always there, back each dawn like the rest (the nopal's tunas) */
  extra?: readonly Pickup[]
}

export class Pickups {
  readonly world: PickupWorld
  /** the ones that are always there (tree fruit, trébol), by grid square */
  readonly cells = new Map<string, Pickup[]>()
  /** today's: the cards and the shaken fruit */
  today: Pickup[] = []
  taken = new Set<string>()
  shaken = new Set<number>()
  day = -1

  constructor(world: PickupWorld, day = 0) {
    this.world = world
    const { trees, bounds, lawn } = world
    for (let t = 0; t < trees.length / 4; t++) {
      const food = TREE_FOOD[TREE_KINDS[trees[t * 4 + 2]!] ?? 'sabino']
      if (!food) continue
      const n = Math.floor(hash2(t, 1) * 4)
      for (let i = 0; i < n; i++) this.place({ id: `t${t}:${i}`, item: food, tree: t, ...this.round(t, i, 0.8, 2.4) })
    }
    for (let x = bounds.x0; x < bounds.x1; x += LAWN)
      for (let z = bounds.z0; z < bounds.z1; z += LAWN) {
        if (hash2(x, z) >= PATCH_CHANCE || !lawn(x, z)) continue
        const n = 2 + Math.floor(hash2(z, x) * 3)
        for (let i = 0; i < n; i++) {
          const a = hash2(x + i, z) * Math.PI * 2
          const d = 0.4 + hash2(x, z + i) * 1.4
          const p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }
          if (lawn(p.x, p.z)) this.place({ id: `l${x},${z}:${i}`, item: 'trebol', ...p })
        }
      }
    for (const p of world.extra ?? []) this.place(p)
    this.newDay(day)
  }

  /** a spot `lo`–`hi` m round tree `t`, the same every time for the same `i` and `salt` */
  round(t: number, i: number, lo: number, hi: number, salt = 0) {
    const tx = this.world.trees[t * 4]!
    const tz = this.world.trees[t * 4 + 1]!
    const a = hash2(t + salt, i + 2) * Math.PI * 2
    const d = lo + hash2(t + i + salt, 3) * (hi - lo)
    return { x: tx + Math.cos(a) * d, z: tz + Math.sin(a) * d }
  }

  place(p: Pickup) {
    const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`
    const list = this.cells.get(k)
    if (list) list.push(p)
    else this.cells.set(k, [p])
  }

  /** dawn: everything back, one card an area on its open ground, the trees shakeable again */
  newDay(day: number) {
    if (day === this.day) return
    this.day = day
    this.taken.clear()
    this.shaken.clear()
    this.today = []
    const { bounds, open } = this.world
    for (let ax = Math.floor(bounds.x0 / AREA); ax * AREA < bounds.x1; ax++)
      for (let az = Math.floor(bounds.z0 / AREA); az * AREA < bounds.z1; az++)
        for (let tries = 0; tries < 8; tries++) {
          const x = (ax + hash2(ax * 31 + day, az + tries)) * AREA
          const z = (az + hash2(az * 17 + tries, ax + day)) * AREA
          if (x < bounds.x0 || x >= bounds.x1 || z < bounds.z0 || z >= bounds.z1 || !open(x, z)) continue
          this.today.push({ id: `c${areaOf(x, z)}:${day}`, item: 'carta', x, z })
          break
        }
  }

  /** the pickups still lying within `reach` m of (x, z) */
  near(x: number, z: number, reach: number): Pickup[] {
    const out: Pickup[] = []
    const r = Math.ceil(reach / CELL)
    const i0 = Math.floor(x / CELL)
    const j0 = Math.floor(z / CELL)
    const fits = (p: Pickup) => !this.taken.has(p.id) && Math.hypot(p.x - x, p.z - z) <= reach
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (const p of this.cells.get(`${i},${j}`) ?? []) if (fits(p)) out.push(p)
    for (const p of this.today) if (fits(p)) out.push(p)
    return out
  }

  /** picks one up: its item, or null if it's gone or never was */
  take(id: string): ItemKey | null {
    if (this.taken.has(id)) return null
    const p = this.today.find((q) => q.id === id) ?? [...this.cells.values()].flat().find((q) => q.id === id)
    if (!p) return null
    this.taken.add(id)
    return p.item
  }

  /** shakes tree `t`: up to SHAKE of its fruit drop round it, once a day (none from a tree that bears no food) */
  shake(t: number): Pickup[] {
    const food = TREE_FOOD[TREE_KINDS[this.world.trees[t * 4 + 2]!] ?? 'sabino']
    if (!food || this.shaken.has(t)) return []
    this.shaken.add(t)
    const n = 1 + Math.floor(hash2(t, this.day + 5) * SHAKE)
    const drops: Pickup[] = []
    for (let i = 0; i < n; i++) drops.push({ id: `s${t}:${this.day}:${i}`, item: food, tree: t, ...this.round(t, i, 0.6, 2, this.day + 7) })
    this.today.push(...drops)
    return drops
  }

  toJSON() {
    return { day: this.day, taken: [...this.taken], shaken: [...this.shaken] }
  }

  /** today's state from a save: what was taken and shaken, if it's the same day (a new day starts fresh) */
  restore(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const r = raw as { day?: unknown; taken?: unknown; shaken?: unknown }
    if (r.day !== this.day) return
    if (Array.isArray(r.shaken)) for (const t of r.shaken) if (typeof t === 'number') this.shake(t)
    if (Array.isArray(r.taken)) for (const id of r.taken) if (typeof id === 'string') this.taken.add(id)
  }
}
```

- [ ] **Step 4: Replace `fauna/sim.ts`**

```ts
// PROTOTYPE — the park's wild piñatas as one simulation, with no three.js or React in it (so node --test runs it): each
// frame the gardener's position comes in, piñatas appear and go round them (the remembered ones back at their homes),
// alarms spread, each piñata senses and thinks a few times a second (its Perception and Brain, both swappable; a tame
// one just follows), eats what it's offered or finds on the ground, and its body moves every frame, bodies easing
// apart where they bump. Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
import type { FoodKey } from '../mundo/items.ts'
import { type Order, stepBody } from './body.ts'
import type { Brain, Decision } from './brain.ts'
import { appeal } from './diet.ts'
import { type Alarm, heed, prune, raise } from './herd.ts'
import { KINDS, type Kind, type KindKey, type Sex } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { type Rng, rng } from './rng.ts'
import type { Gardener, Held, Perception, Senses } from './senses.ts'
import type { Genes } from './stats.ts'
import { clamp01 } from './stats.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust, clampTrust, handTrust } from './trust.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'

export interface SimOptions {
  ground: Ground
  kinds: Kind[]
  cap: number
  seed: number
  brain: Brain
  perception: Perception
  /** what each area thinks of the gardener (kept by the page, saved with the game) */
  areas?: Areas
}

/** what the gardener has in hand */
export type HandItem = FoodKey | 'bat' | null

/** a food on the ground: thrown there, or the comedero's grain */
export interface GroundFood {
  id: number
  food: FoodKey
  x: number
  z: number
  /** bites left: a thrown food is one, eaten whole; the comedero holds several */
  bites: number
  /** what it is, for the page to find it again ('comedero') */
  tag?: string
}

/** a caught piñata, for its card */
export interface Caught {
  id: number
  kind: KindKey
  sex: Sex
  genes: Genes
  x: number
  z: number
}

/** s between tries at placing a group */
export const SPAWN_EVERY = 0.5
/** how close it stops to the gardener: confronting, to food it'll take from the hand, tame, and otherwise (m) */
export const KEEP = { confront: 1.1, food: 1.2, tame: 2, look: 3 }
/** how close it must be to take a bite from the hand, and to eat a food on the ground (m) */
export const BITE_REACH = 1.5
export const EAT_REACH = 0.6
/** s between bites from the hand, and how long a bite takes */
export const BITE_EVERY = 1.5
export const BITE = 1.2
/** how close the gardener must be to throw a card at a tame piñata (m) */
export const CATCH_REACH = 3
/** the gardener's body, for bumping */
export const GARDENER = { r: 0.3, mass: 3 }

/** a tame piñata's mind: it follows the gardener while it can see them, and never flees them */
const tameBrain: Pick<Brain, 'decide'> = {
  decide: ({ senses }): Decision =>
    senses.noticed ? { intent: 'approach', scores: null, reason: 'tame: follows you' } : { intent: 'wander', scores: null, reason: 'tame: lost sight of you' },
}

export class FaunaSim {
  readonly population: Population
  readonly ground: Ground
  readonly r: Rng
  readonly areas: Areas
  brain: Brain
  perception: Perception
  alarms: Alarm[] = []
  /** s since it started */
  now = 0
  /** what the gardener holds; `offering` while they hold it out (R) */
  hand: HandItem = null
  offering = false
  /** food thrown to the ground, still uneaten */
  groundFood: GroundFood[] = []
  nextFood = 1
  /** takes one food from the gardener's bag for a bite from the hand; false if there's none left (the page sets it) */
  spend: (food: FoodKey) => boolean = () => true
  readonly gardener: Gardener = { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing' }
  /** how far the piñatas shoved the gardener this frame (the page moves them by it) */
  readonly push = { x: 0, z: 0 }
  /** bumps whenever piñatas appear or go, so the view knows to redraw its list */
  version = 0
  last: { x: number; z: number } | null = null
  sinceSpawn = SPAWN_EVERY

  constructor(o: SimOptions) {
    this.ground = o.ground
    this.r = rng(o.seed)
    this.brain = o.brain
    this.perception = o.perception
    this.areas = o.areas ?? new Areas()
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING }, this.r)
  }

  get wilds(): readonly Wild[] {
    return this.population.wilds
  }

  /** what the piñata makes of the gardener's hand: food only if it's a food this kind eats */
  heldFor(kind: KindKey): Held {
    if (this.hand === 'bat') return 'bat'
    return this.hand && appeal(kind, this.hand) > 0 ? 'food' : 'nothing'
  }

  /** the food on the ground it wants most: nearest within its range, and how strongly it draws it (0–1) */
  groundFor(w: Wild, range: number): { food: GroundFood | null; pull: number } {
    let best: GroundFood | null = null
    let pull = 0
    for (const f of this.groundFood) {
      if (!appeal(w.kind, f.food)) continue
      const p = clamp01(1 - Math.hypot(f.x - w.x, f.z - w.z) / range)
      if (p > pull) {
        pull = p
        best = f
      }
    }
    return { food: best, pull }
  }

  tick(dt: number, gx: number, gz: number) {
    if (dt <= 0) return
    this.now += dt
    const g = this.gardener
    if (this.last) {
      // the gardener's velocity, smoothed over a few frames
      const k = Math.min(1, dt * 8)
      g.vx += ((gx - this.last.x) / dt - g.vx) * k
      g.vz += ((gz - this.last.z) / dt - g.vz) * k
    }
    this.last = { x: gx, z: gz }
    g.x = gx
    g.z = gz
    if ((this.sinceSpawn += dt) >= SPAWN_EVERY) {
      this.sinceSpawn = 0
      if (this.population.update(gx, gz, this.ground)) this.version++
    }
    this.alarms = prune(this.alarms, this.now)
    for (const w of this.population.wilds) {
      const kind = KINDS[w.kind]
      if (w.fresh) {
        // a new piñata starts from half of what its area thinks of the gardener
        w.trust = clampTrust(this.areas.get(w.kind, w.home.x, w.home.z) * 0.5)
        w.fresh = false
      }
      w.since += dt
      w.sinceHurt += dt
      w.biteIn -= dt
      const heard = heed(w, this.alarms, this.now, dt)
      w.panic = heard.panic
      if (heard.from) w.scare = heard.from
      if (this.now >= w.nextThink) {
        w.nextThink = this.now + THINK
        g.held = this.heldFor(w.kind)
        const senses: Senses = this.perception.sense(selfOf(w, kind.territory), g)
        senses.ground = this.groundFor(w, senses.range).pull
        const brain = w.trust >= TAME ? tameBrain : this.brain
        if (think(w, senses, brain, this.now) && w.intent === 'flee') {
          // fleeing the gardener it has noticed costs trust, unless a hit (already charged) set it off
          if (w.noticed && w.sinceHurt >= 10) this.scared(w, SCARE)
          this.alarms.push(raise(w, this.now))
        }
      }
      if (w.eating > 0) {
        w.eating -= dt
        w.state = 'eat'
        continue
      }
      stepBody(w, this.orderFor(w, kind), this.ground, dt, this.r)
      this.feed(w)
    }
    this.bump(dt)
  }

  /** eats what's in reach: the food on the ground it's after, or a bite from the gardener's hand (a tame piñata eats nothing: it follows) */
  feed(w: Wild) {
    if (w.intent !== 'approach' || w.trust >= TAME) return
    const g = this.gardener
    const { food } = this.groundFor(w, 1e9)
    if (food && Math.hypot(food.x - w.x, food.z - w.z) < EAT_REACH) {
      // a bite of it: gone with its last one
      if (--food.bites <= 0) this.groundFood = this.groundFood.filter((f) => f !== food)
      this.ate(w, food.food, false)
      return
    }
    const hand = this.hand
    if (!this.offering || !hand || hand === 'bat' || !appeal(w.kind, hand) || w.biteIn > 0) return
    if (w.trust < handTrust(w.genes.temperament) || Math.hypot(g.x - w.x, g.z - w.z) > BITE_REACH) return
    if (!this.spend(hand)) {
      this.hand = null
      return
    }
    w.biteIn = BITE_EVERY
    this.ate(w, hand, true)
  }

  /** a bite eaten: its trust grows, and so does that of the others of its kind who saw, and its area's reputation, by the witnesses' share */
  ate(w: Wild, food: FoodKey, fromHand: boolean) {
    const a = appeal(w.kind, food)
    if (!a) return
    const gain = biteTrust(w.kind, w.genes.temperament, a, fromHand)
    w.trust = clampTrust(w.trust + gain)
    w.touched = true
    w.eating = BITE
    this.witness(w, gain * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, gain * WITNESS)
  }

  /** the gardener frightened or hurt it: it loses `cost` trust, its kind round it see it, its area remembers by the witnesses' share */
  scared(w: Wild, cost: number) {
    w.trust = clampTrust(w.trust - cost)
    w.touched = true
    this.witness(w, -cost * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, -cost * WITNESS)
  }

  /** the others of its kind that can see it take `delta` */
  witness(w: Wild, delta: number) {
    for (const o of this.population.wilds) {
      if (o === w || o.kind !== w.kind) continue
      const sees = o.senses?.range ?? 0
      if (Math.hypot(o.x - w.x, o.z - w.z) < sees) o.trust = clampTrust(o.trust + delta)
    }
  }

  /** the gardener and the piñatas ease apart where they overlap; the gardener's share of it is left in `push` */
  bump(dt: number) {
    const g = this.gardener
    const me: Soft = { x: g.x, z: g.z, ...GARDENER }
    const bodies: (Soft & { w?: Wild })[] = [me]
    for (const w of this.population.wilds) bodies.push({ x: w.x, z: w.z, r: KINDS[w.kind].radius, mass: KINDS[w.kind].mass, w })
    separate(bodies, (x, z) => this.ground.walkable(x, z), dt)
    for (const b of bodies) {
      if (!b.w) continue
      b.w.x = b.x
      b.w.z = b.z
    }
    this.push.x = me.x - g.x
    this.push.z = me.z - g.z
  }

  orderFor(w: Wild, kind: Kind): Order {
    const g = this.gardener
    const run = w.genes.body.speed
    const order = (from: { x: number; z: number }, keep: number): Order => ({
      intent: w.intent,
      from,
      home: w.home,
      walk: run * kind.walkShare,
      run,
      keep,
      safe: (w.senses?.range ?? 20) * 1.3,
    })
    if (w.intent === 'approach') {
      // after the food on the ground if that draws it more than the gardener's hand
      const { food, pull } = this.groundFor(w, w.senses?.range ?? 20)
      const hand = this.heldFor(w.kind) === 'food' && w.noticed ? clamp01(1 - Math.hypot(g.x - w.x, g.z - w.z) / (w.senses?.range ?? 20)) : 0
      if (food && pull >= hand && w.trust < TAME) return order(food, 0.3)
      if (w.trust >= TAME) return { ...order(g, KEEP.tame), hurry: Math.hypot(g.x - w.x, g.z - w.z) > KEEP.tame + 1.5 }
      const takes = this.heldFor(w.kind) === 'food' && w.trust >= handTrust(w.genes.temperament)
      return order(g, takes ? KEEP.food : KEEP.look)
    }
    // it reacts to the gardener once it has noticed them or been hurt; to the alarm's source otherwise
    const from = w.noticed || w.sinceHurt < 10 || !w.scare ? { x: g.x, z: g.z } : w.scare
    return order(from, w.intent === 'confront' ? KEEP.confront : KEEP.look)
  }

  /** a food thrown toward (x, z): it lands at the last walkable point on the way from the gardener (checked every 0.25 m), or nowhere (null) if there's none */
  throwFood(food: FoodKey, x: number, z: number): number | null {
    const g = this.gardener
    const dist = Math.hypot(g.x - x, g.z - z)
    const steps = Math.ceil(dist / 0.25)
    for (let i = 0; i <= steps; i++) {
      const k = steps ? i / steps : 1
      const px = x + (g.x - x) * k
      const pz = z + (g.z - z) * k
      if (!this.ground.walkable(px, pz)) continue
      const id = this.nextFood++
      this.groundFood.push({ id, food, x: px, z: pz, bites: 1 })
      return id
    }
    return null
  }

  /** food set down at (x, z) with `bites` bites and a `tag` (the comedero's grain); its id */
  place(food: FoodKey, x: number, z: number, bites: number, tag?: string): number {
    const id = this.nextFood++
    this.groundFood.push({ id, food, x, z, bites, tag })
    return id
  }

  /** the food with `tag` still on the ground (none: null) */
  tagged(tag: string): GroundFood | null {
    return this.groundFood.find((f) => f.tag === tag) ?? null
  }

  /** takes the food with `tag` off the ground; how many bites it had (0 if none) */
  takeTagged(tag: string): number {
    const f = this.tagged(tag)
    if (!f) return 0
    this.groundFood = this.groundFood.filter((g) => g !== f)
    return f.bites
  }

  /** the day's end: uneaten food on the ground is gone */
  clearGround() {
    this.groundFood = []
  }

  /** as if the gardener had just hit it (the panel's button, until fighting exists): it thinks at once */
  startle(id: number) {
    const w = this.population.wilds.find((x) => x.id === id)
    if (!w) return
    w.sinceHurt = 0
    w.nextThink = this.now
    this.scared(w, HIT)
  }

  /** throws a card at a tame piñata in reach: it's caught (gone from the park) and returned for its card; null if
   * it isn't tame or is too far */
  catch(id: number): Caught | null {
    const w = this.population.wilds.find((x) => x.id === id)
    const g = this.gardener
    if (!w || w.trust < TAME || Math.hypot(g.x - w.x, g.z - w.z) > CATCH_REACH) return null
    this.population.wilds.splice(this.population.wilds.indexOf(w), 1)
    this.version++
    return { id: w.id, kind: w.kind, sex: w.sex, genes: w.genes, x: w.x, z: w.z }
  }

  /** a different brain for every piñata, from their next thought (straight away) */
  setBrain(b: Brain) {
    this.brain = b
    for (const w of this.population.wilds) w.nextThink = this.now
  }
}
```

- [ ] **Step 5: Replace `mundo/partida.ts`**

```ts
// PROTOTYPE — the game being played (docs/pinata-logic-and-behaviour.md, decisions 36–45): the gardener's bag, the deck
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, and today's pickups — loaded from
// the Store when the park opens and handed to the Saver as they change. A new day fades the areas, puts the pickups
// back and clears the food left on the ground.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import type { Remembered } from '../fauna/wild.ts'
import { Areas } from './areas.ts'
import { type Bag, newBag, normalizeBag } from './items.ts'
import type { Pickups } from './pickups.ts'
import type { Saver, Store } from './store.ts'

/** bumped when the save's shape changes; an older save starts a new game */
export const SAVE_VERSION = 1
export const KEYS = ['meta', 'bag', 'deck', 'areas', 'pickups', 'remembered', 'comedero'] as const

/** the maíz the comedero holds each dawn (bites: a gallo's peck is one, the gardener takes the rest with E) */
export const COMEDERO = 3

/** the comedero today: the day it was filled, and the bites left */
export interface Comedero {
  day: number
  left: number
}

export interface Meta {
  version: number
  day: number
  hours: number
  /** the next piñata id: past every one dealt with, caught or remembered, so ids never repeat across saves */
  nextId?: number
}

/** the hour a new game starts at */
export const START_HOURS = 8

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function normalizeRemembered(raw: unknown): Remembered[] {
  if (!Array.isArray(raw)) return []
  const out: Remembered[] = []
  for (const m of raw) {
    if (!m || typeof m !== 'object' || !(m.kind in KINDS) || (m.sex !== 'macho' && m.sex !== 'hembra') || !num(m.id) || !num(m.trust)) continue
    if (!m.home || !num(m.home.x) || !num(m.home.z)) continue
    const genes = normalizeGenes(m.genes)
    if (genes) out.push({ id: m.id, kind: m.kind, sex: m.sex, genes, trust: Math.max(0, Math.min(100, m.trust)), home: { x: m.home.x, z: m.home.z } })
  }
  return out
}

export class Partida {
  bag: Bag = newBag()
  deck: Card[] = []
  readonly areas = new Areas()
  day = 0
  hours = START_HOURS
  /** loaded for the simulation's population to take */
  remembered: Remembered[] = []
  /** loaded for the pickups to take (today's taken and shaken) */
  pickups: unknown = null
  /** the comedero's maíz today */
  comedero: Comedero = { day: 0, left: COMEDERO }
  /** the next piñata id for the simulation's population (see Meta.nextId) */
  nextId = 1

  /** reads the save; a missing or older one leaves a new game */
  async load(store: Store) {
    const meta = (await store.get('meta')) as Partial<Meta> | undefined
    if (!meta || meta.version !== SAVE_VERSION) return
    this.day = num(meta.day) ? Math.max(0, Math.floor(meta.day)) : 0
    this.hours = num(meta.hours) ? ((meta.hours % 24) + 24) % 24 : START_HOURS
    this.bag = normalizeBag(await store.get('bag'))
    this.deck = normalizeDeck(await store.get('deck'))
    this.areas.load(await store.get('areas'))
    this.remembered = normalizeRemembered(await store.get('remembered'))
    this.pickups = (await store.get('pickups')) ?? null
    const c = (await store.get('comedero')) as Partial<Comedero> | undefined
    // a comedero from an earlier day is full again
    this.comedero = c && c.day === this.day && num(c.left) ? { day: this.day, left: Math.max(0, Math.min(COMEDERO, Math.floor(c.left))) } : { day: this.day, left: COMEDERO }
    const past = Math.max(0, ...this.deck.map((c) => c.id), ...this.remembered.map((m) => m.id))
    this.nextId = Math.max(num(meta.nextId) ? Math.floor(meta.nextId) : 1, past + 1)
  }

  /** hands every part to the saver (written with its next batch) */
  save(saver: Saver, now: { hours: number; pickups: Pickups; sim: FaunaSim | null }) {
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1) } satisfies Meta)
    saver.put('bag', this.bag)
    saver.put('deck', this.deck)
    saver.put('areas', this.areas.toJSON())
    saver.put('pickups', now.pickups.toJSON())
    saver.put('comedero', { ...this.comedero })
    if (now.sim) {
      // the ones in sight are remembered as they are now, with those already out of sight
      const seen = now.sim.wilds.filter((w) => w.touched).map((w) => ({ id: w.id, kind: w.kind, sex: w.sex, genes: w.genes, trust: w.trust, home: w.home }))
      saver.put('remembered', [...now.sim.population.memory.values(), ...seen])
    }
  }

  /** the clock passed into `day`: areas fade by the days gone, pickups come back, food on the ground goes */
  newDay(day: number, pickups: Pickups, sim: FaunaSim | null) {
    if (day <= this.day) return
    this.areas.fadeDay(day - this.day)
    this.day = day
    this.comedero = { day, left: COMEDERO }
    pickups.newDay(day)
    sim?.clearGround()
  }

  /** a new game: the save emptied and everything back to the start */
  async reset(store: Store) {
    await store.clear()
    this.bag = newBag()
    this.deck = []
    this.areas.load(null)
    this.day = 0
    this.hours = START_HOURS
    this.remembered = []
    this.pickups = null
    this.comedero = { day: 0, left: COMEDERO }
    this.nextId = 1
  }
}
```

- [ ] **Step 6: Replace `fauna/deck.ts`**

```ts
// PROTOTYPE — the Lotería deck (docs/pinata-logic-and-behaviour.md, decisions 11, 37 and 50): a caught piñata becomes a
// card with its kind's number (clear of the traditional deck's 1–54), its name in Spanish by sex, and that individual's
// genes and where and when it was caught. Catching takes a blank card from the bag.
import { type Bag, takeItem } from '../mundo/items.ts'
import { KINDS, type KindKey, type Sex } from './kinds.ts'
import type { Caught, FaunaSim } from './sim.ts'
import { BODY, type Genes, TEMPERAMENT } from './stats.ts'

export interface Card {
  id: number
  kind: KindKey
  sex: Sex
  genes: Genes
  number: number
  name: string
  caught: { day: number; x: number; z: number }
  /** its portrait for the card (an image data URL, rendered from its own model when it was caught) */
  portrait?: string
}

/** each kind's Lotería number */
export const LOTERIA: Record<KindKey, number> = { conejo: 55, gallo: 56, venado: 57 }

const NAMES: Record<KindKey, Record<Sex, string>> = {
  conejo: { macho: 'El Conejo', hembra: 'La Coneja' },
  gallo: { macho: 'El Gallo', hembra: 'La Gallina' },
  venado: { macho: 'El Venado', hembra: 'La Cierva' },
}

export const cardName = (kind: KindKey, sex: Sex) => NAMES[kind][sex]

export function makeCard(c: Caught, day: number): Card {
  return { id: c.id, kind: c.kind, sex: c.sex, genes: c.genes, number: LOTERIA[c.kind], name: cardName(c.kind, c.sex), caught: { day, x: c.x, z: c.z } }
}

export type CatchResult = { ok: true; card: Card } | { ok: false; why: 'no-card' | 'not-ready' }

/** throws a blank card at piñata `id`: caught if it's tame and in reach and the bag has a card */
export function tryCatch(sim: FaunaSim, bag: Bag, deck: Card[], id: number, day: number): CatchResult {
  if (bag.carta < 1) return { ok: false, why: 'no-card' }
  const caught = sim.catch(id)
  if (!caught) return { ok: false, why: 'not-ready' }
  takeItem(bag, 'carta')
  const card = makeCard(caught, day)
  deck.push(card)
  return { ok: true, card }
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

/** genes read from a save, or null if any stat is missing */
export function normalizeGenes(raw: unknown): Genes | null {
  const g = raw as { temperament?: Record<string, unknown>; body?: Record<string, unknown> } | null
  if (!g?.temperament || !g.body) return null
  if (!TEMPERAMENT.every((k) => num(g.temperament![k])) || !BODY.every((k) => num(g.body![k]))) return null
  return { temperament: { ...(g.temperament as Genes['temperament']) }, body: { ...(g.body as Genes['body']) } }
}

/** a deck read from a save: cards of unknown kinds or with broken genes dropped */
export function normalizeDeck(raw: unknown): Card[] {
  if (!Array.isArray(raw)) return []
  const out: Card[] = []
  for (const c of raw) {
    if (!c || typeof c !== 'object' || !(c.kind in KINDS) || (c.sex !== 'macho' && c.sex !== 'hembra') || !num(c.id)) continue
    const genes = normalizeGenes(c.genes)
    if (!genes) continue
    const caught = c.caught && num(c.caught.day) && num(c.caught.x) && num(c.caught.z) ? { day: c.caught.day, x: c.caught.x, z: c.caught.z } : { day: 0, x: 0, z: 0 }
    const portrait = typeof c.portrait === 'string' && c.portrait.startsWith('data:image/') ? c.portrait : undefined
    out.push({ id: c.id, kind: c.kind, sex: c.sex, genes, number: LOTERIA[c.kind as KindKey], name: cardName(c.kind, c.sex), caught, ...(portrait ? { portrait } : {}) })
  }
  return out
}
```

- [ ] **Step 7: Run the tests and type-check.** `pnpm test:fauna`: expected `ℹ pass 129`, `ℹ fail 0`. Then `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "fauna/|mundo/"`: expected no output.

- [ ] **Step 8: Commit**

```bash
git add src/pinata/prototype/mundo/pickups.ts src/pinata/prototype/mundo/pickups.test.ts src/pinata/prototype/fauna/sim.ts src/pinata/prototype/fauna/feeding.test.ts src/pinata/prototype/mundo/partida.ts src/pinata/prototype/mundo/partida.test.ts src/pinata/prototype/fauna/deck.ts src/pinata/prototype/fauna/deck.test.ts
git commit -m "Pickups can hang (a height) and the page can add spots that come back each dawn (the nopal's tunas); food on the ground has bites and a tag (the comedero's maíz, pecked a bite at a time, taken back by its tag); the save keeps the comedero (3 a day) and each card's portrait (only if it's an image)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: The hands

**Files:**
- Create: `src/pinata/prototype/mundo/feeding.ts`
- Test: `src/pinata/prototype/mundo/feeding.test.ts`

**Interfaces:**
- Consumes: Tasks 3 and 4, `tryCatch` (`fauna/deck.ts`), `TAME`.
- Produces:
  - `HandTimings { pick: {grab, end}; throw: {release, end}; shake: {dur} }`, filled by the page from Task 1's `PICK`, `THROW` and `SHAKE`.
  - `Hands { pos: P3; yaw; act? }`, which is `GardenerState`'s shape.
  - `FeedingGame { sim, pickups, partida, gardener, ground, comedero, timings, onCatch? }`, `HAND_Y`, `CROWN`, `InFlight`.
  - `class Feeding`: `hand`, `offering`, `flights`, `hidden`, `hiddenFood`, `said`, `pending`, `busy`, `cycle()`, `choose(k)`, `pressE()`, `pressG()`, `holdR(on)`, `handAt()`, `tick(dt)`.

What each control does:
- **E**: plays `pick` and takes the item at `grab`; plays `shake` and drops the fruit at its end, hidden until it lands; or plays `throw` and catches at `release`.
- **G**: plays `throw` and puts the food down at `release`, hidden until the toss lands.
- **R**: `offer` for as long as it's held.

`tick` also keeps the hand to what the bag still has, and the comedero's `left` to its bites on the ground.

- [ ] **Step 1: Write the failing test** `mundo/feeding.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { TAME } from '../fauna/trust.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { AREA } from './areas.ts'
import { Feeding, type FeedingGame, type HandTimings } from './feeding.ts'
import { addItem } from './items.ts'
import { COMEDERO, Partida } from './partida.ts'
import { Pickups } from './pickups.ts'

const TIMINGS: HandTimings = { pick: { grab: 0.48, end: 0.95 }, throw: { release: 0.46, end: 0.9 }, shake: { dur: 0.9 } }
const meadow: Ground = { walkable: () => true, habitat: () => null }
// an encino at (3, 0), 6 m tall
const trees = [3, 0, 1, 6]

function game(over: Partial<FeedingGame> = {}) {
  const partida = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: partida.areas })
  const pickups = new Pickups({ trees, bounds: { x0: -AREA, z0: -AREA, x1: AREA, z1: AREA }, lawn: () => false, open: () => false, extra: [{ id: 'tuna:0', item: 'tuna', x: 1, y: 1.1, z: 0 }] }, 0)
  const g: FeedingGame = { sim, pickups, partida, gardener: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, ground: () => 0, comedero: null, timings: TIMINGS, ...over }
  return { f: new Feeding(g), g, sim, pickups, partida }
}
/** runs `s` seconds of the hands (and the gardener's action clock, as the Gardener would) */
function run(f: Feeding, s: number) {
  const g = f.game.gardener
  for (let t = 0; t < s; t += 1 / 60) {
    f.tick(1 / 60)
    if (g.act) {
      g.act.t += 1 / 60
      if (g.act.dur !== null && g.act.t >= g.act.dur) g.act = undefined
    }
    f.game.sim.tick(1 / 60, g.pos.x, g.pos.z)
  }
}

test('E by a pickup bends down for it; it is in the bag at the grab, and hops to the hand', () => {
  const { f, partida } = game()
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'pick')
  run(f, TIMINGS.pick.grab - 0.05)
  assert.equal(partida.bag.tuna, 0)
  run(f, 0.1)
  assert.equal(partida.bag.tuna, 1)
  assert.equal(f.flights.length, 1)
  run(f, 1)
  assert.equal(f.flights.length, 0)
  assert.equal(f.game.gardener.act, undefined)
})

test('E by a food tree with nothing lying near shakes it: the fruit falls, hidden where it lies until it lands', () => {
  const { f, pickups } = game()
  pickups.take('tuna:0')
  for (const p of pickups.near(3, 0, 3)) pickups.take(p.id)
  f.game.gardener.pos.x = 1.5
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'shake')
  run(f, TIMINGS.shake.dur + 0.02)
  assert.ok(f.hidden.size >= 1)
  assert.equal(f.flights.length, f.hidden.size)
  run(f, 3)
  assert.equal(f.hidden.size, 0)
  assert.ok(pickups.near(3, 0, 3).length >= 1)
})

test('G throws the food in hand ahead at the release; it lands where the simulation put it', () => {
  const { f, partida, sim } = game()
  addItem(partida.bag, 'maiz', 2)
  f.choose('maiz')
  f.pressG()
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.release + 0.02)
  assert.equal(partida.bag.maiz, 1)
  assert.equal(sim.groundFood.length, 1)
  assert.ok(Math.abs(sim.groundFood[0]!.x - 4) < 1e-9)
  assert.equal(f.hiddenFood.size, 1)
  run(f, 1)
  assert.equal(f.hiddenFood.size, 0)
})

test('G with no food in hand does nothing but say so', () => {
  const { f } = game()
  f.pressG()
  assert.equal(f.game.gardener.act, undefined)
  assert.ok(f.said.length > 0)
})

test('R held holds the food out (the simulation offers it), and letting go stops', () => {
  const { f, partida, sim } = game()
  addItem(partida.bag, 'bellota', 1)
  f.choose('bellota')
  f.holdR(true)
  assert.equal(f.game.gardener.act?.clip, 'offer')
  assert.equal(sim.offering, true)
  assert.equal(sim.hand, 'bellota')
  f.holdR(false)
  assert.equal(f.game.gardener.act, undefined)
  assert.equal(sim.offering, false)
})

test('R holds out nothing that is not a food, and an emptied stack stops the offer', () => {
  const { f, partida, sim } = game()
  f.choose('carta')
  f.holdR(true)
  assert.equal(sim.offering, false)
  addItem(partida.bag, 'bellota', 1)
  f.choose('bellota')
  f.holdR(true)
  partida.bag.bellota = 0
  run(f, 0.05)
  assert.equal(f.hand, null)
  assert.equal(sim.offering, false)
  assert.equal(f.game.gardener.act, undefined)
})

test('E with a blank card in hand throws it at a tame piñata: caught at the release, its card handed on', () => {
  let caught = ''
  const { f, partida, sim } = game({ onCatch: (c) => void (caught = c.name) })
  const w = sim.population.add(KINDS.venado, { x: 2, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  f.game.pickups.take('tuna:0')
  f.choose('carta')
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.equal(partida.bag.carta, 4)
  assert.ok(caught === 'El Venado' || caught === 'La Cierva')
})

test('E at the comedero takes its maíz; the gallos peck it down meanwhile', () => {
  const { f, partida, sim } = game({ comedero: { x: 1, z: 0 } })
  f.game.pickups.take('tuna:0')
  sim.place('maiz', 1, 0, COMEDERO, 'comedero')
  run(f, 0.05)
  assert.equal(partida.comedero.left, COMEDERO)
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(partida.bag.maiz, COMEDERO)
  assert.equal(partida.comedero.left, 0)
  assert.equal(sim.tagged('comedero'), null)
})

test('Q cycles through what the bag holds; nothing within reach says so', () => {
  const { f, partida } = game()
  f.game.pickups.take('tuna:0')
  addItem(partida.bag, 'trebol', 1)
  f.cycle()
  assert.equal(f.hand, 'trebol')
  f.cycle()
  assert.equal(f.hand, 'carta')
  f.game.gardener.pos.x = 50
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./feeding.ts`.

- [ ] **Step 3: Write `mundo/feeding.ts`**

```ts
// PROTOTYPE — the gardener's hands in the park (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49 and 54):
// what's in the hand, and what the buttons do with it. E does the most useful thing within reach (controls.ts' chooseE):
// throws a blank card at a tame piñata, picks up what lies there, takes the comedero's maíz, or shakes a food tree;
// G throws the food in hand ahead; R, held, holds it out; Q cycles what's in the hand. Each plays its hand clip on the
// gardener (GardenerState.act) and takes effect at its moment in the clip — the grab, the release, the shake's end —
// with the things flying meanwhile (motion.ts): picked-up food hopping to the hand, thrown food arcing out, shaken fruit
// falling from the crown (hidden where it will lie until it lands). Pure: the page passes the timings, the gardener and
// the ground in, and draws `flights` and what's `hidden`.
import { type Card, tryCatch } from '../fauna/deck.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { TAME } from '../fauna/trust.ts'
import { THROW_DIST, chooseE, cycleHand, handOf } from './controls.ts'
import { type ItemKey, STACK, addItem, isFood, takeItem } from './items.ts'
import { type Flight, type P3, fall, hop, step, toss } from './motion.ts'
import type { Partida } from './partida.ts'
import { type Pickups, TREE_FOOD, TREE_KINDS } from './pickups.ts'

/** the hand clips' moments (s), from ../humano/pose.ts PICK, THROW and SHAKE */
export interface HandTimings {
  pick: { grab: number; end: number }
  throw: { release: number; end: number }
  shake: { dur: number }
}

/** the gardener as the hands see it (jardin/gardener.tsx GardenerState) */
export interface Hands {
  pos: P3
  yaw: number
  act?: { clip: 'pick' | 'throw' | 'shake' | 'offer'; t: number; dur: number | null }
}

export interface FeedingGame {
  sim: FaunaSim
  pickups: Pickups
  partida: Partida
  gardener: Hands
  ground: (x: number, z: number) => number
  /** the plot's comedero, if the plot has one */
  comedero: { x: number; z: number } | null
  timings: HandTimings
  /** a piñata was caught: its new card */
  onCatch?: (card: Card, at: P3) => void
}

/** the hand's height when it holds something (m above the feet), and how high shaken fruit starts (share of the tree) */
export const HAND_Y = 1
export const CROWN = 0.75

/** a thing in the air: what it is, its flight, what happens when it lands */
export interface InFlight {
  id: string
  item: ItemKey
  flight: Flight
  land?: () => void
}

export class Feeding {
  readonly game: FeedingGame
  hand: ItemKey | null = null
  offering = false
  flights: InFlight[] = []
  /** pickups still falling (not drawn lying yet), and thrown food still in the air (not drawn on the ground yet) */
  hidden = new Set<string>()
  hiddenFood = new Set<number>()
  /** what the last button did, in a few words, for the chip */
  said = ''
  /** the effect waiting for its moment in the clip under way */
  pending: { left: number; run: () => void } | null = null
  nextFlight = 1

  constructor(game: FeedingGame) {
    this.game = game
  }

  get busy() {
    return !!this.game.gardener.act && this.game.gardener.act.clip !== 'offer'
  }

  /** the next thing in the bag to hold (Q) */
  cycle() {
    this.hand = cycleHand(this.game.partida.bag, this.hand)
    this.sync()
  }

  /** hold this (the inventory) */
  choose(k: ItemKey | null) {
    this.hand = k
    this.sync()
  }

  /** turns the gardener to face (x, z) */
  face(x: number, z: number) {
    const g = this.game.gardener
    g.yaw = Math.atan2(-(z - g.pos.z), x - g.pos.x)
  }

  act(clip: 'pick' | 'throw' | 'shake', dur: number, at: number, run: () => void) {
    this.game.gardener.act = { clip, t: 0, dur }
    this.pending = { left: at, run }
  }

  /** E: the most useful thing within reach */
  pressE(): void {
    if (this.busy) return
    const { sim, pickups, partida, gardener: g, comedero, timings } = this.game
    const at = { x: g.pos.x, z: g.pos.z }
    const trees: { x: number; z: number; t: number }[] = []
    const T = pickups.world.trees
    for (let t = 0; t < T.length / 4; t++) {
      if (!TREE_FOOD[TREE_KINDS[T[t * 4 + 2]!] ?? 'sabino']) continue
      const x = T[t * 4]!
      const z = T[t * 4 + 1]!
      if (Math.abs(x - at.x) < 3 && Math.abs(z - at.z) < 3) trees.push({ x, z, t })
    }
    const a = chooseE({
      at,
      hand: this.hand,
      pickups: pickups.near(at.x, at.z, 2).filter((p) => !this.hidden.has(p.id)),
      tame: sim.wilds.filter((w) => w.trust >= TAME).map((w) => ({ id: w.id, x: w.x, z: w.z })),
      trees,
      comedero: comedero ? { ...comedero, left: partida.comedero.left } : null,
    })
    if (!a) {
      this.said = 'Nothing within reach'
      return
    }
    if (a.kind === 'catch') {
      const w = sim.wilds.find((x) => x.id === a.id)!
      this.face(w.x, w.z)
      this.act('throw', timings.throw.end, timings.throw.release, () => {
        const r = tryCatch(sim, partida.bag, partida.deck, a.id, partida.day)
        if (r.ok) {
          this.said = `Caught: ${r.card.name}`
          this.game.onCatch?.(r.card, { x: w.x, y: this.game.ground(w.x, w.z), z: w.z })
        } else this.said = r.why === 'no-card' ? 'No blank card' : 'It slipped away'
        this.hand = handOf(partida.bag, this.hand)
        this.sync()
      })
    } else if (a.kind === 'pick') {
      const p = pickups.near(at.x, at.z, 2).find((q) => q.id === a.id)!
      if (partida.bag[p.item] >= STACK) {
        this.said = 'The bag is full of those'
        return
      }
      this.face(p.x, p.z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const item = pickups.take(p.id)
        if (!item) return
        addItem(partida.bag, item)
        this.said = `Picked up ${item}`
        const from = { x: p.x, y: this.game.ground(p.x, p.z) + (p.y ?? 0), z: p.z }
        this.fly(item, hop(from, this.handAt()))
      })
    } else if (a.kind === 'comedero') {
      this.face(comedero!.x, comedero!.z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const n = sim.takeTagged('comedero')
        partida.comedero.left = 0
        addItem(partida.bag, 'maiz', n)
        this.said = n ? `Took ${n} maíz` : 'The comedero is empty'
      })
    } else {
      const t = a.tree
      this.face(T[t * 4]!, T[t * 4 + 1]!)
      this.act('shake', timings.shake.dur, timings.shake.dur, () => {
        const drops = pickups.shake(t)
        this.said = drops.length ? `Shook down ${drops.length}` : 'Already shaken today'
        const crown = { x: T[t * 4]!, y: this.game.ground(T[t * 4]!, T[t * 4 + 1]!) + T[t * 4 + 3]! * CROWN, z: T[t * 4 + 1]! }
        for (const d of drops) {
          this.hidden.add(d.id)
          this.fly(d.item, fall(crown, { x: d.x, y: this.game.ground(d.x, d.z), z: d.z }), () => this.hidden.delete(d.id))
        }
      })
    }
  }

  /** G: throws the food in hand ahead */
  pressG(): void {
    if (this.busy) return
    const { sim, partida, gardener: g, timings } = this.game
    const hand = this.hand
    if (!hand || !isFood(hand) || partida.bag[hand] < 1) {
      this.said = 'Hold a food to throw'
      return
    }
    this.act('throw', timings.throw.end, timings.throw.release, () => {
      const to = { x: g.pos.x + Math.cos(g.yaw) * THROW_DIST, z: g.pos.z - Math.sin(g.yaw) * THROW_DIST }
      const id = sim.throwFood(hand, to.x, to.z)
      if (id === null) {
        this.said = 'Nowhere for it to land'
        return
      }
      takeItem(partida.bag, hand)
      this.said = `Threw ${hand}`
      const f = sim.groundFood.find((x) => x.id === id)!
      this.hiddenFood.add(id)
      this.fly(hand, toss(this.handAt(), { x: f.x, y: this.game.ground(f.x, f.z), z: f.z }), () => this.hiddenFood.delete(id))
      this.hand = handOf(partida.bag, hand)
      this.sync()
    })
  }

  /** R held (true) or let go (false): holding the food in hand out */
  holdR(on: boolean): void {
    const g = this.game.gardener
    const can = on && !!this.hand && isFood(this.hand) && !this.busy
    this.offering = can
    if (can) g.act = { clip: 'offer', t: 0, dur: null }
    else if (g.act?.clip === 'offer') g.act = undefined
    this.sync()
  }

  /** where the hand is, near enough, for things flying to and from it */
  handAt(): P3 {
    const g = this.game.gardener
    return { x: g.pos.x + Math.cos(g.yaw) * 0.25, y: g.pos.y + HAND_Y, z: g.pos.z - Math.sin(g.yaw) * 0.25 }
  }

  fly(item: ItemKey, flight: Flight, land?: () => void) {
    this.flights.push({ id: `f${this.nextFlight++}`, item, flight, land })
  }

  /** the simulation holds what the hand does: food held out, or nothing */
  sync() {
    const { sim, partida } = this.game
    this.hand = handOf(partida.bag, this.hand)
    if (this.offering && !(this.hand && isFood(this.hand))) this.holdR(false)
    sim.hand = this.hand && isFood(this.hand) ? this.hand : null
    sim.offering = this.offering
  }

  /** once a frame: the effect waiting for its moment, the flights, the hand kept to what the bag has */
  tick(dt: number) {
    if (this.pending && (this.pending.left -= dt) <= 0) {
      const run = this.pending.run
      this.pending = null
      run()
    }
    this.flights = this.flights.filter((f) => {
      if (!step(f.flight, dt)) return true
      f.land?.()
      return false
    })
    // the comedero's maíz as the gallos have left it
    const c = this.game.sim.tagged('comedero')
    this.game.partida.comedero.left = c ? c.bites : 0
    this.sync()
  }
}
```

- [ ] **Step 4: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 138`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/mundo/feeding.ts src/pinata/prototype/mundo/feeding.test.ts
git commit -m "Mundo: the gardener's hands — E picks up (in the bag at the grab, hopping to the hand), shakes a food tree (the fruit falls from the crown, hidden where it lies until it lands), takes the comedero's maíz, or throws a blank card at a tame piñata (caught at the release); G throws the food in hand at the release; R held holds it out; Q cycles; the hand kept to what the bag has

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The plot's comedero and the nopal's tunas

**Files:**
- Modify: `src/pinata/prototype/jardin/props.ts`, `src/pinata/prototype/jardin/pieces.tsx`, `src/pinata/prototype/parque/plot.tsx`

**Interfaces:**
- Produces:
  - `NOPAL_TUNAS: V3[]`, `PropKey` gains `'nopalLiso'` (the bare nopal), and `pieceMatrix` is exported.
  - `usePresetPlot()` returns `spots: { tunas: Pickup[]; comedero: { x, z } | null }`.

The jardín's own nopal keeps its tunas. Only the park's plot uses the bare one.

- [ ] **Step 1: `jardin/props.ts`.** Replace the start of `function nopal(): Built {` and its `parts` list (up to and including the four `ellipsoid('tuna', …)` lines and the closing `]`) with:

```ts
/** where the nopal's four tunas sit on its pads (in the piece's own frame): the park's plot hangs pickable ones there */
export const NOPAL_TUNAS: V3[] = [
  [0.33, 1.14, 0.02],
  [0.18, 1.14, 0.01],
  [-0.33, 1.14, -0.02],
  [0.03, 1.21, 0.03],
]
/** the nopal, with its tunas grown on (the jardín) or bare (the park's plot, whose tunas are pickups) */
function nopal(tunas = true): Built {
  const parts: Part[] = [
    ellipsoid('pad', [0, 0.36, 0], [0.27, 0.37, 0.075], 0),
    ellipsoid('pad', [0.24, 0.87, 0.02], [0.2, 0.27, 0.065], 0.05, rotZ(-0.45)),
    ellipsoid('pad', [-0.23, 0.9, -0.02], [0.19, 0.25, 0.065], 0.05, rotZ(0.5)),
    ellipsoid('pad', [0.02, 1.02, 0.03], [0.13, 0.17, 0.055], 0.04, rotZ(0.1)),
    ...(tunas ? NOPAL_TUNAS.map((c, i) => ellipsoid('tuna', c, i % 2 ? [0.05, 0.07, 0.05] : [0.055, 0.075, 0.055], 0.015)) : []),
  ]
```

and replace the catalogue's two lines with:

```ts
export type PropKey = 'maceta' | 'arbol' | 'nopal' | 'nopalLiso' | 'comedero'
const BUILDERS: Record<PropKey, () => Built> = { maceta, arbol, nopal: () => nopal(), nopalLiso: () => nopal(false), comedero }
```

- [ ] **Step 2: `jardin/pieces.tsx`.** Change `function pieceMatrix(` to `export function pieceMatrix(`, and `const KINDS: PropKey[] = ['maceta', 'arbol', 'nopal', 'comedero']` to `const KINDS: PropKey[] = ['maceta', 'arbol', 'nopal', 'nopalLiso', 'comedero']`.

- [ ] **Step 3: Replace `parque/plot.tsx`** with:

```tsx
// PROTOTYPE — the garden in the park, fixed for now (editing it stays on /prototype/jardin until the two pages merge):
// the jardín's sculptable heightfield with a pond dug in it, three cempasúchil in bloom, a tree, a nopal and a comedero,
// on the jardín's 1 m grid, in the park's ground paper, with the jardín's water plane. The nopal is bare: its tunas hang
// on it as pickups (`spots.tunas`, back each dawn), and the comedero's maíz is the wild piñatas' game's (`spots.comedero`).
import { useMemo, useRef } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { GROW_S, Pieces, type Placed, pieceMatrix } from '../jardin/pieces'
import { NOPAL_TUNAS, type PropKey } from '../jardin/props'
import type { Pickup } from '../mundo/pickups'
import { Heightfield, PLOT, WATER } from '../jardin/terrain'

export function usePresetPlot() {
  return useMemo(() => {
    const field = new Heightfield()
    for (let i = 0; i < 26; i++) field.sculpt('dig', 4, 3, 1.7, 0.05)
    field.flush()
    const layout: [PropKey, number, number][] = [
      ['maceta', 1, -5],
      ['maceta', 2, -5],
      ['maceta', 1, -4],
      ['arbol', -6, 4],
      ['nopalLiso', -2, 5],
      ['comedero', -3, 2],
    ]
    const occ = new Int32Array(PLOT * PLOT).fill(-1)
    const pieces: Placed[] = layout.map(([key, x, z], k) => {
      const tx = x + PLOT / 2
      const tz = z + PLOT / 2
      occ[tz * PLOT + tx] = k + 1
      return { id: k + 1, key, tx, tz, rot: k % 4, at: -GROW_S }
    })
    const blocked = (x: number, z: number) => {
      const tx = Math.floor(x + PLOT / 2)
      const tz = Math.floor(z + PLOT / 2)
      return tx >= 0 && tz >= 0 && tx < PLOT && tz < PLOT && occ[tz * PLOT + tx] !== -1
    }
    // the tunas on the nopal's pads, and the comedero's middle, in the park's frame
    const m = new THREE.Matrix4()
    const v = new THREE.Vector3()
    const tunas: Pickup[] = pieces
      .filter((p) => p.key === 'nopalLiso')
      .flatMap((p) => {
        pieceMatrix(field, p, m)
        return NOPAL_TUNAS.map((c, i) => {
          v.set(...c).applyMatrix4(m)
          return { id: `tuna:${p.id}:${i}`, item: 'tuna' as const, x: v.x, y: v.y - field.at(v.x, v.z), z: v.z }
        })
      })
    const feeder = pieces.find((p) => p.key === 'comedero')
    const comedero = feeder ? (v.set(0, 0, 0).applyMatrix4(pieceMatrix(field, feeder, m)), { x: v.x, z: v.z }) : null
    return { field, pieces, blocked, spots: { tunas, comedero } }
  }, [])
}

export function PresetPlot({ plot, material, onTap }: { plot: ReturnType<typeof usePresetPlot>; material: THREE.Material; onTap: (p: THREE.Vector3) => void }) {
  const clock = useRef(0)
  return (
    <group>
      <mesh
        geometry={plot.field.geometry}
        material={material}
        receiveShadow
        userData={{ perf: 'ground' }}
        onClick={(e: ThreeEvent<MouseEvent>) => e.delta <= 4 && onTap(e.point.clone())}
      />
      <mesh rotation-x={-Math.PI / 2} position={[0, WATER, 0]} raycast={() => null} receiveShadow userData={{ perf: 'water' }}>
        <planeGeometry args={[PLOT, PLOT]} />
        <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
      </mesh>
      <Pieces pieces={plot.pieces} field={plot.field} clock={clock} onPick={(_, e) => e.stopPropagation()} />
    </group>
  )
}
```

- [ ] **Step 4: Type-check** with `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "jardin/|parque/plot"`; expected no output. Open `http://localhost:3003/prototype/jardin`: its nopal still has its tunas. Open `http://localhost:3003/prototype/parque`: the plot has a comedero by the tree, and its nopal is bare.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/jardin/props.ts src/pinata/prototype/jardin/pieces.tsx src/pinata/prototype/parque/plot.tsx
git commit -m "Plot: a comedero by the tree, and the nopal bare (its four tunas' places in NOPAL_TUNAS, handed to the park as pickups hanging on the pads, spots.tunas; the comedero's middle as spots.comedero); the jardín's own nopal keeps its tunas

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Food in paper, drawn

**Files:**
- Create: `src/pinata/prototype/parque/foodPieces.ts`, `src/pinata/prototype/parque/PickupsView.tsx`

**Interfaces:**
- Consumes: `fruit` (`arboles/pieces/fruit.ts`, imported directly, not through the `arboles/pieces` barrel, which pulls in the tree variants), `paperPiece` and `cell` (`arboles/pieces/kit.ts`), `at` (Task 3), `FaunaGame` with `feeding` (Task 9).
- Produces:
  - `SCALE: Record<ItemKey, number>`, `FoodPiece`, `foodPiece(k)`, each built once.
  - `PickupsView({ game, gardener, ground })`: one `InstancedMesh` per item (up to 64 each), and a `HeldItem` that puts the item in hand into `gardener.hold`. It is tagged `perf: 'pieces'`.

Both files type-check only once Task 9's `faunaGame.tsx` exists, because they import its `FaunaGame` type. Write them here; Task 9 type-checks and commits them.

- [ ] **Step 1: Write `parque/foodPieces.ts`**

```ts
// PROTOTYPE — the things the gardener gathers, carries and throws, as small papercraft pieces (docs/
// pinata-logic-and-behaviour.md, decisions 32, 33 and 36), each a geometry and a material to draw by the dozen
// instanced, lying on the ground (base at y = 0): the encino's bellota and the palo verde's pod from the park's own
// trees (../arboles/pieces/fruit.ts); a tuna, a sprig of trébol, an ear of maíz and a zanahoria in the same tile-mosaic
// paper; and a blank Lotería card. Built once each, on first use, and shown at SCALE of their built size.
import * as THREE from 'three'
import { cell, paperPiece } from '../arboles/pieces/kit'
import { fruit } from '../arboles/pieces/fruit'
import type { ItemKey } from '../mundo/items'
import { type Part, type V3, ellipsoid, tube } from '../paper/sdf'

export interface FoodPiece {
  geometry: THREE.BufferGeometry
  material: THREE.Material
}

/** each piece's size in the park, as a factor of its built size: a pickup reads from where the gardener stands, and
 *  the bellota and pod (built at ×3 of life already) stay a little under the trees' falling fruit */
export const SCALE: Record<ItemKey, number> = { bellota: 1.8, semillas: 2, tuna: 2.2, trebol: 2.4, maiz: 1.8, zanahoria: 1.8, carta: 1 }

// a small SDF piece in the tile paper, at life size in metres (the ×SCALE comes when it's drawn)
function paper(parts: Part[], box: number, colors: Record<string, string>, regionOf: (p: V3) => string): FoodPiece {
  const m = paperPiece(parts, { min: [-box, -box, -box], max: [box, box, box], h: box / 28, budget: 300, colors, regionOf, vox: box / 40, tile: [box / 8, box / 10], ground: true })
  return { geometry: m.geometry, material: m.material }
}

/** a prickly pear lying on its side: an egg of magenta paper, darker at the areoles, a flat scar at the stalk end */
function tuna(): FoodPiece {
  const body = ellipsoid('skin', [0, 0.03, 0], [0.045, 0.03, 0.03], 0)
  const scar = ellipsoid('scar', [-0.043, 0.03, 0], [0.008, 0.016, 0.016], 0.004)
  return paper([body, scar], 0.06, { skin: '#d6246e', skin2: '#b81d5e', dot: '#f2c94c', scar: '#6b8f3a' }, (p) => {
    if (p[0] < -0.038) return 'scar'
    const c = cell(Math.floor(p[0] / 0.012), Math.floor(p[1] / 0.012), Math.floor(p[2] / 0.012))
    return c < 0.08 ? 'dot' : c < 0.5 ? 'skin' : 'skin2'
  })
}

/** a sprig of trébol: three round leaves on a short stalk, lying flat */
function trebol(): FoodPiece {
  const leaves: Part[] = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + 0.3
    return ellipsoid('leaf', [Math.cos(a) * 0.012, 0.006, Math.sin(a) * 0.012], [0.011, 0.003, 0.011], 0.002)
  })
  const stalk = tube('stalk', [[0, 0.004, 0], [-0.03, 0.003, 0.004]], [0.0022, 0.0018], 0.001)
  return paper([...leaves, stalk], 0.04, { leaf: '#4f9a3a', leaf2: '#6db34a', mark: '#c8e6a0', stalk: '#3f7a2c' }, (p) => {
    if (Math.hypot(p[0], p[2]) > 0.022) return 'stalk'
    const r = Math.hypot(p[0], p[2])
    if (r > 0.009 && r < 0.013) return 'mark'
    return cell(Math.floor(p[0] / 0.004), 0, Math.floor(p[2] / 0.004)) < 0.5 ? 'leaf' : 'leaf2'
  })
}

/** an ear of maíz lying down: rows of yellow kernels, the green husk pulled back at one end */
function maiz(): FoodPiece {
  const ear = ellipsoid('kernel', [0.01, 0.022, 0], [0.06, 0.022, 0.022], 0)
  const husk = ellipsoid('husk', [-0.055, 0.022, 0], [0.03, 0.026, 0.026], 0.006)
  return paper([ear, husk], 0.09, { kernel: '#f2c94c', kernel2: '#e8b13a', husk: '#7aa84a', husk2: '#5f8f35' }, (p) => {
    if (p[0] < -0.035) return cell(Math.floor(p[0] / 0.01), Math.floor(p[1] / 0.006), Math.floor(p[2] / 0.006)) < 0.5 ? 'husk' : 'husk2'
    const a = Math.atan2(p[2], p[1] - 0.022)
    return (Math.floor(p[0] / 0.008) + Math.floor((a / Math.PI) * 8)) % 2 ? 'kernel' : 'kernel2'
  })
}

/** a zanahoria: an orange taper with a tuft of green leaves */
function zanahoria(): FoodPiece {
  const root = tube('root', [[0.05, 0.015, 0], [-0.04, 0.015, 0]], [0.004, 0.016], 0.003)
  const top = tube('top', [[-0.04, 0.015, 0], [-0.075, 0.03, 0.01]], [0.006, 0.002], 0.004)
  return paper([root, top], 0.09, { root: '#e8742a', root2: '#d86420', ring: '#b84f18', top: '#5f9a3a' }, (p) => {
    if (p[0] < -0.042) return 'top'
    const c = Math.floor(p[0] / 0.012)
    return c % 3 === 0 ? 'ring' : c % 2 ? 'root' : 'root2'
  })
}

/** a blank Lotería card lying face up: cream paper in a red frame (drawn once to a canvas) */
function carta(): FoodPiece {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = '#b8322a'
  g.fillRect(0, 0, 64, 96)
  g.fillStyle = '#f6ecd8'
  g.fillRect(5, 5, 54, 86)
  g.strokeStyle = '#b8322a'
  g.lineWidth = 2
  g.strokeRect(10, 10, 44, 76)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.BoxGeometry(0.12, 0.004, 0.18)
  geometry.translate(0, 0.002, 0)
  return { geometry, material: new THREE.MeshStandardMaterial({ map, roughness: 0.9 }) }
}

const fromTree = (kind: 'encino' | 'paloVerde'): FoodPiece => {
  const m = fruit(kind).meshes[0]!
  return { geometry: m.geometry, material: m.material }
}

const BUILD: Record<ItemKey, () => FoodPiece> = {
  bellota: () => fromTree('encino'),
  semillas: () => fromTree('paloVerde'),
  tuna,
  trebol,
  maiz,
  zanahoria,
  carta,
}

const built = new Map<ItemKey, FoodPiece>()

/** the piece for an item, built on first use */
export function foodPiece(k: ItemKey): FoodPiece {
  let p = built.get(k)
  if (!p) built.set(k, (p = BUILD[k]()))
  return p
}
```

- [ ] **Step 2: Write `parque/PickupsView.tsx`**

```tsx
// PROTOTYPE — what lies about the park, drawn in paper (docs/pinata-logic-and-behaviour.md, decisions 33 and 46): the
// pickups near the gardener, the food on the ground, and everything in flight (shaken fruit falling, a picked-up food
// hopping to the hand, a throw arcing out), each item kind one instanced mesh of its piece (foodPieces.ts), turned by a
// hash of its id so no two lie alike. And whatever is in the gardener's hand, carried by the hand bone.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import { ITEMS, type ItemKey } from '../mundo/items'
import { at } from '../mundo/motion'
import { SCALE, foodPiece } from './foodPieces'
import type { FaunaGame } from './faunaGame'

/** how far round the gardener pickups are drawn (m), and the most of one kind drawn at once */
export const SHOWN = 30
const CAP = 64
/** the held piece in the hand bone's frame: a little down the hand and out of the palm, a touch smaller */
const IN_HAND = { position: new THREE.Vector3(0.02, -0.07, 0.03), scale: 0.8 }

const turn = (id: string) => {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ((h >>> 0) % 628) / 100
}

export function PickupsView({ game, gardener, ground }: { game: FaunaGame; gardener: GardenerState; ground: (x: number, z: number) => number }) {
  const meshes = useMemo(
    () =>
      Object.fromEntries(
        ITEMS.map((k) => {
          const p = foodPiece(k)
          const m = new THREE.InstancedMesh(p.geometry, p.material, CAP)
          m.frustumCulled = false
          m.count = 0
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
          return [k, m]
        }),
      ) as Record<ItemKey, THREE.InstancedMesh>,
    [],
  )
  useEffect(() => () => Object.values(meshes).forEach((m) => m.dispose()), [meshes])
  const scratch = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])

  useFrame(() => {
    const { pickups, sim, feeding } = game
    const counts = Object.fromEntries(ITEMS.map((k) => [k, 0])) as Record<ItemKey, number>
    const put = (item: ItemKey, id: string, x: number, y: number, z: number) => {
      const n = counts[item]
      if (n >= CAP) return
      const { m, q, p, s, up } = scratch
      m.compose(p.set(x, y, z), q.setFromAxisAngle(up, turn(id)), s.setScalar(SCALE[item]))
      meshes[item].setMatrixAt(n, m)
      counts[item] = n + 1
    }
    const g = gardener.pos
    for (const q of pickups.near(g.x, g.z, SHOWN)) if (!feeding.hidden.has(q.id)) put(q.item, q.id, q.x, ground(q.x, q.z) + (q.y ?? 0), q.z)
    for (const f of sim.groundFood) if (!feeding.hiddenFood.has(f.id) && f.tag !== 'comedero') put(f.food, `g${f.id}`, f.x, ground(f.x, f.z), f.z)
    for (const f of feeding.flights) {
      const w = at(f.flight)
      put(f.item, f.id, w.x, w.y, w.z)
    }
    for (const k of ITEMS) {
      meshes[k].count = counts[k]
      meshes[k].instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group userData={{ perf: 'pieces' }}>
      {ITEMS.map((k) => (
        <primitive key={k} object={meshes[k]} />
      ))}
      <HeldItem game={game} gardener={gardener} />
    </group>
  )
}

/** the piece for what's in the hand, handed to the gardener to carry (GardenerState.hold) */
function HeldItem({ game, gardener }: { game: FaunaGame; gardener: GardenerState }) {
  const held = useMemo(() => ({ item: null as ItemKey | null, mesh: null as THREE.Mesh | null }), [])
  useFrame(() => {
    const item = game.feeding.hand
    if (item === held.item) return
    held.item = item
    if (!item) {
      held.mesh = null
      gardener.hold = null
      return
    }
    const p = foodPiece(item)
    const mesh = new THREE.Mesh(p.geometry, p.material)
    mesh.position.copy(IN_HAND.position)
    mesh.scale.setScalar(SCALE[item] * IN_HAND.scale)
    held.mesh = mesh
    gardener.hold = mesh
  })
  useEffect(
    () => () => {
      gardener.hold = null
    },
    [gardener],
  )
  return null
}
```

- [ ] **Step 3:** No commit yet; both files are committed with Task 9.

---

### Task 8: Portraits and the card's flight

**Files:**
- Create: `src/pinata/prototype/parque/Portraits.tsx`, `src/pinata/prototype/parque/CardFlight.tsx`

**Interfaces:**
- Consumes: `WildModel` (`fauna/models.tsx`), `KINDS`, `Card`, `foodPiece('carta')` (Task 7), `FaunaGame.caught` (Task 9).
- Produces:
  - `PORTRAIT = { w: 192, h: 256 }` and `Portraits({ deck })`: one card at a time. The model is portalled into its own scene, photographed once it has meshes and has settled for 6 frames, read back asynchronously and flipped into a canvas, and stored as `card.portrait`.
  - `FOLD = { rise: 0.6, end: 1.2, size: 3 }` and `CardFlights({ game, gardener })`.

- [ ] **Step 1: Write `parque/Portraits.tsx`**

```tsx
// PROTOTYPE — each caught piñata's portrait for its Lotería card (docs/pinata-logic-and-behaviour.md, decision 50),
// rendered from its own model: one card at a time, the model posed in a small scene of its own (a portal, lit like a
// studio, three-quarter view), rendered into a render target once it has loaded, read back without stalling the GPU and
// kept on the card as an image (saved with the deck). Cards that already have one are left alone.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Card } from '../fauna/deck'
import { KINDS } from '../fauna/kinds'
import { WildModel } from '../fauna/models'
import type { AnimControls } from '../paper/AnimPanel'

/** the portrait's size (px): a Lotería card's proportions */
export const PORTRAIT = { w: 192, h: 256 }
/** frames the model must have been in the scene before it's photographed (its baked parts arrive a frame or two late) */
const SETTLE = 6

export function Portraits({ deck }: { deck: Card[] }) {
  const [card, setCard] = useState<Card | null>(null)
  // the next card without a portrait, checked twice a second
  useEffect(() => {
    const id = setInterval(() => setCard((c) => c ?? deck.find((d) => !d.portrait) ?? null), 500)
    return () => clearInterval(id)
  }, [deck])
  return card ? <Sitting key={card.id} card={card} onDone={() => setCard(null)} /> : null
}

function Sitting({ card, onDone }: { card: Card; onDone: () => void }) {
  const gl = useThree((s) => s.gl)
  const kind = KINDS[card.kind]
  const { scene, camera, target } = useMemo(() => {
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight('#ffffff', '#e8dcc8', 1.1))
    const sun = new THREE.DirectionalLight('#fff4e0', 2.2)
    sun.position.set(2, 3, 2)
    scene.add(sun)
    const camera = new THREE.PerspectiveCamera(28, PORTRAIT.w / PORTRAIT.h, 0.05, 50)
    const h = kind.labelAt * kind.scale
    // three-quarter, a little above: the piñatas face +x
    camera.position.set(h * 2.3, h * 0.75, h * 1.7)
    camera.lookAt(0, h * 0.45, 0)
    camera.updateMatrixWorld()
    const target = new THREE.WebGLRenderTarget(PORTRAIT.w, PORTRAIT.h, { colorSpace: THREE.SRGBColorSpace })
    return { scene, camera, target }
  }, [kind])
  useEffect(() => () => target.dispose(), [target])
  const anim = useMemo<AnimControls>(() => ({ playing: false, speed: 0, time: 0, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  const frames = useRef(0)
  const taken = useRef(false)
  useFrame(() => {
    if (taken.current) return
    let meshes = 0
    scene.traverse((o) => void ((o as THREE.Mesh).isMesh && meshes++))
    if (!meshes || ++frames.current < SETTLE) return
    taken.current = true
    const was = gl.getRenderTarget()
    const clear = gl.getClearAlpha()
    gl.setClearAlpha(0)
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, camera)
    gl.setRenderTarget(was)
    gl.setClearAlpha(clear)
    const px = new Uint8Array(PORTRAIT.w * PORTRAIT.h * 4)
    void gl
      .readRenderTargetPixelsAsync(target, 0, 0, PORTRAIT.w, PORTRAIT.h, px)
      .then(() => {
        // the read-back's first row is the bottom: flip it into a canvas
        const c = document.createElement('canvas')
        c.width = PORTRAIT.w
        c.height = PORTRAIT.h
        const img = c.getContext('2d')!.createImageData(PORTRAIT.w, PORTRAIT.h)
        const row = PORTRAIT.w * 4
        for (let y = 0; y < PORTRAIT.h; y++) img.data.set(px.subarray((PORTRAIT.h - 1 - y) * row, (PORTRAIT.h - y) * row), y * row)
        c.getContext('2d')!.putImageData(img, 0, 0)
        card.portrait = c.toDataURL('image/png')
      })
      .catch((e) => console.warn('portrait failed', e))
      .finally(onDone)
  })
  return createPortal(<WildModel kind={card.kind} sex={card.sex} anim={anim} />, scene)
}
```

- [ ] **Step 2: Write `parque/CardFlight.tsx`**

```tsx
// PROTOTYPE — a caught piñata folds into its Lotería card (docs/pinata-logic-and-behaviour.md, decision 49): where it
// stood a card rises and turns, then flies to the gardener's hand and is gone into the deck. One card a catch, taken
// from the game's queue (FaunaGame.caught).
import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import type { P3 } from '../mundo/motion'
import { foodPiece } from './foodPieces'
import type { FaunaGame } from './faunaGame'

/** the flight's timeline (s): rising and turning until RISE, flying to the hand until END; the card's size in the air */
export const FOLD = { rise: 0.6, end: 1.2, size: 3 }

export function CardFlights({ game, gardener }: { game: FaunaGame; gardener: GardenerState }) {
  const [flying, setFlying] = useState<{ key: number; at: P3 }[]>([])
  const next = useRef(1)
  useFrame(() => {
    if (!game.caught.length) return
    const took = game.caught.splice(0)
    setFlying((f) => [...f, ...took.map((c) => ({ key: next.current++, at: c.at }))])
  })
  return (
    <>
      {flying.map((f) => (
        <CardFlight key={f.key} at={f.at} gardener={gardener} onDone={() => setFlying((all) => all.filter((x) => x.key !== f.key))} />
      ))}
    </>
  )
}

function CardFlight({ at, gardener, onDone }: { at: P3; gardener: GardenerState; onDone: () => void }) {
  const mesh = useMemo(() => {
    const p = foodPiece('carta')
    return new THREE.Mesh(p.geometry, p.material)
  }, [])
  const t = useRef(0)
  const done = useRef(false)
  useFrame((_, raw) => {
    if (done.current) return
    t.current += Math.min(raw, 0.1)
    const k = t.current
    const hand = gardener.pos
    if (k < FOLD.rise) {
      // up from where it stood, turning face-on as it rises
      const e = k / FOLD.rise
      mesh.position.set(at.x, at.y + 0.3 + 1.1 * e, at.z)
      mesh.rotation.set(Math.PI / 2 - (Math.PI / 2) * e * 0.2, e * Math.PI * 2, 0)
      mesh.scale.setScalar(FOLD.size * e)
    } else {
      // to the hand, shrinking into it
      const e = Math.min(1, (k - FOLD.rise) / (FOLD.end - FOLD.rise))
      const s = e * e * (3 - 2 * e)
      mesh.position.set(at.x + (hand.x - at.x) * s, at.y + 1.4 + (hand.y + 1 - at.y - 1.4) * s, at.z + (hand.z - at.z) * s)
      mesh.rotation.y += Math.min(raw, 0.1) * 6
      mesh.scale.setScalar(FOLD.size * (1 - s) + 0.01)
    }
    if (k >= FOLD.end) {
      done.current = true
      onDone()
    }
  })
  return <primitive object={mesh} />
}
```

- [ ] **Step 3:** No commit yet; both files are committed with Task 9.

---

### Task 9: The hands on screen, and the park wired

**Files:**
- Create: `src/pinata/prototype/parque/Hands.tsx`, `src/pinata/prototype/parque/Hands.module.css` (and its `.d.ts`)
- Replace (whole files below): `src/pinata/prototype/parque/faunaGame.tsx`, `src/pinata/prototype/fauna/Fauna.tsx`, `src/pinata/prototype/fauna/FaunaPanel.tsx`, `src/pinata/prototype/fauna/Fauna.module.css` (and its `.d.ts`)
- Modify: `src/pinata/prototype/parque/Park.tsx` (Step 6)
- Commit with them: Task 7's and Task 8's four files
- Modify: `docs/pinata-logic-and-behaviour.md`, `docs/game-vision.md`

**Interfaces:**
- `FaunaGame` gains `feeding: Feeding` and `caught: { card, at }[]`.
- `useFaunaGame` takes `gardener`.
- `FaunaGameLoop` takes `comedero`.
- `Fauna` loses `pickups`.
- `PanelGame` loses `pickups` and `gardener`.
- `Hands({ game })` is new.

What changes on screen:
- **The hands:** the chip sits at the bottom middle, between the day panel (bottom left) and the perf panel (bottom right). The keys are E, R held, G, Q and I.
- **Labels:** the icon markers are gone, because the pickups are drawn in paper now. A heart meter shows under a piñata's label while you hold food within 12 m of it, or it's selected.
- **The panel** keeps Brain, Labels, bag and deck, Day, Next day, Reset save, and the selected piñata's details with Startle and Catch. Its hand, hold-out, throw, pick-up and shake stand-ins go.

- [ ] **Step 1: Write `parque/Hands.tsx`**

```tsx
// PROTOTYPE — the gardener's hands on screen (docs/pinata-logic-and-behaviour.md, decisions 34, 42, 43 and 50): the chip
// at the bottom showing what's in the hand (tap it for the inventory, swipe it or press Q for the next thing in the
// bag), the E / R / G buttons beside it on a phone (E: the useful thing within reach, R held: hold the food out, G:
// throw it), the keys on a keyboard (and I for the inventory), a line for what just happened, and the inventory: the
// bag, and the deck of Lotería cards with each caught piñata's portrait and details. Reads the game four times a second.
import { useEffect, useRef, useState } from 'react'
import { KINDS } from '../fauna/kinds'
import type { Card } from '../fauna/deck'
import { TEMPERAMENT } from '../fauna/stats'
import { ITEMS, ITEM_INFO, type ItemKey } from '../mundo/items'
import type { FaunaGame } from './faunaGame'
import s from './Hands.module.css'

/** how far a swipe on the chip must go to cycle (px), and how long a message stays (s) */
const SWIPE = 30
const SAID_S = 2.5

export function Hands({ game }: { game: FaunaGame }) {
  const [, redraw] = useState(0)
  const [open, setOpen] = useState(false)
  const [said, setSaid] = useState('')
  const f = game.feeding
  useEffect(() => {
    let last = ''
    let at = 0
    const id = setInterval(() => {
      if (f.said !== last) {
        last = f.said
        at = performance.now()
        setSaid(f.said)
      } else if (said && performance.now() - at > SAID_S * 1000) setSaid('')
      redraw((n) => n + 1)
    }, 250)
    return () => clearInterval(id)
  }, [f, said])
  useEffect(() => {
    const typing = () => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement
    const down = (e: KeyboardEvent) => {
      if (typing() || e.repeat) return
      const k = e.key.toLowerCase()
      if (k === 'e') f.pressE()
      else if (k === 'g') f.pressG()
      else if (k === 'q') f.cycle()
      else if (k === 'r') f.holdR(true)
      else if (k === 'i') setOpen((o) => !o)
      else return
      redraw((n) => n + 1)
    }
    const up = (e: KeyboardEvent) => void (e.key.toLowerCase() === 'r' && f.holdR(false))
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
    }
  }, [f])
  const swipe = useRef<number | null>(null)
  const hand = f.hand
  const bag = game.partida.bag
  return (
    <>
      <div className={s.hands}>
        {said && <p className={s.said}>{said}</p>}
        <div className={s.row}>
          <button type="button" className={s.act} onClick={() => f.pressE()} aria-label="E: pick up, shake, catch">
            E
          </button>
          <button
            type="button"
            className={s.chip}
            onPointerDown={(e) => void (swipe.current = e.clientX)}
            onPointerUp={(e) => {
              const dx = swipe.current === null ? 0 : e.clientX - swipe.current
              swipe.current = null
              if (Math.abs(dx) > SWIPE) f.cycle()
              else setOpen(true)
            }}
            aria-label="What's in the hand: tap for the bag, swipe for the next thing"
          >
            <span className={s.icon}>{hand ? ITEM_INFO[hand].icon : '✋'}</span>
            <span>{hand ? `${ITEM_INFO[hand].name} ×${bag[hand]}` : 'Nothing in hand'}</span>
          </button>
          <button type="button" className={s.act} onPointerDown={() => f.holdR(true)} onPointerUp={() => f.holdR(false)} onPointerLeave={() => f.holdR(false)} aria-label="R: hold it out">
            R
          </button>
          <button type="button" className={s.act} onClick={() => f.pressG()} aria-label="G: throw it">
            G
          </button>
        </div>
      </div>
      {open && <Inventory game={game} onClose={() => setOpen(false)} />}
    </>
  )
}

function Inventory({ game, onClose }: { game: FaunaGame; onClose: () => void }) {
  const [tab, setTab] = useState<'bolsa' | 'baraja'>('bolsa')
  const [card, setCard] = useState<Card | null>(null)
  const bag = game.partida.bag
  const deck = game.partida.deck
  const pick = (k: ItemKey) => {
    game.feeding.choose(k)
    onClose()
  }
  return (
    <div className={s.shade} onClick={onClose}>
      <section className={s.inventory} onClick={(e) => e.stopPropagation()} aria-label="Inventory">
        <header className={s.tabs}>
          <button type="button" aria-pressed={tab === 'bolsa'} onClick={() => setTab('bolsa')}>
            Bolsa
          </button>
          <button type="button" aria-pressed={tab === 'baraja'} onClick={() => setTab('baraja')}>
            Baraja · {deck.length}
          </button>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        {tab === 'bolsa' ? (
          <div className={s.grid}>
            {ITEMS.map((k) => (
              <button key={k} type="button" className={s.item} disabled={!bag[k]} aria-pressed={game.feeding.hand === k} onClick={() => pick(k)}>
                <span className={s.icon}>{ITEM_INFO[k].icon}</span>
                <span>{ITEM_INFO[k].name}</span>
                <b>×{bag[k]}</b>
              </button>
            ))}
          </div>
        ) : card ? (
          <CardDetails card={card} onBack={() => setCard(null)} />
        ) : (
          <div className={s.deck}>
            {deck.length ? deck.map((c) => <LoteriaCard key={c.id} card={c} onClick={() => setCard(c)} />) : <p>No piñatas yet: feed one until it's tame, then throw a blank card at it (E).</p>}
          </div>
        )}
      </section>
    </div>
  )
}

/** a Lotería card: its number, the piñata's portrait, its name in a banner */
function LoteriaCard({ card, onClick }: { card: Card; onClick?: () => void }) {
  return (
    <button type="button" className={s.card} onClick={onClick}>
      <span className={s.number}>{card.number}</span>
      {card.portrait ? <img src={card.portrait} alt="" /> : <span className={s.noPortrait}>{KINDS[card.kind].icon}</span>}
      <span className={s.name}>{card.name}</span>
    </button>
  )
}

function CardDetails({ card, onBack }: { card: Card; onBack: () => void }) {
  return (
    <div className={s.details}>
      <LoteriaCard card={card} />
      <div>
        <p>
          <b>{card.name}</b> · {KINDS[card.kind].type} · caught on day {card.caught.day}
        </p>
        {TEMPERAMENT.map((k) => (
          <p key={k} className={s.gene}>
            <span>{k}</span>
            <meter min={0} max={1} value={card.genes.temperament[k]} />
          </p>
        ))}
        <button type="button" onClick={onBack}>
          Back to the deck
        </button>
      </div>
    </div>
  )
}
```

and `parque/Hands.module.css`:

```css
/* PROTOTYPE — the gardener's hands on screen: the chip and the E / R / G buttons at the bottom middle (the day panel is
   bottom left, the perf panel bottom right), the message above them, and the inventory over a dimmed page. */
.hands {
  position: fixed;
  left: 50%;
  bottom: 14px;
  z-index: 10;
  display: grid;
  justify-items: center;
  gap: 6px;
  transform: translateX(-50%);
  max-width: calc(100vw - 24px);
}

.row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.said {
  margin: 0;
  padding: 3px 10px;
  border-radius: 10px;
  background: rgb(20 16 14 / 0.75);
  color: #f4efe8;
  font: 600 12px system-ui, sans-serif;
}

.chip,
.act {
  border: 0;
  border-radius: 999px;
  background: rgb(255 248 238 / 0.94);
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
  color: #2b2118;
  font: 600 13px system-ui, sans-serif;
  cursor: pointer;
  touch-action: none;
}

.chip {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 170px;
  padding: 8px 14px;
}

.act {
  width: 40px;
  height: 40px;
}

.icon {
  font-size: 20px;
}

.shade {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  background: rgb(20 16 14 / 0.45);
}

.inventory {
  display: grid;
  gap: 10px;
  width: min(560px, calc(100vw - 24px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 14px;
  border-radius: 14px;
  background: #fbf4e8;
  color: #2b2118;
  font: 500 13px system-ui, sans-serif;
}

.tabs {
  display: flex;
  gap: 6px;
}

.tabs button {
  padding: 6px 12px;
  border: 1px solid #d9c8ad;
  border-radius: 999px;
  background: none;
  font: inherit;
  cursor: pointer;
}

.tabs button[aria-pressed='true'] {
  background: #b8322a;
  border-color: #b8322a;
  color: #fff;
}

.close {
  margin-left: auto;
  font-size: 18px !important;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 8px;
}

.item {
  display: grid;
  justify-items: center;
  gap: 2px;
  padding: 10px 6px;
  border: 1px solid #e3d4bb;
  border-radius: 10px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}

.item[aria-pressed='true'] {
  border-color: #b8322a;
  box-shadow: 0 0 0 2px #b8322a;
}

.item:disabled {
  opacity: 0.4;
  cursor: default;
}

.deck {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 10px;
}

.card {
  position: relative;
  display: grid;
  grid-template-rows: 1fr auto;
  aspect-ratio: 3 / 4;
  padding: 6px;
  border: 5px solid #b8322a;
  border-radius: 6px;
  background: #f6ecd8;
  font: inherit;
  cursor: pointer;
}

.card img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.number {
  position: absolute;
  top: 4px;
  left: 6px;
  font: 700 13px Georgia, serif;
}

.noPortrait {
  display: grid;
  place-items: center;
  font-size: 40px;
}

.name {
  padding: 2px 0;
  border-top: 1px solid #b8322a;
  font: 700 12px Georgia, serif;
  text-align: center;
}

.details {
  display: grid;
  grid-template-columns: 150px 1fr;
  gap: 14px;
  align-items: start;
}

.details p {
  margin: 0 0 6px;
}

.gene {
  display: grid;
  grid-template-columns: 90px 1fr;
  align-items: center;
  gap: 6px;
}
```

- [ ] **Step 2: Replace `parque/faunaGame.tsx`**

```tsx
// PROTOTYPE — the wild piñatas' game in the park (?fauna=1; docs/pinata-logic-and-behaviour.md, part 2): the save loaded
// from IndexedDB before the piñatas appear, the simulation (sim.ts) built on the park's ground with the save's areas and
// remembered piñatas, the pickups lying about the park (and the plot's nopal's tunas), the comedero's maíz, the day clock
// running, and the gardener's hands (../mundo/feeding.ts). <FaunaGameLoop> moves the hands on, hands the game to the
// Saver every frame (written every few seconds) and starts a new day when the clock passes midnight, refilling the
// comedero.
import { useEffect, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { DayClock } from '../cielo/clock'
import type { Card } from '../fauna/deck'
import { type BrainKey } from '../fauna/brain'
import { BRAINS } from '../fauna/brains'
import { type Habitat, KINDS } from '../fauna/kinds'
import { allRound } from '../fauna/senses'
import { FaunaSim } from '../fauna/sim'
import { PICK, SHAKE, THROW } from '../humano/pose'
import type { GardenerState, World as GardenerWorld } from '../jardin/gardener'
import { isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { Feeding } from '../mundo/feeding'
import { takeItem } from '../mundo/items'
import type { P3 } from '../mundo/motion'
import { COMEDERO, Partida } from '../mundo/partida'
import { Pickups } from '../mundo/pickups'
import { Saver, type Store, browserStore } from '../mundo/store'
import type { ParkData } from './data/types'
import type { GroundMap } from './groundMap'
import type { usePresetPlot } from './plot'

/** the save's IndexedDB database */
export const SAVE_DB = 'pinata-partida'

export interface FaunaGame {
  sim: FaunaSim
  partida: Partida
  pickups: Pickups
  saver: Saver
  store: Store
  /** the gardener's hands: what's held, the buttons, the things flying */
  feeding: Feeding
  /** piñatas just caught, waiting for their card to fly (CardFlight takes them) */
  caught: { card: Card; at: P3 }[]
}

/** the comedero's maíz on the ground, where the gallos find it (the game takes it back off the ground with E) */
const fillComedero = (sim: FaunaSim, at: { x: number; z: number } | null, bites: number) => {
  sim.takeTagged('comedero')
  if (at && bites > 0) sim.place('maiz', at.x, at.z, bites, 'comedero')
}

const inField = (x: number, z: number) => Math.abs(x) < PLOT / 2 + 1 && Math.abs(z) < PLOT / 2 + 1

/** loads the save and builds the game once `enabled`; null until then (and when off) */
export function useFaunaGame(o: {
  enabled: boolean
  brain: BrainKey
  park: ParkData
  ground: GroundMap
  world: GardenerWorld
  plot: ReturnType<typeof usePresetPlot>
  clock: DayClock
  bench: boolean
  gardener: GardenerState
}): FaunaGame | null {
  const { enabled, brain, park, ground, world, plot, clock, bench, gardener } = o
  const [game, setGame] = useState<FaunaGame | null>(null)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const store = browserStore(SAVE_DB)
    const saver = new Saver(store)
    const partida = new Partida()
    // water, woods under the tree shade, meadow elsewhere; nothing on paths or in the plot
    const habitat = (x: number, z: number): Habitat | null => {
      if (!ground.contains(x, z) || inField(x, z)) return null
      if (ground.sample(3, x, z) > 0.5) return 'agua'
      if (ground.sample(0, x, z) > 0.5) return null
      return ground.sample(2, x, z) > 0.5 ? 'bosque' : 'pradera'
    }
    // they walk where the gardener walks (trunks included), off the plot's pieces and out of its pond
    const walkable = (x: number, z: number) => world.walkable(x, z) && !plot.blocked(x, z) && !(inPlot(x, z) && plot.field.at(x, z) < WATER + 0.05)
    void partida.load(store).then(() => {
      if (!alive) return
      const sim = new FaunaSim({ ground: { walkable, habitat }, kinds: Object.values(KINDS), cap: isPhone() ? 12 : 15, seed: 1, brain: BRAINS[brain], perception: allRound, areas: partida.areas })
      sim.population.restoreMemory(partida.remembered)
      sim.population.nextId = Math.max(sim.population.nextId, partida.nextId)
      sim.spend = (food) => takeItem(partida.bag, food)
      const pickups = new Pickups(
        {
          trees: park.trees,
          bounds: park.map,
          lawn: (x, z) => habitat(x, z) === 'pradera' && walkable(x, z),
          open: (x, z) => walkable(x, z) && !inField(x, z) && ground.sample(0, x, z) < 0.5 && ground.sample(3, x, z) < 0.5,
          extra: plot.spots.tunas,
        },
        partida.day,
      )
      pickups.restore(partida.pickups)
      fillComedero(sim, plot.spots.comedero, partida.comedero.left)
      const caught: FaunaGame['caught'] = []
      const feeding = new Feeding({
        sim,
        pickups,
        partida,
        gardener,
        // the plot's ground where it is, the park's elsewhere
        ground: (x, z) => (inField(x, z) ? plot.field.at(x, z) : world.ground(x, z)),
        comedero: plot.spots.comedero,
        timings: { pick: PICK, throw: THROW, shake: SHAKE },
        onCatch: (card, at) => caught.push({ card, at }),
      })
      // the benchmark runs at noon
      if (!bench) {
        clock.set(partida.hours)
        clock.day = partida.day
        clock.run()
      }
      setGame({ sim, partida, pickups, saver, store, feeding, caught })
    }).catch((e) => console.error('the wild piñatas failed to load', e))
    const flush = () => void saver.flush().catch((e) => console.warn('save failed', e))
    addEventListener('pagehide', flush)
    return () => {
      alive = false
      removeEventListener('pagehide', flush)
      clock.run(0)
      flush()
      setGame(null)
    }
  }, [enabled, brain, park, ground, world, plot, clock, bench, gardener])
  return game
}

/** every frame: the hands moved on, the game handed to the saver, and a new day (the comedero refilled) when the clock
 * has passed midnight */
export function FaunaGameLoop({ game, clock, comedero }: { game: FaunaGame; clock: DayClock; comedero: { x: number; z: number } | null }) {
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver, feeding } = game
    if (clock.day > partida.day) {
      partida.newDay(clock.day, pickups, sim)
      fillComedero(sim, comedero, COMEDERO)
    }
    feeding.tick(Math.min(dt, 0.1))
    partida.save(saver, { hours: clock.hours, pickups, sim })
    void saver.tick(Math.min(dt, 0.1))?.catch((e) => console.warn('save failed', e))
  })
  return null
}
```

- [ ] **Step 3: Replace `fauna/Fauna.tsx`**

```tsx
// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position, and the gardener is moved by what the piñatas shove; each piñata is its kind's
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows what it's doing, and under it a heart meter of its trust while
// you hold food near it or it's selected (decision 53). The pickups and the food on the ground are ../parque/
// PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { isFood } from '../mundo/items'
import type { AnimControls } from '../paper/AnimPanel'
import type { Intent } from './brain.ts'
import { KINDS } from './kinds.ts'
import { WildModel } from './models'
import type { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

/** m from the camera beyond which a wild piñata isn't drawn (its models switch off frustum culling, so they'd all draw) */
export const FAR = 60
const frustum = new THREE.Frustum()
const m4 = new THREE.Matrix4()
const ball = new THREE.Sphere()
const at = new THREE.Vector3()

/** within this many metres of the gardener, holding food shows a piñata's heart meter */
const HEARTS_NEAR = 12

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }

export function Fauna({
  sim,
  gardener,
  ground,
  walkable,
  selected,
  onSelect,
  labels,
}: {
  sim: FaunaSim
  gardener: { pos: THREE.Vector3 }
  /** the ground's height where a piñata stands */
  ground: (x: number, z: number) => number
  /** where the gardener may be shoved to */
  walkable: (x: number, z: number) => boolean
  selected: number | null
  onSelect: (id: number) => void
  labels: boolean
}) {
  const [, setVersion] = useState(0)
  useFrame((_, raw) => {
    const v = sim.version
    const dt = Math.min(raw, 0.1)
    sim.tick(dt, gardener.pos.x, gardener.pos.z)
    const p = gardener.pos
    if ((sim.push.x || sim.push.z) && walkable(p.x + sim.push.x, p.z + sim.push.z)) p.set(p.x + sim.push.x, p.y, p.z + sim.push.z)
    if (sim.version !== v) setVersion(sim.version)
  })
  return (
    <group userData={{ perf: 'fauna' }}>
      {sim.wilds.map((w) => (
        <WildView key={w.id} wild={w} sim={sim} gardener={gardener} ground={ground} selected={w.id === selected} onSelect={onSelect} label={labels} />
      ))}
    </group>
  )
}

function WildView({ wild, sim, gardener, ground, selected, onSelect, label }: { wild: Wild; sim: FaunaSim; gardener: { pos: THREE.Vector3 }; ground: (x: number, z: number) => number; selected: boolean; onSelect: (id: number) => void; label: boolean }) {
  const kind = KINDS[wild.kind]
  const group = useRef<THREE.Group>(null)
  const tag = useRef<HTMLSpanElement>(null)
  const hearts = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const shown = useRef('')
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  useFrame(({ camera }) => {
    const g = group.current
    if (!g) return
    g.position.set(wild.x, ground(wild.x, wild.z), wild.z)
    // off-screen or far: not drawn, label included (drei's Html doesn't follow its parent's visibility)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    ball.set(at.set(wild.x, g.position.y + kind.labelAt / 2, wild.z), kind.labelAt)
    const seen = camera.position.distanceTo(g.position) <= FAR && frustum.intersectsSphere(ball)
    g.visible = seen
    if (tag.current) tag.current.style.display = seen && (label || selected) ? '' : 'none'
    // the heart meter: its trust, while you hold food near it or it's selected
    const hand = sim.hand
    const holding = !!hand && hand !== 'bat' && isFood(hand) && Math.hypot(gardener.pos.x - wild.x, gardener.pos.z - wild.z) < HEARTS_NEAR
    if (hearts.current) hearts.current.style.display = seen && wild.trust > 0 && (selected || holding) ? '' : 'none'
    if (fill.current) fill.current.style.width = `${Math.min(100, wild.trust)}%`
    if (!seen) return
    g.rotation.y = wild.yaw
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.state === 'run' ? kind.runClipSpeed : 1
    // a tame one says so
    const text = `${INTENT_ICON[wild.intent]} ${wild.intent}${wild.trust >= TAME ? ' · 💞 tame' : ''}`
    if (tag.current && (text !== shown.current || !tag.current.textContent)) {
      shown.current = text
      tag.current.textContent = text
    }
  })
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect(wild.id)
  }
  return (
    <group ref={group} onClick={pick}>
      <group scale={kind.scale}>
        <WildModel kind={wild.kind} sex={wild.sex} anim={anim} />
      </group>
      <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <span className={s.stack}>
          <span ref={tag} className={selected ? s.tagOn : s.tag} />
          <span ref={hearts} className={s.hearts} style={{ display: 'none' }}>
            <span ref={fill} />
          </span>
        </span>
      </Html>
    </group>
  )
}
```

- [ ] **Step 4: Replace `fauna/FaunaPanel.tsx`**

```tsx
// PROTOTYPE — the wild piñatas' debug panel, top right (docs/pinata-logic-and-behaviour.md, decision 1 and part 2): the
// brain in use (switched live); the bag, the deck and the day (with Next day and Reset save); the piñatas near you, and
// for the one selected its genes, trust, what it senses, each intent's score, the log of its changes of mind, and two
// shortcuts (startle it, catch it). The hands themselves are ../parque/Hands.tsx's. Redrawn four times a second.
import { useEffect, useState } from 'react'
import type { DayClock } from '../cielo/clock'
import { ITEMS, ITEM_INFO } from '../mundo/items'
import type { Partida } from '../mundo/partida'
import type { Saver, Store } from '../mundo/store'
import { type BrainKey, INTENTS } from './brain.ts'
import { BRAINS } from './brains.ts'
import { tryCatch } from './deck.ts'
import { INTENT_ICON } from './Fauna'
import { KINDS } from './kinds.ts'
import type { FaunaSim } from './sim.ts'
import { BODY, TEMPERAMENT } from './stats.ts'
import { TAME, handTrust } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

export interface PanelGame {
  partida: Partida
  store: Store
  saver: Saver
  clock: DayClock
}

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

export function FaunaPanel({ sim, game, selected, onSelect, labels, onLabels }: { sim: FaunaSim; game: PanelGame; selected: number | null; onSelect: (id: number | null) => void; labels: boolean; onLabels: (on: boolean) => void }) {
  const [, redraw] = useState(0)
  const again = () => redraw((n) => n + 1)
  useEffect(() => {
    const id = setInterval(again, 250)
    return () => clearInterval(id)
  }, [])
  const [open, setOpen] = useState(true)
  const [said, say] = useState('')
  const { partida, clock } = game
  const bag = partida.bag
  const g = sim.gardener
  const w = sim.wilds.find((x) => x.id === selected) ?? null
  const nextDay = () => {
    clock.set(6)
    clock.day += 1
  }
  const reset = async () => {
    // stop saving first, or the pending save (and the reload's last flush) would write the old game back
    game.saver.stop()
    await partida.reset(game.store)
    location.reload()
  }

  return (
    <aside className={s.panel}>
      <header className={s.head}>
        <strong>Piñatas · {sim.wilds.length}</strong>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Collapse' : 'Expand'}>
          {open ? '–' : '+'}
        </button>
      </header>
      {open && (
        <>
          <div className={s.controls}>
            <label>
              Brain{' '}
              <select value={sim.brain.key} onChange={(e) => { sim.setBrain(BRAINS[e.target.value as BrainKey]); again() }}>
                {Object.keys(BRAINS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" checked={labels} onChange={(e) => onLabels(e.target.checked)} /> Labels
            </label>
          </div>
          <p className={s.mono}>
            Bag {ITEMS.filter((k) => bag[k] > 0).map((k) => `${ITEM_INFO[k].icon}${bag[k]}`).join(' ') || 'empty'} · deck {partida.deck.length}
            {partida.deck.length ? ` (${partida.deck.map((c) => c.name).join(', ')})` : ''}
          </p>
          <div className={s.controls}>
            <span className={s.mono}>
              Day {clock.day} · {hhmm(clock.hours)}
            </span>
            <button type="button" onClick={nextDay}>Next day</button>
            <button type="button" onClick={() => void reset()}>Reset save</button>
          </div>
          {said && <p className={s.mono}>{said}</p>}
          <ul className={s.list}>
            {sim.wilds.map((x) => (
              <li key={x.id}>
                <button type="button" className={x.id === selected ? s.on : undefined} onClick={() => onSelect(x.id === selected ? null : x.id)}>
                  {KINDS[x.kind].icon} #{x.id} {INTENT_ICON[x.intent]} {x.intent} · {Math.hypot(x.x - g.x, x.z - g.z).toFixed(0)} m{x.trust > 0 ? ` · ♥${Math.round(x.trust)}` : ''}
                </button>
              </li>
            ))}
          </ul>
          {w && <Details w={w} sim={sim} onCatch={() => {
            const r = tryCatch(sim, bag, partida.deck, w.id, partida.day)
            say(r.ok ? `Caught: ${r.card.name} (${r.card.number})` : r.why === 'no-card' ? 'No blank card in the bag' : `Not yet: it must be tame (${TAME}) and within reach`)
            if (r.ok) onSelect(null)
          }} />}
        </>
      )}
    </aside>
  )
}

function Bar({ label, value, max = 1, best = false, digits = 2 }: { label: string; value: number; max?: number; best?: boolean; digits?: number }) {
  return (
    <div className={best ? s.barBest : s.bar}>
      <span>{label}</span>
      <meter min={0} max={max} value={value} />
      <span>{value.toFixed(digits)}</span>
    </div>
  )
}

function Details({ w, sim, onCatch }: { w: Wild; sim: FaunaSim; onCatch: () => void }) {
  const kind = KINDS[w.kind]
  const sn = w.senses
  const scores = w.decision?.scores ?? null
  const top = scores ? Math.max(1, ...INTENTS.map((i) => scores[i])) : 1
  return (
    <section className={s.details}>
      <h3>
        {kind.icon} {kind.name} #{w.id} · {w.sex} · {kind.type}
      </h3>
      <p>
        {INTENT_ICON[w.intent]} <b>{w.intent}</b> for {w.since.toFixed(1)} s · body {w.state} · {w.decision?.reason}
      </p>
      <Bar label={w.trust >= TAME ? '💞 trust (tame)' : '♥ trust'} value={w.trust} max={TAME} digits={0} />
      <p className={s.mono}>takes from the hand at ♥ {Math.round(handTrust(w.genes.temperament))}</p>
      <div className={s.controls}>
        <button type="button" onClick={() => sim.startle(w.id)}>
          Startle (as if hit)
        </button>
        <button type="button" onClick={onCatch}>
          Catch (🃏)
        </button>
      </div>
      <h4>Temperament</h4>
      {TEMPERAMENT.map((k) => (
        <Bar key={k} label={k} value={w.genes.temperament[k]} />
      ))}
      <h4>Body</h4>
      <p className={s.mono}>{BODY.map((k) => `${k} ${w.genes.body[k].toFixed(1)}`).join(' · ')}</p>
      <h4>Senses</h4>
      {sn && (
        <p className={s.mono}>
          dist {sn.dist.toFixed(1)} m · closing {sn.closing.toFixed(1)} m/s · range {sn.range.toFixed(1)} m · {sn.noticed ? 'noticed' : 'unaware'} · panic {sn.panic.toFixed(2)}
          {sn.ground > 0 ? ` · food on the ground ${sn.ground.toFixed(2)}` : ''}
          {sn.intruding ? ' · in its territory' : ''}
        </p>
      )}
      <h4>{scores ? 'Scores' : `No scores (${sim.brain.key} brain${w.trust >= TAME ? ', tame' : ''})`}</h4>
      {scores && INTENTS.map((i) => <Bar key={i} label={`${INTENT_ICON[i]} ${i}`} value={scores[i]} max={top} best={i === w.intent} />)}
      <h4>Changes of mind</h4>
      <ol className={s.log}>
        {w.log
          .slice()
          .reverse()
          .map((t) => (
            <li key={`${t.t}-${t.to}`}>
              {t.t.toFixed(1)} s · {t.from} → <b>{t.to}</b> · {t.reason}
            </li>
          ))}
      </ol>
    </section>
  )
}
```

and `fauna/Fauna.module.css`:

```css
/* PROTOTYPE — the wild piñatas' debug panel, top right (the perf panel is bottom right), and their labels. */
.panel {
  position: fixed;
  top: 12px;
  right: 12px;
  z-index: 11;
  display: grid;
  gap: 6px;
  width: min(320px, calc(100vw - 24px));
  max-height: calc(100vh - 230px);
  overflow: auto;
  padding: 9px 11px;
  border-radius: 10px;
  background: rgb(20 16 14 / 0.86);
  backdrop-filter: blur(6px);
  color: #f4efe8;
  font: 500 11px/1.35 ui-monospace, monospace;
}

.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font: 600 12px system-ui, sans-serif;
}

.head button {
  border: 0;
  background: none;
  color: inherit;
  font-size: 16px;
  cursor: pointer;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.controls select {
  font: inherit;
}

.list {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.list button {
  width: 100%;
  padding: 2px 4px;
  border: 0;
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.list button:hover,
.on {
  background: rgb(255 255 255 / 0.12) !important;
}

.details {
  display: grid;
  gap: 3px;
  padding-top: 6px;
  border-top: 1px solid rgb(255 255 255 / 0.15);
}

.details h3,
.details h4 {
  margin: 4px 0 0;
  font: 600 12px system-ui, sans-serif;
}

.details h4 {
  font-size: 11px;
  opacity: 0.7;
}

.details p {
  margin: 0;
}

.details button {
  justify-self: start;
  font: inherit;
}

.bar,
.barBest {
  display: grid;
  grid-template-columns: 96px 1fr 34px;
  align-items: center;
  gap: 6px;
}

.barBest {
  color: #ffd27a;
  font-weight: 700;
}

.bar meter,
.barBest meter {
  width: 100%;
}

.mono {
  font-family: ui-monospace, monospace;
}

.log {
  display: grid;
  gap: 2px;
  margin: 0;
  padding-left: 16px;
}

.tag,
.tagOn {
  padding: 1px 6px;
  border-radius: 8px;
  background: rgb(20 16 14 / 0.7);
  color: #f4efe8;
  font: 600 11px system-ui, sans-serif;
  white-space: nowrap;
  pointer-events: none;
}

.tagOn {
  background: #ffd27a;
  color: #20160e;
}

/* a label and, under it, the heart meter: a pink bar of the piñata's trust out of 100 */
.stack {
  display: grid;
  justify-items: center;
  gap: 3px;
  pointer-events: none;
}

.hearts {
  width: 46px;
  height: 7px;
  border-radius: 4px;
  background: rgb(20 16 14 / 0.55);
  overflow: hidden;
}

.hearts > span {
  display: block;
  height: 100%;
  background: #f06292;
}
```

Then run `node scripts/css-types.mjs`, and stage only `fauna/Fauna.module.css.d.ts` and `parque/Hands.module.css.d.ts`.

- [ ] **Step 5: Wire the park.** Make these edits in `parque/Park.tsx`, leaving the other session's hunks alone:
  1. Imports:
     - add `import { CardFlights } from './CardFlight'` before `import { FaunaGameLoop, useFaunaGame } from './faunaGame'`;
     - add `import { Hands } from './Hands'` after `import { FlyCam } from './fly'`;
     - add `import { PickupsView } from './PickupsView'` after `import { ParkGrass } from './parkGrass'`;
     - add `import { Portraits } from './Portraits'` after `import { PresetPlot, usePresetPlot } from './plot'`.
  2. The hook call becomes `const game = useFaunaGame({ enabled: fauna, brain, park, ground, world, plot, clock, bench, gardener })`.
  3. In the `<Fauna …/>` element, remove `pickups={game.pickups} `.
  4. Replace `{game && <FaunaGameLoop game={game} clock={clock} />}` with:

```tsx
        {game && <FaunaGameLoop game={game} clock={clock} comedero={plot.spots.comedero} />}
        {game && <PickupsView game={game} gardener={gardener} ground={groundAt} />}
        {game && <CardFlights game={game} gardener={gardener} />}
        {game && <Portraits deck={game.partida.deck} />}
```

  5. In the `<FaunaPanel … game={{ … }} />` line, make the object `{ partida: game.partida, store: game.store, saver: game.saver, clock }`.
  6. After `<PerfPanel perf={perf} />` add `{game && !bench && <Hands game={game} />}`.

- [ ] **Step 6: Type-check, test and check the clips.**
  - `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "fauna/|mundo/|parque/|jardin/|humano/pose"`: expected no output.
  - `pnpm test:fauna`: expected `ℹ pass 138`.
  - `node scripts/humano/check.mjs`: expected `all ok`.

- [ ] **Step 7: See it in the park.** The dev server on port 3003 runs this worktree (start it with `preview_start` `dev` if it isn't up). **The Browser pane must be showing.** Open `http://localhost:3003/prototype/parque?fauna=1` and check each of these:
  - **Under an encino:** press E, and the gardener bends and picks up a 🌰 bellota: the chip's bag count goes up and the item hops to the hand. E again with nothing lying near shakes the tree (both hands on the trunk), and the fruit falls from the crown and lands. E again the same day: "Already shaken today".
  - **The chip:** Q puts the bellota in the hand, the chip shows it, and it sits in the gardener's right hand.
  - **Feeding a venado:** hold R near one, and the arm goes out with the bellota. It comes and eats a bite every ~1.5 s, and its heart meter fills under its label.
  - **Throwing:** G does an underarm throw, and the bellota arcs out and lands 4 m ahead.
  - **The plot:** E by its nopal picks a tuna off the pads. E by its comedero takes 3 maíz. Gallos near the plot come to peck at it.
  - **Catching:** feed a gallo tame, Q to 🃏, and E next to it throws the card. The gallo folds into a card that rises, turns and flies to the hand. The inventory (I or the chip) → Baraja shows it with its portrait. Tap it for its genes.
  - **The panel** no longer has the stand-in buttons. No console errors.
  - **A phone:** `resize_window` `mobile`, then check that E, R and G are tappable beside the chip and that the inventory fits. Then set it back to `desktop`.
  - **The benchmark:** `?bench=1` still finishes. Write down fps, triangles and draw calls from the perf panel (P) with pickups in view.

  Take screenshots of the pick, the offer and a card in the deck.

- [ ] **Step 8: The docs.**
  - In `docs/pinata-logic-and-behaviour.md`, after part 2a-1's "Known limits" paragraph, add a **Built (part 2a-2)** paragraph. It should say: the gardener's pick, shake, offer and throw clips; E, R, G, Q and I, with the chip and phone buttons; the inventory and the Lotería deck with portraits; pickups and flights in paper; the card fold; the heart meter; the comedero and the nopal's tunas; and this plan's path. Add a **Seen in the browser** line with what Step 7 showed and its perf numbers.
  - In `docs/game-vision.md` §4, set step 4's status to `prototyping: wild conejos, gallos and venados you can feed by hand or by throwing, tame and catch into a Lotería deck ([pinata-logic-and-behaviour.md](pinata-logic-and-behaviour.md)); next: the garden in the park (part 2b)`.

- [ ] **Step 9: Commit.** Stage `Park.tsx` from a HEAD copy with only Step 5's edits:

```bash
F=src/pinata/prototype/parque/Park.tsx
T=$(mktemp -d)
git show HEAD:$F > "$T/Park.tsx"
```

Apply Step 5's six edits to `$T/Park.tsx`, then:

```bash
git update-index --cacheinfo 100644,$(git hash-object -w "$T/Park.tsx"),$F
git diff --cached -- $F
git add src/pinata/prototype/parque/foodPieces.ts src/pinata/prototype/parque/PickupsView.tsx src/pinata/prototype/parque/Portraits.tsx src/pinata/prototype/parque/CardFlight.tsx src/pinata/prototype/parque/Hands.tsx src/pinata/prototype/parque/Hands.module.css src/pinata/prototype/parque/Hands.module.css.d.ts src/pinata/prototype/parque/faunaGame.tsx src/pinata/prototype/fauna/Fauna.tsx src/pinata/prototype/fauna/FaunaPanel.tsx src/pinata/prototype/fauna/Fauna.module.css src/pinata/prototype/fauna/Fauna.module.css.d.ts docs/pinata-logic-and-behaviour.md docs/game-vision.md
git commit -m "Parque: the gardener's hands — E picks up, shakes, takes the comedero's maíz or throws a card at a tame piñata, R holds food out, G throws it, Q cycles, I opens the bag and the Lotería deck (portraits rendered from each piñata's model); pickups, food and flights in paper, the held item in the hand, the caught piñata's card rising to the hand, a heart meter under the label, the plot's comedero and nopal tunas; <what Step 7 showed, and the perf numbers>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

The staged `Park.tsx` diff must show only Step 5's lines.

- [ ] **Step 10: Hand it to the user** with `http://localhost:3003/prototype/parque?fauna=1`. Ask whether the four clips read well, whether the paper pieces are the right size, and whether the utility brain and the state machine now feel different. Record the verdicts in the doc.

---

## After this

- **Part 3, fighting:** the bat, the dodge, hearts, the move library, dazed and bursting, candy, fainting home, and the gallo crowing for help. It also covers "a tame piñata can be scared", the gap noted in part 2a-1.
- **Part 2b, the garden in the park:** planting (zanahoria), harvesting, and caught piñatas living in the plot.
- **Tuning:** how fast the gallos tame, the clips' angles by eye, and the pieces' sizes.
