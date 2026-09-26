// PROTOTYPE — variant A, "Piezas en cuadrícula": Stardew / Animal Crossing / Viva Piñata building. A 20 × 20 m plot of
// 1 m tiles on the park's lawn; ready-made paper pieces snap onto tiles (R turns them), and the ground itself can be dug
// (down to the water table: a pond), raised into a mound or flattened again. The burro wanders between the pieces
// and prefers the feeder and the flower beds.
import { type ReactNode, useMemo, useRef, useState } from 'react'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Counts, Hint, Horizon, Lights, Wanderer, useHotkeys } from './common'
import s from './Jardin.module.css'

const N = 20
const HALF = N / 2
const WATER = -0.35
const tileToWorld = (t: number) => t - HALF

interface PieceDef {
  key: string
  name: string
  w: number
  d: number
  color: string
  /** drawn with its footprint's corner at the origin, along +x (w) and +z (d) */
  draw: () => ReactNode
}

const flower = (x: number, z: number, c = '#f28c1b') => (
  <mesh key={`${x},${z}`} position={[x, 0.42, z]}>
    <icosahedronGeometry args={[0.13, 0]} />
    <meshLambertMaterial color={c} flatShading />
  </mesh>
)

const PIECES: PieceDef[] = [
  {
    key: 'cempasuchil', name: 'Cempasúchil', w: 1, d: 1, color: '#f28c1b',
    draw: () => (
      <group position={[0.5, 0, 0.5]}>
        <mesh position={[0, 0.17, 0]}>
          <boxGeometry args={[0.9, 0.34, 0.9]} />
          <meshLambertMaterial color="#c0643a" />
        </mesh>
        {flower(-0.22, -0.22)}
        {flower(0.22, -0.2)}
        {flower(0, 0.02, '#f5c22b')}
        {flower(-0.2, 0.24)}
        {flower(0.23, 0.22)}
      </group>
    ),
  },
  {
    key: 'arbol', name: 'Árbol', w: 1, d: 1, color: '#4f9a3f',
    draw: () => (
      <group position={[0.5, 0, 0.5]}>
        <mesh position={[0, 0.6, 0]}>
          <cylinderGeometry args={[0.1, 0.14, 1.2, 6]} />
          <meshLambertMaterial color="#8f6034" />
        </mesh>
        <mesh position={[0, 1.7, 0]}>
          <icosahedronGeometry args={[0.85, 0]} />
          <meshLambertMaterial color="#4f9a3f" flatShading />
        </mesh>
        <mesh position={[0.1, 2.35, 0.05]}>
          <icosahedronGeometry args={[0.55, 0]} />
          <meshLambertMaterial color="#62ad4d" flatShading />
        </mesh>
      </group>
    ),
  },
  {
    key: 'nopal', name: 'Nopal', w: 1, d: 1, color: '#5d9a47',
    draw: () => (
      <group position={[0.5, 0, 0.5]}>
        {([[0, 0.4, 0, 0], [0.22, 0.85, 0, -0.5], [-0.2, 0.9, 0, 0.45]] as const).map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} rotation-z={r} scale={[0.28, 0.38, 0.08]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshLambertMaterial color="#5d9a47" flatShading />
          </mesh>
        ))}
        <mesh position={[0.24, 1.25, 0]}>
          <icosahedronGeometry args={[0.07, 0]} />
          <meshLambertMaterial color="#e8488a" />
        </mesh>
      </group>
    ),
  },
  {
    key: 'cerca', name: 'Cerca', w: 1, d: 1, color: '#e8488a',
    draw: () => (
      <group position={[0, 0, 0.5]}>
        {[0.08, 0.92].map((x) => (
          <mesh key={x} position={[x, 0.4, 0]}>
            <boxGeometry args={[0.12, 0.8, 0.12]} />
            <meshLambertMaterial color="#d63b7a" />
          </mesh>
        ))}
        {[0.3, 0.6].map((y) => (
          <mesh key={y} position={[0.5, y, 0]}>
            <boxGeometry args={[1, 0.1, 0.06]} />
            <meshLambertMaterial color="#e8488a" />
          </mesh>
        ))}
      </group>
    ),
  },
  {
    key: 'casita', name: 'Casita', w: 2, d: 2, color: '#e8488a',
    draw: () => (
      <group position={[1, 0, 1]}>
        <mesh position={[0, 0.7, 0]}>
          <boxGeometry args={[1.8, 1.4, 1.8]} />
          <meshLambertMaterial color="#e8488a" />
        </mesh>
        <mesh position={[0, 1.85, 0]} rotation-y={Math.PI / 4}>
          <coneGeometry args={[1.5, 0.9, 4]} />
          <meshLambertMaterial color="#f5c22b" flatShading />
        </mesh>
        <mesh position={[0, 0.5, 0.91]}>
          <boxGeometry args={[0.5, 1, 0.04]} />
          <meshLambertMaterial color="#22b3b0" />
        </mesh>
      </group>
    ),
  },
  {
    key: 'picado', name: 'Papel picado', w: 3, d: 1, color: '#22b3b0',
    draw: () => (
      <group position={[0, 0, 0.5]}>
        {[0.1, 2.9].map((x) => (
          <mesh key={x} position={[x, 1.1, 0]}>
            <cylinderGeometry args={[0.04, 0.05, 2.2, 5]} />
            <meshLambertMaterial color="#8f6034" />
          </mesh>
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[0.35 + i * 0.38, 1.9 - Math.sin((i / 6) * Math.PI) * 0.18, 0]}>
            <planeGeometry args={[0.3, 0.36]} />
            <meshLambertMaterial color={['#e8488a', '#f5c22b', '#22b3b0', '#f28c1b', '#8e5bd6'][i % 5]} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    ),
  },
  {
    key: 'banca', name: 'Banca', w: 2, d: 1, color: '#a8733f',
    draw: () => (
      <group position={[1, 0, 0.5]}>
        <mesh position={[0, 0.45, 0]}>
          <boxGeometry args={[1.7, 0.08, 0.5]} />
          <meshLambertMaterial color="#a8733f" />
        </mesh>
        <mesh position={[0, 0.75, -0.22]}>
          <boxGeometry args={[1.7, 0.4, 0.06]} />
          <meshLambertMaterial color="#a8733f" />
        </mesh>
        {[-0.75, 0.75].map((x) => (
          <mesh key={x} position={[x, 0.22, 0]}>
            <boxGeometry args={[0.08, 0.44, 0.45]} />
            <meshLambertMaterial color="#5a4a4a" />
          </mesh>
        ))}
      </group>
    ),
  },
  {
    key: 'farol', name: 'Farol', w: 1, d: 1, color: '#f5c22b',
    draw: () => (
      <group position={[0.5, 0, 0.5]}>
        <mesh position={[0, 1.1, 0]}>
          <cylinderGeometry args={[0.04, 0.06, 2.2, 6]} />
          <meshLambertMaterial color="#3c3434" />
        </mesh>
        <mesh position={[0, 2.3, 0]}>
          <octahedronGeometry args={[0.2, 0]} />
          <meshBasicMaterial color="#ffd66b" />
        </mesh>
      </group>
    ),
  },
  {
    key: 'comedero', name: 'Comedero', w: 1, d: 1, color: '#c99468',
    draw: () => (
      <group position={[0.5, 0, 0.5]}>
        <mesh position={[0, 0.3, 0]}>
          <boxGeometry args={[0.8, 0.25, 0.5]} />
          <meshLambertMaterial color="#8f6034" />
        </mesh>
        <mesh position={[0, 0.44, 0]}>
          <boxGeometry args={[0.7, 0.04, 0.4]} />
          <meshLambertMaterial color="#f5c22b" />
        </mesh>
        {[-0.35, 0.35].map((x) => (
          <mesh key={x} position={[x, 0.1, 0]}>
            <boxGeometry args={[0.06, 0.2, 0.4]} />
            <meshLambertMaterial color="#5a4a4a" />
          </mesh>
        ))}
      </group>
    ),
  },
]

type Tool = { kind: 'piece'; def: PieceDef } | { kind: 'dig' | 'raise' | 'flatten' | 'remove' }
const TOOLS: { key: string; label: string; color: string; tool: Tool }[] = [
  ...PIECES.map((def, i) => ({ key: String(i + 1), label: def.name, color: def.color, tool: { kind: 'piece', def } as Tool })),
  { key: 'q', label: 'Excavar', color: '#3aa0d8', tool: { kind: 'dig' } },
  { key: 'e', label: 'Elevar', color: '#8a6340', tool: { kind: 'raise' } },
  { key: 'f', label: 'Aplanar', color: '#6fae4f', tool: { kind: 'flatten' } },
  { key: 'x', label: 'Quitar', color: '#d9412b', tool: { kind: 'remove' } },
]

interface Placed {
  id: number
  def: PieceDef
  tx: number
  tz: number
  rot: number
  y: number
}

const footprint = (def: PieceDef, rot: number) => (rot % 2 ? { w: def.d, d: def.w } : { w: def.w, d: def.d })

export function VariantA() {
  const [toolIdx, setToolIdx] = useState(0)
  const [rot, setRot] = useState(0)
  const [pieces, setPieces] = useState<Placed[]>([])
  const [hover, setHover] = useState<[number, number] | null>(null)
  const heights = useMemo(() => new Float32Array((N + 1) * (N + 1)), [])
  const occ = useMemo(() => new Int32Array(N * N).fill(-1), [])
  const [edits, setEdits] = useState(0)
  const nextId = useRef(1)
  const hud = useRef<HTMLParagraphElement>(null)
  const piecesRef = useRef(pieces)
  piecesRef.current = pieces
  const tool = TOOLS[toolIdx]!.tool

  useHotkeys((k) => {
    const i = TOOLS.findIndex((t) => t.key === k)
    if (i >= 0) setToolIdx(i)
    if (k === 'r') setRot((r) => (r + 1) % 4)
  })

  const h = (vx: number, vz: number) => heights[vz * (N + 1) + vx] ?? 0
  /** the ground at a world point: the plot's heights inside it, the flat lawn outside */
  const heightAt = (x: number, z: number) => {
    const fx = x + HALF
    const fz = z + HALF
    if (fx < 0 || fz < 0 || fx >= N || fz >= N) return 0
    const ix = Math.floor(fx)
    const iz = Math.floor(fz)
    const ux = fx - ix
    const uz = fz - iz
    return (h(ix, iz) * (1 - ux) + h(ix + 1, iz) * ux) * (1 - uz) + (h(ix, iz + 1) * (1 - ux) + h(ix + 1, iz + 1) * ux) * uz
  }

  const terrain = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array((N + 1) * (N + 1) * 3)
    const col = new Float32Array((N + 1) * (N + 1) * 3)
    const idx: number[] = []
    for (let z = 0; z <= N; z++)
      for (let x = 0; x <= N; x++) {
        const i = z * (N + 1) + x
        pos[i * 3] = tileToWorld(x)
        pos[i * 3 + 2] = tileToWorld(z)
        if (x < N && z < N) idx.push(i, i + N + 1, i + 1, i + 1, i + N + 1, i + N + 2)
      }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setIndex(idx)
    return g
  }, [])

  // write the heights and colours (grass, darker and muddy as it goes down, a lighter tuft on top of mounds)
  useMemo(() => {
    const pos = terrain.attributes.position as THREE.BufferAttribute
    const col = terrain.attributes.color as THREE.BufferAttribute
    const grass = new THREE.Color('#79b457')
    const mud = new THREE.Color('#7b5636')
    const top = new THREE.Color('#a3cf6a')
    const c = new THREE.Color()
    for (let i = 0; i < heights.length; i++) {
      const y = heights[i]!
      pos.setY(i, y)
      if (y < 0) c.copy(grass).lerp(mud, Math.min(1, -y / 0.6))
      else c.copy(grass).lerp(top, Math.min(1, y / 1.5))
      col.setXYZ(i, c.r, c.g, c.b)
    }
    pos.needsUpdate = true
    col.needsUpdate = true
    terrain.computeVertexNormals()
    terrain.computeBoundingSphere()
  }, [terrain, heights, edits])

  const fits = (def: PieceDef, r: number, tx: number, tz: number) => {
    const f = footprint(def, r)
    if (tx < 0 || tz < 0 || tx + f.w > N || tz + f.d > N) return false
    for (let z = tz; z < tz + f.d; z++) for (let x = tx; x < tx + f.w; x++) if (occ[z * N + x] !== -1) return false
    for (let z = tz; z <= tz + f.d; z++) for (let x = tx; x <= tx + f.w; x++) if (h(x, z) < WATER + 0.1) return false
    return true
  }
  const baseY = (def: PieceDef, r: number, tx: number, tz: number) => {
    const f = footprint(def, r)
    let y = -Infinity
    for (let z = tz; z <= tz + f.d; z++) for (let x = tx; x <= tx + f.w; x++) y = Math.max(y, h(x, z))
    return y
  }

  const remove = (p: Placed) => {
    const f = footprint(p.def, p.rot)
    for (let z = p.tz; z < p.tz + f.d; z++) for (let x = p.tx; x < p.tx + f.w; x++) occ[z * N + x] = -1
    setPieces((ps) => ps.filter((q) => q.id !== p.id))
  }

  const tileOf = (e: ThreeEvent<PointerEvent | MouseEvent>): [number, number] => [Math.floor(e.point.x + HALF), Math.floor(e.point.z + HALF)]

  const act = (tx: number, tz: number) => {
    if (tx < 0 || tz < 0 || tx >= N || tz >= N) return
    if (tool.kind === 'piece') {
      if (!fits(tool.def, rot, tx, tz)) return
      const f = footprint(tool.def, rot)
      const id = nextId.current++
      for (let z = tz; z < tz + f.d; z++) for (let x = tx; x < tx + f.w; x++) occ[z * N + x] = id
      setPieces((ps) => [...ps, { id, def: tool.def, tx, tz, rot, y: baseY(tool.def, rot, tx, tz) }])
      return
    }
    if (tool.kind === 'remove') {
      const id = occ[tz * N + tx]
      const p = piecesRef.current.find((q) => q.id === id)
      if (p) remove(p)
      return
    }
    // the ground under a piece stays put
    if (occ[tz * N + tx] !== -1) return
    for (const [vx, vz] of [[tx, tz], [tx + 1, tz], [tx, tz + 1], [tx + 1, tz + 1]] as const) {
      const i = vz * (N + 1) + vx
      const cur = heights[i]!
      heights[i] = tool.kind === 'dig' ? Math.max(-1, cur - 0.25) : tool.kind === 'raise' ? Math.min(1.5, cur + 0.25) : 0
    }
    setEdits((n) => n + 1)
  }

  const ghost = useMemo(() => {
    if (!hover) return null
    const [tx, tz] = hover
    if (tool.kind === 'piece') {
      const f = footprint(tool.def, rot)
      return { tx, tz, w: f.w, d: f.d, ok: fits(tool.def, rot, tx, tz), y: baseY(tool.def, rot, Math.min(tx, N - f.w), Math.min(tz, N - f.d)) }
    }
    return { tx, tz, w: 1, d: 1, ok: tool.kind === 'remove' ? occ[tz * N + tx] !== -1 : occ[tz * N + tx] === -1, y: heightAt(tileToWorld(tx) + 0.5, tileToWorld(tz) + 0.5) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover, tool, rot, pieces, edits])

  const ground = (x: number, z: number) => {
    if (Math.abs(x) > 18 || Math.abs(z) > 18) return null
    const tx = Math.floor(x + HALF)
    const tz = Math.floor(z + HALF)
    if (tx >= 0 && tz >= 0 && tx < N && tz < N && occ[tz * N + tx] !== -1) return null
    const y = heightAt(x, z)
    return y < WATER + 0.1 ? null : y
  }
  const pick = (): [number, number] => {
    const lures = piecesRef.current.filter((p) => p.def.key === 'comedero' || p.def.key === 'cempasuchil')
    if (lures.length && Math.random() < 0.6) {
      const p = lures[Math.floor(Math.random() * lures.length)]!
      // stand beside it, on the tile in front
      return [tileToWorld(p.tx) + 0.5, tileToWorld(p.tz) + 1.6]
    }
    return [(Math.random() - 0.5) * N * 0.9, (Math.random() - 0.5) * N * 0.9]
  }

  const counts = PIECES.map((d) => [d.name, pieces.filter((p) => p.def === d).length] as const).filter(([, n]) => n > 0)
  let pond = 0
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (heightAt(tileToWorld(x) + 0.5, tileToWorld(z) + 0.5) < WATER) pond++

  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat dpr={[1, 2]} camera={{ position: [14, 16, 20], fov: 40, near: 0.1, far: 1500 }}>
        <Lights />
        <Horizon />
        {/* the park's lawn around the plot: four strips, leaving the plot's hole (so a dug pond isn't covered) */}
        {[[0, -105, 400, 190], [0, 105, 400, 190], [-105, 0, 190, 20.6], [105, 0, 190, 20.6]].map(([x, z, w, d], i) => (
          <mesh key={i} rotation-x={-Math.PI / 2} position={[x!, -0.02, z!]}>
            <planeGeometry args={[w!, d!]} />
            <meshLambertMaterial color="#86b862" />
          </mesh>
        ))}
        {/* the plot's cantera border */}
        {[[0, -HALF - 0.15, N + 0.6, 0.3], [0, HALF + 0.15, N + 0.6, 0.3], [-HALF - 0.15, 0, 0.3, N], [HALF + 0.15, 0, 0.3, N]].map(([x, z, w, d], i) => (
          <mesh key={i} position={[x!, 0.05, z!]}>
            <boxGeometry args={[w!, 0.14, d!]} />
            <meshLambertMaterial color="#d9a577" />
          </mesh>
        ))}
        <mesh
          geometry={terrain}
          onPointerMove={(e) => setHover(tileOf(e))}
          onPointerOut={() => setHover(null)}
          onClick={(e) => {
            if (e.delta > 4) return
            const [tx, tz] = tileOf(e)
            act(tx, tz)
          }}
          onContextMenu={(e) => {
            const [tx, tz] = tileOf(e)
            const p = pieces.find((q) => q.id === occ[tz * N + tx])
            if (p) remove(p)
          }}
        >
          <meshLambertMaterial vertexColors flatShading />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, WATER, 0]}>
          <planeGeometry args={[N, N]} />
          <meshLambertMaterial color="#3aa0d8" transparent opacity={0.85} />
        </mesh>
        {pieces.map((p) => {
          const f = footprint(p.def, p.rot)
          // turn about the footprint's centre, then put its corner back on the anchor tile
          return (
            <group key={p.id} position={[tileToWorld(p.tx) + f.w / 2, p.y, tileToWorld(p.tz) + f.d / 2]} rotation-y={(-p.rot * Math.PI) / 2}>
              <group
                position={[-p.def.w / 2, 0, -p.def.d / 2]}
                onClick={(e) => {
                  e.stopPropagation()
                  if (e.delta <= 4 && tool.kind === 'remove') remove(p)
                }}
                onContextMenu={(e) => {
                  e.stopPropagation()
                  remove(p)
                }}
              >
                {p.def.draw()}
              </group>
            </group>
          )
        })}
        {ghost && (
          <mesh position={[tileToWorld(ghost.tx) + ghost.w / 2, ghost.y + 0.3, tileToWorld(ghost.tz) + ghost.d / 2]}>
            <boxGeometry args={[ghost.w, 0.6, ghost.d]} />
            <meshBasicMaterial color={ghost.ok ? '#6bff8a' : '#ff5a5a'} transparent opacity={0.35} depthWrite={false} />
          </mesh>
        )}
        <Wanderer start={[3, 3]} ground={ground} pick={pick} />
        <OrbitControls target={[0, 0, 0]} maxPolarAngle={1.4} enableDamping />
        <Counts out={hud} />
      </Canvas>
      <div className={s.bar} role="toolbar" aria-label="Pieces and tools">
        {TOOLS.map((t, i) => (
          <button key={t.key} type="button" className={s.slot} aria-pressed={i === toolIdx} onClick={() => setToolIdx(i)}>
            <span className={s.swatch} style={{ background: t.color }} />
            {t.label}
            <span className={s.key}>{t.key.toUpperCase()}</span>
          </button>
        ))}
      </div>
      <section className={s.panel} aria-label="Plot state">
        <p className={s.title}>A · Piezas en cuadrícula — 20 × 20 m plot, 1 m tiles</p>
        <Hint>
          {`Click: ${tool.kind === 'piece' ? `place ${tool.def.name}` : TOOLS[toolIdx]!.label.toLowerCase()} · right-click: remove · R: turn (${rot * 90}°)\nDrag: orbit · scroll: zoom · right-drag: pan`}
        </Hint>
        <p className={s.stats}>
          {`pieces: ${pieces.length}${counts.length ? ` (${counts.map(([n, c]) => `${c} ${n}`).join(', ')})` : ''}\ntiles used: ${occ.filter((v) => v !== -1).length}/${N * N} · ground edits: ${edits} · pond tiles: ${pond}`}
        </p>
        <p ref={hud} className={s.stats} />
      </section>
    </div>
  )
}
