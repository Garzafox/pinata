# The Vestidor's second wardrobe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fifteen new wardrobe parts from the Luchador, the Calavera, the Alebrijero and the Viejito, and the three
contract features they need: parts with bones of their own, shoes that cover the leg, and no shoes.

**Architecture:** Each part is a `PartDef` (build side, Node-safe, baked on the dev server) plus a `PartLook` (browser
side paint, colours as uniforms). A part may declare bones of its own with a motion function; its bake skins its pieces
to them, and in the browser `Dressed` adds them under their parents in the shared rig and binds that part's meshes to
a skeleton of the shared bones plus its own. A shoe may declare how far up the leg it covers; the bare-skin bake stops
the legs there.

**Tech Stack:** TypeScript, React 19, @react-three/fiber 9, three 0.186, the repo's SDF mesher (`paper/sdf.ts`) and
humans' body kit (`humano/body.ts`), Vite SSR harness for Node checks, playwright-core + system Chrome for shots.

**Spec:** `docs/superpowers/specs/2026-09-26-vestidor-wardrobe-2-design.md` (and its parent,
`docs/superpowers/specs/2026-09-26-character-builder-design.md`).

## Global Constraints

- Everything lives under `src/pinata/prototype/vestidor/` (plus `scripts/vestidor/`); a gente character's file is only
  changed to `export` a constant or helper a part needs, never to change its look.
- Plain CSS modules only, no Tailwind; comments in the files' existing voice (what and why, full sentences).
- The fit contract (`vestidor/contract.ts`): tops end at `TOP_HEM_Y` (0.9) and grow ≤ `TOP_G_MAX` (0.02) from the
  torso; bottoms carry `waistband()` and nothing above `BOTTOM_TOP_Y` (0.99); extras grow from `extraUnder(g)`.
- Every part's main colours are settings: `tints` 1–4 swapped literals (`withColors`), defaults the original's exact
  values (so a part looks as it did until recoloured), `labels` naming them when "principal / segundo…" would confuse.
- Held props stay out (the veladora, the cane, the gouge, the carving).
- Checks: `node scripts/vestidor/check.mjs` (all must pass) and `npm run typecheck` (exit 0) before every commit.
- The dev server runs on :3003 (`npm run dev` if it isn't); bakes run there on first request (seconds), then cache.
- Shared branch: stage only this task's files by name (never `git add -A`, never `src/routeTree.gen.ts`); commit
  messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.


## The porting procedure (Tasks 3–6)

Each garment task ports parts from one gente character the way `vestidor/parts/pinatero.ts` and `parts/curandera.ts`
ported the first stock. For every part:

1. **Exports only in the gente files.** In `gente/<name>/<name>.ts` and `gente/<name>/paint.ts`, add `export` to the
   constants, helpers and specs the part needs (named in the task). Change nothing else there: the gente page must
   look exactly as before (`/prototype/gente?variant=<name>` unchanged).
2. **The builder** goes in `vestidor/parts/<name>.ts` as one function per part, `(K: Kit) => void`, copying the
   character's code for that garment (the line ranges are given) and refitting it to the contract as the task says.
   The file ends with `export const <NAME>: PartDef[] = [...]`, registered in `vestidor/parts/index.ts`'s `LIST`.
3. **The look** goes in `vestidor/paint/<name>.ts` as `export const <NAME>_LOOKS: Record<string, PartLook>`, one
   entry per part, returning a material for **every piece key the part builds** (the checks enforce it), registered in
   `vestidor/paint/index.ts`'s `LOOKS`. Colours: `withColors(name, spec, [[literal, uniform], …], u)` swaps GLSL
   literals exactly as they appear in the spec's final `paint` string (print `spec.paint` in a scratch script when a
   literal is built by a template, e.g. `${v3(PINK)}`); plain materials use `plainFrom(name, u, uniform, roughness)`.
   Two GLSL gotchas:
   - a global `const vec3 X = vec3(…);` can't be initialised from a uniform: first `withEdits` it into
     `#define X vec3(…)`, then `withColors` the literal;
   - a literal used for two different things in one spec recolours both; that's acceptable when they're the same
     colour idea (the tee's white body and the print's white eyes), otherwise swap only in the specs where it means
     the one thing, and say so in a comment.
   The `PartDef.colors` defaults are the swapped literals' exact values as `#rrggbb` (sRGB: `vec3(0.1, 0.36, 0.9)` →
   `#1a5ce6`, each channel `Math.round(c * 255)`), in the order of the uniforms; `tints` is how many uniforms the look
   really swaps (the `tints` check counts them); `labels` names each colour in Spanish, lower case.
4. **Checks.** In `scripts/vestidor/check.mjs`, add the task's rows to `EXPECT` (slot, piece keys, fringes); add the
   task's tops, bottoms and dresses to `CLOTH` (the layering check: they must lie inside what extras grow from) and
   its extras to the extras' layering list, each with its cloth piece keys.
