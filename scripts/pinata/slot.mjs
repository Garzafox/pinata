// PROTOTYPE tooling — machine-wide slots for heavy jobs, so builders running in parallel (docs/pinata-animals.md,
// step 10) don't swamp the user's machine: a Chrome screenshot run, a tsc pass or a Node mesh build waits for a free
// slot in its pool, and runs at low priority (nice 10).
//
// usage: node scripts/pinata/slot.mjs [--solo | --count=N] <pool> <cmd> [args...]
//   pools: shoot (PINATA_SHOOT_SLOTS, default 3), tsc (PINATA_TSC_SLOTS, default 2), node (PINATA_NODE_SLOTS, default 2)
//   --solo     takes every slot of the pool, for timing A/Bs: nothing else of that pool runs meanwhile
//   --count=N  takes N slots (clamped to the pool size), for a run that opens several Chromes at once
// e.g. node scripts/pinata/slot.mjs tsc pnpm exec tsc --noEmit -p .
// Every Chrome launcher (scripts/parque, edificios, vestidor, shoot.mjs, bake-static's collect) takes a shoot slot by
// itself (import { acquire } from '../pinata/slot.mjs'): acquire(pool, { count = 1, all = false }) is all-or-nothing, so
// two multi-slot waiters can't each hold half the pool, and a waiting multi-slot run blocks new single acquirers
// (the queue entry), so a solo A/B isn't starved by a stream of shoots.
//
// env:
//   PINATA_SOLO=shoot[,node]        acquires of THESE pools take every slot (set by --solo; other pools stay normal)
//   PINATA_SLOT_HELD=shoot:1,node:all   what the parent wrapper already holds, as pool:count or pool:all (a bare pool
//                                   name counts 1). Set by this CLI for its child. An acquire the parent's entry covers
//                                   returns at once (it would otherwise take a second slot, and three wrapped runs could
//                                   deadlock the pool); one it doesn't cover exits 2, because taking the missing slots
//                                   could deadlock two wrapped runs. The guard trusts the env: a child that spawns
//                                   several Chromes under its one inherited slot exceeds the cap, it holds only one.
//   PINATA_SLOT_DIR                 lock directory, default /tmp/pinata-slots (tests use their own; the real one is
//                                   shared by every session on the machine)
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { fileURLToPath } from 'node:url'

const DIR = process.env.PINATA_SLOT_DIR ?? '/tmp/pinata-slots'
const SIZES = {
  shoot: Number(process.env.PINATA_SHOOT_SLOTS ?? 3),
  tsc: Number(process.env.PINATA_TSC_SLOTS ?? 2),
  node: Number(process.env.PINATA_NODE_SLOTS ?? 2),
}
const sizeOf = (pool) => SIZES[pool] ?? 2

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}

/** PINATA_SLOT_HELD as pool -> 'all' | count. */
function parseHeld(raw = process.env.PINATA_SLOT_HELD) {
  const held = new Map()
  for (const part of (raw ?? '').split(',')) {
    const [pool, n = '1'] = part.trim().split(':')
    if (pool) held.set(pool, n === 'all' ? 'all' : Math.max(1, Number(n) || 1))
  }
  return held
}

const soloPools = () =>
  new Set(
    (process.env.PINATA_SOLO ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )

// released on exit and on the usual signals, however many acquires this process made
const releases = new Set()
let handlersOn = false
function onTeardown(fn) {
  releases.add(fn)
  if (handlersOn) return
  handlersOn = true
  process.on('exit', () => releases.forEach((f) => f()))
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => (releases.forEach((f) => f()), process.exit(130)))
}

const clamped = new Set()

/** True while a live multi-slot waiter other than this process is lined up (a dead one's entry is cleared). */
function foreignQueue(queue) {
  let pid = 0
  try {
    pid = Number(readFileSync(`${queue}/pid`, 'utf8'))
  } catch {
    // no pid yet: its owner is between mkdir and write, unless the dir is old (it died there)
    try {
      if (Date.now() - statSync(queue).mtimeMs <= 10_000) return true
      rmSync(queue, { recursive: true, force: true })
    } catch {}
    return false
  }
  if (pid === process.pid) return false
  if (alive(pid)) return true
  rmSync(queue, { recursive: true, force: true })
  return false
}

/**
 * Waits for `count` free slots in `pool` (`all`: every one; clamped to the pool size) and holds them for this process;
 * returns the one release function. All-or-nothing, so no run ever holds half of what it needs.
 */
