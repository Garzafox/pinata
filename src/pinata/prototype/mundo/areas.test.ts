import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AREA, Areas, FADE, areaOf } from './areas.ts'

test('a point belongs to its AREA-metre square, negative sides included', () => {
  assert.equal(areaOf(0, 0), '0,0')
  assert.equal(areaOf(AREA - 0.01, 5), '0,0')
  assert.equal(areaOf(-1, -1), '-1,-1')
})

test('reputation is per kind and per area, and kept within ±100', () => {
  const a = new Areas()
  a.add('conejo', 10, 10, 30)
  a.add('conejo', 10, 10, 90)
  assert.equal(a.get('conejo', 20, 20), 100)
  assert.equal(a.get('gallo', 20, 20), 0)
  assert.equal(a.get('conejo', 200, 20), 0)
  a.add('gallo', 10, 10, -250)
  assert.equal(a.get('gallo', 10, 10), -100)
})

test('a day fades it toward 0, and tiny ones are dropped', () => {
  const a = new Areas()
  a.add('venado', 0, 0, 50)
  a.fadeDay()
  assert.ok(Math.abs(a.get('venado', 0, 0) - 50 * (1 - FADE)) < 1e-9)
  a.fadeDay(30)
  assert.equal(a.get('venado', 0, 0), 0)
  assert.equal(a.rep.size, 0)
})

test('it saves and loads, dropping what is malformed', () => {
  const a = new Areas()
  a.add('conejo', 0, 0, 20)
  const b = Areas.from(JSON.parse(JSON.stringify(a)))
  assert.equal(b.get('conejo', 0, 0), 20)
  const c = Areas.from({ 'x,y': { conejo: 5 }, '1,2': { gallo: 'a', venado: 400 } })
  assert.equal(c.rep.size, 1)
  assert.equal(c.get('venado', AREA + 1, 2 * AREA + 1), 100)
})
