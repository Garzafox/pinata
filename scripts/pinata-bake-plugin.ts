// PROTOTYPE — serves pre-built piñata models to the browser (see src/pinata/prototype/paper/bake.ts).
// GET /__pinata/bake?name=<baker>&args=<json> runs the builder in a worker thread once, then answers from cache.
// Nothing of the builders runs on the dev server: paper/bakers.ts is read as text and parsed, only to learn which module
// and export each baker names, and the worker imports that one builder (and its pack function) and nothing else. Loading
// every animal's builder here took the server 2.5 GB of memory (0.8 GB now, after the same six models) and the worker
// 1.9–2.9 s of imports before each build (30–200 ms now).
// Each model's cache key hashes only the source files its builder runs (the modules exporting its build and pack
// functions and everything they import, found by transforming them, not running them), so editing one animal rebuilds
// that animal alone, and other sessions working on other animals don't make every page rebuild. paper/bakers.ts itself
// is left out: it only names the builders, and it changes with every new animal registered there (six times in one day),
// which rebuilt every model each time (3–24 s a page). The disk cache keeps one file per model and arguments, gzipped as
// the worker made it (see paper/bake.ts for the format), and the page gets those bytes as they are, with
// content-encoding: gzip, and an etag (the whole key, so a model and its arguments) it can recheck with if-none-match
// for a 304.
// A build is only cached once the sources are hashed the same after it as before: the key comes from the files on disk,
// but the code that runs comes from Vite's module graph, which only learns of an edit when the watcher's event lands —
// and a request can get in first (a script that edits, then fetches), which used to pin the old model under the new key.
// Dev servers on other ports share this cache directory: entries are renamed into place whole, and a key is built by
// one port at a time (a lock directory per key, taken when a worker starts the build and kept alive while it runs).
import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join, relative } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Worker } from 'node:worker_threads'
import { parseAst } from 'vite'
import type { EnvironmentModuleNode, Plugin, ViteDevServer } from 'vite'

const SRC = 'src/pinata/prototype'
const BAKERS = `${SRC}/paper/bakers.ts`
const CACHE = 'node_modules/.cache/pinata-bake'
/** where an entry is written before it is renamed into CACHE (a sibling: the startup sweep of CACHE removes what isn't an entry) */
const TMP = 'node_modules/.cache/pinata-bake-tmp'
/** one directory per key being built: mkdir is atomic, so the first port to make it builds */
const LOCK = 'node_modules/.cache/pinata-bake-lock'
/** a cache file: <name>-<args hash>-<source hash>.bin.gz */
const ENTRY = /^([\w]+)-([0-9a-f]{8})-([0-9a-f]{12})\.bin\.gz$/

const sha1 = (s: string | Buffer) => createHash('sha1').update(s).digest('hex')
/** the in-memory cache's budget (bytes); the disk cache has everything, and reads back in milliseconds */
const MEMORY_BUDGET = 256e6

/** A build waits in the queue by its priority (lower first), and by arrival within one. */
const PRIO = { page: 0, shoot: 1, prefetch: 2 }
/** the holder touches its lock this often; one untouched for STALE_LOCK belongs to a server that died */
const HEARTBEAT = 30e3
const STALE_LOCK = 120e3
const STALE_TMP = 600e3
/** how often a port that lost the lock looks for the other's entry */
const POLL = 250

// ---- bakers.ts, read as text -----------------------------------------------------------------------------------------

// An ESTree node from parseAst, read only as far as bakers.ts needs
type Ast = { type: string } & Record<string, any>
/** A function as bakers.ts names it: the module's specifier there, and the export. */
type Named = { source: string; export: string }
type BakerNames = { build: Named; pack?: Named }
/** A function located for the worker: its module's Vite URL, and the export. */
export type FnRef = { url: string; export: string }

const unwrap = (n: Ast): Ast => (/^(TSSatisfiesExpression|TSAsExpression|ParenthesizedExpression)$/.test(n.type) ? unwrap(n.expression) : n)

