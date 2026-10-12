// PROTOTYPE tooling — machine-wide slots for heavy jobs, so builders running in parallel (docs/pinata-animals.md,
// step 10) don't swamp the user's machine: a Chrome screenshot run, a tsc pass or a Node mesh build waits for a free
// slot in its pool, and runs at low priority (nice 10).
//
// usage: node scripts/pinata/slot.mjs <pool> <cmd> [args...]
//   pools: shoot (PINATA_SHOOT_SLOTS, default 3), tsc (PINATA_TSC_SLOTS, default 2), node (PINATA_NODE_SLOTS, default 2)
// e.g. node scripts/pinata/slot.mjs tsc pnpm exec tsc --noEmit -p .
// shoot.mjs takes a shoot slot by itself (import { acquire } from './slot.mjs').
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { fileURLToPath } from 'node:url'

const DIR = '/tmp/pinata-slots'
const SIZES = {
  shoot: Number(process.env.PINATA_SHOOT_SLOTS ?? 3),
  tsc: Number(process.env.PINATA_TSC_SLOTS ?? 2),
  node: Number(process.env.PINATA_NODE_SLOTS ?? 2),
}

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}

/** Waits for a free slot in `pool` and holds it for this process; returns the release function. */
export async function acquire(pool) {
  const size = SIZES[pool] ?? 2
  mkdirSync(DIR, { recursive: true })
  let waited = false
  for (;;) {
    for (let i = 0; i < size; i++) {
      const lock = `${DIR}/${pool}-${i}`
      try {
        mkdirSync(lock)
      } catch {
        // taken: free it if its holder died without releasing
        let pid = 0
        try {
          pid = Number(readFileSync(`${lock}/pid`, 'utf8'))
        } catch {}
        if (pid && !alive(pid)) rmSync(lock, { recursive: true, force: true })
        continue
      }
      writeFileSync(`${lock}/pid`, String(process.pid))
      let held = true
      const release = () => held && ((held = false), rmSync(lock, { recursive: true, force: true }))
      process.on('exit', release)
      for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => (release(), process.exit(130)))
      if (waited) console.error(`[slot] got ${pool}-${i}`)
      return release
    }
    if (!waited) console.error(`[slot] all ${size} ${pool} slots busy, waiting…`)
    waited = true
    await new Promise((r) => setTimeout(r, 1500))
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [pool, cmd, ...rest] = process.argv.slice(2)
  if (!pool || !cmd) {
    console.error('usage: node scripts/pinata/slot.mjs <shoot|tsc|node> <cmd> [args...]')
    process.exit(2)
  }
  const release = await acquire(pool)
  setPriority(10) // inherited by the child
  const child = spawn(cmd, rest, { stdio: 'inherit' })
  child.on('exit', (code, sig) => (release(), process.exit(code ?? (sig ? 1 : 0))))
}
