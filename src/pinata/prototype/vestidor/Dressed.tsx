// PROTOTYPE — an outfit, drawn: the skin for its sleeve and hem, then each part it wears (fetched baked, see
// ../paper/bake.ts), all skinned to one skeleton built here from BONES; each part painted with its colours (uniforms,
// so recolouring needs no rebuild); posed each frame from the shared clips (../humano/pose.ts) with the bottom's
// stride; a part's own bones (a cape's) moved by the part itself; the painted eyes of the mask, if it has them,
// glancing and blinking; scaled to the body shape, the mask kept its own shape (a child's relatively bigger). An outfit
// is one visual unit: nothing of the first one is drawn until every part and its skin have loaded (fetched baked,
// cached), then all of it appears in one commit, never a body without its head; after that the one drawn stays whole
// until every part and the skin of the new one has loaded, then all of it swaps in one commit, so nothing vanishes (or
// shows the wrong skin under it) during a switch.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { type AnimControls, advance } from '../paper/AnimPanel'
import { preloadBaked, useBaked } from '../paper/bake'
import { riggedFlaps } from '../paper/flaps'
import { BONES, handFrame } from '../humano/body'
import { CLIPS, FROZEN, type HumanoClip, applyPose, eyesAt } from '../humano/pose'
import type { PaintedEyes } from '../humano/paint'
import { useRoomEnv } from '../gente/GenteStage'
import type { Fragment, PartBone } from './contract'
import { REST } from './motion'
import { BODIES, type Outfit, colorsOf, partRequest, skinRequest, strideOf, worn } from './outfit'
import { PARTS } from './parts'
import { type ColorUniforms, colorUniforms, setColors } from './paint/colors'
import { LOOKS, skinMaterial } from './paint'

const eul = new THREE.Euler()

const CURL = { R: handFrame(1).curl, L: handFrame(-1).curl }

/** the bones, at rest, under one group, and the skeleton binding them */
function rig() {
  const g = new THREE.Group()
  const byName = new Map(BONES.map((b, i) => [b.name, i]))
  const bones = BONES.map((b) => Object.assign(new THREE.Bone(), { name: b.name }))
  const rest = BONES.map((b) => {
    const pp = b.parent ? BONES[byName.get(b.parent)!]!.pivot : [0, 0, 0]
    return new THREE.Vector3(b.pivot[0] - pp[0]!, b.pivot[1] - pp[1]!, b.pivot[2] - pp[2]!)
  })
  BONES.forEach((b, i) => {
    bones[i]!.position.copy(rest[i]!)
    if (b.parent) bones[byName.get(b.parent)!]!.add(bones[i]!)
  })
  g.add(bones[0]!)
  g.updateMatrixWorld(true)
  return { g, bones, rest, byName, skeleton: new THREE.Skeleton(bones) }
}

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

/**
 * one slot's part: fetched, painted with its colours, attached to the rig while mounted, its own bones (if any) moved
 * each frame by the part itself. Keyed by slot, not by part, so choosing another part keeps the one shown (its
 * fragment, its look, its colours, its bones) attached until the new one's fragment has loaded, then swaps them in one
 * effect run: a switch never leaves the slot empty while the new part is fetched (or baked, the first time: seconds).
 */