function bakerNames(v: Ast, imports: Map<string, Named>): BakerNames {
  // { build: buildX, pack: packX } satisfies Baker<…>
  if (v.type === 'ObjectExpression') {
    const named = (key: string) => {
      const p = (v.properties as Ast[]).find((q) => q.type === 'Property' && q.key.name === key)
      if (!p) return undefined
      const n = p.value.type === 'Identifier' ? imports.get(p.value.name) : undefined
      if (!n) throw new Error(`${key} is not an imported function`)
      return n
    }
    const build = named('build')
    if (!build) throw new Error('no build function')
    return { build, pack: named('pack') }
  }
  // baker(() => import('…'), 'buildX'[, () => import('…'), 'packX']), the lazy form bakers.ts is to move to
  if (v.type === 'CallExpression' && v.callee.name === 'baker') {
    const lazy = (load: Ast | undefined, name: Ast | undefined): Named => {
      const imp = load?.type === 'ArrowFunctionExpression' ? load.body : undefined
      if (imp?.type !== 'ImportExpression' || imp.source.type !== 'Literal' || typeof name?.value !== 'string')
        throw new Error("baker() takes () => import('…') and the export's name")
      return { source: imp.source.value, export: name.value }
    }
    const [build, buildName, pack, packName] = v.arguments as Ast[]
    return { build: lazy(build, buildName), pack: pack ? lazy(pack, packName) : undefined }
  }
  throw new Error("neither { build, pack } nor baker(() => import('…'), …)")
}

/** Every baker of `export const bakers = {…}` in bakers.ts's text, by name: what it names (an Error if the entry isn't a form we read). */
export function parseBakers(text: string) {
  const body = parseAst(text, { lang: 'ts' }).body as Ast[]
  // local name -> where it comes from (types erased, as the build does)
  const imports = new Map<string, Named>()
  for (const node of body) {
    if (node.type !== 'ImportDeclaration' || node.importKind === 'type') continue
    for (const s of node.specifiers as Ast[]) {
      if (s.importKind === 'type' || s.type === 'ImportNamespaceSpecifier') continue
      const imported = s.type === 'ImportDefaultSpecifier' ? 'default' : s.imported.name ?? s.imported.value
      imports.set(s.local.name, { source: node.source.value, export: imported })
    }
  }
  const table = new Map<string, BakerNames | Error>()
  for (const node of body) {
    if (node.type !== 'ExportNamedDeclaration' || node.declaration?.type !== 'VariableDeclaration') continue
    for (const d of node.declaration.declarations as Ast[]) {
      const obj = d.id.name === 'bakers' && d.init ? unwrap(d.init) : undefined
      if (obj?.type !== 'ObjectExpression') continue
      for (const p of obj.properties as Ast[]) {
        if (p.type !== 'Property' || p.computed) continue
        const name = String(p.key.name ?? p.key.value)
        // one entry in a form we don't read fails that model alone
        try {
          table.set(name, bakerNames(unwrap(p.value), imports))
        } catch (err) {
          table.set(name, new Error(`bakers.ts: ${name}: ${(err as Error).message}`))
        }
      }
    }
  }
  if (!table.size) throw new Error('bakers.ts has no `export const bakers = {…}`')
  return table
}

/**
 * The builders' sources, found without running them: where each baker's functions live (bakers.ts parsed, its specifiers
 * resolved the way the server's ssr environment would), and the hash of the files they are built from.
 */