5. **Shots.** In `scripts/vestidor/shots.mjs`, add the character to the `originals` mode (the gente page's
   `?variant=<name>&view=threequarter&freeze=1` beside an outfit of this task's parts on the default body) and the new
   parts to the `PARTS` lists the `combos` mode reads. Run `originals` and look at the pair: same shapes, same colours,
   each part where it was. Anything that won't come apart cleanly is reported in the task's report, not forced.

Piece keys must be exactly the ones listed in the task (they're what the checks and the looks agree on).

---

### Task 1: Parts with bones of their own

**Files:**
- Create: `src/pinata/prototype/vestidor/motion.ts`
- Modify: `src/pinata/prototype/vestidor/contract.ts` (PartBone, PartDef.bones)
- Modify: `src/pinata/prototype/vestidor/build.ts` (buildPart, the Kit gets the part's bones)
- Modify: `src/pinata/prototype/vestidor/Dressed.tsx` (a part's own bones and skeleton, their motion)
- Test: `scripts/vestidor/check.mjs`

**Interfaces:**
- Produces (contract.ts):
  ```ts
  /** a bone of a part's own (a cape's, a skirt's, a hat ribbon's) and how it moves: its rotation (XYZ Euler, rad, in
   * the bone's rest frame, as ../humano/pose.ts's) at time `t` (s) of the clip being played, with the stride worn */
  export interface PartBone {
    def: BoneDef
    move(t: number, clip: HumanoClip, stride: number): Euler3
  }
  // PartDef gains:
  /** bones of its own, their parents in BONES; its pieces may be skinned to them (Kit.rigid on the bone's name) */
  bones?: PartBone[]
  ```
- Produces (motion.ts): `walkPhase(t: number): number`, `axisAngle(axis: V3, angle: number): Euler3`,
  `REST: Euler3`.
- Produces (build.ts): `buildPart(def: PartDef): Fragment` (its `extraBones` are `def.bones.map(b => b.def)`, in order).
- Consumed by Tasks 3, 5 and 6 (the cape, the skirt, the hat ribbons).

- [ ] **Step 1: Write the failing checks**

In `scripts/vestidor/check.mjs`, after the `'bakers: vestidor is registered'` check, add:

```js
  await check('bones: a part with bones of its own emits them, its pieces skinned to them after BONES', async () => {
    const { meshOf } = await load('/src/pinata/prototype/humano/body.ts')
    const { ellipsoid } = await load('/src/pinata/prototype/paper/sdf.ts')
    const def = {
      key: 'test.flag',
      slot: 'extra',
      name: 'Bandera',
      from: 'test',
      colors: ['#000000', '#000000', '#000000'],
      tints: 1,
      bones: [{ def: { name: 'flag', parent: 'chest', pivot: [-0.1, 1.2, 0] }, move: () => [0, 0, 0] }],
      build(K) {
        K.rigid('flag', meshOf([ellipsoid('flag', [-0.15, 1.1, 0], [0.02, 0.1, 0.1], 0)], { h: 0.01 }), 'flag')
      },
    }
    const f = B.buildPart(def)
    assert.deepEqual(f.extraBones.map((b) => b.name), ['flag'])
    const idx = f.pieces.find((p) => p.key === 'flag').geo.attributes.skinIndex.array
    assert.ok([...idx].some((i) => i === BONES.length), 'nothing skinned to the part’s own bone')
    assert.ok(skinned(f))
  })
  await check('motion: axisAngle turns about the axis given, walkPhase follows the walk clip', async () => {
    const M = await load('/src/pinata/prototype/vestidor/motion.ts')
    const e = M.axisAngle([0, 0, 1], 0.5)
    assert.ok(Math.abs(e[0]) < 1e-9 && Math.abs(e[1]) < 1e-9 && Math.abs(e[2] - 0.5) < 1e-9, `got ${e}`)
    const x = M.axisAngle([1, 0, 0], -0.3)
    assert.ok(Math.abs(x[0] + 0.3) < 1e-9 && Math.abs(x[1]) < 1e-9 && Math.abs(x[2]) < 1e-9, `got ${x}`)
    // walkPose (../humano/pose.ts) swings through one stride in 1/0.9 s
    assert.ok(Math.abs(M.walkPhase(1 / 0.9) - 2 * Math.PI) < 1e-9)
    assert.deepEqual(M.REST, [0, 0, 0])
  })
```

- [ ] **Step 2: Run the checks to see them fail**

Run: `node scripts/vestidor/check.mjs 2>/dev/null | grep -A2 FAIL`
Expected: both FAIL (`B.buildPart is not a function`; motion.ts not found).

- [ ] **Step 3: The contract's PartBone**

In `src/pinata/prototype/vestidor/contract.ts`, add to the imports:

```ts
import type { Euler3, HumanoClip } from '../humano/pose'
```

After the `Fragment` interface, add the `PartBone` interface exactly as in **Interfaces** above, and in `PartDef`, after
`labels?`, add the `bones?: PartBone[]` field with its comment as above.

- [ ] **Step 4: motion.ts**

Create `src/pinata/prototype/vestidor/motion.ts`:

```ts
// PROTOTYPE — helpers for how a part's own bones move (contract.ts's PartBone.move): the walk clip's phase, so a cape
// or a skirt keeps time with the legs, and a swing about any axis as the XYZ Euler the pose code takes. Node-safe.
import * as THREE from 'three'
import type { Euler3 } from '../humano/pose'
import type { V3 } from '../paper/sdf'

/** no rotation: a bone at rest (a still pose, or a clip it doesn't move in) */
export const REST: Euler3 = [0, 0, 0]

/** the walk clip's phase at time t (../humano/pose.ts walkPose: 0.9 strides a second, the right leg forward at π/2) */
export const walkPhase = (t: number) => t * Math.PI * 2 * 0.9

const q = new THREE.Quaternion()
const e = new THREE.Euler()
const v = new THREE.Vector3()
/** a turn of `angle` (rad) about the unit `axis` (in the bone's rest frame), as XYZ Euler */
export function axisAngle(axis: V3, angle: number): Euler3 {
  e.setFromQuaternion(q.setFromAxisAngle(v.set(axis[0], axis[1], axis[2]), angle))
  return [e.x, e.y, e.z]
}
```

- [ ] **Step 5: build.ts builds a part with its bones**

Replace the part branch of `buildVestidor` in `src/pinata/prototype/vestidor/build.ts` with a call to a new exported
`buildPart`:

```ts
import type { Fragment, PartDef } from './contract'

/** one part, its pieces merged by key; its own bones (if any) follow BONES in the order it declares them */
export function buildPart(def: PartDef): Fragment {
  const extraBones = (def.bones ?? []).map((b) => b.def)
  const K = new Kit(extraBones)
  def.build(K)
  return { pieces: mergedByKey(K.pieces), fringes: K.fringes, extraBones }
}
```

and in `buildVestidor`:

```ts
  const def = PARTS[req.part]
  if (!def) throw new Error(`vestidor: no part ${req.part}`)
  return buildPart(def)
```

(Remove the now-unused `type Fragment` duplicate import if the file already had one; keep a single import line.)

- [ ] **Step 6: Run the checks to see them pass**

Run: `node scripts/vestidor/check.mjs 2>/dev/null | grep -c '^ok'; node scripts/vestidor/check.mjs 2>/dev/null | grep -A2 FAIL`
Expected: no FAIL lines.

- [ ] **Step 7: Dressed draws a part's own bones and moves them**

In `src/pinata/prototype/vestidor/Dressed.tsx`:

1. `attach` gains the part's own bones. Replace the function with:

```ts
/**
 * one fragment's meshes and fringes, bound to the rig. A part with bones of its own (a cape's) gets them here, under
 * their parents in the shared rig, and its meshes bind to a skeleton of the shared bones plus these, numbered after
 * BONES as the Kit skinned them; detaching takes them off again, leaving the shared skeleton as it was.
 */
function attach(r: ReturnType<typeof rig>, frag: Fragment, mats: Record<string, THREE.Material>) {
  const objects: THREE.Object3D[] = []
  const own = frag.extraBones.map((b) => {
    const pi = r.byName.get(b.parent ?? '')
    if (pi === undefined) throw new Error(`vestidor: bone ${b.name}'s parent ${b.parent} isn't in BONES`)
    const pp = BONES[pi]!.pivot
    const bone = Object.assign(new THREE.Bone(), { name: b.name })
    bone.position.set(b.pivot[0] - pp[0], b.pivot[1] - pp[1], b.pivot[2] - pp[2])
    r.bones[pi]!.add(bone)
    return bone
  })
  // bind poses at rest, as rig() made the shared ones: a bone at rest sits at its pivot, unturned
  const skeleton = own.length
    ? new THREE.Skeleton([...r.bones, ...own], [...r.skeleton.boneInverses, ...frag.extraBones.map((b) => new THREE.Matrix4().makeTranslation(-b.pivot[0], -b.pivot[1], -b.pivot[2]))])
    : r.skeleton
  for (const p of frag.pieces) {
    const m = new THREE.SkinnedMesh(p.geo, mats[p.key] ?? new THREE.MeshNormalMaterial())
    m.bind(skeleton, new THREE.Matrix4())
    m.frustumCulled = false
    objects.push(m)
  }
  const boneOf = (name: string) => own.find((b) => b.name === name) ?? r.bones[r.byName.get(name)!]!
  const pivotOf = (name: string) => frag.extraBones.find((b) => b.name === name)?.pivot ?? BONES[r.byName.get(name)!]!.pivot
  const flaps = riggedFlaps(
    frag.fringes.map((f) => {
      const at = new THREE.Group()
      const pv = pivotOf(f.bone)
      at.position.set(-pv[0], -pv[1], -pv[2])
      boneOf(f.bone).add(at)
      objects.push(at)
      return { flaps: f.flaps, look: f.look, parent: at }
    }),
  )
  objects.push(...flaps)
  for (const o of objects) if (!(o.parent instanceof THREE.Bone)) r.g.add(o)
  return {
    own,
    detach() {
      for (const o of objects) o.removeFromParent()
      for (const b of own) b.removeFromParent()
      if (skeleton !== r.skeleton) skeleton.dispose()
      for (const f of flaps) {
        f.geometry.dispose()
        ;(f.material as THREE.Material).dispose()
      }
    },
  }
}
```

2. `Part` moves them. Give `Part` the props `anim: AnimControls`, `freeze: boolean`, `stride: number`, keep the bones
   `attach` returned in a ref, and turn them each frame (after the clip; `applyPose` in `Dressed` only touches BONES, so
   the order of the two frame callbacks doesn't matter):

```ts
function Part({ r, partKey, colors, eyes, env, anim, freeze, stride }: { r: ReturnType<typeof rig>; partKey: string; colors: ColorUniforms; eyes: { current: PaintedEyes | null }; env: ReturnType<typeof useRoomEnv>; anim: AnimControls; freeze: boolean; stride: number }) {
  const frag = useBaked('vestidor', { part: partKey })
  const painted = useMemo(() => LOOKS[partKey]!.paint(env, colors), [partKey, env, colors])
  const own = useRef<THREE.Bone[]>([])
  useFrame(() => {
    for (const m of Object.values(painted.mats))
      if (m instanceof THREE.MeshStandardMaterial && m.userData.colorFrom) {
        const v = colors[m.userData.colorFrom as keyof ColorUniforms].value
        m.color.setRGB(v.x, v.y, v.z, THREE.SRGBColorSpace)
      }
    const bones = PARTS[partKey]?.bones
    if (!bones) return
    const clip = (anim.clip in CLIPS ? anim.clip : 'idle') as HumanoClip
    bones.forEach((b, i) => {
      const bone = own.current[i]
      if (bone) bone.quaternion.setFromEuler(eul.set(...(freeze ? REST : b.move(anim.time, clip, stride))))
    })
  })
  useEffect(() => {
    if (!frag) return
    if (painted.eyes) eyes.current = painted.eyes
    const a = attach(r, frag, painted.mats)
    own.current = a.own
    return () => {
      a.detach()
      own.current = []
      if (eyes.current === painted.eyes) eyes.current = null
    }
  }, [r, frag, painted, eyes])
  useEffect(() => () => Object.values(painted.mats).forEach((m) => m.dispose()), [painted])
  return null
}
```

   with, at module level, `const eul = new THREE.Euler()`, and imports `useRef` (react), `REST` from `./motion`,
   `PARTS` from `./parts`.

3. `Skin` uses the new return value: `useEffect(() => (frag ? attach(r, frag, { skin: mat }).detach : undefined), [r, frag, mat])`.

4. In `Dressed`, pass the new props: `<Part key={k} r={r} partKey={k} colors={uniforms.get(k)!} eyes={eyes} env={env} anim={anim} freeze={freeze} stride={strideOf(outfit)} />`.

5. Update the header comment's list to mention a part's own bones ("…posed each frame from the shared clips … with the
   bottom's stride; a part's own bones (a cape's) moved by the part itself; …").

- [ ] **Step 8: Typecheck, checks, and a smoke shot**

Run: `npm run -s typecheck; echo $?` → `0`.
Run: `node scripts/vestidor/check.mjs 2>/dev/null | grep -A2 FAIL` → nothing.
Run: `node scripts/vestidor/shots.mjs /tmp/vestidor-t1 default` → prints `shot default`, exit 0 (no page or console
errors: no part has bones yet, so the default outfit must draw exactly as before). Look at `/tmp/vestidor-t1/default.png`.

- [ ] **Step 9: Commit**

```bash
git add src/pinata/prototype/vestidor/motion.ts src/pinata/prototype/vestidor/contract.ts src/pinata/prototype/vestidor/build.ts src/pinata/prototype/vestidor/Dressed.tsx scripts/vestidor/check.mjs
git commit -m "Vestidor: parts with bones of their own (built, skinned, bound and moved per part)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Shoes that cover the leg, and no shoes

**Files:**
- Modify: `src/pinata/prototype/humano/body.ts` (`Kit.bareLegs(hem?, to?)`, additive)
- Modify: `src/pinata/prototype/vestidor/contract.ts` (`PartDef.covers`)
- Modify: `src/pinata/prototype/vestidor/skin.ts`, `build.ts` (the skin request's `legsTo`)
- Modify: `src/pinata/prototype/vestidor/outfit.ts` (`shoes: string | null`, `skinRequest`, `randomOutfit`)
- Modify: `src/pinata/prototype/vestidor/Dressed.tsx` (`Skin` passes `legsTo`)
- Modify: `src/pinata/prototype/vestidor/VestidorStage.tsx` (the shoes row is optional)
- Test: `scripts/vestidor/check.mjs`

**Interfaces:**
- Produces (contract.ts, PartDef): `/** shoes: how far up the leg it covers (a boot's top); bare leg skin stops there */ covers?: number`
- Produces (outfit.ts): `Outfit.shoes: string | null`; `skinRequest(o): { sleeve: number | null; legsFrom: number; legsTo: number | null }`
- Produces (build.ts): `VestidorRequest = { skin: { sleeve: number | null; legsFrom: number; legsTo: number | null } } | { part: string }`
- Produces (skin.ts): `buildSkin(sleeve: number | null, legsFrom: number, legsTo: number | null): Fragment`
- Consumed by Task 3 (the Luchador's boots declare `covers`) and Task 4 (the Calavera's shoes).

- [ ] **Step 1: Write the failing checks**

In `scripts/vestidor/check.mjs`, after `'skin: longer sleeves leave less bare arm'`, add:

```js
  await check('skin: boots cover the leg (no leg skin below their top)', () => {
    const f = B.buildVestidor({ skin: { sleeve: null, legsFrom: 0.515, legsTo: 0.365 } })
    let lo = Infinity
    for (const p of f.pieces) {
      const pos = p.geo.attributes.position
      for (let i = 0; i < pos.count; i++) lo = Math.min(lo, pos.getY(i))
    }
    // the skin runs on 0.03 inside the boot (Kit's COVERED), and no further down
    assert.ok(lo > 0.365 - 0.03 - 0.01, `leg skin reaches down to ${lo.toFixed(3)}`)
  })
```

and after `'outfit: load without storage gives the default'`, add:

```js
  await check('outfit: no shoes (descalzo) is allowed, and bare feet are skin', () => {
    const o = O.normalize({ ...O.DEFAULT_OUTFIT, shoes: null })
    assert.equal(o.shoes, null)
    assert.ok(!O.worn(o).includes(null))
    assert.equal(O.skinRequest(o).legsTo, null)
  })
```

and change the existing `'outfit: skin follows the top and the bottom'` expectations to include `legsTo: null`:

```js
    assert.deepEqual(a, { sleeve: -0.12, legsFrom: 0.2, legsTo: null })
    ...
    assert.deepEqual(b, { sleeve: 0.12, legsFrom: 0.34, legsTo: null })
```

- [ ] **Step 2: Run the checks to see them fail**

Run: `node scripts/vestidor/check.mjs 2>/dev/null | grep -A2 FAIL`
Expected: FAIL for the boots check (skin reaches 0.000), the descalzo check (`shoes` normalised back to the default)
and the skin-follows check (no `legsTo`).

- [ ] **Step 3: Kit.bareLegs stops at a shoe's top**

In `src/pinata/prototype/humano/body.ts`, replace `bareLegs` with (the gente characters call it with one argument, so
they're unchanged):

```ts
  /**
   * Bare shins and feet. With `hem` (the height where trousers or a skirt stop), only from just inside the hem down: the
   * knee under the cloth came through it mid-stride (the viejito). With `to` (a boot's top), only down to just inside it:
   * the leg in the boot is never seen. A boot that reaches the hem leaves no bare leg at all.
   */
  bareLegs(hem?: number, to?: number) {
    if (hem !== undefined && to !== undefined && to >= hem) return
    for (const s of SIDES) {
      let parts = legSkin(s)
      if (hem !== undefined) parts = parts.map((p) => cut(p, [0, hem + COVERED, 0], [0, 1, 0]))
      if (to !== undefined) parts = parts.map((p) => cut(p, [0, to - COVERED, 0], [0, -1, 0]))
      // fine enough for the toes to stay apart
      this.add('skin', meshOf(parts, { h: 0.0033 }), side(s, 'shin', 'foot', 'toes'))
    }
  }
```

- [ ] **Step 4: The skin request carries the shoe's top**

- `contract.ts`, PartDef, after `stride?`: add the `covers?: number` field with its comment (see **Interfaces**).
- `skin.ts`: `export function buildSkin(sleeve: number | null, legsFrom: number, legsTo: number | null): Fragment`, calling
  `K.bareLegs(legsFrom, legsTo ?? undefined)`; update its header comment ("…cut to the top's sleeve, the bottom's hem and
  the shoes' top…").
- `build.ts`: the request type as in **Interfaces**; `buildSkin(req.skin.sleeve, req.skin.legsFrom, req.skin.legsTo ?? null)`.
- `outfit.ts`:
  - `shoes: string | null` in `Outfit` (comment: "null: barefoot").
  - `normalize`: `shoes: o.shoes === null ? null : is(o.shoes, 'shoes') ? (o.shoes as string) : d.shoes,`
  - `skinRequest` returns `{ sleeve: …, legsFrom: …, legsTo: PARTS[o.shoes ?? '']?.covers ?? null }` (declared return
    type updated).
  - `randomOutfit`: `shoes: rand() < 0.15 ? null : pick(partsIn('shoes')).key,`
- `Dressed.tsx`: `Skin` takes `legsTo: number | null` and requests `{ skin: { sleeve, legsFrom, legsTo } }`; `Dressed`
  passes `legsTo={skin.legsTo}`.
- `VestidorStage.tsx`: in `SLOT_ROWS`, `{ slot: 'shoes', label: 'Zapatos', optional: true }` (the ◀ ▶ then pass
  through "—", barefoot).

- [ ] **Step 5: Run the checks and typecheck**

Run: `node scripts/vestidor/check.mjs 2>/dev/null | grep -A2 FAIL` → nothing.
Run: `npm run -s typecheck; echo $?` → `0`.

- [ ] **Step 6: A barefoot shot**

Run: `node scripts/vestidor/shots.mjs /tmp/vestidor-t2 default` → exit 0. Then shoot a barefoot outfit (the shots
script's `outfitUrl` takes any outfit): add to `scripts/vestidor/shots.mjs` a mode

```js
if (mode === 'barefoot') await shoot(outfitUrl({ ...base, mask: 'pinatero.estrella', top: 'pinatero.camisa', bottom: 'pinatero.pantalon', extra: null, shoes: null }), 'barefoot')
```

run `node scripts/vestidor/shots.mjs /tmp/vestidor-t2 barefoot`, and look: bare feet under the rolled trousers, no gap.

- [ ] **Step 7: Commit**

```bash
git add src/pinata/prototype/humano/body.ts src/pinata/prototype/vestidor/contract.ts src/pinata/prototype/vestidor/skin.ts src/pinata/prototype/vestidor/build.ts src/pinata/prototype/vestidor/outfit.ts src/pinata/prototype/vestidor/Dressed.tsx src/pinata/prototype/vestidor/VestidorStage.tsx scripts/vestidor/check.mjs scripts/vestidor/shots.mjs
git commit -m "Vestidor: shoes that cover the leg (no skin inside a boot), and barefoot

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 3: The Luchador's parts (helmet, tee, shorts, boots, cape)

Follow **The porting procedure**. Source: `src/pinata/prototype/gente/luchador/luchador.ts` (L) and `.../paint.ts` (P).
The Luchador is a child: his tee and cape are grown from `BELLY_KID` (L152, rounder and further forward than
`humano/body.ts`'s `BELLY`) and his helmet is built ~1.35× a grown-up's. The Vestidor's body is the adult kit (a child
is the Niño body shape, scaled on the stage), so the tee, shorts and cape are **rebuilt on the adult torso** with his
look, and the helmet is **scaled down**.

**Files:**
- Modify (exports only): `src/pinata/prototype/gente/luchador/luchador.ts`, `src/pinata/prototype/gente/luchador/paint.ts`
- Create: `src/pinata/prototype/vestidor/parts/luchador.ts`, `src/pinata/prototype/vestidor/paint/luchador.ts`
- Modify: `vestidor/parts/index.ts`, `vestidor/paint/index.ts`, `scripts/vestidor/check.mjs`, `scripts/vestidor/shots.mjs`

**Interfaces:**
- Consumes: `PartBone`, `motion.ts` (`walkPhase`, `REST`) from Task 1; `PartDef.covers` from Task 2; `extraUnder`,
  `TOP_HEM_Y`, `TOP_G_MAX`, `waistband`, `EXTRA_G` from `contract.ts`.
- Produces: `LUCHADOR: PartDef[]` and `LUCHADOR_LOOKS`, keys `luchador.mascara`, `luchador.camiseta`,
  `luchador.short`, `luchador.botas`, `luchador.capa`.

**The parts:**

| key | slot | name | from the source | piece keys |
| --- | --- | --- | --- | --- |
| `luchador.mascara` | mask | Luchador | L83–139 helpers, L267–278 build | `crest`, `face`, `mask` |
| `luchador.camiseta` | top | Camiseta luchadora | L204–214 | `sleeve`, `tee` |
| `luchador.short` | bottom | Short luchador | L193–202 | `shorts` |
| `luchador.botas` | shoes | Botas luchadoras | L172–186 (the boot only; not the wristbands at L187–190) | `boot` |
| `luchador.capa` | extra | Capa luchadora | L141–150, L216–265 (cape and its tie cord) | `cape`, `tie` |

Exports to add in luchador.ts: `RECESS`, `maskParts`, `MASK_FIELD`, `opening`, `openingPart`, `capeHem`, `capeOff`,
`capeHalfWidth`, `lean` (the helpers the builders copy; `CRANIUM`, `JAW`, `EYES`, `MOUTH`, `NOSE`, `crestParts`,
`SLEEVE_UNTIL`, `SHORTS_HEM`, `BOOT_TOP`, `CAPE_PIVOT`, `CAPE_HEM` are already exported). In paint.ts: `BLUE`, `GOLD`,
`WHITE`, `SKIN`, `MASK`, `FACE`, `CREST`, `TEE`, `SLEEVE`, `SHORTS`, `CAPE`, `BOOT`.

**Refits:**
- **Helmet:** the mask, face and crest geometries are each scaled uniformly by `MASK_SCALE = 0.82` about the head
  bone's pivot (`[0.012, 1.38, 0]`, humano/body.ts BONES 'head'): `geo.translate(-p).scale(k,k,k).translate(p)` before
  `K.rigid`. 0.82 brings his cranium (r 0.205) to the star mask's olla (r 0.168). Check it in the shot: the helmet's
  jaw comes down over the neck as the estrella's chin ruff does; if it floats or swallows the shoulders, adjust in 0.02
  steps and say so in the report. His painted face's GLSL reads positions (`CC = ${v3(CRANIUM.c)}` etc.): the paint is
  in the *unscaled* frame, so the scaled mesh would miss it — scale the paint too by passing the rest position through
  the inverse scale: wrap each of MASK, FACE and CREST with `withEdits` replacing `vec4 paint(vec3 p, vec3 n) {` with
  `vec4 paint(vec3 p0, vec3 n) { vec3 p = HEAD + (p0 - HEAD) / ${MASK_SCALE};` and prepend
  `const vec3 HEAD = vec3(0.012, 1.38, 0.0);` (do the same for any `bump`/`metalMask` function the spec has, on their
  `vec3 p` argument). His own face behind the openings takes the Vestidor's skin colour, not his: swap FACE's `SKIN`
  literal for `vec3(0.627, 0.416, 0.271)` (`#a06a45`, `skinMaterial` in vestidor/paint/index.ts) with `withEdits`.
  Colours: MASK and CREST `BLUE` → uPrimary, `GOLD` → uSecondary (both specs), MASK `WHITE` → uAccent. Defaults
  `['#1a5ce6', '#ffbd29', '#f7f5ed']`, tints 3, labels `['máscara', 'flamas', 'ribetes']`.
- **Tee:** rebuilt as the Piñatero's camisa is: `[CHEST(G), BELLY(G), ...shoulders(G)]` with `G = 0.016`, each cut at
  `TOP_HEM_Y` (tucked in), the neck hole and rib collar from L204–208 kept; sleeves from L209–213 with his
  `SLEEVE_UNTIL`. `sleeve: SLEEVE_UNTIL`. Colours: in TEE and SLEEVE, `WHITE` → uPrimary, `BLUE` → uSecondary,
  `GOLD` → uAccent (BLUE is the print's face and the collar in TEE: one colour idea, "estampado"). Defaults
  `['#f7f5ed', '#1a5ce6', '#ffbd29']`, tints 3, labels `['camiseta', 'estampado', 'orilla']`.
- **Shorts:** L193–202 plus `...waistband()` in the shorts' parts; `legsFrom: SHORTS_HEM` (0.515), `stride: 1`.
  Colours: SHORTS `vec3(0.12, 0.3, 0.8)` → uPrimary, `GOLD` → uSecondary, `WHITE` → uAccent. Defaults
  `['#1f4dcc', '#ffbd29', '#f7f5ed']`, tints 3, labels `['short', 'franja', 'ribete']`.
- **Boots:** L172–186 as is; `covers: BOOT_TOP` (0.365). Colours: BOOT `vec3(0.84, 0.12, 0.13)` → uPrimary, `WHITE`
  → uSecondary. Defaults `['#d61f21', '#f7f5ed', '#f7f5ed']`, tints 2, labels `['bota', 'agujetas']`.
- **Cape:** its shell stands off `extraUnder()` instead of the tee's union (L218: replace `U` with
  `extraUnder()`), so it clears any top; everything else (region, hem, the chest-to-cape weight blend at L234–251,
  which writes skin index `BONES.length` for the cape bone) as in the source. The tie cord (L252–265) comes with it.
  Its bone: `bones: [{ def: { name: 'cape', parent: 'chest', pivot: CAPE_PIVOT }, move: capeMove }]` with

  ```ts
  /** the cape: blown back by the walk and fluttering with each step, breathing a little at rest (it never swings
   * forward into the back; −z lifts its hem backward, see ../../humano/pose.ts's axes) */
  export function capeMove(t: number, clip: HumanoClip, stride: number): Euler3 {
    if (clip === 'walk') {
      const ph = walkPhase(t)
      return [0.03 * Math.sin(ph), 0, -(0.16 + 0.05 * Math.sin(2 * ph)) * Math.min(1, stride + 0.2)]
    }
    return [0, 0, -0.02 * (1 + Math.sin(t * Math.PI * 2 * 0.25))]
  }
  ```

  Colours: CAPE `vec3(0.86, 0.1, 0.12)` → uPrimary, `GOLD` → uSecondary, the tie `plainFrom('capa tie', u, 'uAccent',
  0.42)`. Defaults `['#db1a1f', '#ffbd29', '#d0161c']`, tints 3, labels `['capa', 'estrella', 'cordón']`.

- [ ] **Step 1: Write the failing checks**

Add to `EXPECT` in `scripts/vestidor/check.mjs`:

```js
    'luchador.mascara': { slot: 'mask', keys: ['crest', 'face', 'mask'] },
    'luchador.camiseta': { slot: 'top', keys: ['sleeve', 'tee'] },
    'luchador.short': { slot: 'bottom', keys: ['shorts'] },
    'luchador.botas': { slot: 'shoes', keys: ['boot'] },
    'luchador.capa': { slot: 'extra', keys: ['cape', 'tie'] },
```

add `'luchador.camiseta': ['tee'], 'luchador.short': ['shorts']` to `CLOTH`, and these checks at the end of the
checks (after `'outfit: no shoes (descalzo)…'`, where `O` is loaded):

```js
  await check('part luchador.capa: rides a cape bone of its own, and moves back as the gardener walks', () => {
    const f = B.buildVestidor({ part: 'luchador.capa' })
    assert.deepEqual(f.extraBones.map((b) => b.name), ['cape'])
    const idx = f.pieces.find((p) => p.key === 'cape').geo.attributes.skinIndex.array
    assert.ok([...idx].includes(BONES.length))
    const move = PARTS['luchador.capa'].bones[0].move
    for (let t = 0; t < 2; t += 0.1) assert.ok(move(t, 'walk', 1)[2] < 0, 'the cape swung forward')
  })
  await check('outfit: the luchador boots cover the leg to their top', () => {
    const o = O.normalize({ ...O.DEFAULT_OUTFIT, bottom: 'luchador.short', shoes: 'luchador.botas' })
    assert.deepEqual(O.skinRequest(o), { sleeve: -0.12, legsFrom: 0.515, legsTo: 0.365 })
  })
```

Run: `node scripts/vestidor/check.mjs 2>/dev/null | grep -A2 FAIL` → the new rows FAIL (no such parts).

- [ ] **Step 2: Exports, builders, looks** — as the procedure and **Refits** say.

- [ ] **Step 3: Run the checks and typecheck** → no FAIL; `npm run -s typecheck` exit 0.

- [ ] **Step 4: Shots** — `originals` for the Luchador (before/after), and a walking look at the cape: open
`/prototype/vestidor?o=<outfit with luchador.capa>` in the headless browser, click "Caminando", screenshot twice
0.3 s apart from behind (orbit or rotate the plinth): the cape lifts back and flutters, and never passes through
the back. Look at the kid body too (`body: 'kid'`): the helmet stays in proportion.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/gente/luchador/luchador.ts src/pinata/prototype/gente/luchador/paint.ts src/pinata/prototype/vestidor/parts/luchador.ts src/pinata/prototype/vestidor/paint/luchador.ts src/pinata/prototype/vestidor/parts/index.ts src/pinata/prototype/vestidor/paint/index.ts scripts/vestidor/check.mjs scripts/vestidor/shots.mjs
git commit -m "Vestidor: the Luchador's helmet, tee, shorts, boots and cape

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The Calavera's parts (sugar skull, dress, shoes)

Follow **The porting procedure**. Source: `src/pinata/prototype/gente/calavera/calavera.ts` (C) and `.../paint.ts` (P).
The first dress: it fills the top and bottom slots, and its skirt and sash ride a skirt bone of their own.

**Files:**
- Modify (exports only): `src/pinata/prototype/gente/calavera/calavera.ts`, `src/pinata/prototype/gente/calavera/paint.ts`
- Create: `src/pinata/prototype/vestidor/parts/calavera.ts`, `src/pinata/prototype/vestidor/paint/calavera.ts`
- Modify: `vestidor/parts/index.ts`, `vestidor/paint/index.ts`, `scripts/vestidor/check.mjs`, `scripts/vestidor/shots.mjs`

**Interfaces:**
- Consumes: `PartBone`, `walkPhase`, `REST` (Task 1); `extraUnder` (contract).
- Produces: `CALAVERA: PartDef[]`, `CALAVERA_LOOKS`; keys `calavera.calavera`, `calavera.vestido`, `calavera.zapatos`.

**The parts:**

| key | slot | name | from the source | piece keys | fringes |
| --- | --- | --- | --- | --- | --- |
| `calavera.calavera` | mask | Calavera de azúcar | C89–119 helpers, C230–246 `marigold`, C321–465 (skull, eyes, icing, heart, crown, tall marigold), C474–489, C491–530 `braids` | `eye`, `flower`, `foil`, `hair`, `icingPink`, `icingTurq`, `leaf`, `mask`, `ribbon` | `petals` |
| `calavera.vestido` | dress | Vestido de papel picado | C122–167 (SKIRT, `skirtR`, `skirtPart`, SKIRT_BONE, `sashBand`), C272–316 (bodice, collar, sleeves, skirt, sash), C477–479 `ringLoop` | `bodice`, `collar`, `sash`, `skirt`, `sleeve` | — |
| `calavera.zapatos` | shoes | Zapatos negros | C255–270, the `shoe` only (not the `tights`) | `shoe` | — |

Exports to add in calavera.ts: `skullParts`, `PLAIN`, `onSkull`, `basis`, `marigold`, `crownPolar`, `heart`,
`braids`, `skirtPart`, `sashBand`, `ringLoop`, `lean`, `fine`, `placed`, `dot`, `scale`, `clamp01`, `sstep` (whichever
the builders use), and lift two inline pieces into exported functions **without changing what they build**:
`sideFlower` (C412–430) and the collar `Part` (C276–291, as `collarPart()`), and the shoe's inline `last`/`upperLine`
(C261–268, as `shoePart(s)`); `buildCalavera` calls the lifted functions. In paint.ts export `PURPLE`, `PINK`,
`ORANGE`, `TURQ`, `SKIRT_SPEC`, `BODICE_SPEC`, `SLEEVE_SPEC`, `COLLAR_SPEC`, `SASH_SPEC`, `SUGAR_SPEC`, `icing`,
`eyeSpec`, and the hair spec (lift the inline one at P273–277 into an exported `HAIR_SPEC`).

**Refits:**
- **Skull:** everything on the head as in the source; the braids stay cloth on `['head', 'neck', 'chest']` as the
  Sol's braids are. The painted eyes: the look returns `eyes` (`uLook`, `uBlink` bound as the estrella's are).
  Colours: SUGAR_SPEC's sugar `vec3(0.985, 0.965, 0.935)` → uPrimary and plum `vec3(0.42, 0.14, 0.3)` → uSecondary;
  `icingPink` is `withColors` on `icing('vec3(0.95, 0.33, 0.6)')` → uAccent, `icingTurq` on
  `icing('vec3(0.12, 0.7, 0.72)')` → uFourth. The crown's flowers, leaves, petals, foil and the braids' ribbon keep their
  own colours (the petals' are baked into the flaps). Defaults `['#fbf6ee', '#6b244d', '#f25499', '#1fb3b8']`, tints 4,
  labels `['azúcar', 'hueco', 'glaseado', 'glaseado 2']`.
- **Dress:** the bodice, collar, sleeves, skirt and sash as in C272–316 (the bodice is grown ≤ 0.014, inside the top's
  budget; it runs down inside the skirt, cut at 0.8). `sleeve: 0.82`, `legsFrom: SKIRT.hem` (0.108), `stride: 0.66`.
  The skirt and sash are `K.rigid(…, 'skirt')` on
  `bones: [{ def: SKIRT_BONE, move: skirtMove }]` with

  ```ts
  /** the skirt: its bell lags the hips' swing as she walks, and sways a little at rest */
  export function skirtMove(t: number, clip: HumanoClip): Euler3 {
    if (clip === 'walk') {
      const ph = walkPhase(t)
      return [0.04 * Math.sin(ph - 0.9), -0.06 * Math.sin(ph - 0.5), 0.015 * Math.sin(2 * ph - 1)]
    }
    const ph = t * Math.PI * 2 * 0.11
    return [0.02 * Math.sin(ph - 0.9), -0.02 * Math.sin(ph - 0.5), 0]
  }
  ```

  Colours, the same four in every dress spec that has them (SKIRT, BODICE, SLEEVE, COLLAR, SASH): `PURPLE` →
  uPrimary, `PINK` → uSecondary, `ORANGE` → uAccent, `TURQ` → uFourth (swap the literal each const is defined as;
  where a spec uses the const by name, the `#define` gotcha in the procedure applies). The sash's yellow thread stays.
  Defaults `['#401f61', '#f55ca3', '#fc8f1f', '#21bdbd']`, tints 4, labels `['vestido', 'papel', 'flores', 'orilla']`.
- **Shoes:** `shoePart(s)` per side, `K.cloth('shoe', …, side(s, 'foot', 'toes'))`; no `covers` (a low shoe). The
  source material is a physical black; use `plainFrom('zapatos', u, 'uPrimary', 0.35)`. Defaults
  `['#1a1216', '#1a1216', '#1a1216']`, tints 1, labels `['zapato']`.

- [ ] **Step 1: Write the failing checks**

Add to `EXPECT`:

```js
    'calavera.calavera': { slot: 'mask', keys: ['eye', 'flower', 'foil', 'hair', 'icingPink', 'icingTurq', 'leaf', 'mask', 'ribbon'], fringes: ['petals'] },
    'calavera.vestido': { slot: 'dress', keys: ['bodice', 'collar', 'sash', 'skirt', 'sleeve'] },
    'calavera.zapatos': { slot: 'shoes', keys: ['shoe'] },
```

add `'calavera.vestido': ['bodice', 'skirt', 'sash']` to `CLOTH`, and at the end of the checks (where `O` is loaded):

```js
  await check('part calavera.vestido: a dress, its skirt and sash on a skirt bone of their own', () => {
    const def = PARTS['calavera.vestido']
    assert.equal(def.slot, 'dress')
    const f = B.buildVestidor({ part: 'calavera.vestido' })
    assert.deepEqual(f.extraBones.map((b) => b.name), ['skirt'])
    for (const k of ['skirt', 'sash']) assert.ok([...f.pieces.find((p) => p.key === k).geo.attributes.skinIndex.array].includes(BONES.length), `${k} not on the skirt bone`)
    const o = O.normalize({ ...O.DEFAULT_OUTFIT, dress: 'calavera.vestido' })
    assert.equal(o.top, null)
    assert.deepEqual(O.skinRequest(o), { sleeve: 0.82, legsFrom: 0.108, legsTo: null })
  })
```

Run the checks → the new rows FAIL.

- [ ] **Step 2: Exports, lifts, builders, looks** — as the procedure and **Refits** say. After lifting, open
`/prototype/gente?variant=calavera` (or shoot it) and confirm she looks as before.

- [ ] **Step 3: Run the checks and typecheck** → no FAIL; exit 0.

- [ ] **Step 4: Shots** — `originals` for the Calavera; a walking look at the dress (the skirt swings behind the hips,
never through the legs); the dress with the mandil and with the rebozo (extras clear the bodice and the sash).

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/gente/calavera/calavera.ts src/pinata/prototype/gente/calavera/paint.ts src/pinata/prototype/vestidor/parts/calavera.ts src/pinata/prototype/vestidor/paint/calavera.ts src/pinata/prototype/vestidor/parts/index.ts src/pinata/prototype/vestidor/paint/index.ts scripts/vestidor/check.mjs scripts/vestidor/shots.mjs
git commit -m "Vestidor: the Calavera's sugar skull, papel picado dress and shoes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: The Alebrijero's parts (alebrije mask, plaid shirt, work trousers)

Follow **The porting procedure**. Source: `src/pinata/prototype/gente/alebrijero/alebrijero.ts` (A) and
`.../paint.ts` (P).

**Files:**
- Modify (exports only): `src/pinata/prototype/gente/alebrijero/alebrijero.ts`, `src/pinata/prototype/gente/alebrijero/paint.ts`
- Create: `src/pinata/prototype/vestidor/parts/alebrijero.ts`, `src/pinata/prototype/vestidor/paint/alebrijero.ts`
- Modify: `vestidor/parts/index.ts`, `vestidor/paint/index.ts`, `scripts/vestidor/check.mjs`, `scripts/vestidor/shots.mjs`

**Interfaces:**
- Consumes: `TOP_HEM_Y`, `waistband` (contract); `withEdits` (paint/colors.ts).
- Produces: `ALEBRIJERO: PartDef[]`, `ALEBRIJERO_LOOKS`; keys `alebrijero.alebrije`, `alebrijero.camisa`,
  `alebrijero.pantalon`.

**The parts:**

| key | slot | name | from the source | piece keys |
| --- | --- | --- | --- | --- |
| `alebrijero.alebrije` | mask | Alebrije | A105–219 (MASK, MASK_XF, `big`, `maskCore`, PLAIN, EYES, `grinPath`, `fins`, `hornPath`, HORN_C, `topperPath`), A447–486 | `eye`, `fang`, `fin`, `horn`, `mask`, `rim`, `topper` |
| `alebrijero.camisa` | top | Camisa de cuadros | A44–61 `ringAt`, A352–359 | `shirt`, `sleeve` |
| `alebrijero.pantalon` | bottom | Pantalón de trabajo | A362–369 | `pants` |

Exports to add in alebrijero.ts: `maskCore`, `big`, `fins`, `lean`, `ringAt` (the others are exported). In paint.ts:
the PALETTE constants, `hornLike`, `bumpWood`, `WOOD`, and the specs `mask`, `horn`, `topper`, `fin`, `rim`,
`eyeSpec`, `PLAID`, `shirt`, `sleeve`, `pants` (export them under their existing names).

**Refits:**
- **Mask:** as in A447–486; the painted eyes (`eyeSpec` with `uLook`, `uBlink`) returned as the part's `eyes`. Its
  colours are the PALETTE constants, used by name across mask, horn, topper, fin, rim and eye with different roles; a
  recolour should follow the constant everywhere (the alebrije's orange is orange on the horns too). So in each of
  those specs, `withEdits` each of the four constants' declarations into a `#define` and `withColors` its literal:
  ORANGE `vec3(0.95, 0.4, 0.1)` → uPrimary, TURQ `vec3(0.07, 0.64, 0.63)` → uSecondary, YEL
  `vec3(0.99, 0.77, 0.16)` → uAccent, MAG `vec3(0.86, 0.14, 0.45)` → uFourth (BLK and WHT stay: the lines and dots).
  If MAG isn't used by any of these specs, take WHT as the fourth instead and say so. Defaults
  `['#f2661a', '#12a3a1', '#fcc429', '#db2473']`, tints 4, labels `['madera', 'turquesa', 'amarillo', 'magenta']`.
  The fangs keep their plain `#f5efe0`.
- **Shirt:** A352–359 with each torso part cut at `TOP_HEM_Y` (tucked in, as the camisa), plus the camisa's neck hole
  `holes: [neckHole(1.27, 0.062)]` and collar `ringY('collar', [0.012, 1.236, 0], 0.058, 0.016, 0.012, 0.95)` in the
  shirt's parts (his paliacate hid the neck; it stays out). `sleeve: 0.07`. Colours: PLAID's four stripes, in shirt and
  sleeve: `vec3(0.23, 0.44, 0.72)` → uPrimary, `vec3(0.08, 0.13, 0.3)` → uSecondary, `vec3(0.97, 0.88, 0.5)` →
  uAccent, `vec3(0.9, 0.25, 0.2)` → uFourth. Defaults `['#3b70b8', '#14214d', '#f7e080', '#e64033']`, tints 4, labels
  `['cuadros', 'raya', 'hilo', 'hilo 2']`.
- **Trousers:** A362–369 with `waistTop` replaced by the contract's `...waistband()`; `legsFrom: 0.14`, `stride: 1`.
  Colours: pants `vec3(0.37, 0.26, 0.18)` → uPrimary. Defaults `['#5e422e', '#5e422e', '#5e422e']`, tints 1, labels `['pantalón']`.

- [ ] **Step 1: Write the failing checks**

Add to `EXPECT`:

```js
    'alebrijero.alebrije': { slot: 'mask', keys: ['eye', 'fang', 'fin', 'horn', 'mask', 'rim', 'topper'] },
    'alebrijero.camisa': { slot: 'top', keys: ['shirt', 'sleeve'] },
    'alebrijero.pantalon': { slot: 'bottom', keys: ['pants'] },
```

add `'alebrijero.camisa': ['shirt'], 'alebrijero.pantalon': ['pants']` to `CLOTH`, and add
`['alebrijero.camisa', 'shirt']` to the tucked-in check (generalise it into a loop over
`[['pinatero.camisa', 'shirt'], ['luchador.camiseta', 'tee'], ['alebrijero.camisa', 'shirt']]`). Run → FAIL.

- [ ] **Step 2: Exports, builders, looks.**
- [ ] **Step 3: Run the checks and typecheck** → no FAIL; exit 0.
- [ ] **Step 4: Shots** — `originals` for the Alebrijero; the alebrije recoloured (all four settings changed) to see
  the horns, fins and topper follow.
- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/gente/alebrijero/alebrijero.ts src/pinata/prototype/gente/alebrijero/paint.ts src/pinata/prototype/vestidor/parts/alebrijero.ts src/pinata/prototype/vestidor/paint/alebrijero.ts src/pinata/prototype/vestidor/parts/index.ts src/pinata/prototype/vestidor/paint/index.ts scripts/vestidor/check.mjs scripts/vestidor/shots.mjs
git commit -m "Vestidor: the Alebrijero's mask, plaid shirt and work trousers

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The Viejito's parts (mask with hat ribbons, manta trousers, sarape)

Follow **The porting procedure**. Source: `src/pinata/prototype/gente/viejito/viejito.ts` (V), `.../paint.ts` (P) and
`.../pose.ts` (the ribbons' swing). His shirt stays out (it hangs loose to mid-thigh, which breaks the tucked-in rule);
so do the cane and the wooden-sole huaraches.

**Files:**
- Modify (exports only): `src/pinata/prototype/gente/viejito/viejito.ts`, `src/pinata/prototype/gente/viejito/paint.ts`
- Create: `src/pinata/prototype/vestidor/parts/viejito.ts`, `src/pinata/prototype/vestidor/paint/viejito.ts`
- Modify: `vestidor/parts/index.ts`, `vestidor/paint/index.ts`, `scripts/vestidor/check.mjs`, `scripts/vestidor/shots.mjs`

**Interfaces:**
- Consumes: `PartBone`, `walkPhase`, `axisAngle` (Task 1); `extraUnder`, `EXTRA_G`, `waistband` (contract).
- Produces: `VIEJITO: PartDef[]`, `VIEJITO_LOOKS`; keys `viejito.viejito`, `viejito.calzon`, `viejito.sarape`.

**The parts:**

| key | slot | name | from the source | piece keys | fringes |
| --- | --- | --- | --- | --- | --- |
| `viejito.viejito` | mask | Viejito | V181–263 `mask` (and `grinU`, `grinL`), V266–295 `hat`, V297–381 (RIBBON_COLS, the sectors, RIBBON_BONES, `ribbons`), V433–434 | `brow`, `eye`, `hat`, `mask`, `ribbon`, `tooth` | `hair` |
| `viejito.calzon` | bottom | Calzón de manta | V124–130 | `pants` | — |
| `viejito.sarape` | extra | Sarape | V132–161 | `sarape` | `sarapeEnds` |

Exports to add in viejito.ts: `HEAD_C`, `RIBBON_COLS`, `RIB_FRONT`, `RIB_SECTORS`, `RIB_SPAN`, `grinU`, `grinL`,
`region`, `placed`, `mask`, `hat`, `ribbons`, `lean` (RIBBON_BONES, HEM_Y, SARAPE and the others are exported). In
paint.ts: `vec3`, `PINK`, `ROSE`, `MASK`, `eyeSpec`, `BROW`, `HAT_SPEC`, `MANTA`, `PANTS`, `SARAPE_SPEC`.

**Refits:**
- **Mask:** `mask(K)`, `K.rigid('hat', hat())`, and each ribbon sector `K.rigid('ribbon', geo, RIBBON_BONES[k].def.name)`
  as V433–434; the painted eyes returned as the part's `eyes`. Its bones, one per sector:
  `bones: RIBBON_BONES.map((r, k) => ({ def: r.def, move: ribbonMove(r.axis, k) }))` with

  ```ts
  /** a hat ribbon sector: swung out a little with every step, each sector a beat behind the last; stirring at rest */
  export const ribbonMove = (axis: V3, k: number) => (t: number, clip: HumanoClip): Euler3 => {
    const out = clip === 'walk' ? 0.08 + 0.12 * Math.max(0, Math.sin(2 * walkPhase(t) - 1.1 - k * 0.35)) ** 2 : 0.03 + 0.02 * Math.sin(t * 1.3 + k * 0.9)
    return axisAngle(axis, out)
  }
  ```

  Colours: MASK's pink (the string `${vec3(PINK)}` produces; print `MASK.paint` to get it) → uPrimary; HAT_SPEC's straw
  `vec3(0.93, 0.8, 0.5)` → uSecondary, band `vec3(0.86, 0.16, 0.45)` → uAccent, zigzag `vec3(0.15, 0.6, 0.3)` → uFourth
  (check the exact spacing in HAT_SPEC). The ribbons' colours are baked into their vertices and stay; the cheeks' rose,
  the brows, teeth and eyes stay. Defaults `['#f7cfc0', '#edcc80', '#db2973', '#26994d']`, tints 4, labels
  `['cara', 'sombrero', 'cinta', 'grecas']`.
- **Trousers:** V124–130 plus the contract's `...waistband()` (his shirt hid the waist; now a top tucks into it).
  `legsFrom: HEM_Y` (0.13), `stride: 1`. Colours in PANTS: MANTA's `vec3(0.95, 0.93, 0.87)` → uPrimary (it's inside
  the `manta()` function PANTS includes), the embroidery `vec3(0.93, 0.33, 0.6)` → uSecondary and
  `vec3(0.2, 0.45, 0.85)` → uAccent, the edging `vec3(0.8, 0.14, 0.2)` → uFourth; the third flower green stays.
  Defaults `['#f2edde', '#ed5499', '#3373d9', '#cc2433']`, tints 4, labels `['manta', 'flor', 'flor 2', 'orilla']`.
- **Sarape:** V132–161 with its base `grown(shirtU, 0.022)` (≈ the torso grown 0.04) replaced by `extraUnder(0.012)`
  (the torso grown 0.042, and below the waist the bottoms' outline, so its knot and tails clear any bottom). Its fringe
  as in the source (colours baked). Colours: the first four of SARAPE_SPEC's six stripes, `vec3(0.84, 0.13, 0.33)` →
  uPrimary, `vec3(0.95, 0.6, 0.1)` → uSecondary, `vec3(0.98, 0.83, 0.2)` → uAccent, `vec3(0.14, 0.55, 0.36)` → uFourth;
  the blue and purple stripes stay. Defaults `['#d62154', '#f2991a', '#fad433', '#248c5c']`, tints 4, labels
  `['franja 1', 'franja 2', 'franja 3', 'franja 4']`.

- [ ] **Step 1: Write the failing checks**

Add to `EXPECT`:

```js
    'viejito.viejito': { slot: 'mask', keys: ['brow', 'eye', 'hat', 'mask', 'ribbon', 'tooth'], fringes: ['hair'] },
    'viejito.calzon': { slot: 'bottom', keys: ['pants'] },
    'viejito.sarape': { slot: 'extra', keys: ['sarape'], fringes: ['sarapeEnds'] },
```

add `'viejito.calzon': ['pants']` to `CLOTH` and `'viejito.sarape': ['sarape']` to the extras' layering list, and:

```js
  await check('part viejito.viejito: six ribbon bones on the head, each ribbon on its own', () => {
    const f = B.buildVestidor({ part: 'viejito.viejito' })
    assert.equal(f.extraBones.length, 6)
    assert.ok(f.extraBones.every((b) => b.parent === 'head'))
    const idx = new Set(f.pieces.find((p) => p.key === 'ribbon').geo.attributes.skinIndex.array)
    for (let k = 0; k < 6; k++) assert.ok(idx.has(BONES.length + k), `nothing on ribbon${k}`)
  })
```

Run → FAIL.

- [ ] **Step 2: Exports, builders, looks.**
- [ ] **Step 3: Run the checks and typecheck** → no FAIL; exit 0.
- [ ] **Step 4: Shots** — `originals` for the Viejito; walking: the ribbons swing out with the steps; the sarape over
  the enredo and over the Calavera's dress (its knot and tails clear the faja and the sash).
- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/gente/viejito/viejito.ts src/pinata/prototype/gente/viejito/paint.ts src/pinata/prototype/vestidor/parts/viejito.ts src/pinata/prototype/vestidor/paint/viejito.ts src/pinata/prototype/vestidor/parts/index.ts src/pinata/prototype/vestidor/paint/index.ts scripts/vestidor/check.mjs scripts/vestidor/shots.mjs
git commit -m "Vestidor: the Viejito's mask with swinging hat ribbons, manta trousers and sarape

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Walking shots, the combination sample, the cost

**Files:**
- Modify: `src/routes/prototype.vestidor.tsx` (`?walk=1`), `src/pinata/prototype/vestidor/VestidorStage.tsx`
  (a `walk` prop for the shot mode)
- Modify: `scripts/vestidor/shots.mjs` (`walking`, `sample` and `cost` modes)
- Modify: `docs/superpowers/specs/2026-09-26-vestidor-wardrobe-2-design.md` (a "Built" note with the cost)

**Interfaces:**
- Consumes: every part from Tasks 3–6.
- Produces: `VestidorStage({ initial, shot, onDone?, walk? })`; the route's `walk: z.coerce.boolean().catch(false)`.

- [ ] **Step 1: A walking shot mode**

In `VestidorStage`, add `walk = false` to the props (comment: "shot mode: walking, not frozen, so a screenshot shows
the parts' own bones moving"); when `shot && walk`, the clip is `'walk'` and `Dressed` gets `freeze={false}`. In the
route, add `walk` to `validateSearch` and pass it. Typecheck → exit 0.

- [ ] **Step 2: shots.mjs modes**

- `walking`: for each of `luchador.capa` (over `luchador.camiseta` + `luchador.short` + `luchador.botas`),
  `calavera.vestido` and `viejito.viejito` (with `viejito.calzon` + `viejito.sarape`), open `outfitUrl(o) + '&walk=1'`,
  wait for network idle, and take three screenshots 0.25 s apart, named `<key>-walk-<i>.png`.
- `sample`: 40 outfits from a seeded random (`randomOutfit` from the page isn't reachable; reimplement: pick per slot
  from the `PARTS` lists with a seeded LCG, a dress 30% of the time, no shoes 15%, no extra 25%), each screenshotted;
  the file names list the parts.
- `cost`: the heaviest outfit (`calavera.calavera`, `calavera.vestido`, `luchador.botas`, `viejito.sarape`) and the
  default one; open each without `shot`, press `p`, wait 2 s, and print the perf panel's text (triangles, draw calls).
- Update the `PARTS` lists and the header comment's usage lines.

- [ ] **Step 3: Run them and look**

```bash
node scripts/vestidor/shots.mjs /tmp/vestidor-t7 walking
node scripts/vestidor/shots.mjs /tmp/vestidor-t7 sample
node scripts/vestidor/shots.mjs /tmp/vestidor-t7 cost
```

Expected: exit 0 each (no page or console errors). In the walking shots the cape, the skirt and the ribbons move
between frames; in the sample, no skin through clothes, no floating parts, no part missing. Write any failure as a
finding in the report (outfit + what's wrong), fix what's in this plan's scope, and list the rest.

- [ ] **Step 4: Note the cost in the spec**

Append to the spec a `## Built` section: the parts that landed, and the `cost` numbers for the default and heaviest
outfits (triangles, draw calls), against the parent spec's budget ("roughly 8–12 draw calls").

- [ ] **Step 5: Commit**

```bash
git add src/routes/prototype.vestidor.tsx src/pinata/prototype/vestidor/VestidorStage.tsx scripts/vestidor/shots.mjs docs/superpowers/specs/2026-09-26-vestidor-wardrobe-2-design.md
git commit -m "Vestidor: walking shots, a sample of the new combinations, and what the heaviest outfit costs

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