function Part({ r, partKey, request, ready, uniforms, eyes, env, anim, freeze, stride }: { r: ReturnType<typeof rig>; partKey: string; request: { part: string; over?: string }; ready: Fragment | undefined; uniforms: Map<string, ColorUniforms>; eyes: { current: PaintedEyes | null }; env: ReturnType<typeof useRoomEnv>; anim: AnimControls; freeze: boolean; stride: number }) {
  // `ready` is the fragment Dressed waited for, so the swap lands in the same commit as the other slots' and the skin's
  // (useBaked gives null for a render after its key changes, even when the memo has it); useBaked's own value wins
  // when it has one, as it's the one a hot update rebakes. `request` is the part as the outfit wears it (an extra fitted
  // over a bottom that declares what to clear), the one Dressed waited for
  const frag = useBaked('vestidor', request) ?? ready ?? null
  // the part drawn: the last one whose fragment arrived (set while rendering, React's way to follow a changing value)
  const [shown, setShown] = useState<{ key: string; frag: Fragment } | null>(null)
  if (frag && frag !== shown?.frag) setShown({ key: partKey, frag })
  const key = shown?.key
  const colors = key ? uniforms.get(key)! : null
  const painted = useMemo(() => (key && colors ? LOOKS[key]!.paint(env, colors) : null), [key, env, colors])
  // what's attached now, for the frame: its own bones and the moves that turn them (the shown part's, not the chosen one's)
  const own = useRef<{ bones: THREE.Bone[]; moves: PartBone[] }>({ bones: [], moves: [] })
  useFrame(() => {
    if (painted && colors)
      for (const m of Object.values(painted.mats))
        if (m instanceof THREE.MeshStandardMaterial && m.userData.colorFrom) {
          const v = colors[m.userData.colorFrom as keyof ColorUniforms].value
          m.color.setRGB(v.x, v.y, v.z, THREE.SRGBColorSpace)
        }
    const { bones, moves } = own.current
    if (!bones.length) return
    const clip = (anim.clip in CLIPS ? anim.clip : 'idle') as HumanoClip
    moves.forEach((b, i) => {
      const bone = bones[i]
      if (bone) bone.quaternion.setFromEuler(eul.set(...(freeze ? REST : b.move(anim.time, clip, stride))))
    })
  })
  // the old part's cleanup (detach, give up the eyes) runs just before the new part's setup, in the same effect run
  useEffect(() => {
    if (!shown || !painted) return
    if (painted.eyes) eyes.current = painted.eyes
    const a = attach(r, shown.frag, painted.mats)
    own.current = { bones: a.own, moves: PARTS[shown.key]?.bones ?? [] }
    return () => {
      a.detach()
      own.current = { bones: [], moves: [] }
      if (eyes.current === painted.eyes) eyes.current = null
    }
  }, [r, shown, painted, eyes])
  // declared after the attaching effect, so a replaced part's materials are disposed after it's detached
  useEffect(() => () => void (painted && Object.values(painted.mats).forEach((m) => m.dispose())), [painted])
  return null
}

/** the bare skin for the outfit's sleeve and hems; the variant shown stays attached until the next one has loaded */
function Skin({ r, sleeve, legsFrom, legsTo, ready }: { r: ReturnType<typeof rig>; sleeve: number | null; legsFrom: number; legsTo: number | null; ready: Fragment | undefined }) {
  // `ready` as in Part
  const frag = useBaked('vestidor', { skin: { sleeve, legsFrom, legsTo } }) ?? ready ?? null
  const [shown, setShown] = useState<Fragment | null>(null)
  if (frag && frag !== shown) setShown(frag)
  const mat = useMemo(skinMaterial, [])
  // the old variant is detached by this effect's cleanup and the new one attached by its setup, in one run
  useEffect(() => (shown ? attach(r, shown, { skin: mat }).detach : undefined), [r, shown, mat])
  useEffect(() => () => mat.dispose(), [mat])
  return null
}

/** the slots, innermost first (worn's order: the order they're drawn in) */
const SLOTS = ['bottom', 'dress', 'top', 'shoes', 'extra', 'mask'] as const

/**
 * `onPending` (the Vestidor's, to show that a click is loading): called with true when the outfit asked for wears other
 * parts than the one drawn — at first, until the first outfit is drawn, as nothing is — and with false once it's drawn
 */
