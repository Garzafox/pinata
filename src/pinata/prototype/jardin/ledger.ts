// PROTOTYPE — the draw ledger behind the perf panel and the benches. The renderer's own counters can't say where a frame
// went: `gl.info` resets on every `render()`, so a frame with a second pass (the buildings' sun-shade map, every ~2 s)
// shows that pass instead, and a scene traversal can't tell what the camera actually drew. So the ledger wraps the one
// door every draw goes through, `renderBufferDirect`, and books each draw's calls and triangles by pass and by perf tag:
//
//   main       the frame's own camera
//   shadow     three's shadow map (the draw comes with no scene)
//   sun-shade  the buildings' depth map (parque/sunShade.ts: a camera on the casters' layer)
//   other      anything else (an impostor bake, a probe render…)
//
// With `info.autoReset` off and the counters reset once a frame, the passes add up exactly to what the renderer says.
// Also here, from the same R3F loop hooks: GPU ms (a timer query around the whole loop, where the browser has the
// extension), CPU ms, shader-compile stalls, and every 2 s a count of the bytes sitting in GPU memory by perf tag. In
// DEV `window.__perf` gives the scripts (the view gates, the benches) the same numbers.
import { useEffect, useMemo } from 'react'
import { addAfterEffect, addEffect, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SUN_CASTERS } from '../parque/sunShade'
import { canvasBytes } from './canvases'

export type Pass = 'main' | 'shadow' | 'sun-shade' | 'other'
export const PASSES: readonly Pass[] = ['main', 'shadow', 'sun-shade', 'other']

export interface Totals {
  calls: number
  triangles: number
}

/** one complete frame, as the panel reads it */
export interface LedgerFrame {
  calls: number
  triangles: number
  /** what the renderer itself counted over the same frame (equal to the sums above) */
  info: Totals
  passes: Record<Pass, Totals>
  /** per pass, per perf tag */
  byPass: Record<Pass, Map<string, Totals>>
  cpuMs: number
  gpuMs: number | null
}

/** a frame as `window.__perf` hands it out: tags keyed `${tag}|${pass}` */
export interface FrameLike {
  calls: number
  triangles: number
  info: Totals
  passes: Record<Pass, Totals>
  tags: Record<string, Totals>
  cpuMs: number
  gpuMs: number | null
}

export interface LedgerBytes {
  geometry: number
  /** buffers of geometry the renderer has not drawn yet (so not on the GPU yet) */
  geometryIdle: number
  textures: number
  targets: number
  byTag: Record<string, number>
}

export interface LedgerStats {
  /** whether the bytes below come from a sample (the first comes within 2 s of the panel opening) */
  sampled: boolean
  /** median over the last 2 s; null without a timer */
  gpuMs: number | null
  cpuMs: number
  /** ms spent waiting on shader compiles / links in the last 2 s */
  stallMs: number
  newPrograms: number
  shadowRedraw: FrameLike | null
  sunShade: FrameLike | null
  /** sun-shade passes a second over the last 12 s (a pass comes about every 2 s, so a 2 s window would flicker between 0 and 1) */
  sunShadeRate: number
  bytes: LedgerBytes
  canvases: { bytes: number; count: number }
  heap: number | null
  /** what the bytes sample cost, ms */
  sampleMs: number
}

export interface DrawLedger {
  /** the last complete frame, null before the first */
  last: LedgerFrame | null
  /** the last frame that drew the shadow map, and the last that drew the sun-shade map */
  shadow: LedgerFrame | null
  sunShade: LedgerFrame | null
  /** frames a second, over the last 2 s, that drew the shadow map */
  shadowRate: () => number
  /** passes a second, over the last 12 s, that drew the sun-shade map */
  sunShadeRate: () => number
  /** `fresh` takes the bytes sample now instead of reading the last one */
  stats: (fresh?: boolean) => LedgerStats
  /** stops (false) or resumes the ledger's own timer queries, so a script can run one without nesting */
  timer: (on: boolean) => void
  /** asked before each 2 s bytes sample; the panel says no while it is closed */
  wantSample: () => boolean
}

