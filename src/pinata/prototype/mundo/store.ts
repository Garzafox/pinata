// PROTOTYPE — where the game is saved (docs/pinata-logic-and-behaviour.md, decision 39): a key-value Store, IndexedDB
// in the browser (asynchronous, roomy, holds plain objects as they are) through a small wrapper of our own, or kept in
// memory (tests, and browsers where IndexedDB is refused). The Saver batches writes: parts of the save are handed to it
// as they change and written together every EVERY seconds, not on every change.
export interface Store {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
  clear(): Promise<void>
}

export function memoryStore(): Store & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>()
  return {
    data,
    get: async (key) => structuredClone(data.get(key)),
    set: async (key, value) => void data.set(key, structuredClone(value)),
    clear: async () => data.clear(),
  }
}

const OBJECTS = 'save'

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

/** an IndexedDB database of one object store, opened once on first use */
export function idbStore(name: string): Store {
  let db: Promise<IDBDatabase> | null = null
  const open = () => {
    db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(OBJECTS)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    }).catch((e: unknown) => {
      db = null
      throw e
    })
    return db
  }
  const objects = async (mode: IDBTransactionMode) => (await open()).transaction(OBJECTS, mode).objectStore(OBJECTS)
  return {
    get: async (key) => done((await objects('readonly')).get(key)),
    set: async (key, value) => void (await done((await objects('readwrite')).put(value, key))),
    clear: async () => void (await done((await objects('readwrite')).clear())),
  }
}

/** IndexedDB where the browser allows it; memory where it has none, or refuses it (a private window, blocked storage):
 * the first use tries IndexedDB and keeps to memory for the session if that fails */
export function browserStore(name: string): Store {
  if (typeof indexedDB === 'undefined') return memoryStore()
  const idb = idbStore(name)
  let chosen: Promise<Store> | null = null
  const pick = () =>
    (chosen ??= idb.get('meta').then(
      () => idb,
      (e: unknown) => {
        console.warn('IndexedDB refused; the game is kept in memory only', e)
        return memoryStore()
      },
    ))
  return {
    get: async (key) => (await pick()).get(key),
    set: async (key, value) => (await pick()).set(key, value),
    clear: async () => (await pick()).clear(),
  }
}

/** s between batched writes */
export const EVERY = 3

export class Saver {
  readonly store: Store
  readonly every: number
  pending = new Map<string, unknown>()
  since = 0
  /** stopped (a reset is under way): nothing more is kept or written */
  stopped = false

  constructor(store: Store, every = EVERY) {
    this.store = store
    this.every = every
  }

  /** stops saving for good (the game is being reset): what's pending is dropped and later puts, ticks and flushes do nothing */
  stop() {
    this.stopped = true
    this.pending.clear()
  }

  /** a part of the save changed: it's written with the next batch (the latest value wins) */
  put(key: string, value: unknown) {
    if (this.stopped) return
    this.pending.set(key, value)
  }

  /** once a frame: writes the batch when EVERY seconds have passed since the last */
  tick(dt: number): Promise<void> | null {
    if (this.stopped) return null
    this.since += dt
    if (this.since < this.every || !this.pending.size) return null
    return this.flush()
  }

  /** writes everything pending now; a part that fails to write is kept for the next batch (unless a newer value has
   * replaced it meanwhile), and the flush rejects so the caller can say so */
  async flush(): Promise<void> {
    if (this.stopped) return
    this.since = 0
    const batch = [...this.pending]
    this.pending.clear()
    const results = await Promise.allSettled(batch.map(([k, v]) => this.store.set(k, v)))
    let failed = 0
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') return
      failed++
      const [k, v] = batch[i]!
      if (!this.pending.has(k)) this.pending.set(k, v)
    })
    if (failed) throw new Error(`${failed} part(s) of the save failed to write; kept for the next batch`)
  }
}
