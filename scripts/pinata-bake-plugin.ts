// PROTOTYPE — serves pre-built piñata models to the browser (see src/pinata/prototype/paper/bake.ts).
// GET /__pinata/bake?name=<baker>&args=<json> runs the builder in Node once, then answers from cache.
// Each model's cache key hashes only the source files its builder runs (the module exporting its build function and
// everything that imports, plus paper/bakers.ts), so editing one animal rebuilds that animal alone, and other sessions
// working on other animals don't make every page rebuild. The disk cache keeps one file per model and arguments.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { EnvironmentModuleNode, Plugin, ViteDevServer } from 'vite'

const SRC = 'src/pinata/prototype'
const BAKERS = `/${SRC}/paper/bakers.ts`
const CACHE = 'node_modules/.cache/pinata-bake'
/** a cache file: <name>-<args hash>-<source hash>.json */
const ENTRY = /^([\w]+)-([0-9a-f]{8})-([0-9a-f]{12})\.json$/

const sha1 = (s: string | Buffer) => createHash('sha1').update(s).digest('hex')

export function pinataBake(): Plugin {
  const memory = new Map<string, string>()
  const inflight = new Map<string, Promise<string>>()

  /** The hash of every source file model `name` is built from (see the header). */
  async function sourceHash(server: ViteDevServer, name: string) {
    const graph = server.environments.ssr.moduleGraph
    const { bakers } = await server.ssrLoadModule(BAKERS)
    const baker = bakers[name]
    if (!baker) throw new Error(`unknown baker ${name}`)
    const top = await graph.getModuleByUrl(BAKERS)
    if (!top) throw new Error('bakers.ts is not in the module graph')
    // the builder's own module: the one bakers.ts imports that exports this build function (else all of them)
    let entry: EnvironmentModuleNode = top
    for (const dep of top.importedModules) {
      if (!dep.file?.includes(SRC)) continue
      const ns = await server.ssrLoadModule(dep.url)
      if (Object.values(ns).includes(baker.build)) {
        entry = dep
        break
      }
    }
    const src = join(server.config.root, 'src')
    const files = new Set<string>([top.file!])
    const seen = new Set<EnvironmentModuleNode>()
    const walk = (m: EnvironmentModuleNode) => {
      if (seen.has(m) || !m.file?.startsWith(src)) return
      seen.add(m)
      files.add(m.file)
      for (const d of m.importedModules) walk(d)
    }
    walk(entry)
    const h = createHash('sha1')
    for (const f of [...files].sort()) h.update(f).update(readFileSync(f))
    return h.digest('hex').slice(0, 12)
  }

  async function bake(server: ViteDevServer, name: string, args: unknown[]) {
    const { bakers } = await server.ssrLoadModule(BAKERS)
    const { encode } = await server.ssrLoadModule(`/${SRC}/paper/bake.ts`)
    const baker = bakers[name]
    const t0 = performance.now()
    const built = baker.build(...args)
    const json = JSON.stringify(encode(baker.pack ? baker.pack(built) : built))
    server.config.logger.info(`[pinata] baked ${name} in ${Math.round(performance.now() - t0)}ms (${(json.length / 1e6).toFixed(1)} MB)`, { timestamp: true })
    return json
  }

  return {
    name: 'pinata-bake',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      const dir = join(root, CACHE)
      // entries from the old whole-tree key would never be read again
      if (existsSync(dir)) for (const f of readdirSync(dir)) if (!ENTRY.test(f)) rmSync(join(dir, f), { force: true })
      // an edited source is reloaded, with every module importing it (they hold on to its old exports); otherwise a
      // builder already imported keeps running its old code under the new hash
      server.watcher.on('change', (file) => {
        if (!file.includes(SRC)) return
        const graph = server.environments.ssr.moduleGraph
        const seen = new Set<EnvironmentModuleNode>()
        const up = (m: EnvironmentModuleNode) => {
          if (seen.has(m)) return
          seen.add(m)
          graph.invalidateModule(m)
          for (const i of m.importers) up(i)
        }
        for (const m of graph.getModulesByFile(file) ?? []) up(m)
      })
      server.middlewares.use('/__pinata/bake', async (req, res) => {
        try {
          const url = new URL(req.url ?? '', 'http://x')
          const name = url.searchParams.get('name') ?? ''
          const rawArgs = url.searchParams.get('args') ?? '[]'
          const stem = `${name}-${sha1(rawArgs).slice(0, 8)}`
          const key = `${stem}-${await sourceHash(server, name)}`
          const file = join(dir, `${key}.json`)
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
            mkdirSync(dir, { recursive: true })
            // one file per model and arguments: the builds from older sources go
            for (const f of readdirSync(dir)) if (f.startsWith(`${stem}-`)) rmSync(join(dir, f), { force: true })
            for (const k of memory.keys()) if (k.startsWith(`${stem}-`)) memory.delete(k)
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
