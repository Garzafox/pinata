import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { refcount } from './share.ts'

test('free runs once, after the grace, when the last holder lets go', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let freed = 0
  const r = refcount(() => freed++, 2000)
  r.acquire()
  r.acquire()
  assert.equal(r.users, 2)
  r.release()
  mock.timers.tick(5000)
  assert.equal(freed, 0, 'one holder is left')
  r.release()
  assert.equal(r.users, 0)
  mock.timers.tick(1999)
  assert.equal(freed, 0, 'still within the grace')
  mock.timers.tick(1)
  assert.equal(freed, 1)
  mock.timers.tick(10000)
  assert.equal(freed, 1, 'only once')
  mock.timers.reset()
})

test('an acquire within the grace cancels the free', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let freed = 0
  const r = refcount(() => freed++, 2000)
  r.acquire()
  r.release()
  mock.timers.tick(1500)
  r.acquire()
  mock.timers.tick(10000)
  assert.equal(freed, 0)
  r.release()
  mock.timers.tick(2000)
  assert.equal(freed, 1)
  mock.timers.reset()
})

test('a release with no holder is harmless', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let freed = 0
  const r = refcount(() => freed++, 2000)
  r.release()
  r.release()
  assert.equal(r.users, 0)
  mock.timers.tick(5000)
  assert.equal(freed, 0, 'nothing was held, nothing to free')
  r.acquire()
  assert.equal(r.users, 1, 'the stray releases did not bank credit')
  r.release()
  r.release()
  mock.timers.tick(2000)
  assert.equal(freed, 1)
  mock.timers.reset()
})