export function bakerSources(server: ViteDevServer) {
  const ssr = server.environments.ssr
  const root = server.config.root
  const bakersFile = join(root, BAKERS)
  // kept by the sha1 of bakers.ts's text: it changes with every animal registered, and most requests see it unchanged
  let parsed: { sha: string; table: Map<string, BakerNames | Error>; refs: Map<string, Promise<{ build: FnRef; pack?: FnRef }>> } | undefined

  function table() {
    const text = readFileSync(bakersFile, 'utf8')
    const sha = sha1(text)
    if (parsed?.sha !== sha) parsed = { sha, table: parseBakers(text), refs: new Map() }
    return parsed
  }

  async function locate(n: Named): Promise<FnRef> {
    const hit = await ssr.pluginContainer.resolveId(n.source, bakersFile)
    if (!hit) throw new Error(`bakers.ts: cannot resolve ${n.source}`)
    return { url: `/${relative(root, hit.id)}`, export: n.export }
  }

  async function entry(name: string) {
    const t = table()
    const names = t.table.get(name)
    if (!names) throw new Error(`unknown baker ${name}`)
    if (names instanceof Error) throw names
    let p = t.refs.get(name)
    if (!p) {
      p = Promise.all([locate(names.build), names.pack && locate(names.pack)]).then(([build, pack]) => ({ build, pack }))
      t.refs.set(name, p)
      // a module that isn't there yet may be next time (another session is adding it)
      p.catch(() => t.refs.delete(name))
    }
    return p
  }

  /** The hash of every source file model `name` is built from (see the header), and those files. */
  async function sourceHash(name: string) {
    const e = await entry(name)
    const src = join(root, 'src')
    const files = new Set<string>()
    const seen = new Set<EnvironmentModuleNode>()
    // transformed, not run: a transform learns a module's imports (importedModules), and costs ms where loading cost seconds
    const walk = async (m: EnvironmentModuleNode) => {
      if (seen.has(m) || !m.file?.startsWith(src)) return
      seen.add(m)
      files.add(m.file)
      if (!m.transformResult) await ssr.transformRequest(m.url)
      await Promise.all([...m.importedModules].map(walk))
    }
    for (const ref of [e.build, e.pack]) {
      if (!ref) continue
      let m = await ssr.moduleGraph.getModuleByUrl(ref.url)
      if (!m?.transformResult) {
        await ssr.transformRequest(ref.url)
        m = await ssr.moduleGraph.getModuleByUrl(ref.url)
      }
      if (!m) throw new Error(`${ref.url} is not in the module graph`)
      await walk(m)
    }
    const h = createHash('sha1')
    for (const f of [...files].sort()) h.update(f).update(readFileSync(f))
    return { hash: h.digest('hex').slice(0, 12), files, entry: e }
  }

  return { names: () => [...table().table.keys()], sourceHash }
}

// ---- the cross-port lock ---------------------------------------------------------------------------------------------

const lockIsStale = (path: string) => {
  try {
    return Date.now() - statSync(path).mtimeMs > STALE_LOCK
  } catch {
    return true
  }
}

/** Takes the lock for `key` (`undefined` if another process holds it). The returned function lets go of it. */
function takeLock(dir: string, key: string): (() => void) | undefined {
  const path = join(dir, key)
  mkdirSync(dir, { recursive: true })
  try {
    mkdirSync(path)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    if (!lockIsStale(path)) return undefined
    // the holder died: move its lock aside (of two ports finding it stale together, one rename wins), then try again
    const gone = `${path}.${process.pid}.stale`
    try {
      renameSync(path, gone)
    } catch {
      return undefined
    }
    // what we moved may be one the other port retook a moment ago
    if (!lockIsStale(gone)) {
      try {
        if (!existsSync(path)) renameSync(gone, path)
      } catch {}
      return undefined
    }
    rmSync(gone, { recursive: true, force: true })
    return takeLock(dir, key)
  }
  // a build can run for minutes: the mtime shows the lock is alive
  const beat = setInterval(() => {
    const now = new Date()
    try {
      utimesSync(path, now, now)
    } catch {}
  }, HEARTBEAT)
  beat.unref()
  return () => {
    clearInterval(beat)
    rmSync(path, { recursive: true, force: true })
  }
}