export async function acquire(pool, { count = 1, all = false } = {}) {
  const size = sizeOf(pool)
  const wanted = all || soloPools().has(pool) ? size : Math.min(count, size)
  if (!all && count > size && !clamped.has(pool)) {
    clamped.add(pool)
    console.error(`[slot] ${pool}: wants ${count} slots but the pool has ${size}, taking ${size}`)
  }

  const parent = parseHeld().get(pool)
  if (parent !== undefined) {
    if (parent === 'all' || parent >= wanted) return () => {}
    console.error(
      `[slot] ${pool}: this run wants ${wanted} slots but its parent holds only ${parent}; run it directly, or wrap it with slot.mjs --count=${wanted} ${pool} … / --solo`,
    )
    process.exit(2)
  }

  mkdirSync(DIR, { recursive: true })
  const queue = `${DIR}/${pool}-queue`
  let queued = false
  const leaveQueue = () => {
    if (!queued) return
    queued = false
    try {
      if (Number(readFileSync(`${queue}/pid`, 'utf8')) === process.pid) rmSync(queue, { recursive: true, force: true })
    } catch {}
  }
  let told = ''
  const tell = (msg) => msg !== told && console.error((told = msg))

  for (;;) {
    if (!foreignQueue(queue)) {
      const won = []
      for (let i = 0; i < size && won.length < wanted; i++) {
        const lock = `${DIR}/${pool}-${i}`
        for (let tries = 0; tries < 2; tries++) {
          try {
            mkdirSync(lock)
            writeFileSync(`${lock}/pid`, String(process.pid))
            won.push(i)
            break
          } catch {
            // taken: free it if its holder died without releasing, then look once more
            let pid = 0
            try {
              pid = Number(readFileSync(`${lock}/pid`, 'utf8'))
            } catch {}
            if (pid && !alive(pid)) rmSync(lock, { recursive: true, force: true })
            else break
          }
        }
      }
      if (won.length === wanted) {
        let held = true
        const release = () => {
          if (!held) return
          held = false
          for (const i of won) rmSync(`${DIR}/${pool}-${i}`, { recursive: true, force: true })
          releases.delete(release)
        }
        onTeardown(release)
        leaveQueue()
        if (told) console.error(`[slot] got ${won.map((i) => `${pool}-${i}`).join(', ')}`)
        return release
      }
      for (const i of won) rmSync(`${DIR}/${pool}-${i}`, { recursive: true, force: true })
      if (wanted > 1 && !queued) {
        // line up: new single acquirers now wait behind this run instead of taking the slots one by one
        try {
          mkdirSync(queue)
          writeFileSync(`${queue}/pid`, String(process.pid))
          queued = true
          onTeardown(leaveQueue)
        } catch {}
      }
      tell(
        wanted > 1
          ? `[slot] ${wanted} of ${size} ${pool} slots wanted, waiting…`
          : `[slot] all ${size} ${pool} slots busy, waiting…`,
      )
    } else {
      tell(`[slot] a multi-slot ${pool} run is queued for the pool, waiting…`)
    }
    await new Promise((r) => setTimeout(r, 1500))
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  let solo = false
  let count = 1
  while (args[0]?.startsWith('--')) {
    const a = args.shift()
    if (a === '--solo') solo = true
    else if (/^--count=\d+$/.test(a) && Number(a.slice(8)) >= 1) count = Number(a.slice(8))
    else {
      console.error(`[slot] unknown option ${a}`)
      process.exit(2)
    }
  }
  const [pool, cmd, ...rest] = args
  if (!pool || !cmd) {
    console.error('usage: node scripts/pinata/slot.mjs [--solo | --count=N] <shoot|tsc|node> <cmd> [args...]')
    process.exit(2)
  }
  const release = await acquire(pool, { count, all: solo })
  setPriority(10) // inherited by the child
  // the child's acquires see what this wrapper holds (an entry already inherited from a parent stays as it was)
  const held = parseHeld()
  if (!held.has(pool)) held.set(pool, solo ? 'all' : Math.min(count, sizeOf(pool)))
  const env = { ...process.env, PINATA_SLOT_HELD: [...held].map(([p, n]) => `${p}:${n}`).join(',') }
  if (solo) env.PINATA_SOLO = [...soloPools().add(pool)].join(',')
  const child = spawn(cmd, rest, { stdio: 'inherit', env })
  child.on('exit', (code, sig) => (release(), process.exit(code ?? (sig ? 1 : 0))))
}
