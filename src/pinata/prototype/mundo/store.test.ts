import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Saver, memoryStore } from './store.ts'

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
