// PROTOTYPE — an outfit, drawn: the skin for its sleeve and hem, then each part it wears (fetched baked, see
// ../paper/bake.ts), all skinned to one skeleton built here from BONES; each part painted with its colours (uniforms,
// so recolouring needs no rebuild); posed each frame from the shared clips (../humano/pose.ts) with the bottom's
// stride; a part's own bones (a cape's) moved by the part itself; the painted eyes of the mask, if it has them,
// glancing and blinking; scaled to the body shape, the mask kept its own shape (a child's relatively bigger). An outfit
// is one visual unit: nothing of the first one is drawn until every part and its skin have loaded (fetched baked,
// cached), then all of it appears in one commit, never a body without its head; after that the one drawn stays whole
// until every part and the skin of the new one has loaded, then all of it swaps in one commit, so nothing vanishes (or
// shows the wrong skin under it) during a switch. A part's painted materials are made once and kept for the page's life
// (a look chosen again costs nothing), and a look met for the first time has its programs compiled before the outfit
// swaps in (at the same gate, behind hidden throwaway meshes), not on the frame that draws it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { type AnimControls, advance } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { disposeRiggedFlaps, riggedFlaps } from '../paper/flaps'
import { BONES, handFrame } from '../humano/body'
import { CLIPS, FROZEN, type HumanoClip, applyPose, eyesAt } from '../humano/pose'
import type { PaintedEyes } from '../humano/paint'
import { useRoomEnv } from '../humano/roomEnv'
import { catchNoche } from '../parque/night/material'
import type { Fragment, PartBone } from './contract'
import { REST } from './motion'
import { preloadOutfit } from './fetchAhead'
import { BODIES, type Outfit, colorsOf, partRequest, skinRequest, strideOf, worn } from './outfit'
import { PARTS } from './parts'
import { type ColorUniforms, colorUniforms, setColors } from './paint/colors'
import { LOOKS, type PartLook, skinMaterial } from './paint'

/** a part's materials, painted: kept per look by Dressed */
type Painted = ReturnType<PartLook['paint']>

/** ms a first-time look may take to compile before its outfit swaps in anyway (fauna/precompile.ts's DEADLINE) */
const COMPILE_DEADLINE = 1000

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
      disposeRiggedFlaps(flaps)
    },
  }
}

/**
 * one slot's part: fetched, painted with its colours, attached to the rig while mounted, its own bones (if any) moved
 * each frame by the part itself. Keyed by slot, not by part, so choosing another part keeps the one shown (its
 * fragment, its look, its colours, its bones) attached until the new one's fragment has loaded, then swaps them in one
 * effect run: a switch never leaves the slot empty while the new part is fetched (or baked, the first time: seconds).
 */
function Part({ r, partKey, request, ready, uniforms, paintedFor, eyes, anim, freeze, stride }: { r: ReturnType<typeof rig>; partKey: string; request: { part: string; over?: string }; ready: Fragment | undefined; uniforms: Map<string, ColorUniforms>; paintedFor: (key: string) => Painted; eyes: { current: PaintedEyes | null }; anim: AnimControls; freeze: boolean; stride: number }) {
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
  // the look's materials, the same ones every time it's worn (programs are per material: painted afresh on each swap, a
  // look met again compiled again); they're Dressed's to dispose
  const painted = key ? paintedFor(key) : null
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
  return null
}