export function Dressed({ outfit, anim, freeze = false, onPending }: { outfit: Outfit; anim: AnimControls; freeze?: boolean; onPending?: (pending: boolean) => void }) {
  const r = useMemo(rig, [])
  const env = useRoomEnv()
  const eyes = useMemo(() => ({ current: null as PaintedEyes | null }), [])
  // one set of colour uniforms per part, kept for the page's life, updated in place when the colours change
  const uniforms = useMemo(() => new Map<string, ColorUniforms>(), [])
  const parts = worn(outfit)
  for (const k of parts) {
    const c = colorsOf(outfit, k)
    const u = uniforms.get(k)
    if (u) setColors(u, c)
    else uniforms.set(k, colorUniforms(c))
  }
  // the outfit drawn, and the fragments it was waited for with: none at first, and the one asked for only once all its
  // parts and its skin have loaded, the first as every later one (a newer change wins over one still loading). Not
  // what's complete meanwhile: which parts come first is the order the dev server happens to finish them in, so the
  // figure built itself up in a different order each time (a body with no head, the headless first frames on a cold
  // bake), and a switch's gate is the same wait. The body shape goes with it (a random outfit changes both); colours
  // follow the asked-for outfit at once, as recolouring loads nothing.
  const [drawn, setDrawn] = useState<{ outfit: Outfit; parts: Map<string, Fragment>; skin?: Fragment } | null>(null)
  useEffect(() => {
    let live = true
    const keys = worn(outfit)
    const { sleeve, legsFrom, legsTo } = skinRequest(outfit)
    // in Skin's order, so the request (and its memo key) is the one Skin makes
    const skinP = preloadBaked('vestidor', { skin: { sleeve, legsFrom, legsTo } })
    // a part that fails to load (not even built here) doesn't hold the outfit back forever: the rest swaps in, and that
    // slot keeps drawing the part it had (its Part has no new fragment to show), or stays empty if it had none
    void Promise.allSettled([skinP, ...keys.map((k) => preloadBaked('vestidor', partRequest(outfit, k)))]).then(([sk, ...got]) => {
      if (!live) return
      const parts = new Map<string, Fragment>()
      got.forEach((g, i) => g.status === 'fulfilled' && parts.set(keys[i]!, g.value))
      setDrawn({ outfit, parts, skin: sk!.status === 'fulfilled' ? sk!.value : undefined })
    })
    return () => {
      live = false
    }
  }, [outfit])
  // until the first outfit is drawn, the pose and body shape follow the one asked for (with nothing on the bones)
  const shown = drawn?.outfit ?? outfit
  // loading: nothing is drawn yet, or a slot asked for isn't (colours and the body shape load nothing, so they never are)
  const pending = !drawn || SLOTS.some((slot) => outfit[slot] !== shown[slot])
  useEffect(() => onPending?.(pending), [pending, onPending])
  const skin = skinRequest(shown)
  const body = BODIES[shown.body]
  useEffect(() => void r.g.scale.set(...body.size), [r, body])
  const head = r.byName.get('head')!
  useFrame((_, dt) => {
    advance(anim, dt)
    const clip = (anim.clip in CLIPS ? anim.clip : 'idle') as HumanoClip
    const a = { arms: 1, legs: strideOf(shown), body: 1, head: 1, hands: 1, rate: 1 }
    applyPose(r.bones, BONES.map((b) => b.name), r.rest, freeze ? FROZEN : CLIPS[clip](anim.time, a), CURL)
    // undo the body's stretch on the head (its bone's axes stay close to the body's through the clips' small turns)
    r.bones[head]!.scale.set(body.head / body.size[0], body.head / body.size[1], body.head / body.size[2])
    const e = eyes.current
    if (e) {
      const at = freeze ? { look: [0, 0], blink: 0 } : eyesAt(anim.time, 1)
      e.look.set(at.look[0]!, at.look[1]!)
      e.blink.value = at.blink
    }
  })
  return (
    <>
      <primitive object={r.g} />
      {drawn && <Skin r={r} sleeve={skin.sleeve} legsFrom={skin.legsFrom} legsTo={skin.legsTo} ready={drawn.skin} />}
      {drawn && SLOTS.map((slot) => {
        const k = shown[slot]
        // a slot the drawn outfit leaves empty unmounts (its part detached) in the commit that swaps the rest in
        return k ? <Part key={slot} r={r} partKey={k} request={partRequest(shown, k)} ready={drawn.parts.get(k)} uniforms={uniforms} eyes={eyes} env={env} anim={anim} freeze={freeze} stride={strideOf(shown)} /> : null
      })}
    </>
  )
}
