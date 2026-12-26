import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'
import type { BatLine, Golpe, V3 } from './bat.ts'

// The bat's clips (../humano/pose.ts) load through Vite: their imports have no file extensions
const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
after(() => server.close())
const load = (path: string) => server.ssrLoadModule(`/src/pinata/prototype/${path}`)
const B = (await load('mundo/bat.ts')) as typeof import('./bat.ts')
const { batLine } = (await load('humano/pose.ts')) as typeof import('../humano/pose.ts')
const { HITBOX } = (await load('fauna/hurt.ts')) as typeof import('../fauna/hurt.ts')
const { BODIES } = (await load('vestidor/outfit.ts')) as typeof import('../vestidor/outfit.ts')

const lines = new Map<string, BatLine>()
function lineOf(golpe: Golpe, t: number): BatLine {
  const key = `${golpe}${t.toFixed(4)}`
  let l = lines.get(key)
  if (!l) lines.set(key, (l = batLine(`swing${golpe}`, t)))
  return l
}

const KINDS = ['conejo', 'gallo', 'venado'] as const
const FPS = [60, 30, 20, 10]
const degrees = (a: number) => (a * Math.PI) / 180

interface Case {
  golpe: Golpe
  kind: (typeof KINDS)[number]
  body: keyof typeof BODIES
  distanceM: number
  degreesRight: number
  fps: number
  sprintMps?: number
}

function swingsLanded(c: Case): number {
  const bat = new B.Bat()
  const sweep = new B.BatSweep()
  const dt = 1 / c.fps
  const box = HITBOX[c.kind]
  let landed = 0
  for (let swing = 0; swing < 3; swing++) {
    const at = { x: 0, y: 0, z: 0, yaw: 0, size: BODIES[c.body].size }
    const body = { x: c.distanceM * Math.cos(degrees(c.degreesRight)), y: box.y, z: c.distanceM * Math.sin(degrees(c.degreesRight)) }
    let hit = false
    bat.cancel()
    bat.tick(B.SWING.again)
    bat.press()
    sweep.reset()
    while (bat.phase === 'swing') {
      bat.tick(dt)
      const meet = (a0: V3, b0: V3, a1: V3, b1: V3) => {
        hit ||= B.sweptHits(a0, b0, a1, b1, body, box.r)
      }
      const step = B.swingFrame(bat, sweep, at, (t) => lineOf(c.golpe, t), meet, false)
      if (c.sprintMps) B.runSwing(c.sprintMps * dt, at, { x: 1, z: 0 }, [body], (dx) => ((at.x += dx), true))
      else at.x += B.stepRoom(step, at, at.yaw, [body])
    }
    if (hit) landed++
  }
  return landed
}

const CONTACT_TO_REACH_M = [0.45, 0.65, 0.9, 1.2, 1.5]
const KID_REACH_M = 1.2
const distances = (body: keyof typeof BODIES) => CONTACT_TO_REACH_M.filter((d) => body !== 'kid' || d <= KID_REACH_M)

function misses(cases: Case[]): string[] {
  return cases.filter((c) => swingsLanded(c) < 3).map((c) => `${c.golpe} ${c.kind} ${c.body} ${c.distanceM} m ${c.degreesRight}° ${c.fps} fps${c.sprintMps ? ' running' : ''}`)
}

/** closer than this, the back swing or the follow-through passes through a venado at the gardener's back and side */
const BEHIND_M = [1.5, 1.8]

const front = (golpe: Golpe, kind: Case['kind'], fps: number, sprintMps?: number): Case[] =>
  (Object.keys(BODIES) as (keyof typeof BODIES)[]).flatMap((body) =>
    distances(body).flatMap((distanceM) => [-15, 0, 15].map((degreesRight) => ({ golpe, kind, body, distanceM, degreesRight, fps, sprintMps }))),
  )

for (const golpe of B.GOLPES)
  for (const kind of KINDS) {
    test(`swing ${golpe} hits a ${kind} in front, at every distance, body and frame rate`, () => {
      assert.deepEqual(misses(FPS.flatMap((fps) => front(golpe, kind, fps))), [])
    })
    test(`swing ${golpe} hits a ${kind} in front during a sprint`, () => {
      assert.deepEqual(misses(FPS.flatMap((fps) => front(golpe, kind, fps, 7))), [])
    })
    test(`swing ${golpe} does not hit a ${kind} behind the gardener`, () => {
      const behind = FPS.flatMap((fps) => [-135, 135, 180].flatMap((degreesRight) => BEHIND_M.map((distanceM) => ({ golpe, kind, body: 'average' as const, distanceM, degreesRight, fps }))))
      assert.deepEqual(behind.filter((c) => swingsLanded(c) > 0), [])
    })
  }
