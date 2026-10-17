// PROTOTYPE — papel-picado confetti, thrown when a piñata moves in. (Round 2's monarca lived here too; every visitor
// is visitors.tsx now.)
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// ── confetti ───────────────────────────────────────────────────────────────────────────────────────────────────────

const PIECES = 220
const CONFETTI = ['#e8488a', '#f5c22b', '#22b3b0', '#f28c1b', '#8e5bd6', '#ffffff']

/** Papel-picado confetti: `burst(at)` throws a shower of paper squares that tumble down and fade. */
export function useConfetti() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.07), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), PIECES)
    const c = new THREE.Color()
    for (let i = 0; i < PIECES; i++) m.setColorAt(i, c.set(CONFETTI[i % CONFETTI.length]!))
    m.frustumCulled = false
    return m
  }, [])
  const parts = useMemo(
    () => Array.from({ length: PIECES }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), spin: new THREE.Vector3(), life: 0 })),
    [],
  )
  const burst = (at: THREE.Vector3) => {
    for (const q of parts) {
      q.p.copy(at).add(new THREE.Vector3(0, 0.4, 0))
      const a = Math.random() * Math.PI * 2
      const up = 2.5 + Math.random() * 3
      const out = 0.8 + Math.random() * 2.2
      q.v.set(Math.cos(a) * out, up, Math.sin(a) * out)
      q.spin.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5)
      q.life = 3 + Math.random() * 1.5
    }
  }
  return { burst, mesh, parts }
}
export type ConfettiHandle = ReturnType<typeof useConfetti>

export function Confetti({ c: { mesh, parts } }: { c: ConfettiHandle }) {
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const qn = useMemo(() => new THREE.Quaternion(), [])
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), [])
  const zero = useMemo(() => new THREE.Vector3(0, 0, 0), [])
  useFrame((_, raw) => {
    // nothing in the air: no draw at all (a visible mesh keeps its program), and no matrices to write or upload
    if (!parts.some((q) => q.life > 0)) {
      mesh.count = 0
      return
    }
    mesh.count = PIECES
    const dt = Math.min(raw, 0.05)
    parts.forEach((q, i) => {
      if (q.life > 0) {
        q.life -= dt
        q.v.y -= 4 * dt
        q.v.multiplyScalar(1 - 1.6 * dt)
        q.v.y = Math.max(q.v.y, -1.1) // paper flutters down slowly
        q.p.addScaledVector(q.v, dt)
        q.r.x += q.spin.x * dt
        q.r.y += q.spin.y * dt
        q.r.z += q.spin.z * dt
      }
      m4.compose(q.p, qn.setFromEuler(q.r), q.life > 0 ? one : zero)
      mesh.setMatrixAt(i, m4)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} raycast={() => null} />
}
