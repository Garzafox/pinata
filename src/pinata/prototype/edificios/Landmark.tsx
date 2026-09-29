// PROTOTYPE — a finished landmark placed in a bigger world (the park): its far version (./far.ts, from the blueprint, a
// few thousand triangles in one draw call) from the start, and its chosen style in full (the near version) once the
// camera comes within reach, swapped at ./landmarks LOD's distances with hysteresis and a short screen-door dither
// (./fade.ts). Both levels share one effects rig (./fx), so the landmark lights up at night whichever is drawn; the
// intros are left out (a later "landmark discovered" moment). The near version casts and takes shadows, the far one
// doesn't. Everything is built when first needed and disposed when dropped or unmounted.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { addFade } from './fade'
import { buildFar, farMaterial } from './far'
import { type FxRig, createFxRig, patchFx, tagRest } from './fx/patch'
import { hasFx } from './fx/tag'
import type { V3 } from './horno3/blueprint'
import { LOD, type LandmarkDef } from './landmarks'
import type { BuildingBuilt } from './types'

interface Base {
  far: THREE.Mesh
  stubs: THREE.BufferGeometry[]
  rig: FxRig | null
  triangles: number
}

export function Landmark({ def, origin, onRig }: { def: LandmarkDef; origin: V3; onRig?: (rig: FxRig | null) => void }) {
  const camera = useThree((st) => st.camera)
  const lod = useMemo(() => ({ value: 0 }), [])
  const at = useMemo(() => new THREE.Vector3(...origin), [origin])
  const [base, setBase] = useState<Base | null>(null)
  const [near, setNear] = useState<BuildingBuilt | null>(null)
  const farGroup = useRef<THREE.Group>(null)
  const nearGroup = useRef<THREE.Group>(null)
  const st = useRef({ f: 0, want: 0, building: false, has: false, live: true })

  // the far version and the rig, from the blueprint
  useEffect(() => {
    let live = true
    Promise.all([def.parts(), def.fx(), def.roles(), def.farColor()])
      .then(([parts, source, roles, color]) => {
        if (!live) return
        const t0 = performance.now()
        const built = buildFar(parts, { roles, color })
        const material = farMaterial()
        addFade(material, lod, 'far')
        let rig: FxRig | null = null
        try {
          rig = createFxRig([built.geometry, ...built.stubs], source)
          rig.uniforms.uFxOrigin.value.copy(at)
          patchFx(material, rig)
        } catch (e) {
          console.warn(`[landmark ${def.key}] no effects: ${(e as Error).message}`)
        }
        const far = new THREE.Mesh(built.geometry, material)
        far.raycast = () => {}
        far.userData.perf = 'landmark'
        if (import.meta.env.DEV) console.info(`[landmark ${def.key}] far: ${built.triangles} triangles (${built.stubs.length} small parts dropped), rig in ${Math.round(performance.now() - t0)} ms`)
        setBase({ far, stubs: built.stubs, rig, triangles: built.triangles })
      })
      .catch((e: Error) => console.warn(`[landmark ${def.key}] ${e.message}`))
    return () => void (live = false)
  }, [def, lod, at])
  useEffect(() => {
    onRig?.(base?.rig ?? null)
    return () => {
      if (!base) return
      base.far.geometry.dispose()
      ;(base.far.material as THREE.Material).dispose()
      for (const g of base.stubs) g.dispose()
      base.rig?.dispose()
    }
  }, [base, onRig])
  useEffect(() => {
    if (base?.rig) base.rig.uniforms.uFxOrigin.value.copy(at)
  }, [base, at])

  // the near version: its materials take the hand-over's dither, then the rig's effects
  useLayoutEffect(() => {
    if (!near) return
    const rig = base?.rig
    const mats = new Set(near.meshes.filter((m) => hasFx(m.geometry)).map((m) => m.material))
    for (const m of near.meshes) if (!hasFx(m.geometry) && mats.has(m.material)) tagRest(m.geometry)
    for (const m of near.meshes) addFade(m.material, lod, 'near')
    if (rig) for (const m of mats) patchFx(m, rig)
  }, [near, base, lod])
  useEffect(
    () => () => {
      for (const m of near?.meshes ?? []) {
        m.geometry.dispose()
        m.material.dispose()
      }
    },
    [near],
  )
  useEffect(() => {
    st.current.live = true
    return () => void (st.current.live = false)
  }, [])

  const build = () => {
    const s = st.current
    if (s.building || s.has) return
    s.building = true
    def
      .variant()
      .then((variant) => {
        // (off the frame that asked)
        setTimeout(() => {
          if (!s.live) return
          const t0 = performance.now()
          try {
            const built = variant.build()
            if (import.meta.env.DEV) console.info(`[landmark ${def.key}] near: ${Math.round(built.triangles)} triangles in ${built.meshes.length} meshes, built in ${Math.round(performance.now() - t0)} ms`)
            s.has = true
            setNear(built)
          } catch (e) {
            console.warn(`[landmark ${def.key}] the near version failed: ${(e as Error).message}`)
          }
          s.building = false
        }, 0)
      })
      .catch((e: Error) => {
        s.building = false
        console.warn(`[landmark ${def.key}] ${e.message}`)
      })
  }

  useFrame((_, raw) => {
    const s = st.current
    const dt = Math.min(raw, 0.1)
    const d = camera.position.distanceTo(at)
    if (!near && d < LOD.PREFETCH) build()
    if (near && s.f === 0 && d > LOD.DROP) {
      s.has = false
      setNear(null)
      s.want = 0
    }
    if (near && d < LOD.NEAR) s.want = 1
    else if (!near || d > LOD.NEAR + LOD.HYST) s.want = 0
    s.f = s.want > s.f ? Math.min(s.want, s.f + dt / LOD.FADE) : Math.max(s.want, s.f - dt / LOD.FADE)
    lod.value = s.f
    if (farGroup.current) farGroup.current.visible = s.f < 1
    if (nearGroup.current) nearGroup.current.visible = s.f > 0
    base?.rig?.lamps.update()
  })

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __landmarks?: Record<string, unknown> }
    w.__landmarks ??= {}
    w.__landmarks[def.key] = {
      state: () => ({ f: st.current.f, want: st.current.want, near: !!near, nearTriangles: near ? Math.round(near.triangles) : 0, farTriangles: base?.triangles ?? 0, d: Math.round(camera.position.distanceTo(at)) }),
      rig: base?.rig ?? null,
    }
  }, [def, near, base, camera, at])

  return (
    <group position={at} userData={{ perf: 'landmark' }}>
      <group ref={farGroup}>{base && <primitive object={base.far} />}</group>
      <group ref={nearGroup} visible={false}>
        {near?.meshes.map((m, k) => <mesh key={k} geometry={m.geometry} material={m.material} castShadow receiveShadow raycast={() => null} />)}
        {near && base?.rig?.lamps.group && <primitive object={base.rig.lamps.group} />}
      </group>
    </group>
  )
}
