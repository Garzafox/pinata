// PROTOTYPE — the gardener's bat in the park (docs/pinata-logic-and-behaviour.md, part 3: decisions 87, 88, 95, 96,
// 104 and 107). With the bat in hand the left mouse button swings it (held CHARGE s: a smash) instead of walking — a
// tap's goal is dropped (not on a phone, where tapping is the only way to walk) and the camera orbits with the right button — and the hands' swing button does the same on a
// phone (FaunaGame.swing). Each frame the bat's clip plays on the gardener, in the look ?golpe=A|B|C picks, and during
// its strike the bat, where the hand holds it, is swept against every wild piñata's, resident's and the visitor's
// body (../fauna/hurt.ts HITBOX): what it meets is struck (../mundo/fight.ts) and shown (FightFx.tsx). While it charges
// and winds up, the gardener turns to aim: at the ground under the mouse, or on a touch screen at the nearest piñata in
// reach (AIM).
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HITBOX } from '../fauna/hurt'
import { KINDS } from '../fauna/kinds'
import { type FightClip, SWING, sweptHits, swingDur } from '../mundo/bat'
import type { Target } from '../mundo/fight'
import { type FaunaGame, VISITOR } from './faunaGame'
import { BAT_TIP } from './foodPieces'

/** the bat's hitting length, up the handle from the grip (m): from above the fists to the end of the barrel */
const FROM = 0.15
/** aiming: how fast the gardener turns (a share a second), and on a touch screen how near a piñata turns it (m) */
const AIM = { rate: 16, reach: 2.5 }

const isFight = (clip: string): clip is FightClip => /^(charge|swing|smash)[ABC]$/.test(clip)

type Orbit = { mouseButtons: { LEFT?: THREE.MOUSE | null; MIDDLE?: THREE.MOUSE | null; RIGHT?: THREE.MOUSE | null } }

