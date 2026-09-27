// PROTOTYPE — every piece laid out on the ground (/prototype/arboles?pieces=1), in place of the trees, a column per kind
// (sabino, encino, anacahuita, palo verde, left to right): from the back, its stump, its logs, its leaf chips (a row per
// style: A, C, D, F) and its fruit (a little heap, drawn instanced, as they will be); confetti to the right.
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { KINDS, type TreeBuilt, type TreeKind } from '../types'
import { type ChipStyle, FIESTA, confetti, fruit, leafChip, logs, stump } from '.'

const STYLES: ChipStyle[] = ['A', 'C', 'D', 'F']
/** what a later agent would measure off each trunk (m) */
const TRUNK: Record<TreeKind, { r: number; log: number }> = {
  sabino: { r: 0.5, log: 1.3 },
  encino: { r: 0.36, log: 1.1 },
  anacahuita: { r: 0.15, log: 0.8 },
  paloVerde: { r: 0.14, log: 0.85 },
}
/** each kind's column (x); the gardener stands to the left, for scale */
const COLS: Record<TreeKind, number> = { sabino: 1.6, encino: 3.7, anacahuita: 5.6, paloVerde: 7.4 }
/** the rows (z), back to front */
const ROW = { stump: -1.6, logs: 0.7, chips: 2.9, chipGap: 0.62, fruit: 5.6 }

function rand(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/** a piece's meshes drawn as instances at the given matrices */
function Instances({ built, matrices, colors }: { built: TreeBuilt; matrices: THREE.Matrix4[]; colors?: THREE.Color[] }) {
  const meshes = useMemo(
    () =>
      built.meshes.map((m) => {
        const im = new THREE.InstancedMesh(m.geometry, m.material, matrices.length)
        matrices.forEach((mx, i) => im.setMatrixAt(i, mx))
        colors?.forEach((c, i) => im.setColorAt(i, c))
        im.castShadow = true
        im.receiveShadow = true
        return im
      }),
    [built, matrices, colors],
  )
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  )
}

function Piece({ built, position, rotation = 0 }: { built: TreeBuilt; position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {built.meshes.map((m, k) => (
        <mesh key={k} geometry={m.geometry} material={m.material} castShadow receiveShadow />
      ))}
    </group>
  )
}

export function PiecesPreview() {
  const set = useMemo(() => {
    const r = rand(3)
    const fruits = KINDS.map((kind) => {
      const built = fruit(kind)
      // a little heap: one on its own in front, the rest scattered round
      const matrices = Array.from({ length: 7 }, (_, i) => {
        const a = r() * Math.PI * 2
        const d = i === 0 ? 0 : 0.1 + r() * 0.16
        return new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d + (i === 0 ? 0.25 : 0)),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * Math.PI * 2, 0)),
          new THREE.Vector3(1, 1, 1),
        )
      })
      return { kind, built, matrices }
    })
    const chips = STYLES.flatMap((style) => KINDS.map((kind) => ({ style, kind, built: leafChip(style, kind) })))
    const wood = KINDS.map((kind) => ({ kind, logs: logs(kind, TRUNK[kind].r, TRUNK[kind].log, 3), stump: stump(kind, TRUNK[kind].r * 1.1) }))
    const paper = confetti()
    const conf = Array.from({ length: 160 }, () => {
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * 0.9
      // most lie on the ground; some still tumbling down
      const up = r() < 0.3 ? 0.2 + r() * 1.6 : 0
      return new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * d, up, Math.sin(a) * d),
        new THREE.Quaternion().setFromEuler(up ? new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3) : new THREE.Euler((r() - 0.5) * 0.3, r() * 6.3, (r() - 0.5) * 0.3)),
        new THREE.Vector3(1, 1, 1),
      )
    })
    const confColors = conf.map((_, i) => new THREE.Color(FIESTA[i % FIESTA.length]!))
    return { fruits, chips, wood, paper, conf, confColors }
  }, [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d8c49c', roughness: 1 }), [])
  const tris = useMemo(() => {
    const all: [string, number][] = [
      ...set.fruits.map((f) => [`fruit ${f.kind}`, f.built.triangles] as [string, number]),
      ...set.chips.map((c) => [`chip ${c.style} ${c.kind}`, c.built.triangles] as [string, number]),
      ...set.wood.flatMap((w) => [[`logs ${w.kind}`, w.logs.triangles], [`stump ${w.kind}`, w.stump.triangles]] as [string, number][]),
      ['confetti', set.paper.triangles],
    ]
    return all
  }, [set])
  // point the camera at the table; free everything on the way out
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: { target: THREE.Vector3; update(): void } | null }
  useEffect(() => {
    camera.position.set(4.4, 5.2, 11.2)
    controls?.target.set(4.4, 0, 2.2)
    controls?.update()
    ;(window as unknown as { __pieces: unknown }).__pieces = tris
  }, [camera, controls, tris])
  useEffect(
    () => () => {
      mat.dispose()
      const all = [...set.fruits.map((f) => f.built), ...set.chips.map((c) => c.built), ...set.wood.flatMap((w) => [w.logs, w.stump]), set.paper]
      for (const b of all)
        for (const m of b.meshes) {
          m.geometry.dispose()
          m.material.dispose()
        }
    },
    [set, mat],
  )
  return (
    <group userData={{ perf: 'trees' }}>
      {/* a sheet of kraft paper under the small pieces, so they read against it rather than the lawn */}
      <mesh position={[4.5, 0.004, (ROW.chips + ROW.fruit) / 2 - 0.05]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow>
        <planeGeometry args={[8.2, ROW.fruit - ROW.chips + 1.1]} />
      </mesh>
      {/* fruit, at the front */}
      {set.fruits.map((f) => (
        <group key={f.kind} position={[COLS[f.kind], 0.006, ROW.fruit]}>
          <Instances built={f.built} matrices={f.matrices} />
        </group>
      ))}
      {/* leaf chips: a row per style, the kinds along it */}
      {set.chips.map((c) => (
        <Piece key={`${c.style}-${c.kind}`} built={c.built} position={[COLS[c.kind], 0.006, ROW.chips + STYLES.indexOf(c.style) * ROW.chipGap]} rotation={0.3} />
      ))}
      {/* logs and stumps */}
      {set.wood.map((w) => (
        <group key={w.kind}>
          <Piece built={w.logs} position={[COLS[w.kind], 0, ROW.logs]} rotation={0.25} />
          <Piece built={w.stump} position={[COLS[w.kind], 0, ROW.stump]} rotation={-0.6} />
        </group>
      ))}
      {/* confetti */}
      <group position={[9.6, 0, 3.4]}>
        <Instances built={set.paper} matrices={set.conf} colors={set.confColors} />
      </group>
    </group>
  )
}
