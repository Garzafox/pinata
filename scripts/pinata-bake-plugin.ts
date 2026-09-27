// PROTOTYPE — serves pre-built piñata models to the browser (see src/pinata/prototype/paper/bake.ts).
// GET /__pinata/bake?name=<baker>&args=<json> runs the builder in a worker thread once, then answers from cache.
// Each model's cache key hashes only the source files its builder runs (the modules exporting its build and pack
// functions and everything they import), so editing one animal rebuilds that animal alone, and other sessions working
// on other animals don't make every page rebuild. paper/bakers.ts itself is left out: it only names the builders, and
// it changes with every new animal registered there (six times in one day), which rebuilt every model each time
// (3–24 s a page). The disk cache keeps one file per model and arguments, gzipped as the worker made it (see
// paper/bake.ts for the format), and the page gets those bytes as they are, with content-encoding: gzip.
// A build is only cached once the sources are hashed the same after it as before: the key comes from the files on disk,
// but the code that runs comes from Vite's module graph, which only learns of an edit when the watcher's event lands —
// and a request can get in first (a script that edits, then fetches), which used to pin the old model under the new key.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Worker } from 'node:worker_threads'
import type { EnvironmentModuleNode, Plugin, ViteDevServer } from 'vite'

const SRC = 'src/pinata/prototype'
const BAKERS = `/${SRC}/paper/bakers.ts`
const CACHE = 'node_modules/.cache/pinata-bake'
/** a cache file: <name>-<args hash>-<source hash>.bin.gz */
const ENTRY = /^([\w]+)-([0-9a-f]{8})-([0-9a-f]{12})\.bin\.gz$/

const sha1 = (s: string | Buffer) => createHash('sha1').update(s).digest('hex')
/** the in-memory cache's budget (bytes); the disk cache has everything, and reads back in milliseconds */
const MEMORY_BUDGET = 256e6

