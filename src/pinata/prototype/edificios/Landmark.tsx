// PROTOTYPE — a finished landmark placed in a bigger world (the park): its chosen style in full (the near version) within
// reach of the camera, and beyond it an impostor baked from that same near version (./impostor.ts: the building as it
// looks, tiles, lattices, rails and all, out to the fog). The near version is built once shortly after the page settles
// to bake it from (a few dozen frames, no hitch), and dropped again if the camera is still far off. Until the impostor
// is ready (and on a phone short of memory, or with ?impostor=0) the geometric far version (./far.ts, from the
// blueprint, a few thousand triangles in one draw call) stands in, at the old, longer near range. Near and far are
// swapped at ./landmarks LOD's distances with hysteresis and a short screen-door dither (./fade.ts); the far version
// hands over to the impostor through a second one. Both the near and far versions share one effects rig (./fx), so the
// landmark lights up at night whichever is drawn; the impostor carries the rig's night glow baked (per look, by the
// sky's uNight). The intros are left out (a later "landmark discovered" moment). The near version casts and takes
// shadows, the others don't; near and far both cast and take the buildings' painted shadows (../parque/sunShade.ts: the
// sun's view of the buildings, for shadows from any height, where the real ones cover a 60 m patch). Everything is built when first needed and disposed when dropped or unmounted. A near mesh
// with a `spin` (the spin contract, ./types.ts: Nave Lewis's globe) turns about its pivot, held at rest while an intro
// plays; the far version and the impostor keep it at rest (a sculpture a few metres across, past 250 m, on a phone).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { isPhone } from '../jardin/quality'
import { addSunShade, castSun } from '../parque/sunShade'
import { addFade, addSwap } from './fade'
import { buildFar, farMaterial } from './far'
import { type FxRig, createFxRig, patchFx, tagRest } from './fx/patch'
import { hasFx } from './fx/tag'
import { IMPOSTOR_TUNING, type LandmarkImpostor, bakeLandmarkImpostor, impostorBox, impostorFits, impostorMaterial } from './impostor'
import type { V3 } from './kit/parts'
import { LOD, type LandmarkDef, impostorsWanted } from './landmarks'
import type { BuildingBuilt, Spin } from './types'

interface Base {
  far: THREE.Mesh
  stubs: THREE.BufferGeometry[]
  rig: FxRig | null
  triangles: number
}

interface Imp {
  mesh: THREE.Mesh
  baked: LandmarkImpostor
  /** disposed (a hot reload re-runs the effects: it's baked again) */
  dead?: boolean
}

/** (dev) which level to draw whatever the distance, for comparisons from one spot */
type Force = 'near' | 'impostor' | 'far' | null

/** the turning meshes' clock: seconds turned since the building stood (0 while an intro plays) */
interface SpinClock {
  t: number
}

/** a near mesh that turns: a group at its pivot, turned by the clock each frame (no allocation), the mesh at −pivot
 *  inside it */