export const frameLike = (f: LedgerFrame): FrameLike => {
  const tags: Record<string, Totals> = {}
  for (const pass of PASSES) for (const [tag, t] of f.byPass[pass]) tags[`${tag}|${pass}`] = { ...t }
  return { calls: f.calls, triangles: f.triangles, info: { ...f.info }, passes: f.passes, tags, cpuMs: f.cpuMs, gpuMs: f.gpuMs }
}

const WINDOW = 2000
const SUN_WINDOW = 12000
const SAMPLE_EVERY = 2000

interface Timed {
  t: number
  v: number
}
interface TimerExt {
  TIME_ELAPSED_EXT: number
  GPU_DISJOINT_EXT: number
}
/** a render target, single or multiple colour attachments */
type Target = THREE.WebGLRenderTarget | THREE.WebGLRenderTarget<THREE.Texture[]>
type Get = () => { camera: THREE.Camera; scene: THREE.Scene }
type Props = Record<string, unknown> | undefined

const newTotals = (): Totals => ({ calls: 0, triangles: 0 })
const newByPass = (): Record<Pass, Map<string, Totals>> => ({ main: new Map(), shadow: new Map(), 'sun-shade': new Map(), other: new Map() })
const recent = (a: Timed[], now: number, window = WINDOW) => {
  while (a.length && now - a[0]!.t > window) a.shift()
}
const median = (a: Timed[]) => {
  if (!a.length) return null
  const s = a.map((x) => x.v).sort((x, y) => x - y)
  return s[s.length >> 1]!
}
const sum = (a: Timed[]) => a.reduce((x, y) => x + y.v, 0)

/** the nearest ancestor's `userData.perf`, 'other' when there is none */
function tagOf(o: THREE.Object3D, cache: WeakMap<THREE.Object3D, string>) {
  const hit = cache.get(o)
  if (hit !== undefined) return hit
  let tag = 'other'
  for (let p: THREE.Object3D | null = o; p; p = p.parent)
    if (p.userData.perf) {
      tag = p.userData.perf as string
      break
    }
  cache.set(o, tag)
  return tag
}

// ——— bytes ———

const CHANNELS = new Map<number, number>([
  [THREE.RGBAFormat, 4],
  [THREE.RGBAIntegerFormat, 4],
  [THREE.RGBFormat, 3],
  [THREE.RGFormat, 2],
  [THREE.RGIntegerFormat, 2],
  [THREE.RedFormat, 1],
  [THREE.RedIntegerFormat, 1],
  [THREE.AlphaFormat, 1],
])
const TYPE_BYTES = new Map<number, number>([
  [THREE.UnsignedByteType, 1],
  [THREE.ByteType, 1],
  [THREE.ShortType, 2],
  [THREE.UnsignedShortType, 2],
  [THREE.HalfFloatType, 2],
  [THREE.IntType, 4],
  [THREE.UnsignedIntType, 4],
  [THREE.FloatType, 4],
])
/** types that pack all their channels in one word */
const PACKED = new Set<number>([THREE.UnsignedShort4444Type, THREE.UnsignedShort5551Type, THREE.UnsignedInt248Type, THREE.UnsignedInt5999Type])

function texelBytes(t: THREE.Texture) {
  if (t.format === THREE.DepthFormat) return t.type === THREE.UnsignedShortType ? 2 : 4
  if (t.format === THREE.DepthStencilFormat) return 4
  if (PACKED.has(t.type)) return t.type === THREE.UnsignedShort4444Type || t.type === THREE.UnsignedShort5551Type ? 2 : 4
  return (CHANNELS.get(t.format) ?? 4) * (TYPE_BYTES.get(t.type) ?? 1)
}

type Sized = { width?: number; height?: number; depth?: number; videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number }
const isCanvas = (x: unknown): x is HTMLCanvasElement | OffscreenCanvas =>
  (typeof HTMLCanvasElement !== 'undefined' && x instanceof HTMLCanvasElement) || (typeof OffscreenCanvas !== 'undefined' && x instanceof OffscreenCanvas)

