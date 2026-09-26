// PROTOTYPE — variant C, "Bloques en todo el parque": the whole park is 1 m blocks you can dig and build anywhere,
// Minecraft proper. The park is made up as you go, 16 × 16 m chunks 64 blocks tall, streamed in around the camera and
// dropped behind it; your edits are kept apart and laid back over a chunk when it comes back. A stand-in layout (not
// the real map yet): your plot (the pink border) at the spawn, Horno 3 to the north-west, a lake, the Santa Lucía
// canal, cantera paths and trees. WASD moves across the park. The HUD shows what streaming costs.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Counts, Hint, Horizon, SKY, Wanderer, useHotkeys } from './common'
import { B, BLOCKS, HOTBAR, meshBlocks } from './voxel'
import s from './Jardin.module.css'

const CS = 16
const H = 64
const P = CS + 2 // padded: one cell of each neighbour, so faces at the edges cull without asking them
const Y0 = -12 // the lawn is ~12 blocks up: shift so it sits near y = 0
const RADIUS = 6 // chunks
/** the real park is ~1.2 km across: this many chunks a side */
const PARK_CHUNKS = Math.ceil(1200 / CS)

// ---- the stand-in park -------------------------------------------------------------------------------------------

const hash = (x: number, z: number) => {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
const smooth = (x: number, z: number, cell: number) => {
  const gx = x / cell
  const gz = z / cell
  const ix = Math.floor(gx)
  const iz = Math.floor(gz)
  const ux = (gx - ix) * (gx - ix) * (3 - 2 * (gx - ix))
  const uz = (gz - iz) * (gz - iz) * (3 - 2 * (gz - iz))
  const a = hash(ix, iz)
  const b = hash(ix + 1, iz)
  const c = hash(ix, iz + 1)
  const d = hash(ix + 1, iz + 1)
  return (a * (1 - ux) + b * ux) * (1 - uz) + (c * (1 - ux) + d * ux) * uz
}

const LAKE = { x: 90, z: 50, r: 38 }
const CANAL_Z = 140
const HORNO = { x: -38, z: -44, r: 7, h: 46 }
const PLOT = { x0: 0, z0: 0, x1: 20, z1: 20 }
const WATER_Y = 11

interface Column {
  top: number
  surface: number
  water: number
}
function column(x: number, z: number): Column {
  let top = 12 + Math.round((smooth(x, z, 48) - 0.5) * 5 + (smooth(x + 300, z, 17) - 0.5) * 2)
  let surface: number = B.pasto
  let water = 0
  const inPlot = x >= PLOT.x0 && x < PLOT.x1 && z >= PLOT.z0 && z < PLOT.z1
  if (inPlot || Math.hypot(x - HORNO.x, z - HORNO.z) < HORNO.r + 6) top = 12
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z)
  if (dl < LAKE.r) {
    top = Math.min(top, 11 - Math.round(4 * Math.sqrt(1 - dl / LAKE.r)))
    water = WATER_Y
    surface = B.tierra
  } else if (dl < LAKE.r + 2) surface = B.cantera
  const dc = Math.abs(z - CANAL_Z)
  if (dc < 4) {
    top = 7
    water = WATER_Y
    surface = B.cantera
  } else if (dc < 6) {
    top = 12
    surface = B.cantera
  }
  if (!inPlot && dl >= LAKE.r && dc >= 4 && (Math.abs(x + 20) < 2 || Math.abs(z + 30) < 2)) {
    top = 12
    surface = B.cantera
  }
  return { top, surface, water }
}
const isTree = (x: number, z: number) => {
  if (hash(x * 3.1, z * 1.7) > 0.0035) return false
  if (x >= PLOT.x0 - 3 && x < PLOT.x1 + 3 && z >= PLOT.z0 - 3 && z < PLOT.z1 + 3) return false
  if (Math.hypot(x - HORNO.x, z - HORNO.z) < HORNO.r + 9) return false
  const c = column(x, z)
  return c.surface === B.pasto && !c.water
}

/** edits kept per chunk, by world cell: laid back over a chunk when it's generated again */
type Edits = Map<string, Map<string, number>>
const chunkKey = (cx: number, cz: number) => `${cx},${cz}`

