// PROTOTYPE — a finished landmark placed in a bigger world (the park): its chosen style in full (the near version) within
// reach of the camera, and beyond it an impostor baked from that same near version (./impostor.ts: the building as it
// looks, tiles, lattices, rails and all, out to the fog). The near version is built once shortly after the page settles
// to bake it from (a few dozen frames, no hitch), and dropped again if the camera is still far off. Every landmark's
// near builds and bakes go through the page's two queues (./queue.ts): one build per idle slice and one bake at a time,
// the nearest landmark first, so the first seconds don't hold the main thread nor 14 scratch targets at once. Until the impostor
// is ready (and on a phone short of memory, or with ?impostor=0) the geometric far version (./far.ts, from the
// blueprint, a few thousand triangles in one draw call) stands in, at the old, longer near range. Near and far are
// swapped at ./landmarks LOD's distances with hysteresis and a short screen-door dither (./fade.ts); the far version
// hands over to the impostor through a second one. Both the near and far versions share one effects rig (./fx), so the
// landmark lights up at night whichever is drawn; the impostor carries the rig's night glow baked (per look, by the
// sky's uNight). The intros are left out (a later "landmark discovered" moment). The near version casts and takes
// shadows, the others don't; near and far both cast and take the buildings' painted shadows (../parque/sunShade.ts: the
// sun's view of the buildings, for shadows from any height, where the real ones cover a 60 m patch). Everything is built when first needed; a dropped near version or interior waits in a size-capped cache for the next visit
// (./nearCache.ts) and is disposed when evicted or unmounted, the rest when dropped or unmounted. A near mesh
// with a `spin` (the spin contract, ./types.ts: Nave Lewis's globe) turns about its pivot, held at rest while an intro
// plays; the far version and the impostor keep it at rest (a sculpture a few metres across, past 250 m, on a phone).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { isPhone } from '../jardin/quality'
import { glEpoch, useGlEpoch } from '../parque/epoch'
import { catchNoche } from '../parque/night/material'
import { addSunShade, castSun, markSunShade } from '../parque/sunShade'
import { disposeMeshes } from './dispose'
import { addFade, addSiteFade, addSwap } from './fade'
import { buildFar, farMaterial } from './far'
import { type FxRig, createFxRig, patchFx, tagRest } from './fx/patch'
import { hasFx } from './fx/tag'
import { COMPILE_WAIT, IMPOSTOR_TUNING, type LandmarkImpostor, bakeLandmarkImpostor, impostorBox, impostorFits, impostorMaterial } from './impostor'
import { withoutChecks } from './kit/check'
import type { V3 } from './kit/parts'
import { LOD, type LandmarkDef, impostorsWanted, lodRanges } from './landmarks'
import type { BuildingBuilt, Spin } from './types'
import type { GardenerState } from '../jardin/gardener'
import { addCuts, interiorCuts } from './interior/cut'
import { inBox } from './interior/park'
import { ParkInterior } from './interior/ParkInterior'
import { type HoleSlot, holeSlot } from './interior/holes'
import { hasInterior, loadInterior } from './interior/registry'
import type { BuildingInterior, InteriorBuilt } from './interior/types'
import { type CacheKind, type CacheOwner, NearCache } from './nearCache'
import { castsShadow } from './shadow'
import { queueBake, queueBuild, resetBakes } from './queue'
import { SITE_SLOTS, drawSites, layOutBySite, siteOfParts } from './sites'

/** a landmark's interior (./interior) is built when the camera (m, in 3D) or the gardener (in plan) comes this close to
 *  one of its doors, or is in its rooms, and dropped past INTERIOR_DROP from every door (a landmark with no doors:
 *  from its origin); it's drawn only while the gardener is in its rooms or within DOOR_NEAR of a door, or the camera
 *  within DOOR_NEAR of one (from outside the exterior hides it but at its doors). Measured from the doors, not the
 *  origin, so it's built only where it can be seen soon: a hidden interior was never drawn but cost a 50-150 ms task and its
 *  upload (Prieto's, from the garden's spawn). The drop is wide so that a stroll round the park doesn't build the same
 *  interior again and again: it's this, not the cache (./nearCache.ts), that spares the big ones (Horno 3's, Nave
 *  Lewis's, the Arena's are over the cache's budget and are disposed on the drop as ever) a rebuild. On a phone it
 *  stays 250 m: no interior fits the cache's 20 MB there (Papalote's, the smallest, is 23), so a wider drop would only
 *  hold 50-70 MB interiors in memory farther out; the phone-memory work weighs it */
