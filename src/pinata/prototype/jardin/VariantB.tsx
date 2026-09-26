// PROTOTYPE — variant B, "Bloques en la parcela": Minecraft building, but only inside your plot. A 20 × 20 m plot of
// half-metre blocks (40 × 40 across, 12 m of sky, 3 m of ground to dig into); the park around it is hand-made and
// can't be touched. Click places the chosen block against the face you point at, right-click breaks one. The whole
// plot is one mesh, rebuilt on every edit: the HUD says how long that takes and how many triangles it makes.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Counts, Hint, Horizon, Lights, Wanderer, useHotkeys } from './common'
import { B, BLOCKS, HOTBAR, meshBlocks } from './voxel'
import s from './Jardin.module.css'

const SIZE = 0.5
const SX = 40
const SZ = 40
const SY = 30
/** layers of ground: stone, then earth, then grass on top, level with the park's lawn */
const GROUND = 6
const ORIGIN: [number, number, number] = [-(SX * SIZE) / 2, -GROUND * SIZE, -(SZ * SIZE) / 2]
const at = (x: number, y: number, z: number) => x + z * SX + y * SX * SZ

function initial() {
  const v = new Uint8Array(SX * SY * SZ)
  for (let y = 0; y < GROUND; y++)
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) v[at(x, y, z)] = y === 0 ? B.piedra : y < GROUND - 1 ? B.tierra : B.pasto
  return v
}

type Cell = [number, number, number]
const inside = ([x, y, z]: Cell) => x >= 0 && y >= 0 && z >= 0 && x < SX && y < SY && z < SZ