/** a texture's bytes on the GPU: every layer and face, a mip chain when it makes one */
function textureBytes(t: THREE.Texture) {
  const raw = t.image as Sized | Sized[] | null | undefined
  const img = Array.isArray(raw) ? raw[0] : raw
  if (!img) return 0
  const w = img.videoWidth || img.naturalWidth || img.width || 0
  const h = img.videoHeight || img.naturalHeight || img.height || 0
  const layers = Array.isArray(raw) ? raw.length : (img.depth ?? 1)
  const mips = t.generateMipmaps && t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter ? 4 / 3 : 1
  return w * h * texelBytes(t) * Math.max(1, layers) * mips
}

/** the keys a material class holds textures in (its null-or-texture properties), found once per class: a stock material has ~80 */
const slots = new Map<unknown, string[]>()
function slotsOf(m: THREE.Material) {
  let keys = slots.get(m.constructor)
  if (!keys) {
    keys = []
    for (const k in m) {
      const v = (m as unknown as Record<string, unknown>)[k]
      if (v == null || (v as THREE.Texture).isTexture) keys.push(k)
    }
    slots.set(m.constructor, keys)
  }
  return keys
}

/** What `gl.properties` holds for an object, or undefined: `get` would make an entry, so ask `has` first. */
function propsOf(gl: THREE.WebGLRenderer, o: unknown): Props {
  return gl.properties.has(o) ? (gl.properties.get(o) as Props) : undefined
}

