// PROTOTYPE — the Vestidor (docs/superpowers/specs/2026-09-26-character-builder-design.md): the gardener, dressed in
// the outfit being made, on a slowly turning plinth. This first version only shows it; the wardrobe controls come next.
import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { AnimControls } from '../paper/AnimPanel'
import { Dressed } from './Dressed'
import type { Outfit } from './outfit'
import s from './Vestidor.module.css'

export function VestidorStage({ outfit, shot }: { outfit: Outfit; shot: boolean }) {
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: 0, clip: 'idle', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [])
  return (
    <div className={s.page} style={shot ? { gridTemplateColumns: '1fr', gridTemplateRows: '1fr' } : undefined}>
      <div className={s.stage}>
        <Canvas flat dpr={[1, 2]} camera={{ position: [3.2, 1.5, 1.6], fov: 30, near: 0.05, far: 50 }}>
          <color attach="background" args={['#f6d9c4']} />
          <ambientLight intensity={0.6} />
          <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
          <directionalLight position={[4, 6, 3]} intensity={2.1} />
          <Dressed outfit={outfit} anim={anim} freeze={shot} />
          <OrbitControls target={[0, 0.95, 0]} enablePan={false} minDistance={1.2} maxDistance={6} />
        </Canvas>
      </div>
      {!shot && <aside className={s.panel} aria-label="Vestidor" />}
    </div>
  )
}