export function VariantB() {
  const vox = useMemo(initial, [])
  const [slot, setSlot] = useState(2)
  const [breaking, setBreaking] = useState(false)
  const [version, setVersion] = useState(0)
  const [ghost, setGhost] = useState<Cell | null>(null)
  const stats = useRef({ edits: 0, ms: 0, quads: 0 })
  const hud = useRef<HTMLParagraphElement>(null)

  useHotkeys((k) => {
    if (k === 'x') setBreaking((b) => !b)
    const n = k === '0' ? 10 : Number(k)
    if (n >= 1 && n <= HOTBAR.length) {
      setSlot(n - 1)
      setBreaking(false)
    }
  })

  const get = (x: number, y: number, z: number) => {
    if (y < 0) return B.piedra
    if (x < 0 || z < 0 || x >= SX || z >= SZ) return y < GROUND ? B.tierra : B.air // the park's ground walls the plot in
    if (y >= SY) return B.air
    return vox[at(x, y, z)]!
  }

  const geometry = useMemo(() => {
    const t = performance.now()
    const { geometry, quads } = meshBlocks([SX, SY, SZ], get, SIZE, ORIGIN)
    stats.current.ms = performance.now() - t
    stats.current.quads = quads
    return geometry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])
  useEffect(() => () => geometry.dispose(), [geometry])

  /** the cell in front of the face under the pointer (to place into) or behind it (to break) */
  const cellOf = (e: ThreeEvent<MouseEvent | PointerEvent>, into: boolean): Cell | null => {
    const n = e.face?.normal
    if (!n) return null
    const k = into ? SIZE / 2 : -SIZE / 2
    return [
      Math.floor((e.point.x + n.x * k - ORIGIN[0]) / SIZE),
      Math.floor((e.point.y + n.y * k - ORIGIN[1]) / SIZE),
      Math.floor((e.point.z + n.z * k - ORIGIN[2]) / SIZE),
    ]
  }
  const edit = (c: Cell | null, id: number) => {
    if (!c || !inside(c)) return
    if (id === B.air && c[1] === 0) return // bedrock
    vox[at(...c)] = id
    stats.current.edits++
    setVersion((v) => v + 1)
  }

  // the burro can step up or down one block, not climb walls or wade into water
  const last = useRef(0)
  const ground = (x: number, z: number) => {
    if (Math.abs(x) > 18 || Math.abs(z) > 18) return null
    const cx = Math.floor((x - ORIGIN[0]) / SIZE)
    const cz = Math.floor((z - ORIGIN[2]) / SIZE)
    let y = 0
    if (cx >= 0 && cz >= 0 && cx < SX && cz < SZ) {
      let top = SY - 1
      while (top >= 0 && vox[at(cx, top, cz)] === B.air) top--
      if (top >= 0 && vox[at(cx, top, cz)] === B.agua) return null
      y = ORIGIN[1] + (top + 1) * SIZE
    }
    if (Math.abs(y - last.current) > SIZE + 0.05) return null
    last.current = y
    return y
  }
  const pick = (): [number, number] => [(Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18]

  let solid = 0
  for (let i = 0; i < vox.length; i++) if (vox[i]) solid++
  const block = BLOCKS[HOTBAR[slot]!]!

  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat dpr={[1, 2]} camera={{ position: [16, 15, 22], fov: 40, near: 0.1, far: 1500 }}>
        <Lights />
        <Horizon />
        {/* the untouchable park lawn around the plot: four strips, leaving the plot's hole */}
        {[[0, -110, 400, 200], [0, 110, 400, 200], [-110, 0, 200, 20], [110, 0, 200, 20]].map(([x, z, w, d], i) => (
          <mesh key={i} rotation-x={-Math.PI / 2} position={[x!, -0.01, z!]}>
            <planeGeometry args={[w!, d!]} />
            <meshLambertMaterial color="#86b862" />
          </mesh>
        ))}
        {/* a few hand-made park trees outside, for scale and contrast */}
        {[[-14, -6], [-13, 8], [14, -12], [16, 5], [3, -15]].map(([x, z], i) => (
          <group key={i} position={[x!, 0, z!]}>
            <mesh position={[0, 1.2, 0]}>
              <cylinderGeometry args={[0.18, 0.25, 2.4, 6]} />
              <meshLambertMaterial color="#8f6034" />
            </mesh>
            <mesh position={[0, 3.2, 0]}>
              <icosahedronGeometry args={[1.6, 0]} />
              <meshLambertMaterial color="#4f9a3f" flatShading />
            </mesh>
          </group>
        ))}
        <mesh
          geometry={geometry}
          onPointerMove={(e) => setGhost(cellOf(e, !breaking))}
          onPointerOut={() => setGhost(null)}
          onClick={(e) => {
            if (e.delta > 4) return
            if (breaking) edit(cellOf(e, false), B.air)
            else edit(cellOf(e, true), HOTBAR[slot]!)
          }}
          onContextMenu={(e) => edit(cellOf(e, false), B.air)}
        >
          <meshLambertMaterial vertexColors />
        </mesh>
        {ghost && inside(ghost) && (
          <mesh position={[ORIGIN[0] + (ghost[0] + 0.5) * SIZE, ORIGIN[1] + (ghost[1] + 0.5) * SIZE, ORIGIN[2] + (ghost[2] + 0.5) * SIZE]}>
            <boxGeometry args={[SIZE * 1.02, SIZE * 1.02, SIZE * 1.02]} />
            <meshBasicMaterial color={breaking ? '#ff5a5a' : block.top} transparent opacity={0.45} depthWrite={false} />
          </mesh>
        )}
        <Wanderer start={[2, 2]} ground={ground} pick={pick} />
        <OrbitControls target={[0, 0, 0]} maxPolarAngle={1.45} enableDamping />
        <Counts out={hud} extra={() => `last remesh: ${stats.current.ms.toFixed(1)} ms for ${stats.current.quads.toLocaleString('en-US')} faces`} />
      </Canvas>
      <div className={s.bar} role="toolbar" aria-label="Blocks">
        {HOTBAR.map((id, i) => (
          <button
            key={id}
            type="button"
            className={s.slot}
            aria-pressed={!breaking && i === slot}
            onClick={() => {
              setSlot(i)
              setBreaking(false)
            }}
          >
            <span className={s.swatch} style={{ background: BLOCKS[id]!.top }} />
            {BLOCKS[id]!.name}
            <span className={s.key}>{i === 9 ? '0' : i + 1}</span>
          </button>
        ))}
        <button type="button" className={s.slot} aria-pressed={breaking} onClick={() => setBreaking((b) => !b)}>
          <span className={s.swatch} style={{ background: '#d9412b' }} />
          Romper
          <span className={s.key}>X</span>
        </button>
      </div>
      <section className={s.panel} aria-label="Plot state">
        <p className={s.title}>B · Bloques en la parcela — 40 × 40 blocks of 0.5 m</p>
        <Hint>{`Click: ${breaking ? 'break' : `place ${block.name}`} · right-click: break\nDrag: orbit · scroll: zoom · right-drag: pan`}</Hint>
        <p className={s.stats}>
          {`solid blocks: ${solid.toLocaleString('en-US')} of ${(SX * SY * SZ).toLocaleString('en-US')} · edits: ${stats.current.edits}\nplot data: ${(vox.byteLength / 1024).toFixed(0)} KB (one byte a block)`}
        </p>
        <p ref={hud} className={s.stats} />
      </section>
    </div>
  )
}
