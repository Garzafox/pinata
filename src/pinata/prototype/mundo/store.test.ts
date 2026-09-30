import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Saver, memoryStore, browserStore, type Store } from './store.ts'

test('the memory store keeps copies, not the objects handed to it', async () => {
  const s = memoryStore()
  const v = { n: 1 }
  await s.set('a', v)
  v.n = 2
  assert.deepEqual(await s.get('a'), { n: 1 })
  await s.clear()
  assert.equal(await s.get('a'), undefined)
})

test('the saver writes nothing until its interval, then the latest of each part', async () => {
  const s = memoryStore()
  const saver = new Saver(s, 3)
  saver.put('bag', { bellota: 1 })
  saver.put('bag', { bellota: 2 })
  saver.put('day', 4)
  assert.equal(saver.tick(1), null)
  assert.equal(s.data.size, 0)
  await saver.tick(2.5)
  assert.deepEqual(await s.get('bag'), { bellota: 2 })
  assert.equal(await s.get('day'), 4)
  assert.equal(saver.pending.size, 0)
})

test('with nothing pending the interval writes nothing', () => {
  const saver = new Saver(memoryStore(), 3)
  assert.equal(saver.tick(10), null)
})

test('flush writes at once', async () => {
  const s = memoryStore()
  const saver = new Saver(s, 3)
  saver.put('deck', [])
  await saver.flush()
  assert.deepEqual(await s.get('deck'), [])
})

test('a part that fails to write is kept for the next batch, unless a newer value replaced it', async () => {
  const good = memoryStore()
  let refuse = true
  const flaky: Store = { get: good.get, clear: good.clear, set: async (k, v) => (refuse && k === 'bag' ? Promise.reject(new Error('quota')) : good.set(k, v)) }
  const saver = new Saver(flaky, 3)
  saver.put('bag', { bellota: 1 })
  saver.put('day', 2)
  await assert.rejects(saver.flush())
  assert.equal(await good.get('day'), 2)
  assert.deepEqual(saver.pending.get('bag'), { bellota: 1 })
  refuse = false
  await saver.flush()
  assert.deepEqual(await good.get('bag'), { bellota: 1 })
  refuse = true
  saver.put('bag', { bellota: 5 })
  const failing = saver.flush()
  saver.put('bag', { bellota: 6 })
  await assert.rejects(failing)
  assert.deepEqual(saver.pending.get('bag'), { bellota: 6 })
})

test('a browser that refuses IndexedDB keeps the game in memory', async () => {
  const g = globalThis as { indexedDB?: unknown }
  const had = g.indexedDB
  g.indexedDB = {
    open: () => {
      const req: { error?: Error; onerror?: () => void; onsuccess?: () => void; onupgradeneeded?: () => void } = {}
      setTimeout(() => {
        req.error = new Error('refused')
        req.onerror?.()
      })
      return req
    },
  }
  const warn = console.warn
  console.warn = () => {}
  try {
    const s = browserStore('test')
    await s.set('bag', { tuna: 1 })
    assert.deepEqual(await s.get('bag'), { tuna: 1 })
  } finally {
    console.warn = warn
    g.indexedDB = had
  }
})

test('a stopped saver drops what is pending and writes nothing more', async () => {
  const s = memoryStore()
  const saver = new Saver(s, 3)
  saver.put('bag', { bellota: 1 })
  saver.stop()
  saver.put('bag', { bellota: 2 })
  assert.equal(saver.tick(10), null)
  await saver.flush()
  assert.equal(s.data.size, 0)
})