function generate(cx: number, cz: number, edits: Edits) {
  const data = new Uint8Array(P * P * H)
  const x0 = cx * CS - 1
  const z0 = cz * CS - 1
  const set = (wx: number, y: number, wz: number, id: number) => {
    const px = wx - x0
    const pz = wz - z0
    if (px < 0 || pz < 0 || px >= P || pz >= P || y < 0 || y >= H) return
    data[px + pz * P + y * P * P] = id
  }
  for (let pz = 0; pz < P; pz++)
    for (let px = 0; px < P; px++) {
      const c = column(x0 + px, z0 + pz)
      for (let y = 0; y <= c.top; y++) data[px + pz * P + y * P * P] = y === c.top ? c.surface : y < c.top - 3 ? B.piedra : B.tierra
      for (let y = c.top + 1; y <= c.water; y++) data[px + pz * P + y * P * P] = B.agua
      // the plot's pink paper border
      const wx = x0 + px
      const wz = z0 + pz
      if (wx >= PLOT.x0 && wx < PLOT.x1 && wz >= PLOT.z0 && wz < PLOT.z1 && (wx === PLOT.x0 || wz === PLOT.z0 || wx === PLOT.x1 - 1 || wz === PLOT.z1 - 1))
        data[px + pz * P + (c.top + 1) * P * P] = B.rosa
    }
  // trees whose leaves could reach this chunk
  for (let tz = z0 - 3; tz < z0 + P + 3; tz++)
    for (let tx = x0 - 3; tx < x0 + P + 3; tx++) {
      if (!isTree(tx, tz)) continue
      const base = column(tx, tz).top
      const trunk = 4 + Math.floor(hash(tx, tz * 2) * 3)
      for (let y = 1; y <= trunk; y++) set(tx, base + y, tz, B.madera)
      const cy = base + trunk + 1
      for (let dy = -2; dy <= 2; dy++)
        for (let dz = -3; dz <= 3; dz++)
          for (let dx = -3; dx <= 3; dx++) if (dx * dx + dy * dy * 2 + dz * dz <= 8 && !(dx === 0 && dz === 0 && dy < 0)) set(tx + dx, cy + dy, tz + dz, B.hoja)
    }
  // Horno 3: a steel shell, a chimney and a skip-bridge slanting up to it
  if (Math.abs(x0 + P / 2 - HORNO.x) < CS + HORNO.r + 20 && Math.abs(z0 + P / 2 - HORNO.z) < CS + HORNO.r + 20) {
    for (let y = 13; y < 13 + HORNO.h; y++) {
      const r = y > 13 + HORNO.h - 8 ? HORNO.r - 2 : HORNO.r
      for (let dz = -HORNO.r - 1; dz <= HORNO.r + 1; dz++)
        for (let dx = -HORNO.r - 1; dx <= HORNO.r + 1; dx++) {
          const d = Math.hypot(dx, dz)
          if (d <= r && d > r - 1.3) set(HORNO.x + dx, y, HORNO.z + dz, (y >> 2) % 3 === 0 ? B.piedra : B.acero)
        }
    }
    for (let y = 13; y < H; y++) for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) set(HORNO.x + 11 + dx, y, HORNO.z + 3 + dz, B.acero)
    for (let i = 0; i < 30; i++) for (let w = -1; w <= 1; w++) set(HORNO.x - HORNO.r - 1 - i, 13 + HORNO.h - 10 - Math.floor(i * 0.9), HORNO.z + w, B.acero)
  }
  // edits from this chunk and its neighbours (the padding reaches into theirs)
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++)
      edits.get(chunkKey(cx + dx, cz + dz))?.forEach((id, k) => {
        const [wx, y, wz] = k.split(',').map(Number) as [number, number, number]
        set(wx, y, wz, id)
      })
  return data
}

// ---- streaming ---------------------------------------------------------------------------------------------------

interface Chunk {
  cx: number
  cz: number
  data: Uint8Array
  mesh: THREE.Mesh
}

interface World {
  chunks: Map<string, Chunk>
  edits: Edits
  stats: { genMs: number; meshMs: number; built: number; queued: number; editCount: number }
}

const material = new THREE.MeshLambertMaterial({ vertexColors: true })

function build(world: World, cx: number, cz: number, group: THREE.Group) {
  const t0 = performance.now()
  const data = generate(cx, cz, world.edits)
  const t1 = performance.now()
  const get = (x: number, y: number, z: number) => (y < 0 ? 1 : y >= H ? 0 : data[x + 1 + (z + 1) * P + y * P * P]!)
  const { geometry } = meshBlocks([CS, H, CS], get, 1, [cx * CS, Y0, cz * CS])
  const t2 = performance.now()
  const mesh = new THREE.Mesh(geometry, material)
  group.add(mesh)
  world.chunks.set(chunkKey(cx, cz), { cx, cz, data, mesh })
  const k = 0.1
  world.stats.genMs += (t1 - t0 - world.stats.genMs) * k
  world.stats.meshMs += (t2 - t1 - world.stats.meshMs) * k
  world.stats.built++
}

