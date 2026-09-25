// PROTOTYPE — serves pre-built piñata models to the browser (see src/pinata/prototype/paper/bake.ts).
// GET /__pinata/bake?name=<baker>&args=<json> runs the builder in Node once, then answers from cache.
// The cache key includes a hash of every builder source file, so editing a model rebuilds it automatically.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin, ViteDevServer } from 'vite'

const SRC = 'src/pinata/prototype'
const CACHE = 'node_modules/.cache/pinata-bake'

function sourceHash(root: string) {
  const h = createHash('sha1')
  const walk = (dir: string) => {
    for (const f of readdirSync(dir).sort()) {
      const p = join(dir, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(ts|tsx)$/.test(f) && !f.endsWith('.d.ts')) h.update(p).update(readFileSync(p))
    }
  }
  walk(join(root, SRC))
  return h.digest('hex').slice(0, 12)
}

export function pinataBake(): Plugin {
  let hash = ''
  const memory = new Map<string, string>()
  const inflight = new Map<string, Promise<string>>()

  async function bake(server: ViteDevServer, name: string, args: unknown[]) {
    const mod = await server.ssrLoadModule(`/${SRC}/paper/bakers.ts`)
    const bakeMod = await server.ssrLoadModule(`/${SRC}/paper/bake.ts`)
    const baker = mod.bakers[name]
    if (!baker) throw new Error(`unknown baker ${name}`)
    const t0 = performance.now()
    const built = baker.build(...args)
    const json = JSON.stringify(bakeMod.encode(baker.pack ? baker.pack(built) : built))
    server.config.logger.info(`[pinata] baked ${name} in ${Math.round(performance.now() - t0)}ms (${(json.length / 1e6).toFixed(1)} MB)`, { timestamp: true })
    return json
  }

  return {
    name: 'pinata-bake',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      hash = sourceHash(root)
      // any edit to a builder source invalidates the in-memory cache (disk entries are keyed by hash) and the builders
      // loaded for baking: otherwise a module already imported keeps running its old code under the new hash
      server.watcher.on('change', (file) => {
        if (file.includes(SRC)) {
          hash = sourceHash(root)
          memory.clear()
          server.environments.ssr.moduleGraph.invalidateAll()
        }
      })
      server.middlewares.use('/__pinata/bake', async (req, res) => {
        try {
          const url = new URL(req.url ?? '', 'http://x')
          const name = url.searchParams.get('name') ?? ''
          const rawArgs = url.searchParams.get('args') ?? '[]'
          const key = createHash('sha1').update(`${hash}|${name}|${rawArgs}`).digest('hex').slice(0, 16)
          const file = join(root, CACHE, `${name}-${key}.json`)
          let json = memory.get(key)
          if (!json && existsSync(file)) json = readFileSync(file, 'utf8')
          if (!json) {
            let p = inflight.get(key)
            if (!p) {
              p = bake(server, name, JSON.parse(rawArgs))
              inflight.set(key, p)
            }
            try {
              json = await p
            } finally {
              inflight.delete(key)
            }
            mkdirSync(join(root, CACHE), { recursive: true })
            writeFileSync(file, json)
          }
          memory.set(key, json)
          res.setHeader('content-type', 'application/json')
          res.setHeader('cache-control', 'no-store')
          res.end(json)
        } catch (err) {
          server.config.logger.error(`[pinata] bake failed: ${(err as Error).stack}`)
          res.statusCode = 500
          res.end(String(err))
        }
      })
    },
  }
}
