// PROTOTYPE — the garden stage: parade (walking a loop) or line-up (walking in place, orbitable), with live stats.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { animals, type Blueprint } from './blueprints'
import { Animal, type Motion } from './Animal'
import type { Kit } from './styles'
import s from './Stage.module.css'

type Mode = 'parade' | 'lineup'
type Stats = Record<string, { meshes: number; tris: number }>

function Walker({ bp, kit, index, mode, speed, onStats }: { bp: Blueprint; kit: Kit; index: number; mode: Mode; speed: number; onStats: (k: string, v: Stats[string]) => void }) {
  const g = useRef<THREE.Group>(null)
  const motion = useRef<Motion>({ speed })
  const angle = useRef((index / animals.length) * Math.PI * 2)
  motion.current.speed = speed

  useEffect(() => {
    // count what this animal costs to draw
    const t = setTimeout(() => {
      let meshes = 0
      let tris = 0
      g.current?.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        meshes++
        const geo = m.geometry
        tris += (geo.index ? geo.index.count : geo.attributes.position!.count) / 3
      })
      onStats(bp.key, { meshes, tris: Math.round(tris) })
    }, 300)
    return () => clearTimeout(t)
  }, [bp, kit])

  useFrame((_, dt) => {
    const o = g.current
    if (!o) return
    if (mode === 'parade') {
      const R = 3.2
      angle.current += (Math.min(dt, 0.1) * speed * 0.9) / R
      const a = angle.current
      o.position.set(Math.cos(a) * R, 0, Math.sin(a) * R)
      o.rotation.y = -a // face along the loop (counter-clockwise tangent)
    } else {
      o.position.set((index - (animals.length - 1) / 2) * 1.35 + 1.3, 0, 0)
      o.rotation.y = 0.5
    }
  })

  return (
    <group ref={g}>
      <Animal bp={bp} kit={kit} motion={motion} />
    </group>
  )
}

function Garden() {
  const flowers = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2 + (i % 3) * 0.05
        const r = 5.4 + (i % 4) * 0.35
        return { p: [Math.cos(a) * r, 0, Math.sin(a) * r] as [number, number, number], c: ['#f7a01e', '#f2441d', '#e4007c', '#f7c51e'][i % 4]! }
      }),
    [],
  )
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[9, 64]} />
        <meshStandardMaterial color="#6cc26a" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.005} receiveShadow>
        <ringGeometry args={[2.7, 3.7, 64]} />
        <meshStandardMaterial color="#d9b77a" roughness={1} />
      </mesh>
      {flowers.map((f, i) => (
        <group key={i} position={f.p}>
          <mesh position-y={0.18} castShadow>
            <cylinderGeometry args={[0.015, 0.015, 0.36, 4]} />
            <meshStandardMaterial color="#2f7d3a" />
          </mesh>
          <mesh position-y={0.4} castShadow>
            <icosahedronGeometry args={[0.1, 0]} />
            <meshStandardMaterial color={f.c} flatShading />
          </mesh>
        </group>
      ))}
    </>
  )
}

export function Stage({ kit }: { kit: Kit }) {
  const [mode, setMode] = useState<Mode>('lineup')
  const [speed, setSpeed] = useState(1)
  const [stats, setStats] = useState<Stats>({})
  const onStats = (k: string, v: Stats[string]) => setStats((st) => ({ ...st, [k]: v }))
  const total = Object.values(stats).reduce((a, b) => ({ meshes: a.meshes + b.meshes, tris: a.tris + b.tris }), { meshes: 0, tris: 0 })

  return (
    <div className={s.page}>
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ position: mode === 'lineup' ? [0.4, 2, 6.2] : [0, 6.5, 9], fov: 40 }} key={mode}>
        <color attach="background" args={['#aee3ff']} />
        <fog attach="fog" args={['#aee3ff', 14, 30]} />
        <hemisphereLight args={['#ffffff', '#6cc26a', 0.9]} />
        <directionalLight position={[4, 8, 5]} intensity={2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} />
        <Garden />
        {animals.map((bp, i) => (
          <Walker key={`${kit.key}-${bp.key}`} bp={bp} kit={kit} index={i} mode={mode} speed={speed} onStats={onStats} />
        ))}
        <OrbitControls target={mode === 'lineup' ? [0.4, 0.6, 0] : [0, 0.6, 0]} maxPolarAngle={Math.PI / 2.1} enableDamping />
      </Canvas>

      <aside className={s.panel}>
        <h1>
          {kit.key} · {kit.name}
        </h1>
        <p>{kit.idea}</p>
        <div className={s.row}>
          <button type="button" aria-pressed={mode === 'lineup'} onClick={() => setMode('lineup')}>
            Line-up
          </button>
          <button type="button" aria-pressed={mode === 'parade'} onClick={() => setMode('parade')}>
            Parade
          </button>
        </div>
        <label className={s.speed}>
          Speed {speed.toFixed(2)} {speed === 0 ? '(idle)' : speed > 1.4 ? '(run)' : '(walk)'}
          <input type="range" min={0} max={2} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
        </label>
        {/* PROTOTYPE: what each animal costs to draw */}
        <table>
          <thead>
            <tr>
              <th>Animal</th>
              <th>Meshes</th>
              <th>Triangles</th>
            </tr>
          </thead>
          <tbody>
            {animals.map((a) => (
              <tr key={a.key}>
                <td>
                  {a.name} <small>{a.kind}</small>
                </td>
                <td>{stats[a.key]?.meshes ?? '…'}</td>
                <td>{stats[a.key]?.tris?.toLocaleString() ?? '…'}</td>
              </tr>
            ))}
            <tr>
              <td>Total</td>
              <td>{total.meshes}</td>
              <td>{total.tris.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
        <p className={s.hint}>Drag to orbit · scroll to zoom</p>
      </aside>
    </div>
  )
}