const INTERIOR_NEAR = 100
const INTERIOR_DROP = isPhone() ? 250 : 600
const DOOR_NEAR = 40
/** a turning near mesh (Nave Lewis's globe) is in the painted shadows' map as it stood, so the map is drawn again this
 *  often (s) while it's shown: a turn in 50 s, so 14° between draws */
const SPIN_SHADE = 2

/** `o`'s programs linked off the frame (three r186's compile walks invisible objects too, so a hidden group is covered),
 *  or given up on after COMPILE_WAIT: a version shown only once this resolves compiles nothing on its fade frame. The
 *  shadow depth programs aren't covered: the first shadow pass that has the version in it makes them, once per session */
function compiled(gl: THREE.WebGLRenderer, o: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
  let t = 0
  const wait = new Promise<void>((r) => void (t = window.setTimeout(r, COMPILE_WAIT)))
  return Promise.race([gl.compileAsync(o, camera, scene).then(() => {}, () => {}), wait]).then(() => window.clearTimeout(t))
}

/** dropped near versions and interiors wait here (40 MB; 20 on a phone, short of memory) instead of being disposed: a
 *  rebuild is a main-thread task and makes fresh materials, which three links again though their sources are the same */
const nearCache = new NearCache((isPhone() ? 20 : 40) * 2 ** 20, import.meta.env.DEV ? (m) => console.info(m) : undefined)
if (import.meta.env.DEV) {
  nearCache.expose()
  // (a hot reload of this module makes a cache of its own: the old one's versions would never be disposed)
  import.meta.hot?.dispose(() => nearCache.clear())
}
/** what a built version was made from (the variant module, the interior), the cache's key */
const madeFrom = new WeakMap<object, object>()
/** built versions dropped for want of the camera, as opposed to unmounted: when React commits the drop their effect
 *  cleanup keeps them in the cache. Marked there and then, not put in the cache at once: until the commit they're still
 *  drawn, and another landmark's keep() could evict them in between */
const dropping = new WeakSet<object>()

/** a built version leaves the page: kept for the next visit if it was dropped (its geometries' GPU buffers go, the CPU
 *  arrays stay for the re-upload; its materials and maps stay, so their programs stay linked), else disposed */
function retire(owner: CacheOwner, kind: CacheKind, built: BuildingBuilt) {
  const key = madeFrom.get(built)
  if (!key || !dropping.delete(built)) return disposeMeshes(built.meshes)
  for (const m of built.meshes) m.geometry.dispose()
  nearCache.keep(owner, kind, key, built)
}

interface Base {
  far: THREE.Mesh
  stubs: THREE.BufferGeometry[]
  rig: FxRig | null
  triangles: number
  /** a landmark spread over sites: each part's site (./sites.ts) */
  siteOf: Uint8Array | null
}

interface Imp {
  mesh: THREE.Mesh
  baked: LandmarkImpostor
  /** disposed (a hot reload re-runs the effects: it's baked again) */
  dead?: boolean
}

const noPrompt = () => {}

/** the epoch each canvas's lane was last reset for (once per restore, however many landmarks notice it: a second reset
 *  after another landmark's new bake had started would abandon that one) */
const lanesReset = new WeakMap<THREE.WebGLRenderer, number>()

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

