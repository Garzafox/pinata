// PROTOTYPE — the park's ground as one patch drawn at every node the quadtree picks (cdlod.ts), picked again whenever
// the camera has moved, just before the frame is drawn (so the nodes and the shader see the very camera that draws
// them): one draw call, nothing rebuilt, the height from the map on the GPU (groundMaterial.ts, PARK_TERRAIN). The
// origin chunk is the collar's (here, a CPU mesh on the exact height) and the plot's; the 12 rim leaves round it hang a
// skirt, a second small draw. The ranges shrink for a view wider than 16:9 (rangeScale), in the choice and the shader
// alike. A tap on the terrain marches the ray against the same height (the plot has its own), inside the drawn area.
import { useEffect, useMemo } from 'react'
import { type ThreeEvent, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GRID_INDEX, HOLE, type Node, RANGE, SKIRT, SKIRT_INDEX, heightRange, patchGeometry, rangeScale, rayMarch, rimmed, select } from './cdlod'
import { collarGeometry } from './collar'
import type { Rect } from './geo'
import type { ParkGroundUniforms } from './groundMaterial'
import type { GroundMap } from './groundMap'
import type { Height, Normal } from './height'

/** nodes a frame at most (the budget allows ~80) */
const MAX_NODES = 160
/** the rim: the 12 leaves round the origin chunk */
const MAX_RIM = 12

const tapped = (onTap: (p: THREE.Vector3) => void) => (e: ThreeEvent<MouseEvent>) => {
  if (e.delta <= 4) onTap(e.point.clone())
}

export function Terrain({
  map,
  material,
  uniforms,
  bounds,
  onTap,
}: {
  map: GroundMap
  material: THREE.Material
  /** the ground's uniforms: the terrain sets uRange, scaled for the view's aspect */
  uniforms: ParkGroundUniforms
  bounds: Rect
  onTap: (p: THREE.Vector3) => void
}) {
  const scene = useThree((st) => st.scene)
  const get = useThree((st) => st.get)
  const { mesh, rim } = useMemo(() => {
    // the grid for every node; the skirt (the same vertices and index, its own range) for the rim's
    const g = patchGeometry()
    const s = new THREE.BufferGeometry()
    for (const k of Object.keys(g.attributes)) s.setAttribute(k, g.getAttribute(k))
    s.setIndex(g.index)
    g.setDrawRange(0, GRID_INDEX)
    s.setDrawRange(GRID_INDEX, SKIRT_INDEX)
    const made = (geo: THREE.BufferGeometry, n: number) => {
      const node = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
      node.setUsage(THREE.DynamicDrawUsage)
      geo.setAttribute('aNode', node)
      // an instanced mesh (its matrices all identity) so the perf panel counts every node's triangles
      const m = new THREE.InstancedMesh(geo, material, n)
      m.count = 0
      m.frustumCulled = false
      // after the other opaque objects, so what stands in front of the ground has written its depth first and the
      // ground shader never runs under it (the material's one-step polygon offset keeps the ties with what is laid
      // flush on it going to that, as when the ground was drawn first)
      m.renderOrder = 1
      m.receiveShadow = true
      m.userData.perf = 'ground'
      return m
    }
    const mesh = made(g, MAX_NODES)
    const rim = made(s, MAX_RIM)
    rim.raycast = () => {}
    const height = (x: number, z: number) => map.heightAt(x, z)
    mesh.raycast = (rc, hits) => {
      const p = rayMarch(rc.ray.origin, rc.ray.direction, height, 3000)
      // not the origin chunk (the collar's and the plot's), nor past the drawn area
      if (!p || Math.max(Math.abs(p.x), Math.abs(p.z)) < HOLE) return
      if (p.x < bounds.x0 || p.x > bounds.x1 || p.z < bounds.z0 || p.z > bounds.z1) return
      hits.push({ distance: rc.ray.origin.distanceTo(p), point: p, object: mesh } as THREE.Intersection)
    }
    return { mesh, rim }
  }, [map, material, bounds])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      rim.geometry.dispose()
      mesh.dispose()
      rim.dispose()
    },
    [mesh, rim],
  )
  // the park's lowest and highest ground, a metre over, for the frustum's boxes (the rim's skirt below that)
  const span = useMemo(() => {
    const r = heightRange(map.heights)
    return { lo: r.min - 1 - SKIRT, hi: r.max + 1 }
  }, [map])
  useEffect(() => {
    const nodes: Node[] = []
    const frustum = new THREE.Frustum()
    const box = new THREE.Box3()
    const pv = new THREE.Matrix4()
    const last = new THREE.Matrix4()
    const was = new THREE.Vector3(NaN, 0, 0)
    last.elements.fill(NaN)
    const visible = (n: Node) => {
      box.min.set(n.x0, span.lo, n.z0)
      box.max.set(n.x0 + n.size, span.hi, n.z0 + n.size)
      return frustum.intersectsBox(box)
    }
    const write = (m: THREE.InstancedMesh, list: readonly Node[]) => {
      const attr = m.geometry.getAttribute('aNode') as THREE.InstancedBufferAttribute
      const a = attr.array as Float32Array
      const k = Math.min(list.length, a.length / 4)
      for (let i = 0; i < k; i++) {
        const n = list[i]!
        a[i * 4] = n.x0
        a[i * 4 + 1] = n.z0
        a[i * 4 + 2] = n.size
        a[i * 4 + 3] = n.level
      }
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, k * 4)
      attr.needsUpdate = true
      m.count = k
    }
    // just before the scene is drawn, with the camera that draws it (after every useFrame has moved it), and before
    // three uploads the instances: only when that camera has moved or turned
    const prev = scene.onBeforeRender
    scene.onBeforeRender = function (this: THREE.Scene, ...args: Parameters<THREE.Scene['onBeforeRender']>) {
      prev.apply(this, args)
      const camera = args[2]
      if (camera !== get().camera) return
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      if (pv.equals(last) && was.equals(camera.position)) return
      last.copy(pv)
      was.copy(camera.position)
      frustum.setFromProjectionMatrix(pv)
      // the ranges for this view's aspect, the same to the choice and to the shader's slide
      const scale = rangeScale((camera as THREE.PerspectiveCamera).aspect ?? 16 / 9)
      const range = uniforms.uRange.value
      for (let l = 0; l < RANGE.length; l++) range[l] = RANGE[l]! * scale
      const list = select(camera.position, bounds, visible, nodes, scale)
      write(mesh, list)
      write(rim, list.filter(rimmed))
    }
    return () => {
      scene.onBeforeRender = prev
    }
  }, [scene, get, mesh, rim, map, bounds, span, uniforms])
  const tap = useMemo(() => tapped(onTap), [onTap])
  return (
    <>
      <primitive object={mesh} onClick={tap} />
      <primitive object={rim} />
    </>
  )
}

/** the origin chunk round the plot: square loops from the heightfield's edge out to the rim (collar.ts), on the exact
 * height, in the plain ground paper */
export function Collar({ height, normal, material, onTap }: { height: Height; normal: Normal; material: THREE.Material; onTap: (p: THREE.Vector3) => void }) {
  const collar = useMemo(() => collarGeometry(height, normal), [height, normal])
  useEffect(() => () => collar.dispose(), [collar])
  const tap = useMemo(() => tapped(onTap), [onTap])
  // renderOrder 1: drawn after the other opaque objects (see made())
  return <mesh geometry={collar} material={material} receiveShadow renderOrder={1} onClick={tap} userData={{ perf: 'ground' }} />
}