function remesh(ch: Chunk) {
  const get = (x: number, y: number, z: number) => (y < 0 ? 1 : y >= H ? 0 : ch.data[x + 1 + (z + 1) * P + y * P * P]!)
  const old = ch.mesh.geometry
  ch.mesh.geometry = meshBlocks([CS, H, CS], get, 1, [ch.cx * CS, Y0, ch.cz * CS]).geometry
  old.dispose()
}

function drop(world: World, ch: Chunk) {
  ch.mesh.removeFromParent()
  ch.mesh.geometry.dispose()
  world.chunks.delete(chunkKey(ch.cx, ch.cz))
}

/** Streams chunks in around the orbit's target, nearest first, within a few milliseconds a frame; drops far ones. */
function Streamer({ world, group }: { world: World; group: React.RefObject<THREE.Group | null> }) {
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3 } | null
  useFrame(() => {
    const g = group.current
    if (!g || !controls) return
    const ccx = Math.floor(controls.target.x / CS)
    const ccz = Math.floor(controls.target.z / CS)
    for (const ch of [...world.chunks.values()]) if (Math.hypot(ch.cx - ccx, ch.cz - ccz) > RADIUS + 1.5) drop(world, ch)
    const want: [number, number, number][] = []
    for (let dz = -RADIUS; dz <= RADIUS; dz++)
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        const d = Math.hypot(dx, dz)
        if (d <= RADIUS && !world.chunks.has(chunkKey(ccx + dx, ccz + dz))) want.push([ccx + dx, ccz + dz, d])
      }
    want.sort((a, b) => a[2] - b[2])
    world.stats.queued = want.length
    const start = performance.now()
    for (const [cx, cz] of want) {
      if (performance.now() - start > 6) break
      build(world, cx, cz, g)
      world.stats.queued--
    }
  })
  return null
}

/** WASD slides the orbit (target and camera together) across the park, the target kept on the ground */
function Walk({ world }: { world: World }) {
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  const camera = useThree((st) => st.camera)
  const keys = useRef(new Set<string>())
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current.add(e.key.toLowerCase())
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase())
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
    }
  }, [])
  const f = useMemo(() => new THREE.Vector3(), [])
  const r = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, dt) => {
    if (!controls) return
    const k = keys.current
    const fw = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0)
    const rt = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0)
    camera.getWorldDirection(f)
    f.y = 0
    f.normalize()
    r.set(-f.z, 0, f.x)
    const speed = (k.has('shift') ? 60 : 20) * Math.min(dt, 0.1)
    const move = f.multiplyScalar(fw * speed).add(r.multiplyScalar(rt * speed))
    const y = surface(world, controls.target.x, controls.target.z)
    if (y !== null) move.y = (y - controls.target.y) * Math.min(1, dt * 4)
    controls.target.add(move)
    camera.position.add(move)
    controls.update()
  })
  return null
}

/** the height to stand at over a world point, from the loaded chunks (null if its chunk isn't there yet) */
function surface(world: World, x: number, z: number, noWater = false) {
  const wx = Math.floor(x)
  const wz = Math.floor(z)
  const ch = world.chunks.get(chunkKey(Math.floor(wx / CS), Math.floor(wz / CS)))
  if (!ch) return null
  const px = wx - ch.cx * CS + 1
  const pz = wz - ch.cz * CS + 1
  for (let y = H - 1; y >= 0; y--) {
    const id = ch.data[px + pz * P + y * P * P]!
    if (id === B.air || id === B.hoja) continue
    if (noWater && id === B.agua) return null
    return Y0 + y + 1
  }
  return Y0
}

// ---- the page ----------------------------------------------------------------------------------------------------

