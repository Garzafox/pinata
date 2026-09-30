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
    db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(OBJECTS)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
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

/** IndexedDB where the browser allows it, memory otherwise */
export function browserStore(name: string): Store {
  return typeof indexedDB === 'undefined' ? memoryStore() : idbStore(name)
}

/** s between batched writes */
export const EVERY = 3

export class Saver {
  readonly store: Store
  readonly every: number
  pending = new Map<string, unknown>()
  since = 0

  constructor(store: Store, every = EVERY) {
    this.store = store
    this.every = every
  }

  /** a part of the save changed: it's written with the next batch (the latest value wins) */
  put(key: string, value: unknown) {
    this.pending.set(key, value)
  }

  /** once a frame: writes the batch when EVERY seconds have passed since the last */
  tick(dt: number): Promise<void> | null {
    this.since += dt
    if (this.since < this.every || !this.pending.size) return null
    return this.flush()
  }

  /** writes everything pending now */
  async flush(): Promise<void> {
    this.since = 0
    const batch = [...this.pending]
    this.pending.clear()
    await Promise.all(batch.map(([k, v]) => this.store.set(k, v)))
  }
}
