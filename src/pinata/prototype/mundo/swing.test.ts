import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'
import type { BatLine, Golpe } from './bat.ts'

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
  /** m from the gardener to the piñata at the press */
  distance: number
  /** degrees from the gardener's heading to the piñata, + to the right */
  angle: number
  fps: number
  /** the gardener's sprint speed during the swing (m/s) */
  run?: number
}

/** the swings out of three that hit a piñata which stands still, played as the park plays them: each frame the bat's
 * clock, the step, and then the sweep */
function hits(c: Case): number {
  const bat = new B.Bat()
  const sweep = new B.BatSweep()
  const dt = 1 / c.fps
  const box = HITBOX[c.kind]
  let landed = 0
  for (let swing = 0; swing < 3; swing++) {
    const at = { x: 0, y: 0, z: 0, yaw: 0, size: BODIES[c.body].size }
    const body = { x: c.distance * Math.cos(degrees(c.angle)), y: box.y, z: c.distance * Math.sin(degrees(c.angle)) }
    let hit = false
    bat.cancel()
    bat.tick(B.SWING.again)
    bat.press()
    sweep.reset()
    while (bat.phase === 'swing') {
      bat.tick(dt)
      const step = bat.advance()
      if (c.run) B.runSwing(c.run * dt, at, { x: 1, z: 0 }, [body], (dx) => ((at.x += dx), true))
      else at.x += B.stepRoom(step, at, at.yaw, [body])
      sweep.frame(bat, at, (t) => lineOf(c.golpe, t), (a0, b0, a1, b1) => {
        hit ||= B.sweptHits(a0, b0, a1, b1, body, box.r)
      })
    }
    if (hit) landed++
  }
  return landed
}

/** the distances to test (m): from body contact to the reach that the bat shows. The kid's bat is shorter */
const distances = (body: keyof typeof BODIES) => (body === 'kid' ? [0.45, 0.65, 0.9, 1.2] : [0.45, 0.65, 0.9, 1.2, 1.5])

function misses(cases: Case[]): string[] {
  return cases.filter((c) => hits(c) < 3).map((c) => `${c.golpe} ${c.kind} ${c.body} ${c.distance} m ${c.angle}° ${c.fps} fps${c.run ? ' running' : ''}`)
}

const front = (golpe: Golpe, kind: Case['kind'], fps: number, run?: number): Case[] =>
  (Object.keys(BODIES) as (keyof typeof BODIES)[]).flatMap((body) =>
    distances(body).flatMap((distance) => [-15, 0, 15].map((angle) => ({ golpe, kind, body, distance, angle, fps, run }))),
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
      // from 1.2 m: the follow-through ends at the gardener's side, where it meets a venado that is closer
      const behind = FPS.flatMap((fps) => [-135, 135, 180].flatMap((angle) => [1.2, 1.5, 1.8].map((distance) => ({ golpe, kind, body: 'average' as const, distance, angle, fps }))))
      assert.deepEqual(behind.filter((c) => hits(c) > 0), [])
    })
  }
