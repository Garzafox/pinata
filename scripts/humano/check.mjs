// PROTOTYPE tooling — Node checks for the humans' clips (humano/pose.ts): the gardener's hand clips (pick, throw,
// shake, offer, sow) start and end where they should, never bend a knee backwards, loop without a jump, and hold no NaN.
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
    for (const k of ['pick', 'throw', 'shake', 'offer', 'sow']) assert.equal(typeof P.CLIPS[k], 'function', k)
  })
  await check('pick, throw and sow start and end standing, and hold their last pose past the end', () => {
    for (const [k, T] of [['pick', P.PICK], ['throw', P.THROW], ['sow', P.SOW]]) {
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
  await check('sow kneels lower than a pick-up with the seeds in a fist, and opens the hand at the plant', () => {
    const down = P.CLIPS.sow(P.SOW.kneel, A)
    assert.ok(down.lift[1] < P.CLIPS.pick(P.PICK.reach, A).lift[1], `drop ${down.lift[1]}`)
    assert.ok(down.curl.R > 0.7)
    assert.ok(P.CLIPS.sow(P.SOW.plant, A).curl.R < 0.1)
    assert.ok(P.SOW.kneel < P.SOW.plant && P.SOW.plant < P.SOW.end)
  })
  await check('offer holds the right arm out forward', () => {
    for (const t of [0, 1.3, 7]) assert.ok(P.CLIPS.offer(t, A).rot.upperarmR[2] > 1)
  })
  await check('no knee bends backwards and nothing is NaN, all through every hand clip', () => {
    for (const k of ['pick', 'throw', 'shake', 'offer', 'sow'])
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