/** one pass over the scene: what its geometry, textures and render targets hold, by the tag of the first mesh to reach them */
function sampleBytes(gl: THREE.WebGLRenderer, scene: THREE.Scene, drawn: WeakSet<THREE.BufferGeometry>, targets: Set<Target>) {
  const out: LedgerBytes = { geometry: 0, geometryIdle: 0, textures: 0, targets: 0, byTag: {} }
  const images = new Set<HTMLCanvasElement | OffscreenCanvas>()
  const buffers = new Set<unknown>()
  const sources = new Set<unknown>()
  const counted = new Set<THREE.Texture>()
  const rts = new Set<Target>()
  const materials = new Set<THREE.Material>()
  const add = (tag: string, kind: 'geometry' | 'geometryIdle' | 'textures' | 'targets', b: number) => {
    if (!b) return
    out[kind] += b
    if (kind !== 'geometryIdle') out.byTag[tag] = (out.byTag[tag] ?? 0) + b
  }

  const attribute = (tag: string, a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null | undefined, kind: 'geometry' | 'geometryIdle') => {
    if (!a) return
    // (interleaved attributes share one buffer)
    const buf = 'isInterleavedBufferAttribute' in a && a.isInterleavedBufferAttribute ? a.data : a
    if (buffers.has(buf)) return
    buffers.add(buf)
    add(tag, kind, buf.array.byteLength)
  }
  const geometry = (tag: string, g: THREE.BufferGeometry, o: THREE.Object3D) => {
    const kind = drawn.has(g) ? 'geometry' : 'geometryIdle'
    for (const k in g.attributes) attribute(tag, g.attributes[k], kind)
    attribute(tag, g.index, kind)
    for (const list of Object.values(g.morphAttributes)) for (const a of list) attribute(tag, a, kind)
    if (o instanceof THREE.InstancedMesh) {
      attribute(tag, o.instanceMatrix, kind)
      attribute(tag, o.instanceColor, kind)
    }
  }

  /** a render target's colour textures, depth texture or depth renderbuffer, and its multisample buffers. A target whose
   *  texture carries a `userData.perf` of its own is booked under that tag, not the mesh's that reaches it: the landmarks'
   *  impostor atlases are 'impostors', the panel's own line, while the mesh that draws them stays a 'landmark' */
  const target = (tag: string, rt: Target) => {
    if (rts.has(rt) || !gl.properties.has(rt)) return
    rts.add(rt)
    tag = ((rt as THREE.WebGLRenderTarget).texture.userData.perf as string | undefined) ?? tag
    const samples = Math.max(0, rt.samples ?? 0)
    const cube = 'isWebGLCubeRenderTarget' in rt
    for (const t of ((rt as THREE.WebGLRenderTarget).textures ?? [rt.texture]) as THREE.Texture[]) {
      if (counted.has(t) || propsOf(gl, t)?.__webglTexture === undefined) continue
      counted.add(t)
      const b = textureBytes(t) * (cube && !Array.isArray(t.image) ? 6 : 1)
      add(tag, 'targets', b + samples * rt.width * rt.height * texelBytes(t))
    }
    const d = rt.depthTexture as THREE.DepthTexture | null
    if (d) {
      if (!counted.has(d) && propsOf(gl, d)?.__webglTexture !== undefined) {
        counted.add(d)
        add(tag, 'targets', textureBytes(d) * (cube && !Array.isArray(d.image) ? 6 : 1))
      }
      if (samples) add(tag, 'targets', samples * rt.width * rt.height * 4)
    } else if (rt.depthBuffer) add(tag, 'targets', Math.max(1, samples) * rt.width * rt.height * 4)
  }

  const texture = (tag: string, t: THREE.Texture) => {
    if (counted.has(t)) return
    const p = propsOf(gl, t)
    if (!p) return
    if (t.isRenderTargetTexture || (t as THREE.DepthTexture).isDepthTexture) {
      const rt = (t as THREE.Texture & { renderTarget?: THREE.WebGLRenderTarget | null }).renderTarget
      if (rt) return target(tag, rt)
      // (a depth texture: its target is found by the render-target list below)
      if (p.__webglTexture === undefined) return
      counted.add(t)
      return add(tag, 'targets', textureBytes(t))
    }
    if (!p.__webglInit) return
    counted.add(t)
    // (three shares one GL texture per source)
    if (sources.has(t.source)) return
    sources.add(t.source)
    if (isCanvas(t.image)) images.add(t.image)
    add(tag, 'textures', (t as THREE.CompressedTexture).isCompressedTexture ? ((t as THREE.CompressedTexture).mipmaps ?? []).reduce((n, m) => n + (m.data?.byteLength ?? 0), 0) : textureBytes(t))
  }
  const value = (tag: string, v: unknown) => {
    if (!v || typeof v !== 'object') return
    if ((v as THREE.Texture).isTexture) texture(tag, v as THREE.Texture)
    else if (Array.isArray(v)) for (const x of v) if (x && (x as THREE.Texture).isTexture) texture(tag, x as THREE.Texture)
  }
  const material = (tag: string, m: THREE.Material) => {
    if (materials.has(m)) return
    materials.add(m)
    for (const k of slotsOf(m)) value(tag, (m as unknown as Record<string, unknown>)[k])
    const own = (m as THREE.ShaderMaterial).uniforms
    if (own) for (const k in own) value(tag, own[k]?.value)
    // (a patched material's own uniforms, onBeforeCompile's: the program holds them. A stock material's are its own
    // properties above, and walking its ~150 uniforms each costs a third of the sample.)
    if (m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) return
    const live = propsOf(gl, m)?.uniforms as Record<string, { value: unknown } | undefined> | undefined
    if (live) for (const k in live) value(tag, live[k]?.value)
  }

  const visit = (o: THREE.Object3D, inherited: string) => {
    const tag = (o.userData.perf as string | undefined) ?? inherited
    const m = o as THREE.Mesh
    if (m.geometry && m.material) {
      geometry(tag, m.geometry, o)
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) material(tag, mat)
      const morph = (o as THREE.InstancedMesh).morphTexture
      if (morph) texture(tag, morph)
      const bones = (o as THREE.SkinnedMesh).skeleton?.boneTexture
      if (bones) texture(tag, bones)
    }
    const shadow = (o as THREE.DirectionalLight).shadow
    if (shadow?.map) target('lights', shadow.map as Target)
    for (const c of o.children) visit(c, tag)
  }
  visit(scene, 'other')
  for (const t of [scene.background, scene.environment]) if ((t as THREE.Texture | null)?.isTexture) texture('scene', t as THREE.Texture)
  // (every target the renderer has drawn into, which no material needs to reach: the sun-shade map, shadow maps)
  for (const rt of targets) target('render targets', rt)
  const cv = canvasBytes(images)
  return { bytes: out, canvases: { bytes: cv.bytes, count: cv.count } }
}