/** Removes what's older than `maxAge` ms in `dir`: what a server killed in the middle of a build left. */
function sweep(dir: string, maxAge: number) {
  if (!existsSync(dir)) return
  for (const f of readdirSync(dir)) {
    try {
      if (Date.now() - statSync(join(dir, f)).mtimeMs > maxAge) rmSync(join(dir, f), { recursive: true, force: true })
    } catch {}
  }
}

/** The entry's bytes, or nothing if it isn't there (or went between looking and reading: another port pruned it). */
function readEntry(file: string) {
  try {
    return readFileSync(file)
  } catch {
    return undefined
  }
}

/** does the request's if-none-match name this entry's whole key (name, arguments, sources): all variants of a baker share a source
 * hash, so the hash alone would not tell them apart */
const hasEtag = (req: IncomingMessage, key: string) =>
  String(req.headers['if-none-match'] ?? '')
    .split(',')
    .some((t) => t.trim().replace(/^W\//, '') === `"${key}"`)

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

  // Builds run in worker threads (scripts/pinata-bake-worker.mjs), a few at once: run here, each one blocked the dev
  // server's thread for its whole length (vaca and jaguar over 20 s), and with other sessions editing other animals
  // the server was baking back to back, so opening any page — even one whose model was cached — took minutes.
  type Job = {
    key: string
    /** <name>-<args hash>: the part of the key that doesn't change with the sources */
    stem: string
    name: string
    args: unknown[]
    build: FnRef
    pack?: FnRef
    /** PRIO; a request for the same key that matters more raises it while the job waits */
    prio: number
    /** arrival order, kept when a job is queued again */
    seq: number
    queuedAt: number
    startedAt: number
    /** lets go of the key's lock; the job's owner calls it once the entry is on disk (or the build failed) */
    release?: () => void
    resolve: (b: Baked) => void
    reject: (e: Error) => void
  }
  /** a build's bytes: from our worker, or (`peer`) from the entry another port wrote while we waited */
  type Baked = { gz: Buffer; peer: boolean }
  const POOL = Math.max(2, Math.min(4, availableParallelism() - 2))
  /** each idle worker's way to take the next job */
  const idle: (() => void)[] = []
  const queue: Job[] = []
  const workers = new Set<Worker>()
  let closed = false
  let seq = 0

  /** The job to start next: the lowest priority number, the oldest within it. */
  function take() {
    let best = -1
    for (const [i, j] of queue.entries()) {
      const b = queue[best]
      if (!b || j.prio < b.prio || (j.prio === b.prio && j.seq < b.seq)) best = i
    }
    return best < 0 ? undefined : queue.splice(best, 1)[0]
  }

  function enqueue(server: ViteDevServer, job: Job) {
    queue.push(job)
    const wake = idle.pop() ?? (workers.size < POOL ? spawn(server) : undefined)
    wake?.()
  }

  /** The key is being built by another port: look for its entry until it lands, and build it ourselves if the other gives up. */
  function waitForPeer(server: ViteDevServer, job: Job) {
    const root = server.config.root
    const file = join(root, CACHE, `${job.key}.bin.gz`)
    const lock = join(root, LOCK, job.key)
    server.config.logger.info(`[pinata] waiting on another port's bake of ${job.key}`, { timestamp: true })
    const look = () => {
      if (closed) return job.reject(new Error('dev server closed'))
      const gz = readEntry(file)
      if (gz) return job.resolve({ gz, peer: true })
      // no entry and no live lock: the other port failed, or died
      if (!existsSync(lock) || lockIsStale(lock)) return enqueue(server, job)
      setTimeout(look, POLL).unref()
    }
    setTimeout(look, POLL).unref()
  }

  function spawn(server: ViteDevServer) {
    const w = new Worker(join(server.config.root, 'scripts/pinata-bake-worker.mjs'), {
      workerData: { root: server.config.root },
      resourceLimits: { maxOldGenerationSizeMb: 4096 },
    })
    w.unref()
    workers.add(w)
    let job: Job | undefined
    const next = () => {
      for (;;) {
        const j = (job = take())
        if (!j) return void idle.push(next)
        // the lock is taken here, not when the request arrives: a job waiting its turn behind a hundred others holds nothing
        try {
          const release = takeLock(join(server.config.root, LOCK), j.key)
          if (release) j.release = release
          else {
            // another port has it: this worker goes on to the next job, and the request waits for the entry
            job = undefined
            waitForPeer(server, j)
            continue
          }
          // another port may have built it while this job waited its turn: its lock is free again by then, and its entry is there
          const gz = readEntry(join(server.config.root, CACHE, `${j.key}.bin.gz`))
          if (gz) {
            j.release?.()
            j.release = undefined
            job = undefined
            server.config.logger.info(`[pinata] took another port's ${j.name}`, { timestamp: true })
            j.resolve({ gz, peer: true })
            continue
          }
        } catch (err) {
          job = undefined
          j.reject(err as Error)
          continue
        }
        j.startedAt = performance.now()
        server.config.logger.info(`[pinata] start ${j.name} (prio ${j.prio}, queued ${Math.round(j.startedAt - j.queuedAt)}ms)`, { timestamp: true })
        w.postMessage({ name: j.name, args: j.args, build: j.build, pack: j.pack })
        return
      }
    }
    w.on('message', (m: { bytes?: Uint8Array; import: number; build: number; error?: string }) => {
      if (!job) return
      const j = job
      job = undefined
      if (m.error) j.reject(new Error(m.error))
      else {
        const b = Buffer.from(m.bytes!.buffer, m.bytes!.byteOffset, m.bytes!.byteLength)
        const ms = (t: number) => Math.round(t)
        server.config.logger.info(
          `[pinata] baked ${j.name} in ${ms(performance.now() - j.startedAt)}ms (queued ${ms(j.startedAt - j.queuedAt)}ms, import ${ms(m.import)}ms, build ${ms(m.build)}ms, ${(b.length / 1e6).toFixed(1)} MB gzipped)`,
          { timestamp: true },
        )
        j.resolve({ gz: b, peer: false })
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

  /** Builds a model from its sources as they are on disk now, in a worker (or takes the other port's entry for it). */
  function bake(server: ViteDevServer, job: Omit<Job, 'resolve' | 'reject'>) {
    return new Promise<Baked>((resolve, reject) => enqueue(server, Object.assign(job, { resolve, reject })))
  }

  return {
    name: 'pinata-bake',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      const dir = join(root, CACHE)
      const tmp = join(root, TMP)
      const sources = bakerSources(server)
      // a restart (an edited config) makes a new server and plugin: this one's workers go with the old server
      server.httpServer?.once('close', () => {
        closed = true
        for (const w of workers) void w.terminate()
      })
      // entries from the old whole-tree key would never be read again
      if (existsSync(dir)) for (const f of readdirSync(dir)) if (!ENTRY.test(f)) rmSync(join(dir, f), { force: true })
      sweep(join(root, LOCK), STALE_LOCK)
      sweep(tmp, STALE_TMP)
      // an edited source is reloaded, so the module graph sourceHash walks follows its imports as they are now
      // (a write that replaces the file — sed -i, an editor's atomic save — can arrive as unlink and add)
      for (const event of ['add', 'change', 'unlink'] as const)
        server.watcher.on(event, (file) => {
          if (file.includes(SRC)) invalidate(server, [file])
        })

      /** Builds for a key, once at a time on this server; the job is kept so a later request can raise its priority. */
      const inflight = new Map<string, { job: Omit<Job, 'resolve' | 'reject'>; promise: Promise<{ gz: Buffer; stale: boolean }> }>()

      /** Drops the builds of older sources of this model and arguments from memory, and keeps `gz` as `key`'s. */
      const adopt = (stem: string, key: string, gz: Buffer) => {
        for (const k of [...memory.keys()]) if (k.startsWith(`${stem}-`)) forget(k)
        remember(key, gz)
      }

      /** Writes the entry whole (renamed into place, so another port never reads half of it), and the older builds of the model go. */
      function store(stem: string, key: string, gz: Buffer) {
        mkdirSync(dir, { recursive: true })
        mkdirSync(tmp, { recursive: true })
        const part = join(tmp, `${key}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`)
        try {
          writeFileSync(part, gz)
          renameSync(part, join(dir, `${key}.bin.gz`))
        } finally {
          rmSync(part, { force: true })
        }
        // one file per model and arguments: the builds from older sources go
        for (const f of readdirSync(dir)) if (f.startsWith(`${stem}-`) && f !== `${key}.bin.gz`) rmSync(join(dir, f), { force: true })
        adopt(stem, key, gz)
      }

      /** Builds `job`'s key and puts it in the cache, with the lock held to the end; `stale` if the sources changed during the build. */
      async function produce(job: Omit<Job, 'resolve' | 'reject'>, hash: string) {
        try {
          const built = await bake(server, job)
          if (built.peer) adopt(job.stem, job.key, built.gz)
          else {
            // a source edited during the build (or one whose imports changed) may or may not be in it: the caller builds again
            if ((await sources.sourceHash(job.name)).hash !== hash) return { gz: built.gz, stale: true }
            store(job.stem, job.key, built.gz)
          }
          return { gz: built.gz, stale: false }
        } finally {
          job.release?.()
        }
      }

      server.middlewares.use('/__pinata/bake', async (req, res) => {
        try {
          const url = new URL(req.url ?? '', 'http://x')
          const name = url.searchParams.get('name') ?? ''
          const rawArgs = url.searchParams.get('args') ?? '[]'
          const stem = `${name}-${sha1(rawArgs).slice(0, 8)}`
          // a page that now needs a model it had only asked for ahead of time: its build goes before the other prefetches
          if (url.searchParams.has('bump')) {
            for (const f of inflight.values()) if (f.job.stem === stem) f.job.prio = PRIO.page
            res.statusCode = 204
            res.end()
            return
          }
          const prio = req.headers['x-pinata-bake-priority'] === 'shoot' ? PRIO.shoot : url.searchParams.get('prio') === 'prefetch' ? PRIO.prefetch : PRIO.page
          let gz: Buffer | undefined
          let etag: string | undefined
          for (let attempt = 1; !gz; attempt++) {
            const { hash, entry } = await sources.sourceHash(name)
            const key = `${stem}-${hash}`
            const file = join(dir, `${key}.bin.gz`)
            // a page rechecking a model it has: no file read for an answer of "unchanged"
            if (hasEtag(req, key) && (memory.has(key) || existsSync(file))) {
              res.statusCode = 304
              res.setHeader('etag', `W/"${key}"`)
              res.setHeader('cache-control', 'no-store')
              res.setHeader('vary', 'accept-encoding')
              res.end()
              return
            }
            gz = memory.get(key) ?? readEntry(file)
            if (gz) {
              remember(key, gz)
              etag = `W/"${key}"`
              break
            }
            let f = inflight.get(key)
            if (f) f.job.prio = Math.min(f.job.prio, prio)
            else {
              const job = { key, stem, name, args: JSON.parse(rawArgs) as unknown[], ...entry, prio, seq: ++seq, queuedAt: performance.now(), startedAt: 0 }
              f = { job, promise: produce(job, hash).finally(() => inflight.delete(key)) }
              inflight.set(key, f)
            }
            const built = await f.promise
            if (built.stale) {
              if (attempt < 3) continue
              server.config.logger.warn(`[pinata] ${name}'s sources kept changing during the build; serving it uncached`, { timestamp: true })
              gz = built.gz
              break
            }
            gz = built.gz
            etag = `W/"${key}"`
          }
          res.setHeader('content-type', 'application/octet-stream')
          res.setHeader('cache-control', 'no-store')
          res.setHeader('vary', 'accept-encoding')
          if (etag) res.setHeader('etag', etag)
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