export function Landmark({
  def,
  origin,
  centres,
  onRig,
  gardener,
  onSpotPrompt,
}: {
  def: LandmarkDef
  origin: V3
  centres?: readonly V3[]
  onRig?: (rig: FxRig | null) => void
  /** the page's gardener: with it, the landmark's interior (./interior) is drawn inside it, its doors cut through the
   *  exterior, and its spots prompt (`onSpotPrompt`) */
  gardener?: GardenerState
  onSpotPrompt?: (text: string) => void
}) {
  const camera = useThree((st) => st.camera)
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const lod = useMemo(() => ({ value: 0 }), [])
  // a landmark spread over sites hands over per site (the chimneys, the gates): each site's own `lod` and wanted level
  // (the slots after the sites stay 1, the first for the near version's parts that belong to no site), the near version's draws
  // restricted to the sites that are showing it (./sites.ts), the far version one mesh with each site dithered alone
  const sited = !!def.sites
  const siteLod = useMemo(() => ({ value: Array.from({ length: SITE_SLOTS }, (_, k): number => (k < (def.sites?.length ?? 0) ? 0 : 1)) }), [def])
  const siteWant = useMemo(() => (def.sites ?? []).map((): number => 0), [def])
  const ranges = useMemo(() => lodRanges(def), [def])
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
  // (a landmark spread over sites builds and drops its near version by the nearest site, and hands over per site)
  const sites = useMemo(() => (centres ?? [origin]).map((c) => new THREE.Vector3(...c)), [centres, origin])
  /** the camera's distance to the nearest site (m): the queues' priority, and the LOD's distance */
  const nearest = useCallback(() => Math.min(...sites.map((c) => camera.position.distanceTo(c))), [sites, camera])
  // (who keeps this landmark's versions in the cache)
  const owner = useRef<CacheOwner>({ key: def.key }).current
  const [base, setBase] = useState<Base | null>(null)
  const [near, setNear] = useState<BuildingBuilt | null>(null)
  const [imp, setImp] = useState<Imp | null>(null)
  const farGroup = useRef<THREE.Group>(null)
  const nearGroup = useRef<THREE.Group>(null)
  const impGroup = useRef<THREE.Group>(null)
  // (the GL epoch: a lost context that comes back empties the impostor's atlases, see the effect before the bake)
  const epoch = useGlEpoch()
  const seenEpoch = useRef(epoch)
  const st = useRef({ gen: 0, f: 0, want: 0, building: false, has: false, live: true, idle: false, baking: false, baked: false, noImpostor: false, dropAfterBake: false, force: null as Force, mask: -1, showFar: false, showNear: false, spun: 0, inside: false, buildingInterior: false, hasInterior: false, door: 0 })

  // the interior (./interior): loaded at once (its doors are cut into the near version's materials before they first
  // draw), built when the camera or the gardener comes near one of its doors, drawn inside the landmark; while the
  // camera is in one of its rooms the exterior's near version is cut away round them and casts no shadow into them
  const withInterior = !!gardener && hasInterior(def.key)
  const [interior, setInterior] = useState<BuildingInterior | null>(null)
  const [inner, setInner] = useState<InteriorBuilt | null>(null)
  const interiorGroup = useRef<THREE.Group>(null)
  const [patched, setPatched] = useState<BuildingBuilt | null>(null)
  // (the near version waiting for its programs to compile, and the interior whose programs have: see the effects below)
  const pendingNear = useRef<BuildingBuilt | null>(null)
  const innerReady = useRef<InteriorBuilt | null>(null)
  useEffect(() => {
    if (!withInterior) return
    let live = true
    loadInterior(def.key)
      .then((i) => live && setInterior(i))
      .catch((e: Error) => console.warn(`[landmark ${def.key}] its interior failed to load: ${e.message}`))
    return () => void (live = false)
  }, [def, withInterior])
  // (an interior below ground opens the park's ground over it while it's drawn)
  const holes = useRef<HoleSlot | null>(null)
  useEffect(() => {
    const rings = interior?.ground?.holes
    if (!rings?.length) return
    const slot = holeSlot(rings.map((r) => r.map(([x, z]) => [x + at.x, z + at.z] as [number, number])))
    holes.current = slot
    return () => {
      slot?.release()
      holes.current = null
    }
  }, [interior, at])
  const cuts = useMemo(() => (interior?.rooms?.length || interior?.doors?.length ? interiorCuts(interior.doors ?? [], interior.rooms ?? []) : null), [interior])
  const buildInterior = (now = false) => {
    const s = st.current
    if (!interior || s.hasInterior || s.buildingInterior) return
    s.buildingInterior = true
    const run = () => {
      if (!s.live) return
      try {
        const t0 = performance.now()
        const hit = nearCache.take<InteriorBuilt>(owner, 'interior', interior)
        if (hit) {
          if (import.meta.env.DEV) console.info(`[landmark ${def.key}] interior: from the cache, ${Math.round(hit.triangles)} triangles`)
          s.hasInterior = true
          setInner(hit)
          s.buildingInterior = false
          return
        }
        // (its blueprint is checked on its stage and in blueprints.test.ts, not on every interior build in the park)
        const built = withoutChecks(() => interior.build())
        madeFrom.set(built, interior)
        if (import.meta.env.DEV) console.info(`[landmark ${def.key}] interior: ${Math.round(built.triangles)} triangles in ${built.meshes.length} meshes, built in ${Math.round(performance.now() - t0)} ms`)
        s.hasInterior = true
        setInner(built)
      } catch (e) {
        console.warn(`[landmark ${def.key}] its interior failed to build: ${(e as Error).message}`)
      }
      s.buildingInterior = false
    }
    // (in idle time, so the build doesn't land in a frame; Safari has no requestIdleCallback; in a room it's needed
    // now: no waiting for idle time)
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }
    if (w.requestIdleCallback && !now) w.requestIdleCallback(run, { timeout: 1000 })
    else setTimeout(run, 0)
  }
  useEffect(
    () => () => {
      if (inner) retire(owner, 'interior', inner)
    },
    [inner, owner],
  )
  // the interior's programs compiled off the frame before it can be drawn from a door (inside a room it's drawn at once,
  // the exterior being cut round it)
  useLayoutEffect(() => {
    const g = interiorGroup.current
    if (!inner || !g) return
    let live = true
    catchNoche(g, scene)
    compiled(gl, g, camera, scene).then(() => {
      if (live) innerReady.current = inner
    })
    // (not kept past its drop: the ref would keep a disposed interior's arrays alive)
    return () => {
      live = false
      if (innerReady.current === inner) innerReady.current = null
    }
  }, [inner, gl, camera, scene])

  // the far version and the rig, from the blueprint
  useEffect(() => {
    let live = true
    Promise.all([def.parts(), def.fx(), def.roles(), def.farColor()])
      .then(([parts, source, roles, color]) => {
        if (!live) return
        const t0 = performance.now()
        const siteOf = def.sites ? siteOfParts(parts, def.sites) : null
        const built = buildFar(parts, { roles, color, siteOf: siteOf ?? undefined })
        const material = farMaterial()
        if (siteOf) addSiteFade(material, siteLod, 'far')
        else addFade(material, lod, 'far')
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
        setBase({ far, stubs: built.stubs, rig, triangles: built.triangles, siteOf })
      })
      .catch((e: Error) => console.warn(`[landmark ${def.key}] ${e.message}`))
    return () => void (live = false)
  }, [def, lod, siteLod, swap, at])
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
  // the painted shadows' map is drawn again when what the casters draw changes (../parque/sunShade.ts), not on a timer:
  // the far mesh made, the near version mounted while it's shown (one that mounts hidden shows with its group, in the
  // frame loop below), and this landmark gone
  useEffect(() => {
    if (base) markSunShade()
  }, [base])
  useEffect(() => {
    if (near && nearGroup.current?.visible) markSunShade()
  }, [near])
  useEffect(() => markSunShade, [])
  // (a turning mesh: the globe)
  const spins = useMemo(() => !!near?.meshes.some((m) => m.spin), [near])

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

  // the near version: its materials take the hand-over's dither, then the rig's effects; its programs are compiled off
  // the frame before the fade can show it (with an interior, once it's loaded: its doors' cut goes in ahead of the
  // effects, which keep what came before them)
  useLayoutEffect(() => {
    // (a landmark spread over sites lays its near meshes out by site once it knows which part is whose)
    if (!near || (withInterior && !interior) || (sited && !base)) return
    const rig = base?.rig
    const mats = new Set(near.meshes.filter((m) => hasFx(m.geometry)).map((m) => m.material))
    for (const m of near.meshes) if (!hasFx(m.geometry) && mats.has(m.material)) tagRest(m.geometry)
    // (a version from the cache is patched again: addFade, addCuts and addSunShade skip a material that has theirs,
    // patchFx returns for the same rig, and the rest geometries keep the aPart tagRest gave them, so hasFx passes them over)
    for (const m of near.meshes) {
      if (base?.siteOf) {
        // (sorted once per geometry: a version from the cache was, and keeps its runs; the groups follow in the frame loop)
        layOutBySite(m.geometry, base.siteOf, def.sites!.length)
        addSiteFade(m.material, siteLod, 'near')
        st.current.mask = -1
      } else addFade(m.material, lod, 'near')
      if (cuts) addCuts(m.material, cuts)
      addSunShade(m.material)
    }
    if (rig) for (const m of mats) patchFx(m, rig)
    // the programs are compiled off the frame before the fade can show the version (the group holds its meshes and the
    // rig's lamps, mounted in this same commit); a gardener already in the rooms (or the camera, while it's inside) doesn't
    // wait for them, the interior being drawn there at once with the exterior cut round it
    const g = nearGroup.current
    if (!g) return void setPatched(near)
    pendingNear.current = near
    catchNoche(g, scene)
    let live = true
    compiled(gl, g, camera, scene).then(() => {
      if (live && pendingNear.current === near) {
        pendingNear.current = null
        setPatched(near)
      }
    })
    const rooms = interior?.rooms ?? []
    const p = gardener?.pos
    if (
      rooms.some(
        (b) =>
          (p && inBox(b, p.x - at.x, p.y - at.y, p.z - at.z, 0.3)) ||
          (st.current.inside && inBox(b, camera.position.x - at.x, camera.position.y - at.y, camera.position.z - at.z, 0.5)),
      )
    ) {
      pendingNear.current = null
      setPatched(near)
    }
    return () => {
      live = false
      if (pendingNear.current === near) pendingNear.current = null
    }
  }, [near, base, def, sited, lod, siteLod, withInterior, interior, cuts, gl, camera, scene, at, gardener])
  useEffect(
    () => () => {
      if (near) retire(owner, 'near', near)
    },
    [near, owner],
  )
  useEffect(() => {
    st.current.live = true
    return () => void (st.current.live = false)
  }, [])
  // (declared after the effects that retire a version, whose cleanups run first on an unmount: what they keep goes too)
  useEffect(() => () => nearCache.forget(owner), [owner])

  // a lost context that came back: the impostor's atlases lived on the GPU only and are empty, so it goes (the effect
  // below it disposes it) and the far version stands in; the landmark builds its near version again through the queue
  // (s.idle, as on load: it may have been dropped after the bake, or be waiting in the cache) and bakes from it; a bake
  // begun before the loss is stale (s.gen), and the lane's own is let go: a lost context never settles a compileAsync
  useEffect(() => {
    if (epoch === seenEpoch.current) return
    seenEpoch.current = epoch
    const s = st.current
    if (lanesReset.get(gl) !== epoch) {
      lanesReset.set(gl, epoch)
      resetBakes()
    }
    s.gen++
    s.baking = false
    s.baked = false
    s.noImpostor = false
    s.dropAfterBake = false
    if (canBake) s.idle = true
    setImp(null)
    // (its atlases are empty: the far version stands in at once, with no hand-over to fade)
    swap.value = 0
    // (a version still waiting for its programs compiles them again with the first draw; its promise is raced, see compiled())
  }, [epoch, gl, canBake, swap])

  // the impostor, baked once from the near version (with the rig's night on it)
  useEffect(() => {
    const s = st.current
    if (!near || !base?.rig || !canBake || s.baking || s.baked || s.noImpostor || imp) return
    s.baking = true
    const gen = ++s.gen
    const epochAtStart = glEpoch(gl)
    // (lost: its context went since, so whatever it holds is empty and the reset effect has asked for another bake)
    const lost = () => s.gen !== gen || glEpoch(gl) !== epochAtStart
    const stale = () => !s.live || lost()
    let t0 = 0
    // (one bake at a time, the nearest landmark's first: see ./queue.ts)
    queueBake({
      priority: nearest,
      alive: () => !stale(),
      run: (lane) => {
        // (from its own start: not the wait for its turn)
        t0 = performance.now()
        return bakeLandmarkImpostor(gl, near.meshes, { alive: () => !stale() && !lane.abandoned() })
      },
    })
      .then((baked) => {
        if (lost()) return baked?.dispose()
        s.baking = false
        if (!baked) {
          // (the lane gave up on it, the bake threw, or, with a ceiling, there was no room: not asked again on this mount, or a
          // landmark past DROP would build its near version, fail, drop it and build it again for good; the near version built
          // for it goes. The context-restore epoch clears the flag, see the effect above)
          if (s.live) {
            s.noImpostor = true
            s.dropAfterBake = true
          }
          return
        }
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
        catchNoche(mesh, scene)
        // (given up on after COMPILE_WAIT: a lost context never resolves it)
        return compiled(gl, mesh, camera, scene).then(() => {
          if (stale()) {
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
        if (lost()) return
        s.baking = false
        if (s.live) {
          s.noImpostor = true
          s.dropAfterBake = true
        }
        console.warn(`[landmark ${def.key}] the impostor failed: ${e.message}`)
      })
  }, [near, base, canBake, gl, scene, camera, coverage, lod, swap, def, imp, nearest, epoch])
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
        // (queued, off the frame that asked: one near build per idle slice for the whole page, nearest first; a desktop's
        // `whole` landmark, Horno 3, stands in full from the first view, and a dev `force` is looked at now: they don't wait)
        queueBuild({
          priority: () => (whole || s.force === 'near' ? -Infinity : nearest()),
          alive: () => s.live,
          run: () => {
            const t0 = performance.now()
            const hit = nearCache.take<BuildingBuilt>(owner, 'near', variant)
            if (hit) {
              if (import.meta.env.DEV) console.info(`[landmark ${def.key}] near: from the cache, ${Math.round(hit.triangles)} triangles`)
              s.has = true
              setNear(hit)
              s.building = false
              return
            }
            try {
              // (its blueprint is checked on its stage and in blueprints.test.ts, not on every near build in the park)
              const built = withoutChecks(() => variant.build())
              madeFrom.set(built, variant)
              if (import.meta.env.DEV) console.info(`[landmark ${def.key}] near: ${Math.round(built.triangles)} triangles in ${built.meshes.length} meshes, built in ${Math.round(performance.now() - t0)} ms`)
              s.has = true
              setNear(built)
            } catch (e) {
              console.warn(`[landmark ${def.key}] the near version failed: ${(e as Error).message}`)
            }
            s.building = false
          },
        })
      })
      .catch((e: Error) => {
        s.building = false
        console.warn(`[landmark ${def.key}] ${e.message}`)
      })
  }

  useFrame((_, raw) => {
    const s = st.current
    const dt = Math.min(raw, 0.1)
    const d = nearest()
    const range = whole ? Infinity : imp ? LOD.NEAR_IMPOSTOR : ranges.near
    if (!near && (whole || d < ranges.prefetch || s.force === 'near' || (s.idle && canBake && !s.baked && !s.baking && !s.noImpostor))) build()
    // (the near version built for the bake, not wanted here yet; `patched` goes with it, or React state keeps the dropped
    // version, maps and all, alive)
    if (near && (imp || s.noImpostor) && s.dropAfterBake && s.f === 0 && s.force !== 'near') {
      s.dropAfterBake = false
      if (d > ranges.prefetch) {
        s.has = false
        dropping.add(near)
        setNear(null)
        setPatched(null)
      }
    }
    // (not the version a queued bake waits on: it would be disposed, then uploaded again by the bake outside the cache's
    // accounting; dropAfterBake lets it go once the bake is done)
    if (near && !whole && !s.baking && s.f === 0 && d > ranges.drop && s.force !== 'near') {
      s.has = false
      dropping.add(near)
      setNear(null)
      setPatched(null)
      s.want = 0
    }
    // (the near version waits for its materials' patches: an interior's cut)
    const ready = !!near && patched === near
    // (the lowest level of any site: the far version is drawn while some site isn't fully near)
    let fLow = 1
    if (sited) {
      // each site on its own distance, with its own hysteresis; s.f and s.want are the highest of them
      const f = siteLod.value
      let mask = 0
      s.f = 0
      s.want = 0
      for (let k = 0; k < sites.length; k++) {
        const dk = camera.position.distanceTo(sites[k]!)
        if (s.force) siteWant[k] = s.force === 'near' && ready ? 1 : 0
        else if (ready && dk < range) siteWant[k] = 1
        else if (!near || dk > range + LOD.HYST) siteWant[k] = 0
        const w = siteWant[k]!
        f[k] = w > f[k]! ? Math.min(w, f[k]! + dt / LOD.FADE) : Math.max(w, f[k]! - dt / LOD.FADE)
        if (f[k]! > 0) mask |= 1 << k
        s.f = Math.max(s.f, f[k]!)
        s.want = Math.max(s.want, w)
        fLow = Math.min(fLow, f[k]!)
      }
      // (the near meshes draw the runs of the sites showing it, whichever are fading in or out: one call a stretch)
      if (near && mask !== s.mask) {
        s.mask = mask
        for (const m of near.meshes) drawSites(m.geometry, mask)
        markSunShade()
      }
    } else {
      if (s.force) s.want = s.force === 'near' && ready ? 1 : 0
      else if (ready && d < range) s.want = 1
      else if (!near || d > range + LOD.HYST) s.want = 0
      s.f = s.want > s.f ? Math.min(s.want, s.f + dt / LOD.FADE) : Math.max(s.want, s.f - dt / LOD.FADE)
      fLow = s.f
    }
    lod.value = s.f
    // the far version hands over to the impostor once it's baked
    const sw = s.force === 'far' ? 0 : s.force === 'impostor' ? 1 : imp ? 1 : 0
    swap.value = s.force ? sw : sw > swap.value ? Math.min(sw, swap.value + dt / LOD.SWAP) : Math.max(sw, swap.value - dt / LOD.SWAP)
    const showFar = fLow < 1 && swap.value < 1
    const showNear = s.f > 0
    if (farGroup.current) farGroup.current.visible = showFar
    if (impGroup.current) impGroup.current.visible = fLow < 1 && swap.value > 0 && !!imp
    if (nearGroup.current) nearGroup.current.visible = showNear
    // the painted shadows' map (the casters' depth pass ignores a fade's dither, and the impostor casts nothing): what it
    // draws changes only when the far or the near version is shown or hidden, at a fade's start and at its end, and with
    // the site runs above; while the globe turns, every SPIN_SHADE s
    if (showFar !== s.showFar || showNear !== s.showNear) {
      s.showFar = showFar
      s.showNear = showNear
      markSunShade()
    }
    if (spins && showNear && (s.spun += dt) >= SPIN_SHADE) {
      s.spun = 0
      markSunShade()
    }
    base?.rig?.lamps.update()
    // the interior: built near a door, dropped far; the camera in a room cuts the exterior away round the rooms
    if (interior) {
      // (the gardener in the rooms, wherever the camera is: near a wall the follow camera swings out past it, and the
      // building stays cut open round the gardener, the doll's house; walking out at a door, it stays open until the
      // camera, lagging behind, is out too, or the view is the inside of the exterior's wall; outside, only the doors)
      const rooms = interior.rooms ?? []
      const g = gardener?.pos
      const gIn = !!g && rooms.some((b) => inBox(b, g.x - at.x, g.y - at.y, g.z - at.z, 0.3))
      const cIn = rooms.some((b) => inBox(b, camera.position.x - at.x, camera.position.y - at.y, camera.position.z - at.z, 0.5))
      const inside = gIn || (s.inside && cIn)
      // (a gardener who walks, teleports or spawns into the rooms, or a camera that goes in, while the near version compiles
      // doesn't wait for it; a camera only over the roof, inside a room's box, does: nothing is cut there)
      if (near && pendingNear.current === near && inside) {
        pendingNear.current = null
        setPatched(near)
      }
      const doors = interior.doors ?? []
      // (the distance to the nearest door of the camera, in 3D so a camera high above one builds nothing, and of the
      // gardener, in plan, the nearer of the two; no doors: the camera's distance from the origin)
      let dd = Infinity
      if (doors.length) {
        for (const b of doors) {
          dd = Math.min(dd, Math.hypot(camera.position.x - at.x - b.at[0], camera.position.y - at.y - b.at[1], camera.position.z - at.z - b.at[2]))
          if (g) dd = Math.min(dd, Math.hypot(g.x - at.x - b.at[0], g.z - at.z - b.at[2]))
        }
      } else dd = camera.position.distanceTo(at)
      s.door = dd
      // (being in a room always builds it: flying in through a roof far from a door)
      if (!inner && (dd < INTERIOR_NEAR || gIn || cIn)) buildInterior(gIn || cIn)
      if (inner && dd > INTERIOR_DROP && !gIn && !cIn) {
        s.hasInterior = false
        dropping.add(inner)
        setInner(null)
      }
      const nearDoor = (x: number, z: number) => doors.some((b) => Math.hypot(x - at.x - b.at[0], z - at.z - b.at[2]) < DOOR_NEAR)
      // (from a door only once its programs are compiled; inside, the exterior is cut round the rooms: drawn at once)
      const shown = !!inner && (innerReady.current === inner || inside) && (inside || (!!g && nearDoor(g.x, g.z)) || nearDoor(camera.position.x, camera.position.z))
      if (interiorGroup.current) interiorGroup.current.visible = shown
      holes.current?.show(shown)
      if (inside !== s.inside) {
        s.inside = inside
        if (cuts) cuts.inside.value = inside ? 1 : 0
        // (no exterior shadow over the rooms while inside: the interior is lit as it is on the stage; the meshes that cast
        // none, see ./shadow.ts, stay as they were)
        nearGroup.current?.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = !inside && !o.userData.shadowless)))
      }
    }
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
        // (a landmark spread over sites: each site's level, wanted level and distance, and the near mesh's draw groups)
        sites: sited ? sites.map((c, k) => ({ f: +siteLod.value[k]!.toFixed(2), want: siteWant[k], d: Math.round(camera.position.distanceTo(c)) })) : null,
        groups: sited && near ? near.meshes.map((m) => m.geometry.groups.length) : null,
        near: !!near,
        nearTriangles: near ? Math.round(near.triangles) : 0,
        farTriangles: base?.triangles ?? 0,
        impostor: imp ? { frames: imp.baked.plan.frames.length, size: imp.baked.plan.size, density: +imp.baked.plan.density.toFixed(2), mb: +(imp.baked.bytes / 2 ** 20).toFixed(1), ms: imp.baked.ms, stalls: imp.baked.stalls } : null,
        swap: swap.value,
        force: st.current.force,
        d: Math.round(camera.position.distanceTo(at)),
        origin: at.toArray(),
        interior: interior ? { name: interior.name, built: !!inner, triangles: inner ? Math.round(inner.triangles) : 0, rooms: interior.rooms?.length ?? 0, doors: interior.doors?.length ?? 0, cameraInside: st.current.inside, door: Math.round(st.current.door), spawn: interior.spawn } : null,
      }),
      /** (dev) draw this level whatever the distance; null: back to the distances */
      show: (f: Force) => void (st.current.force = f),
      baked: imp?.baked ?? null,
      tuning: IMPOSTOR_TUNING,
      rig: base?.rig ?? null,
    }
  }, [def, near, base, imp, camera, at, swap, interior, inner, sited, sites, siteLod, siteWant])

  // (a mesh drawn in groups has a material array: its one material, whichever group)
  const drawn = useMemo(() => (sited && near ? near.meshes.map((m) => [m.material]) : null), [sited, near])
  // (the signs' prints and the sheets laid on the ground cast no shadow, real or painted: ./shadow.ts)
  const casts = useMemo(() => near?.meshes.map(castsShadow) ?? [], [near])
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
            <mesh
              key={k}
              geometry={m.geometry}
              material={drawn?.[k] ?? m.material}
              castShadow={casts[k]}
              receiveShadow
              raycast={() => null}
              onUpdate={casts[k] ? castSun : undefined}
              userData={casts[k] ? undefined : { shadowless: true }}
            />
          ),
        )}
        {near && base?.rig?.lamps.group && <primitive object={base.rig.lamps.group} />}
      </group>
      <group ref={interiorGroup}>{interior && inner && gardener && <ParkInterior interior={interior} built={inner} at={at} gardener={gardener} clock={spinClock} onPrompt={onSpotPrompt ?? noPrompt} />}</group>
    </group>
  )
}
