// PROTOTYPE — the blank cards lying about the park: each stands over the ground, turns and glows, and the nearest one
// off the screen has a mark at the screen's edge.
import { useEffect, useMemo, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import { edgeMark, markInsets } from './cardMark'
import { foodPiece } from './foodPieces'
import type { FaunaGame } from './faunaGame'

const CARD_SHOWN = 80
export const CARD_MARKED = 40
const CAP = 32
const CARD = { width: 0.5, height: 0.75, up: 1.05, bob: 0.06, spin: 1.2 }
const GLOW = { size: 2.2, behind: 0.45 }

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, 'rgba(255, 250, 215, 1)')
  fade.addColorStop(0.35, 'rgba(255, 214, 80, 0.7)')
  fade.addColorStop(1, 'rgba(255, 190, 40, 0)')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const m = new THREE.InstancedMesh(geometry, material, CAP)
  m.frustumCulled = false
  m.count = 0
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return m
}

export function CardsView({ game, gardener, ground, mark }: { game: FaunaGame; gardener: GardenerState; ground: (x: number, z: number) => number; mark: RefObject<HTMLDivElement | null> }) {
  const { card, glow } = useMemo(() => {
    const map = (foodPiece('carta').material as THREE.MeshStandardMaterial).map
    const front = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })
    const halo = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, fog: false })
    return { card: instanced(new THREE.PlaneGeometry(CARD.width, CARD.height), front), glow: instanced(new THREE.PlaneGeometry(GLOW.size, GLOW.size), halo) }
  }, [])
  useEffect(
    () => () => {
      for (const m of [card, glow]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
        m.dispose()
      }
    },
    [card, glow],
  )
  const scratch = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), up: new THREE.Vector3(0, 1, 0), v: new THREE.Vector3() }), [])

  useFrame(({ camera, size, clock }) => {
    const { m, q, p, s, up, v } = scratch
    const g = gardener.pos
    const t = clock.elapsedTime
    const eye = camera as THREE.PerspectiveCamera
    const tan = Math.tan((eye.fov * Math.PI) / 360) / eye.zoom
    const insets = markInsets(size.width, size.height, matchMedia('(pointer: coarse)').matches)
    let n = 0
    let nearest = CARD_MARKED
    let shown: ReturnType<typeof edgeMark> = null
    for (const c of game.pickups.cards()) {
      const d = Math.hypot(c.x - g.x, c.z - g.z)
      if (d > CARD_SHOWN || n >= CAP || game.feeding.hidden.has(c.id)) continue
      const phase = c.x + c.z
      const y = ground(c.x, c.z) + CARD.up + Math.sin(t * 2 + phase) * CARD.bob
      card.setMatrixAt(n, m.compose(p.set(c.x, y, c.z), q.setFromAxisAngle(up, t * CARD.spin + phase), s))
      v.copy(eye.position).sub(p).normalize()
      glow.setMatrixAt(n, m.compose(p.addScaledVector(v, -GLOW.behind), eye.quaternion, s))
      n++
      if (d > nearest) continue
      v.set(c.x, y, c.z).applyMatrix4(eye.matrixWorldInverse)
      const at = edgeMark(v, tan, size.width, size.height, insets)
      if (at) {
        nearest = d
        shown = at
      }
    }
    for (const mesh of [card, glow]) {
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    }
    const el = mark.current
    if (!el) return
    el.hidden = !shown
    if (!shown) return
    el.style.transform = `translate(${shown.x}px, ${shown.y}px)`
    el.style.setProperty('--to', `${shown.angle}rad`)
  })

  return (
    <group userData={{ perf: 'pieces' }}>
      <primitive object={card} />
      <primitive object={glow} />
    </group>
  )
}