export function FightView({ game }: { game: FaunaGame }) {
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as Orbit | null
  // the left button swings while the bat is in hand (not a drag that started off the canvas)
  useEffect(() => {
    const el = gl.domElement
    const down = (e: PointerEvent) => void (e.button === 0 && e.pointerType === 'mouse' && game.swing(true))
    const up = (e: PointerEvent) => void (e.button === 0 && e.pointerType === 'mouse' && game.swing(false))
    // losing the window with the button down never sends its pointerup: let go of the swing, or the bat stays charging
    const release = () => game.swing(false)
    const hide = () => void (document.hidden && game.swing(false))
    el.addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    addEventListener('blur', release)
    document.addEventListener('visibilitychange', hide)
    return () => {
      el.removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [gl, game])
  // the camera's buttons: the left orbits without the bat, the right with it
  useEffect(
    () => () => {
      if (controls) controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      game.gardener.noTap = false
    },
    [controls, game],
  )
  // a phone has no other way to walk: tap-to-walk stays there, with the bat too (a fine pointer is a mouse)
  const touch = useMemo(() => matchMedia('(pointer: coarse)').matches, [])
  const s = useMemo(() => ({ a0: new THREE.Vector3(), b0: new THREE.Vector3(), a1: new THREE.Vector3(), b1: new THREE.Vector3(), c: new THREE.Vector3(), was: false, held: false, controls: null as Orbit | null, ray: new THREE.Raycaster(), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0)), at: new THREE.Vector3() }), [])

  /** where the gardener aims, if anywhere: the ground under the mouse, or on a touch screen the nearest piñata in reach */
  const aim = (game: FaunaGame, pointer: THREE.Vector2, camera: THREE.Camera): { x: number; z: number } | null => {
    const p = game.gardener.pos
    if (!touch) {
      s.ray.setFromCamera(pointer, camera)
      s.plane.constant = -(p.y + 0.4)
      return s.ray.ray.intersectPlane(s.plane, s.at) ? { x: s.at.x, z: s.at.z } : null
    }
    let best: { x: number; z: number } | null = null
    let near = AIM.reach
    const consider = (x: number, z: number) => {
      const d = Math.hypot(x - p.x, z - p.z)
      if (d < near) {
        near = d
        best = { x, z }
      }
    }
    for (const w of game.sim.wilds) consider(w.x, w.z)
    for (const r of game.life.residents) {
      const q = game.where.get(r.id)
      if (q) consider(q.x, q.z)
    }
    const v = game.where.get(VISITOR)
    if (game.life.visit && v) consider(v.x, v.z)
    return best
  }

  useFrame(({ pointer, camera }, raw) => {
    const dt = Math.min(raw, 0.1)
    const { fight, feeding, gardener, sim, life, where, golpe } = game
    const bat = fight.bat
    const held = feeding.hand === 'bate'
    gardener.noTap = held && !touch
    // the camera's buttons follow the bat, and the controls when they come or change (only remembered once they exist)
    if (controls && (held !== s.held || controls !== s.controls)) {
      controls.mouseButtons = held ? { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      s.held = held
      s.controls = controls
    }
    // the bat put away mid-swing: no swing
    if (!held && bat.phase !== 'rest') bat.cancel()
    fight.tick(dt, gardener.pos.x, gardener.pos.z)
    // aiming, while it charges and winds up
    if (held && (bat.phase === 'charge' || (bat.phase === 'swing' && bat.t < SWING[bat.kind].wind))) {
      const to = aim(game, pointer, camera)
      if (to && Math.hypot(to.x - gardener.pos.x, to.z - gardener.pos.z) > 0.3) {
        const want = Math.atan2(-(to.z - gardener.pos.z), to.x - gardener.pos.x)
        const turn = Math.atan2(Math.sin(want - gardener.yaw), Math.cos(want - gardener.yaw))
        gardener.yaw += turn * Math.min(1, dt * AIM.rate)
      }
    }
    // its clip, on the bat's own clock
    if (bat.phase === 'charge') gardener.act = { clip: `charge${golpe}`, t: bat.t, dur: null }
    else if (bat.phase === 'swing') gardener.act = { clip: `${bat.kind === 'tap' ? 'swing' : 'smash'}${golpe}`, t: bat.t, dur: swingDur(bat.kind) }
    else if (gardener.act && isFight(gardener.act.clip)) gardener.act = undefined
    // the swing: the bat's hitting length now, and where it was last frame (the path between is what hits), kept
    // through the wind-up so the strike's first frame sweeps from it
    const hold = gardener.hold
    if (bat.phase !== 'swing' || !hold || !held) {
      s.was = false
      return
    }
    hold.updateWorldMatrix(true, false)
    hold.localToWorld(s.a1.set(0, FROM, 0))
    hold.localToWorld(s.b1.set(0, BAT_TIP, 0))
    if (!s.was) {
      s.a0.copy(s.a1)
      s.b0.copy(s.b1)
    }
    const ground = feeding.game.ground
    const hit = (t: Target, x: number, z: number, box: { r: number; y: number }, scale = 1) => {
      s.c.set(x, ground(x, z) + box.y * scale, z)
      if (!sweptHits(s.a0, s.b0, s.a1, s.b1, s.c, box.r * scale)) return
      const r = fight.strike(t)
      if (r) game.fx.push({ ...r, y: s.c.y, t: sim.now })
    }
    if (bat.striking) {
      for (const w of [...sim.wilds]) hit({ kind: 'wild', id: w.id }, w.x, w.z, HITBOX[w.kind], KINDS[w.kind].scale)
      for (const r of [...life.residents]) {
        const p = where.get(r.id)
        if (p) hit({ kind: 'resident', id: r.id }, p.x, p.z, HITBOX[r.kind])
      }
      const v = life.visit
      const p = where.get(VISITOR)
      if (v && p) hit({ kind: 'visitor' }, p.x, p.z, HITBOX[v.kind])
    }
    s.a0.copy(s.a1)
    s.b0.copy(s.b1)
    s.was = true
  })
  return null
}
