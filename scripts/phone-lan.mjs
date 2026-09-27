// Test the prototypes on a phone: starts a dev server your phone can reach over the Wi-Fi (port 3004, listening on
// every network interface, alongside the usual `pnpm jardin` on :3003) and prints the addresses to open on the phone.
// The phone must be on the same network as this machine; macOS may ask to let node accept incoming connections.
//
// usage: pnpm test:phoneLAN            (PORT=… to use another port)
import { spawn } from 'node:child_process'
import { networkInterfaces } from 'node:os'

const port = process.env.PORT ?? '3004'
const pages = [
  ['the garden', '/prototype/jardin'],
  ['its benchmark (runs itself, ~1.5 min)', '/prototype/jardin?bench=1'],
  ['the piñatas', '/prototype/animales'],
]

// this machine's addresses on the local network (its IPv4 ones, not the loopback)
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal)
  .map((a) => a.address)

if (!addresses.length) console.log('\nNo network address found: is this machine on a Wi-Fi or wired network?\n')
else {
  console.log('\nOn your phone (same Wi-Fi as this machine), open:\n')
  for (const ip of addresses) for (const [what, path] of pages) console.log(`  http://${ip}:${port}${path}    ${what}`)
  console.log('\nThe garden\'s perf panel is open at the bottom right; ?aa=1 turns antialiasing on to compare.\n')
}

const vite = spawn('pnpm', ['exec', 'vite', 'dev', '--port', port, '--host'], { stdio: 'inherit' })
vite.on('exit', (code) => process.exit(code ?? 0))
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => vite.kill(sig))