export function VariantC() {
  const world = useMemo<World>(() => ({ chunks: new Map(), edits: new Map(), stats: { genMs: 0, meshMs: 0, built: 0, queued: 0, editCount: 0 } }), [])
  const group = useRef<THREE.Group>(null)
  const [slot, setSlot] = useState(2)
  const [breaking, setBreaking] = useState(false)
  const [ghost, setGhost] = useState<[number, number, number] | null>(null)
  const hud = useRef<HTMLParagraphElement>(null)
  useEffect(() => () => world.chunks.forEach((ch) => ch.mesh.geometry.dispose()), [world])

  useHotkeys((k) => {
    if (k === 'x') setBreaking((b) => !b)
    const n = k === '0' ? 10 : Number(k)
    if (n >= 1 && n <= HOTBAR.length) {
      setSlot(n - 1)
      setBreaking(false)
    }
  })

  const cellOf = (point: THREE.Vector3, normal: THREE.Vector3 | undefined, into: boolean): [number, number, number] | null => {
    if (!normal) return null
    const k = into ? 0.5 : -0.5
    return [Math.floor(point.x + normal.x * k), Math.floor(point.y + normal.y * k) - Y0, Math.floor(point.z + normal.z * k)]
  }
  const edit = (c: [number, number, number] | null, id: number) => {
    if (!c || c[1] <= 0 || c[1] >= H) return
    const [wx, y, wz] = c
    const cx = Math.floor(wx / CS)
    const cz = Math.floor(wz / CS)
    const key = chunkKey(cx, cz)
    const bucket = world.edits.get(key) ?? new Map<string, number>()
    world.edits.set(key, bucket)
    bucket.set(`${wx},${y},${wz}`, id)
    world.stats.editCount++
    // every loaded chunk whose padded box holds the cell gets it, and is remeshed
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const ch = world.chunks.get(chunkKey(cx + dx, cz + dz))
        if (!ch) continue
        const px = wx - ch.cx * CS + 1
        const pz = wz - ch.cz * CS + 1
        if (px < 0 || pz < 0 || px >= P || pz >= P) continue
        ch.data[px + pz * P + y * P * P] = id
        remesh(ch)
      }
  }

  const last = useRef<number | null>(null)
  const ground = (x: number, z: number) => {
    const y = surface(world, x, z, true)
    if (y === null) return null
    if (last.current !== null && Math.abs(y - last.current) > 1.05) return null
    last.current = y
    return y
  }
  const pick = (): [number, number] => [PLOT.x0 + 2 + Math.random() * 16, PLOT.z0 + 2 + Math.random() * 16]
  const block = BLOCKS[HOTBAR[slot]!]!

  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat dpr={[1, 2]} camera={{ position: [34, 11, 44], fov: 50, near: 0.1, far: 2000 }}>
        <color attach="background" args={[SKY]} />
        <fog attach="fog" args={[SKY, 50, RADIUS * CS - 4]} />
        <ambientLight intensity={0.55} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[30, 50, 20]} intensity={2} />
        <Horizon distance={900} horno={false} />
        <group
          ref={group}
          onPointerMove={(e) => setGhost(cellOf(e.point, e.face?.normal, !breaking))}
          onPointerOut={() => setGhost(null)}
          onClick={(e) => {
            if (e.delta > 4) return
            if (breaking) edit(cellOf(e.point, e.face?.normal, false), B.air)
            else edit(cellOf(e.point, e.face?.normal, true), HOTBAR[slot]!)
          }}
          onContextMenu={(e) => edit(cellOf(e.point, e.face?.normal, false), B.air)}
        />
        {ghost && (
          <mesh position={[ghost[0] + 0.5, ghost[1] + Y0 + 0.5, ghost[2] + 0.5]}>
            <boxGeometry args={[1.02, 1.02, 1.02]} />
            <meshBasicMaterial color={breaking ? '#ff5a5a' : block.top} transparent opacity={0.45} depthWrite={false} />
          </mesh>
        )}
        <Wanderer start={[10, 10]} ground={ground} pick={pick} speed={0.9} />
        <OrbitControls makeDefault target={[10, 1, 10]} maxPolarAngle={1.45} maxDistance={140} enableDamping />
        <Streamer world={world} group={group} />
        <Walk world={world} />
        <Counts
          out={hud}
          extra={() => {
            const st = world.stats
            const kb = world.chunks.size * P * P * H
            return `chunks: ${world.chunks.size} loaded · ${st.queued} queued · ${st.built} built so far\nper chunk: ${st.genMs.toFixed(1)} ms to make, ${st.meshMs.toFixed(1)} ms to mesh\nloaded block data: ${(kb / 1024 / 1024).toFixed(1)} MB · edits kept: ${st.editCount}`
          }}
        />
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
      <section className={s.panel} aria-label="World state">
        <p className={s.title}>C · Bloques en todo el parque — 1 m blocks, 16 m chunks</p>
        <Hint>
          {`Click: ${breaking ? 'break' : `place ${block.name}`} · right-click: break\nWASD: walk the park (shift: run) · drag: orbit · scroll: zoom\nThe whole park would be ${PARK_CHUNKS} × ${PARK_CHUNKS} = ${(PARK_CHUNKS * PARK_CHUNKS).toLocaleString('en-US')} chunks, ${((PARK_CHUNKS * PARK_CHUNKS * CS * CS * H) / 1024 / 1024).toFixed(0)} MB raw`}
        </Hint>
        <p ref={hud} className={s.stats} />
      </section>
    </div>
  )
}
