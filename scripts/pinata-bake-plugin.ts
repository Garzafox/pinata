// PROTOTYPE — serves pre-built piñata models to the browser (see src/pinata/prototype/paper/bake.ts).
// GET /__pinata/bake?name=<baker>&args=<json> runs the builder in Node once, then answers from cache.
// Each model's cache key hashes only the source files its builder runs (the module exporting its build function and
// everything that imports, plus paper/bakers.ts), so editing one animal rebuilds that animal alone, and other sessions
// working on other animals don't make every page rebuild. The disk cache keeps one file per model and arguments.
// A build is only cached once the sources are hashed the same after it as before: the key comes from the files on disk,
// but the code that runs comes from Vite's module graph, which only learns of an edit when the watcher's event lands —
// and a request can get in first (a script that edits, then fetches), which used to pin the old model under the new key.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServerModuleRunner } from 'vite'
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

  /** Drops `files` from the ssr module graph, with every module importing them (they hold on to the old exports). */
  function invalidate(server: ViteDevServer, files: Iterable<string>) {
    const graph = server.environments.ssr.moduleGraph
    const seen = new Set<EnvironmentModuleNode>()
    const up = (m: EnvironmentModuleNode) => {
      if (seen.has(m)) return
      seen.add(m)
      graph.invalidateModule(m)
      for (const i of m.importers) up(i)
    }
    for (const f of files) for (const m of graph.getModulesByFile(f) ?? []) up(m)
  }

  /** The hash of every source file model `name` is built from (see the header), and those files. */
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
    return { hash: h.digest('hex').slice(0, 12), files }
  }

  /** Builds model `name` from `files` as they are on disk now: they are reloaded into the module graph first (the
   *  watcher's event may not have landed yet), and run in a module runner of this build's own. ssrLoadModule's runner
   *  keeps every module it has run until the server tells it one changed, and that happens only once per edit — if
   *  another runner on the graph asks for the module first, this one never hears of it. */
  async function bake(server: ViteDevServer, name: string, args: unknown[], files: Iterable<string>) {
    invalidate(server, files)
    const runner = createServerModuleRunner(server.environments.ssr, { hmr: false, sourcemapInterceptor: false })
    try {
      const { bakers } = await runner.import(BAKERS)
      const { encode } = await runner.import(`/${SRC}/paper/bake.ts`)
      const baker = bakers[name]
      const t0 = performance.now()
      const built = baker.build(...args)
      const json = JSON.stringify(encode(baker.pack ? baker.pack(built) : built))
      server.config.logger.info(`[pinata] baked ${name} in ${Math.round(performance.now() - t0)}ms (${(json.length / 1e6).toFixed(1)} MB)`, { timestamp: true })
      return json
    } finally {
      await runner.close()
    }
  }

  return {
    name: 'pinata-bake',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      const dir = join(root, CACHE)
      // entries from the old whole-tree key would never be read again
      if (existsSync(dir)) for (const f of readdirSync(dir)) if (!ENTRY.test(f)) rmSync(join(dir, f), { force: true })
      // an edited source is reloaded, so the module graph sourceHash walks follows its imports as they are now
      // (a write that replaces the file — sed -i, an editor's atomic save — can arrive as unlink and add)
      for (const event of ['add', 'change', 'unlink'] as const)
        server.watcher.on(event, (file) => {
          if (file.includes(SRC)) invalidate(server, [file])
        })
      server.middlewares.use('/__pinata/bake', async (req, res) => {
        try {
          const url = new URL(req.url ?? '', 'http://x')
          const name = url.searchParams.get('name') ?? ''
          const rawArgs = url.searchParams.get('args') ?? '[]'
          const stem = `${name}-${sha1(rawArgs).slice(0, 8)}`
          let json: string | undefined
          for (let attempt = 1; !json; attempt++) {
            const { hash, files } = await sourceHash(server, name)
            const key = `${stem}-${hash}`
            const file = join(dir, `${key}.json`)
            json = memory.get(key) ?? (existsSync(file) ? readFileSync(file, 'utf8') : undefined)
            if (json) {
              memory.set(key, json)
              break
            }
            let p = inflight.get(key)
            if (!p) {
              p = bake(server, name, JSON.parse(rawArgs), files).finally(() => inflight.delete(key))
              inflight.set(key, p)
            }
            const built = await p
            // a source edited during the build (or one whose imports changed) may or may not be in it: build again
            if ((await sourceHash(server, name)).hash !== hash) {
              if (attempt < 3) continue
              server.config.logger.warn(`[pinata] ${name}'s sources kept changing during the build; serving it uncached`, { timestamp: true })
              json = built
              break
            }
            json = built
            mkdirSync(dir, { recursive: true })
            // one file per model and arguments: the builds from older sources go
            for (const f of readdirSync(dir)) if (f.startsWith(`${stem}-`)) rmSync(join(dir, f), { force: true })
            for (const k of memory.keys()) if (k.startsWith(`${stem}-`)) memory.delete(k)
            writeFileSync(file, json)
            memory.set(key, json)
          }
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