// ——— the ledger ———

interface Entry {
  ledger: DrawLedger
  install: () => () => void
  /** mounted users; the first installs, the last uninstalls */
  refs: number
  uninstall: (() => void) | null
}
const entries = new WeakMap<THREE.WebGLRenderer, Entry>()

function create(gl: THREE.WebGLRenderer, get: Get): Entry {
  const ctx = gl.getContext() as WebGL2RenderingContext
  const ext = typeof ctx.createQuery === 'function' ? (ctx.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null) : null
  const s = {
    on: false,
    timerOn: true,
    acc: newByPass(),
    draws: 0,
    t0: 0,
    began: false,
    ran: false,
    query: null as WebGLQuery | null,
    pending: [] as { q: WebGLQuery; drew: boolean }[],
    cpuNow: 0,
    gpuNow: null as number | null,
    gpu: [] as Timed[],
    cpu: [] as Timed[],
    stall: [] as Timed[],
    stallAcc: 0,
    programs: gl.info.programs?.length ?? 0,
    newProgs: [] as Timed[],
    shadowFrames: [] as Timed[],
    sunShadeFrames: [] as Timed[],
    born: performance.now(),
    tags: new WeakMap<THREE.Object3D, string>(),
    drawn: new WeakSet<THREE.BufferGeometry>(),
    targets: new Set<Target>(),
    lastSample: 0,
    sample: null as ReturnType<typeof sampleBytes> | null,
    sampleMs: 0,
  }
  const ledger: DrawLedger = {
    last: null,
    shadow: null,
    sunShade: null,
    shadowRate: () => {
      recent(s.shadowFrames, performance.now())
      return s.shadowFrames.length / (WINDOW / 1000)
    },
    sunShadeRate: () => {
      const now = performance.now()
      recent(s.sunShadeFrames, now, SUN_WINDOW)
      // (the first 12 s count over the time the ledger has existed, not a window it hasn't filled)
      return s.sunShadeFrames.length / (Math.min(SUN_WINDOW, Math.max(2000, now - s.born)) / 1000)
    },
    wantSample: () => true,
    timer: (on) => void (s.timerOn = on),
    stats: (fresh = false) => {
      const now = performance.now()
      if (fresh || (s.on && now - s.lastSample >= SAMPLE_EVERY && ledger.wantSample())) takeSample(now)
      for (const a of [s.gpu, s.cpu, s.stall, s.newProgs]) recent(a, now)
      const sample = s.sample
      // (JS heap: Chrome only)
      const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null
      return {
        sampled: sample !== null,
        gpuMs: median(s.gpu),
        cpuMs: median(s.cpu) ?? 0,
        stallMs: sum(s.stall),
        newPrograms: sum(s.newProgs),
        shadowRedraw: ledger.shadow && frameLike(ledger.shadow),
        sunShade: ledger.sunShade && frameLike(ledger.sunShade),
        sunShadeRate: ledger.sunShadeRate(),
        bytes: sample?.bytes ?? { geometry: 0, geometryIdle: 0, textures: 0, targets: 0, byTag: {} },
        canvases: sample?.canvases ?? { bytes: 0, count: 0 },
        heap,
        sampleMs: s.sampleMs,
      }
    },
  }

  const takeSample = (now: number) => {
    s.lastSample = now
    s.tags = new WeakMap()
    s.sample = sampleBytes(gl, get().scene, s.drawn, s.targets)
    s.sampleMs = performance.now() - now
  }

  /** the frame that just ended, from the accumulators */
  const snapshot = (now: number) => {
    const passes = { main: newTotals(), shadow: newTotals(), 'sun-shade': newTotals(), other: newTotals() }
    for (const pass of PASSES)
      for (const t of s.acc[pass].values()) {
        passes[pass].calls += t.calls
        passes[pass].triangles += t.triangles
      }
    const r = gl.info.render
    const f: LedgerFrame = {
      calls: PASSES.reduce((n, p) => n + passes[p].calls, 0),
      triangles: PASSES.reduce((n, p) => n + passes[p].triangles, 0),
      info: { calls: r.calls, triangles: r.triangles },
      passes,
      byPass: s.acc,
      cpuMs: s.cpuNow,
      gpuMs: s.gpuNow,
    }
    ledger.last = f
    if (passes.shadow.calls) {
      ledger.shadow = f
      s.shadowFrames.push({ t: now, v: 1 })
    }
    if (passes['sun-shade'].calls) {
      ledger.sunShade = f
      s.sunShadeFrames.push({ t: now, v: 1 })
    }
  }

  // the frame's start: book the frame that ended, reset the counters, open the timer
  const begin = () => {
    s.ran = true
    const now = performance.now()
    const drew = s.draws > 0
    // (a renderer that drew nothing, e.g. the garden while the Vestidor is open, has no frame to book or time)
    if (drew) snapshot(now)
    gl.info.reset()
    s.acc = newByPass()
    s.draws = 0
    s.t0 = now
    if (s.stallAcc) s.stall.push({ t: now, v: s.stallAcc })
    s.stallAcc = 0
    const n = gl.info.programs?.length ?? 0
    if (n > s.programs) s.newProgs.push({ t: now, v: n - s.programs })
    s.programs = n
    s.began = false
    // one query at a time; the previous frame's draws say this renderer is live
    if (ext && s.timerOn && drew && !s.query && s.pending.length < 6) {
      s.query = ctx.createQuery()
      ctx.beginQuery(ext.TIME_ELAPSED_EXT, s.query)
      s.began = true
    }
  }
  // the frame's end (after every root has rendered)
  const end = () => {
    if (!s.ran) return
    s.ran = false
    const now = performance.now()
    const drew = s.draws > 0
    if (drew) {
      s.cpuNow = now - s.t0
      s.cpu.push({ t: now, v: s.cpuNow })
    }
    if (s.query && ext) {
      ctx.endQuery(ext.TIME_ELAPSED_EXT)
      if (drew) s.pending.push({ q: s.query, drew })
      else ctx.deleteQuery(s.query)
      s.query = null
    }
    if (ext && s.pending.length) {
      const disjoint = ctx.getParameter(ext.GPU_DISJOINT_EXT) as boolean
      while (s.pending.length && ctx.getQueryParameter(s.pending[0]!.q, ctx.QUERY_RESULT_AVAILABLE)) {
        const p = s.pending.shift()!
        const ns = ctx.getQueryParameter(p.q, ctx.QUERY_RESULT) as number
        ctx.deleteQuery(p.q)
        if (!disjoint) {
          s.gpuNow = ns / 1e6
          s.gpu.push({ t: now, v: s.gpuNow })
        }
      }
      if (disjoint) {
        for (const p of s.pending) ctx.deleteQuery(p.q)
        s.pending.length = 0
      }
    }
    if (now - s.lastSample >= SAMPLE_EVERY && ledger.wantSample()) takeSample(now)
  }

  const install = () => {
    const undo: (() => void)[] = []
    const autoReset = gl.info.autoReset
    gl.info.autoReset = false
    gl.info.reset()
    s.programs = gl.info.programs?.length ?? 0
    undo.push(() => void (gl.info.autoReset = autoReset))

    // every draw: three's renderer, its shadow map and its blur all call this one
    const direct = gl.renderBufferDirect
    const wrapped: typeof direct = function (this: unknown, camera, scene, geometry, material, object, group) {
      const r = gl.info.render
      const c0 = r.calls
      const t0 = r.triangles
      direct.call(this, camera, scene, geometry, material, object, group)
      const calls = r.calls - c0
      const triangles = r.triangles - t0
      if (!calls && !triangles) return
      // (a shadow draw comes with no scene)
      const pass: Pass = scene === null ? 'shadow' : camera === get().camera ? 'main' : camera.layers.mask === 1 << SUN_CASTERS ? 'sun-shade' : 'other'
      const tag = tagOf(object, s.tags)
      const m = s.acc[pass]
      let t = m.get(tag)
      if (!t) m.set(tag, (t = newTotals()))
      t.calls += calls
      t.triangles += triangles
      s.draws++
      s.drawn.add(geometry)
    }
    gl.renderBufferDirect = wrapped
    undo.push(() => {
      if (gl.renderBufferDirect === wrapped) gl.renderBufferDirect = direct
    })

    // the targets drawn into: their depth buffers and shadow maps hang off no material
    const setTarget = gl.setRenderTarget
    const trackedSet: typeof setTarget = function (this: unknown, rt, ...rest) {
      if (rt && !s.targets.has(rt)) {
        s.targets.add(rt)
        rt.addEventListener('dispose', () => s.targets.delete(rt))
      }
      return setTarget.call(this, rt, ...rest)
    }
    gl.setRenderTarget = trackedSet
    undo.push(() => {
      if (gl.setRenderTarget === trackedSet) gl.setRenderTarget = setTarget
    })

    // compile stalls: three reads a program's link status the first time it draws with it, and the read waits for the compile
    const own = ctx as unknown as Record<string, unknown>
    for (const name of ['getProgramParameter', 'getProgramInfoLog', 'getShaderParameter', 'getShaderInfoLog']) {
      const was = own[name] as (...a: unknown[]) => unknown
      const timed = (...a: unknown[]) => {
        const t = performance.now()
        const r = was.apply(ctx, a)
        s.stallAcc += performance.now() - t
        return r
      }
      const shadowed = Object.prototype.hasOwnProperty.call(ctx, name)
      own[name] = timed
      undo.push(() => {
        if (own[name] !== timed) return
        if (shadowed) own[name] = was
        else delete own[name]
      })
    }

    const offBegin = addEffect(begin)
    const offEnd = addAfterEffect(end)
    undo.push(() => {
      offBegin()
      offEnd()
      if (s.query && ext) {
        ctx.endQuery(ext.TIME_ELAPSED_EXT)
        ctx.deleteQuery(s.query)
        s.query = null
      }
      for (const p of s.pending) ctx.deleteQuery(p.q)
      s.pending.length = 0
    })
    s.on = true
    return () => {
      s.on = false
      for (const u of undo.reverse()) u()
    }
  }

  return { ledger, install, refs: 0, uninstall: null }
}

/** Installs the ledger on the Canvas's renderer (once, however many users) and gives it back. */
export function useDrawLedger(): DrawLedger {
  const gl = useThree((st) => st.gl)
  const get = useThree((st) => st.get) as unknown as Get
  const entry = useMemo(() => {
    let e = entries.get(gl)
    if (!e) entries.set(gl, (e = create(gl, get)))
    return e
  }, [gl, get])
  useEffect(() => {
    if (entry.refs++ === 0) entry.uninstall = entry.install()
    return () => {
      if (--entry.refs === 0) {
        entry.uninstall?.()
        entry.uninstall = null
      }
    }
  }, [entry])
  return entry.ledger
}

/** what `window.__perf` is in DEV */
export interface PerfApi {
  frame: () => FrameLike | null
  stats: () => LedgerStats
  timer: (on: boolean) => void
}

export const perfApi = (l: DrawLedger): PerfApi => ({
  frame: () => (l.last ? frameLike(l.last) : null),
  stats: () => l.stats(true),
  timer: l.timer,
})