export function pinataBake(): Plugin {
  // Kept as Buffers, not strings: a Buffer's bytes live outside V8's heap, while a JS string holds the same JSON at
  // twice the size inside it, and a few dozen baked models (5–12 MB each, as JSON) ran the dev server out of heap. Least
  // recently used first out once over the budget (a Map iterates in insertion order; a hit re-inserts).
  const memory = new Map<string, Buffer>()
  let memoryBytes = 0
  const forget = (key: string) => {
    const b = memory.get(key)
    if (b) memoryBytes -= b.length
    memory.delete(key)
  }
  const remember = (key: string, b: Buffer) => {
    forget(key)
    memory.set(key, b)
    memoryBytes += b.length
    for (const k of memory.keys()) {
      if (memoryBytes <= MEMORY_BUDGET || k === key) break
      forget(k)
    }
  }
  const inflight = new Map<string, Promise<Buffer>>()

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
    // the builder's own modules: the ones bakers.ts imports that export this build or pack function (else bakers.ts
    // itself, with everything it imports)
    const entries: EnvironmentModuleNode[] = []
    for (const dep of top.importedModules) {
      if (!dep.file?.includes(SRC)) continue
      const ns = Object.values(await server.ssrLoadModule(dep.url))
      if (ns.includes(baker.build) || (baker.pack && ns.includes(baker.pack))) entries.push(dep)
    }
    if (!entries.length) entries.push(top)
    const src = join(server.config.root, 'src')
    const files = new Set<string>()
    const seen = new Set<EnvironmentModuleNode>()
    const walk = (m: EnvironmentModuleNode) => {
      if (seen.has(m) || !m.file?.startsWith(src)) return
      seen.add(m)
      files.add(m.file)
      for (const d of m.importedModules) walk(d)
    }
    for (const e of entries) walk(e)
    const h = createHash('sha1')
    for (const f of [...files].sort()) h.update(f).update(readFileSync(f))
    return { hash: h.digest('hex').slice(0, 12), files }
  }

  // Builds run in worker threads (scripts/pinata-bake-worker.mjs), a few at once: run here, each one blocked the dev
  // server's thread for its whole length (vaca and jaguar over 20 s), and with other sessions editing other animals
  // the server was baking back to back, so opening any page — even one whose model was cached — took minutes.
  type Job = { name: string; args: unknown[]; resolve: (b: Buffer) => void; reject: (e: Error) => void }
  const POOL = Math.max(2, Math.min(4, availableParallelism() - 2))
  /** each idle worker's way to take the next job */
  const idle: (() => void)[] = []
  const queue: Job[] = []
  const workers = new Set<Worker>()
  let closed = false

  function spawn(server: ViteDevServer) {
    const w = new Worker(join(server.config.root, 'scripts/pinata-bake-worker.mjs'), {
      workerData: { root: server.config.root },
      resourceLimits: { maxOldGenerationSizeMb: 4096 },
    })
    w.unref()
    workers.add(w)
    let job: Job | undefined
    const next = () => {
      job = queue.shift()
      if (!job) return void idle.push(next)
      w.postMessage({ name: job.name, args: job.args })
    }
    w.on('message', (m: { bytes?: Uint8Array; ms: number; error?: string }) => {
      if (!job) return
      if (m.error) job.reject(new Error(m.error))
      else {
        const b = Buffer.from(m.bytes!.buffer, m.bytes!.byteOffset, m.bytes!.byteLength)
        server.config.logger.info(`[pinata] baked ${job.name} in ${Math.round(m.ms)}ms (${(b.length / 1e6).toFixed(1)} MB gzipped)`, { timestamp: true })
        job.resolve(b)
      }
      next()
    })
    // out of memory, a crash: fail its build (the page then builds it itself) and let the next build start another
    w.on('exit', (code) => {
      workers.delete(w)
      const i = idle.indexOf(next)
      if (i >= 0) idle.splice(i, 1)
      job?.reject(new Error(`bake worker exited (${code})`))
      job = undefined
      if (!closed && queue.length && workers.size < POOL) spawn(server)()
    })
    return next
  }

  /** Builds model `name` from its sources as they are on disk now, in a worker. */
  function bake(server: ViteDevServer, name: string, args: unknown[]) {
    return new Promise<Buffer>((resolve, reject) => {
      queue.push({ name, args, resolve, reject })
      const take = idle.pop() ?? (workers.size < POOL ? spawn(server) : undefined)
      take?.()
    })
  }

  return {
    name: 'pinata-bake',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      const dir = join(root, CACHE)
      // a restart (an edited config) makes a new server and plugin: this one's workers go with the old server
      server.httpServer?.once('close', () => {
        closed = true
        for (const w of workers) void w.terminate()
      })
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
          let gz: Buffer | undefined
          for (let attempt = 1; !gz; attempt++) {
            const { hash } = await sourceHash(server, name)
            const key = `${stem}-${hash}`
            const file = join(dir, `${key}.bin.gz`)
            gz = memory.get(key) ?? (existsSync(file) ? readFileSync(file) : undefined)
            if (gz) {
              remember(key, gz)
              break
            }
            let p = inflight.get(key)
            if (!p) {
              p = bake(server, name, JSON.parse(rawArgs)).finally(() => inflight.delete(key))
              inflight.set(key, p)
            }
            const built = await p
            // a source edited during the build (or one whose imports changed) may or may not be in it: build again
            if ((await sourceHash(server, name)).hash !== hash) {
              if (attempt < 3) continue
              server.config.logger.warn(`[pinata] ${name}'s sources kept changing during the build; serving it uncached`, { timestamp: true })
              gz = built
              break
            }
            gz = built
            mkdirSync(dir, { recursive: true })
            // one file per model and arguments: the builds from older sources go
            for (const f of readdirSync(dir)) if (f.startsWith(`${stem}-`)) rmSync(join(dir, f), { force: true })
            for (const k of [...memory.keys()]) if (k.startsWith(`${stem}-`)) forget(k)
            writeFileSync(file, gz)
            remember(key, gz)
          }
          res.setHeader('content-type', 'application/octet-stream')
          res.setHeader('cache-control', 'no-store')
          res.setHeader('vary', 'accept-encoding')
          if (/\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
            res.setHeader('content-encoding', 'gzip')
            res.end(gz)
          } else res.end(gunzipSync(gz))
        } catch (err) {
          server.config.logger.error(`[pinata] bake failed: ${(err as Error).stack}`)
          res.statusCode = 500
          res.end(String(err))
        }
      })
    },
  }
}
