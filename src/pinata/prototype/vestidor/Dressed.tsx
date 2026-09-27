// PROTOTYPE — an outfit, drawn: the skin for its sleeve and hem, then each part it wears (fetched baked, see
// ../paper/bake.ts), all skinned to one skeleton built here from BONES; each part painted with its colours (uniforms,
// so recolouring needs no rebuild); posed each frame from the shared clips (../humano/pose.ts) with the bottom's
// stride; a part's own bones (a cape's) moved by the part itself; the painted eyes of the mask, if it has them,
// glancing and blinking; scaled to the body shape, the mask kept its own shape (a child's relatively bigger). Parts
// appear one by one as each is fetched (baked, cached), not all at once.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { type AnimControls, advance } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { riggedFlaps } from '../paper/flaps'
import { BONES, handFrame } from '../humano/body'
import { CLIPS, FROZEN, type HumanoClip, applyPose, eyesAt } from '../humano/pose'
import type { PaintedEyes } from '../humano/paint'
import { useRoomEnv } from '../gente/GenteStage'
import type { Fragment } from './contract'
import { REST } from './motion'
import { BODIES, type Outfit, colorsOf, skinRequest, strideOf, worn } from './outfit'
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

/** one worn part: fetched, painted with its colours, attached to the rig while mounted, its own bones (if any) moved
 *  each frame by the part itself */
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

function Skin({ r, sleeve, legsFrom, legsTo }: { r: ReturnType<typeof rig>; sleeve: number | null; legsFrom: number; legsTo: number | null }) {
  const frag = useBaked('vestidor', { skin: { sleeve, legsFrom, legsTo } })
  const mat = useMemo(skinMaterial, [])
  useEffect(() => (frag ? attach(r, frag, { skin: mat }).detach : undefined), [r, frag, mat])
  useEffect(() => () => mat.dispose(), [mat])
  return null
}

export function Dressed({ outfit, anim, freeze = false }: { outfit: Outfit; anim: AnimControls; freeze?: boolean }) {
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
  const skin = skinRequest(outfit)
  const body = BODIES[outfit.body]
  useEffect(() => void r.g.scale.set(...body.size), [r, body])
  const head = r.byName.get('head')!
  useFrame((_, dt) => {
    advance(anim, dt)
    const clip = (anim.clip in CLIPS ? anim.clip : 'idle') as HumanoClip
    const a = { arms: 1, legs: strideOf(outfit), body: 1, head: 1, hands: 1, rate: 1 }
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
      <Skin r={r} sleeve={skin.sleeve} legsFrom={skin.legsFrom} legsTo={skin.legsTo} />
      {parts.map((k) => (
        <Part key={k} r={r} partKey={k} colors={uniforms.get(k)!} eyes={eyes} env={env} anim={anim} freeze={freeze} stride={strideOf(outfit)} />
      ))}
    </>
  )
}
