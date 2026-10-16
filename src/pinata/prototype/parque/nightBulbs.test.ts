import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms.ts'
import { BULB_LOOKS, gateByDay, mergeBulbs, sampleBulbs } from './night/bulbs.ts'
import { CASCADE } from './night/noche.ts'

const crown = () => ({ geometry: new THREE.SphereGeometry(3, 48, 24).translate(0, 5, 0), material: new THREE.MeshStandardMaterial() })
const trunk = () => {
  const material = new THREE.MeshStandardMaterial()
  material.customProgramCacheKey = () => 'paper-tiles-trunk'
  return { geometry: new THREE.CylinderGeometry(0.3, 0.3, 2, 8).translate(0, 1, 0), material }
}

test('sampleBulbs: on the crown surface (pushed 0.25 m outside the strands) only, never on the tile-mosaic wood', () => {
  const b = sampleBulbs([trunk(), crown()], BULB_LOOKS.C, 1)
  for (let i = 0; i < b.count; i++) {
    const p = new THREE.Vector3().fromArray(b.positions, i * 3)
    assert.ok(Math.abs(p.distanceTo(new THREE.Vector3(0, 5, 0)) - 3.25) < 0.1, `bulb ${i} at ${p.toArray()}`)
  }
})

test('sampleBulbs: about perM2 bulbs a square metre of crown', () => {
  const b = sampleBulbs([crown()], BULB_LOOKS.B, 1)
  const want = 4 * Math.PI * 9 * BULB_LOOKS.B.perM2
  assert.ok(Math.abs(b.count - want) / want < 0.05, `${b.count} vs ${want}`)
})

test('sampleBulbs: the same seed, the same bulbs; another seed, others', () => {
  const a = sampleBulbs([crown()], BULB_LOOKS.C, 3)
  assert.deepEqual(a.positions, sampleBulbs([crown()], BULB_LOOKS.C, 3).positions)
  assert.notDeepEqual(a.positions, sampleBulbs([crown()], BULB_LOOKS.C, 4).positions)
})

test('mergeBulbs: keeps every bulb in order', () => {
  const a = sampleBulbs([crown()], BULB_LOOKS.C, 1)
  const b = sampleBulbs([crown()], BULB_LOOKS.C, 2)
  const m = mergeBulbs([a, b])
  assert.equal(m.count, a.count + b.count)
  assert.deepEqual(Array.from(m.positions.slice(a.count * 3, a.count * 3 + 3)), Array.from(b.positions.slice(0, 3)))
})

test('gateByDay: drawn until it has been drawn once (so it compiles), then hidden until the cascade is near', () => {
  const was = CIELO.uniforms.uNight.value
  try {
    const layer = new THREE.Points()
    const update = gateByDay(layer)
    gateByDay(layer) // (a useMemo run twice by StrictMode: the second call's onAfterRender is the one in place)
    CIELO.uniforms.uNight.value = 0
    update()
    assert.equal(layer.visible, true, 'never hidden before its first draw')
    layer.onAfterRender({} as never, {} as never, {} as never, {} as never, {} as never, {} as never)
    update()
    assert.equal(layer.visible, false, 'hidden by day once drawn')
    CIELO.uniforms.uNight.value = CASCADE.start - 0.02
    update()
    assert.equal(layer.visible, false)
    CIELO.uniforms.uNight.value = CASCADE.start - 0.01
    update()
    assert.equal(layer.visible, true, 'back just before the first light can switch on')
    CIELO.uniforms.uNight.value = 1
    update()
    assert.equal(layer.visible, true)
  } finally {
    CIELO.uniforms.uNight.value = was
  }
})
