import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from './kinds.ts'
import { MEMORY, Population, RING } from './population.ts'
import { rng } from './rng.ts'
import type { Ground } from './population.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const pop = () => new Population({ kinds: Object.values(KINDS), cap: 15, ...RING }, rng(2))

test('one the gardener dealt with is remembered when it goes; an untouched one is forgotten', () => {
  const p = pop()
  const fed = p.add(KINDS.conejo, { x: 40, z: 0 })
  fed.touched = true
  fed.trust = 35
  p.add(KINDS.gallo, { x: 40, z: 5 })
  p.update(500, 0, meadow)
  assert.equal(p.wilds.length, 0)
  assert.deepEqual([...p.memory.keys()], [fed.id])
})

test('back in its ring, it returns at its home as the same individual', () => {
  const p = pop()
  const fed = p.add(KINDS.venado, { x: 40, z: 0 }, { x: 40, z: 0 })
  fed.touched = true
  fed.trust = 60
  const genes = fed.genes
  p.update(500, 0, meadow)
  p.update(0, 0, meadow)
  const back = p.wilds.find((w) => w.id === fed.id)
  assert.ok(back)
  assert.equal(back.trust, 60)
  assert.equal(back.genes, genes)
  assert.equal(back.sex, fed.sex)
  assert.deepEqual([back.x, back.z], [40, 0])
  assert.equal(p.memory.size, 0)
})

test("it waits until its home is in the ring, not under the gardener's feet", () => {
  const p = pop()
  const fed = p.add(KINDS.conejo, { x: 40, z: 0 }, { x: 40, z: 0 })
  fed.touched = true
  p.update(500, 0, meadow)
  p.update(40, 0, meadow)
  assert.equal(p.wilds.length, 0)
})

test('the oldest are forgotten past MEMORY, and a save brings them back with new ids past theirs', () => {
  const p = pop()
  for (let i = 0; i < MEMORY + 5; i++) {
    const w = p.add(KINDS.conejo, { x: 40, z: i })
    w.touched = true
    p.remember(w)
  }
  assert.equal(p.memory.size, MEMORY)
  assert.ok(!p.memory.has(1))
  const q = pop()
  q.restoreMemory([...p.memory.values()])
  assert.equal(q.memory.size, MEMORY)
  assert.ok(q.add(KINDS.gallo, { x: 0, z: 0 }).id > MEMORY + 5)
})