/** the bare skin for the outfit's sleeve and hems; the variant shown stays attached until the next one has loaded */
function Skin({ r, mat, sleeve, legsFrom, legsTo, ready }: { r: ReturnType<typeof rig>; mat: THREE.Material; sleeve: number | null; legsFrom: number; legsTo: number | null; ready: Fragment | undefined }) {
  // `ready` as in Part
  const frag = useBaked('vestidor', { skin: { sleeve, legsFrom, legsTo } }) ?? ready ?? null
  const [shown, setShown] = useState<Fragment | null>(null)
  if (frag && frag !== shown) setShown(frag)
  // the old variant is detached by this effect's cleanup and the new one attached by its setup, in one run
  useEffect(() => (shown ? attach(r, shown, { skin: mat }).detach : undefined), [r, shown, mat])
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
  // the skin's material, made before any look's: opaque draws are sorted by material id, and the skin's has always been
  // the oldest (made as Skin mounted, before its parts'), so a pixel where it and a part tie on depth goes the same way
  const skinMat = useMemo(skinMaterial, [])
  useEffect(() => () => skinMat.dispose(), [skinMat])
  // each look's painted materials, made when first worn (or compiled, at the gate below) and kept, with the looks whose
  // programs are compiled (and the fringes' flaps made for that, see the gate) and whether the skin's is: all start
  // again with a new room env (a lost context), and the materials go with the figure
  const looks = useMemo(() => {
    const painted = new Map<string, Painted>()
    return {
      painted,
      compiled: new Set<string>(),
      skin: false,
      flaps: new Map<string, THREE.InstancedMesh[]>(),
      paintedFor(key: string) {
        let p = painted.get(key)
        if (!p) painted.set(key, (p = LOOKS[key]!.paint(env, uniforms.get(key)!)))
        return p
      },
    }
  }, [env, uniforms])
  useEffect(
    () => () => {
      looks.painted.forEach((p) => Object.values(p.mats).forEach((m) => m.dispose()))
      looks.flaps.forEach((f) => disposeRiggedFlaps(f))
      looks.flaps.clear()
      // a disposed material has lost its program
      looks.compiled.clear()
      looks.skin = false
    },
    [looks],
  )
  const gl = useThree((st) => st.gl)
  const camera = useThree((st) => st.camera)
  const scene = useThree((st) => st.scene)
  // the outfit drawn, and the fragments it was waited for with: none at first, and the one asked for only once all its
  // parts and its skin have loaded, the first as every later one (a newer change wins over one still loading). Not
  // what's complete meanwhile: which parts come first is the order the dev server happens to finish them in, so the
  // figure built itself up in a different order each time (a body with no head, the headless first frames on a cold
  // bake), and a switch's gate is the same wait. The body shape goes with it (a random outfit changes both); colours
  // follow the asked-for outfit at once, as recolouring loads nothing.
  const [drawn, setDrawn] = useState<{ outfit: Outfit; parts: Map<string, Fragment>; skin?: Fragment } | null>(null)
  useEffect(() => {
    let live = true
    // found in the memo if the page preloaded it (or fetched it ahead)
    const { keys, skin: skinP, parts: partsP } = preloadOutfit(outfit)
    // a part that fails to load (not even built here) doesn't hold the outfit back forever: the rest swaps in, and that
    // slot keeps drawing the part it had (its Part has no new fragment to show), or stays empty if it had none
    void Promise.allSettled([skinP, ...partsP]).then(async ([sk, ...got]) => {
      if (!live) return
      const parts = new Map<string, Fragment>()
      got.forEach((g, i) => g.status === 'fulfilled' && parts.set(keys[i]!, g.value))
      // a look worn for the first time (and the skin, the first outfit's) is compiled before the outfit swaps in, so the
      // swap itself draws with programs that exist: its pieces on hidden throwaway meshes (skinned to the rig's skeleton,
      // as drawn) in a group that's never in the scene, the old outfit drawn whole meanwhile (and `pending` true). A
      // fringe's flaps have a material per mount, and a program lives only while some material holds it: the ones made
      // here (one parent each, as attach lays them out, so the same program) are kept for the look, or each swap would
      // link it again.
      const fresh = [...parts].filter(([k]) => !looks.compiled.has(k))
      const skinFresh = sk.status === 'fulfilled' && !looks.skin
      if (fresh.length || skinFresh) {
        const group = new THREE.Group()
        let timer: ReturnType<typeof setTimeout> | undefined
        // a fault in this preparation (a part with no look yet) must not leave the outfit pending for good with the
        // error swallowed: the outfit swaps in uncompiled, and the fault shows again where it always did, in Part's render
        try {
          // the skin is not a look: its pieces take its material, bound as Skin binds them (this compiles, it makes no
          // material)
          if (skinFresh)
            for (const p of sk.value.pieces) {
              const m = new THREE.SkinnedMesh(p.geo, skinMat)
              m.bind(r.skeleton, new THREE.Matrix4())
              group.add(m)
            }
          for (const [k, frag] of fresh) {
            const mats = looks.paintedFor(k).mats
            for (const p of frag.pieces) {
              const mat = mats[p.key]
              if (!mat) continue
              const m = new THREE.SkinnedMesh(p.geo, mat)
              m.bind(r.skeleton, new THREE.Matrix4())
              group.add(m)
            }
            if (frag.fringes.length && !looks.flaps.has(k)) {
              const flaps = riggedFlaps(
                frag.fringes.map((f) => {
                  const at = new THREE.Group()
                  group.add(at)
                  return { flaps: f.flaps, look: f.look, parent: at }
                }),
              )
              group.add(...flaps)
              looks.flaps.set(k, flaps)
            }
          }
          // the park's night patch has to be on before the first compile (a no-op elsewhere)
          catchNoche(group, scene)
          await Promise.race([gl.compileAsync(group, camera, scene).catch(() => {}), new Promise((done) => (timer = setTimeout(done, COMPILE_DEADLINE)))])
        } catch (e) {
          if (import.meta.env.DEV) console.warn('Dressed: precompile failed, the outfit swaps in uncompiled', e)
        } finally {
          clearTimeout(timer)
          // the meshes only; the materials and geometries are the look's and the fragment's (the flaps stay with the look)
          group.clear()
        }
        for (const [k] of fresh) looks.compiled.add(k)
        // only a skin that was in this compile; set after the finally so a fault still marks it and the gate doesn't retry
        if (skinFresh) looks.skin = true
        if (!live) return
      }
      setDrawn({ outfit, parts, skin: sk!.status === 'fulfilled' ? sk!.value : undefined })
    })
    return () => {
      live = false
    }
  }, [outfit, looks, r, skinMat, gl, camera, scene])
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
      {drawn && <Skin r={r} mat={skinMat} sleeve={skin.sleeve} legsFrom={skin.legsFrom} legsTo={skin.legsTo} ready={drawn.skin} />}
      {drawn && SLOTS.map((slot) => {
        const k = shown[slot]
        // a slot the drawn outfit leaves empty unmounts (its part detached) in the commit that swaps the rest in
        return k ? <Part key={slot} r={r} partKey={k} request={partRequest(shown, k)} ready={drawn.parts.get(k)} uniforms={uniforms} paintedFor={looks.paintedFor} eyes={eyes} anim={anim} freeze={freeze} stride={strideOf(shown)} /> : null
      })}
    </>
  )
}