function Spinning({ spin, clock, children }: { spin: Spin; clock: SpinClock; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const axis = useMemo(() => new THREE.Vector3(...spin.axis).normalize(), [spin])
  useFrame(() => void group.current?.quaternion.setFromAxisAngle(axis, (clock.t * spin.rate) % (Math.PI * 2)))
  return (
    <group ref={group} position={spin.pivot}>
      <group position={[-spin.pivot[0], -spin.pivot[1], -spin.pivot[2]]}>{children}</group>
    </group>
  )
}

export function Landmark({ def, origin, centres, onRig }: { def: LandmarkDef; origin: V3; centres?: readonly V3[]; onRig?: (rig: FxRig | null) => void }) {
  const camera = useThree((st) => st.camera)
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const lod = useMemo(() => ({ value: 0 }), [])
  const swap = useMemo(() => ({ value: 0 }), [])
  const spinClock = useMemo<SpinClock>(() => ({ t: 0 }), [])
  const at = useMemo(() => new THREE.Vector3(...origin), [origin])
  const coverage = useMemo(() => !!gl.getContextAttributes()?.antialias, [gl])
  // on desktop a landmark marked `whole` (Horno 3) stands in full at every distance (31.5k triangles, 5 calls; its tiles
  // fade to flat colour far off): the baked impostor was too soft from the park (1.8 px/m in 24 MB against 4–6 px/m on
  // screen). The rest hand over to the geometric far version beyond NEAR (with 17 landmarks in full the park drew 340k
  // triangles and 137 calls, over its caps); desktops never bake. Phones, with their small screens, take the impostor
  // beyond NEAR_IMPOSTOR, or the geometric far version (?impostor=0, short of memory)
  const phone = useMemo(() => isPhone(), [])
  const whole = !phone && def.whole === true
  const canBake = useMemo(() => phone && def.impostor !== false && impostorsWanted() && impostorFits(gl, true), [gl, phone, def])
  // (a landmark spread over sites measures its LOD from the nearest one)
  const sites = useMemo(() => (centres ?? [origin]).map((c) => new THREE.Vector3(...c)), [centres, origin])
  const [base, setBase] = useState<Base | null>(null)
  const [near, setNear] = useState<BuildingBuilt | null>(null)
  const [imp, setImp] = useState<Imp | null>(null)
  const farGroup = useRef<THREE.Group>(null)
  const nearGroup = useRef<THREE.Group>(null)
  const impGroup = useRef<THREE.Group>(null)
  const st = useRef({ f: 0, want: 0, building: false, has: false, live: true, idle: false, baking: false, baked: false, dropAfterBake: false, force: null as Force })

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
        addSwap(material, swap, 'out')
        addSunShade(material)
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
        castSun(far)
        far.userData.perf = 'landmark'
        if (import.meta.env.DEV) console.info(`[landmark ${def.key}] far: ${built.triangles} triangles (${built.stubs.length} small parts dropped), rig in ${Math.round(performance.now() - t0)} ms`)
        setBase({ far, stubs: built.stubs, rig, triangles: built.triangles })
      })
      .catch((e: Error) => console.warn(`[landmark ${def.key}] ${e.message}`))
    return () => void (live = false)
  }, [def, lod, swap, at])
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

  // once the page has settled: the near version, to bake the impostor from
  useEffect(() => {
    if (!base || !canBake) return
    const s = st.current
    const idle = () => void (s.idle = true)
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (h: number) => void }
    let h = 0
    const t = setTimeout(() => (h = w.requestIdleCallback ? w.requestIdleCallback(idle, { timeout: 3000 }) : (idle(), 0)), LOD.IDLE)
    return () => {
      clearTimeout(t)
      if (h) w.cancelIdleCallback?.(h)
    }
  }, [base, canBake])

  // the near version: its materials take the hand-over's dither, then the rig's effects
  useLayoutEffect(() => {
    if (!near) return
    const rig = base?.rig
    const mats = new Set(near.meshes.filter((m) => hasFx(m.geometry)).map((m) => m.material))
    for (const m of near.meshes) if (!hasFx(m.geometry) && mats.has(m.material)) tagRest(m.geometry)
    for (const m of near.meshes) {
      addFade(m.material, lod, 'near')
      addSunShade(m.material)
    }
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

  // the impostor, baked once from the near version (with the rig's night on it)
  useEffect(() => {
    const s = st.current
    if (!near || !base?.rig || !canBake || s.baking || s.baked || imp) return
    s.baking = true
    const t0 = performance.now()
    bakeLandmarkImpostor(gl, near.meshes, { alive: () => s.live })
      .then((baked) => {
        s.baking = false
        if (!baked) return
        if (!s.live) return baked.dispose()
        s.baked = true
        const material = impostorMaterial(baked, coverage, isPhone())
        addFade(material, lod, 'far')
        addSwap(material, swap, 'in')
        const mesh = new THREE.Mesh(impostorBox(baked), material)
        mesh.raycast = () => {}
        mesh.userData.perf = 'landmark'
        const { plan } = baked
        if (import.meta.env.DEV)
          console.info(
            `[landmark ${def.key}] impostor: ${plan.frames.length} frames in ${plan.frames.at(-1)!.ring + 1} rings, atlas ${plan.size.join('×')} (normal, glows ${plan.size.map((x) => x / 2).join('×')}), ${plan.density.toFixed(2)} px/m at the horizon, ${(baked.bytes / 2 ** 20).toFixed(1)} MB; baked in ${Math.round(performance.now() - t0)} ms over ${baked.stalls.length} steps, main thread ${baked.stalls.reduce((a, b) => a + b, 0).toFixed(0)} ms (worst ${Math.max(...baked.stalls).toFixed(1)})`,
          )
        // its program made ready ahead (with the page's lights and fog), so swapping it in doesn't stall a frame
        return gl
          .compileAsync(mesh, camera, scene)
          .catch(() => {})
          .then(() => {
            if (!s.live) {
              mesh.geometry.dispose()
              material.dispose()
              baked.dispose()
              return
            }
            s.dropAfterBake = true
            setImp({ mesh, baked })
          })
      })
      .catch((e: Error) => {
        s.baking = false
        console.warn(`[landmark ${def.key}] the impostor failed: ${e.message}`)
      })
  }, [near, base, canBake, gl, scene, camera, coverage, lod, swap, def, imp])
  useEffect(() => {
    if (imp?.dead) return void setImp(null)
    return () => {
      if (!imp) return
      imp.dead = true
      st.current.baked = false
      imp.mesh.geometry.dispose()
      ;(imp.mesh.material as THREE.Material).dispose()
      imp.baked.dispose()
    }
  }, [imp])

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
    const d = Math.min(...sites.map((c) => camera.position.distanceTo(c)))
    const range = whole ? Infinity : imp ? LOD.NEAR_IMPOSTOR : LOD.NEAR
    if (!near && (whole || d < LOD.PREFETCH || s.force === 'near' || (s.idle && canBake && !s.baked && !s.baking))) build()
    // (the near version built for the bake, not wanted here yet)
    if (near && imp && s.dropAfterBake && s.f === 0 && s.force !== 'near') {
      s.dropAfterBake = false
      if (d > LOD.PREFETCH) {
        s.has = false
        setNear(null)
      }
    }
    if (near && !whole && s.f === 0 && d > LOD.DROP && s.force !== 'near') {
      s.has = false
      setNear(null)
      s.want = 0
    }
    if (s.force) s.want = s.force === 'near' && near ? 1 : 0
    else if (near && d < range) s.want = 1
    else if (!near || d > range + LOD.HYST) s.want = 0
    s.f = s.want > s.f ? Math.min(s.want, s.f + dt / LOD.FADE) : Math.max(s.want, s.f - dt / LOD.FADE)
    lod.value = s.f
    // the far version hands over to the impostor once it's baked
    const sw = s.force === 'far' ? 0 : s.force === 'impostor' ? 1 : imp ? 1 : 0
    swap.value = s.force ? sw : sw > swap.value ? Math.min(sw, swap.value + dt / LOD.SWAP) : Math.max(sw, swap.value - dt / LOD.SWAP)
    if (farGroup.current) farGroup.current.visible = s.f < 1 && swap.value < 1
    if (impGroup.current) impGroup.current.visible = s.f < 1 && swap.value > 0 && !!imp
    if (nearGroup.current) nearGroup.current.visible = s.f > 0
    base?.rig?.lamps.update()
    // the turning meshes hold at rest while an intro plays (the rig's mode), and pick up from there
    spinClock.t = (base?.rig?.uniforms.uFxMode.value ?? 0) >= 0.5 ? 0 : spinClock.t + dt
  })

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __landmarks?: Record<string, unknown> }
    w.__landmarks ??= {}
    w.__landmarks[def.key] = {
      state: () => ({
        f: st.current.f,
        want: st.current.want,
        near: !!near,
        nearTriangles: near ? Math.round(near.triangles) : 0,
        farTriangles: base?.triangles ?? 0,
        impostor: imp ? { frames: imp.baked.plan.frames.length, size: imp.baked.plan.size, density: +imp.baked.plan.density.toFixed(2), mb: +(imp.baked.bytes / 2 ** 20).toFixed(1), ms: imp.baked.ms, stalls: imp.baked.stalls } : null,
        swap: swap.value,
        force: st.current.force,
        d: Math.round(camera.position.distanceTo(at)),
      }),
      /** (dev) draw this level whatever the distance; null: back to the distances */
      show: (f: Force) => void (st.current.force = f),
      baked: imp?.baked ?? null,
      tuning: IMPOSTOR_TUNING,
      rig: base?.rig ?? null,
    }
  }, [def, near, base, imp, camera, at, swap])

  return (
    <group position={at} userData={{ perf: 'landmark' }}>
      <group ref={farGroup}>{base && <primitive object={base.far} />}</group>
      <group ref={impGroup} visible={false}>
        {imp && <primitive object={imp.mesh} />}
      </group>
      <group ref={nearGroup} visible={false}>
        {near?.meshes.map((m, k) =>
          m.spin ? (
            <Spinning key={k} spin={m.spin} clock={spinClock}>
              <mesh geometry={m.geometry} material={m.material} castShadow receiveShadow raycast={() => null} onUpdate={castSun} />
            </Spinning>
          ) : (
            <mesh key={k} geometry={m.geometry} material={m.material} castShadow receiveShadow raycast={() => null} onUpdate={castSun} />
          ),
        )}
        {near && base?.rig?.lamps.group && <primitive object={base.rig.lamps.group} />}
      </group>
    </group>
  )
}
