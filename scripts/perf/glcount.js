// PROTOTYPE tooling — a GL counter for the headless Chrome scripts (page.addInitScript({ path }), before the page's own
// code runs): draw calls and triangles per rendered frame, how many GL objects are alive and an estimate of their bytes.
// A classic script (an IIFE), so Playwright can inject it as is; shoot.mjs settles on it, the animal gate and the
// view gate read the same numbers.
//
//   window.__glcount = {
//     frames  the last 240 rendered frames, oldest first: { calls, triangles } (a frame without a draw isn't one)
//     live    { programs, textures, buffers, renderbuffers, framebuffers } alive now
//     bytes   { textures, buffers, renderbuffers } GL-level allocation estimates (levels, samples; no driver padding)
//     mark()      starts a new stability window
//     stable(n)   at least n frames after mark(), the last n identical in calls and triangles, `live` unchanged over them
//     median(n)   { calls, triangles } over the last n frames
//   }
//
// A frame ends when the first requestAnimationFrame callback of the next one runs, so draws made outside the callbacks
// (an idle callback) count toward the next frame. Nothing here allocates per draw.
;(() => {
  if (window.__glcount) return
  const FRAMES = 240
  const frames = []
  const vers = [] // `ver` as each frame in `frames` ended
  let total = 0 // frames ever pushed, for mark()
  let markAt = 0
  let calls = 0
  let triangles = 0
  let ts = -1
  let ver = 0 // bumped by every create and delete of a counted object
  const live = { programs: 0, textures: 0, buffers: 0, renderbuffers: 0, framebuffers: 0 }
  const bytes = { textures: 0, buffers: 0, renderbuffers: 0 }

  // ---- frames
  const roll = (t) => {
    if (t === ts) return
    ts = t
    if (!calls) return
    frames.push({ calls, triangles })
    vers.push(ver)
    if (frames.length > FRAMES) (frames.shift(), vers.shift())
    total++
    calls = 0
    triangles = 0
  }
  const raf = window.requestAnimationFrame
  window.requestAnimationFrame = function (cb) {
    return raf.call(
      this,
      typeof cb === 'function'
        ? (t) => {
            roll(t)
            cb(t)
          }
        : cb,
    )
  }

  // ---- draws: TRIANGLES is count / 3, strips and fans count - 2, each once per instance; lines and points are none
  const draw = (mode, count, instances) => {
    calls++
    if (mode === 4) triangles += Math.floor(count / 3) * instances
    else if ((mode === 5 || mode === 6) && count > 2) triangles += (count - 2) * instances
  }
  const patchDraws = (P, ext) => {
    const wrap = (name, make) => {
      const o = P[name]
      if (typeof o === 'function') P[name] = make(o)
    }
    wrap(ext ? 'drawArraysInstancedANGLE' : 'drawArraysInstanced', (o) => function (mode, first, count, n) {
      draw(mode, count, n)
      return o.call(this, mode, first, count, n)
    })
    wrap(ext ? 'drawElementsInstancedANGLE' : 'drawElementsInstanced', (o) => function (mode, count, type, offset, n) {
      draw(mode, count, n)
      return o.call(this, mode, count, type, offset, n)
    })
    if (ext) return
    wrap('drawArrays', (o) => function (mode, first, count) {
      draw(mode, count, 1)
      return o.call(this, mode, first, count)
    })
    wrap('drawElements', (o) => function (mode, count, type, offset) {
      draw(mode, count, 1)
      return o.call(this, mode, count, type, offset)
    })
    wrap('drawRangeElements', (o) => function (mode, start, end, count, type, offset) {
      draw(mode, count, 1)
      return o.call(this, mode, start, end, count, type, offset)
    })
  }

  // ---- bytes per format: the sized formats three.js and the app use, the unsized ones by channels and type; else 4
  const FORMAT_BYTES = {
    0x8058: 4, // RGBA8
    0x8051: 3, // RGB8
    0x8229: 1, // R8
    0x822b: 2, // RG8
    0x881a: 8, // RGBA16F
    0x8814: 16, // RGBA32F
    0x8c43: 4, // SRGB8_ALPHA8
    0x8059: 4, // RGB10_A2
    0x8c3a: 4, // R11F_G11F_B10F
    0x822d: 2, // R16F
    0x822e: 4, // R32F
    0x822f: 4, // RG16F
    0x8230: 8, // RG32F
    0x881b: 6, // RGB16F
    0x8815: 12, // RGB32F
    0x8056: 2, // RGBA4
    0x8057: 2, // RGB5_A1
    0x8d62: 2, // RGB565
    0x8d48: 1, // STENCIL_INDEX8
    0x81a5: 2, // DEPTH_COMPONENT16
    0x81a6: 4, // DEPTH_COMPONENT24
    0x8cac: 4, // DEPTH_COMPONENT32F
    0x88f0: 4, // DEPTH24_STENCIL8
    0x8cad: 8, // DEPTH32F_STENCIL8
  }
  const CHANNELS = { 0x1908: 4, 0x1907: 3, 0x190a: 2, 0x1909: 1, 0x1906: 1, 0x1902: 1 } // RGBA RGB LUMINANCE_ALPHA LUMINANCE ALPHA DEPTH
  const TYPE_BYTES = { 0x1401: 1, 0x140b: 2, 0x8d61: 2, 0x1406: 4, 0x1405: 4 } // UNSIGNED_BYTE HALF_FLOAT (x2) FLOAT UNSIGNED_INT
  const perTexel = (internalFormat, type) =>
    FORMAT_BYTES[internalFormat] ?? (CHANNELS[internalFormat] ? CHANNELS[internalFormat] * (TYPE_BYTES[type] ?? 1) : 4)

  // ---- objects: alive, and what each holds, so a re-specification replaces its old size and a delete frees it
  const alive = new WeakSet()
  const held = new WeakMap() // texture -> { levels: Map(key -> bytes), total, mips }; buffer, renderbuffer -> { total }
  const hold = (obj, kind) => {
    let r = held.get(obj)
    if (!r) held.set(obj, (r = { kind, levels: new Map(), total: 0, mips: false }))
    return r
  }
  const setLevel = (obj, kind, key, n) => {
    const r = hold(obj, kind)
    r.levels.set(key, n)
    let sum = 0
    for (const v of r.levels.values()) sum += v
    bytes[kind] += sum - r.total
    r.total = sum
    return r
  }
  const free = (obj) => {
    const r = held.get(obj)
    if (r) bytes[r.kind] -= r.total
    held.delete(obj)
  }

  const patchContext = (P, webgl2) => {
    const states = new WeakMap() // context -> what is bound where
    const stateOf = (gl) => {
      let s = states.get(gl)
      if (!s) states.set(gl, (s = { unit: 0, textures: new Map(), buffers: new Map(), elements: new Map(), vao: null, rb: null }))
      return s
    }
    // the bookkeeping must never break a call: whatever it gets wrong, the original still runs
    const wrap = (name, before) => {
      const o = P[name]
      if (typeof o !== 'function') return
      P[name] = function (...a) {
        try {
          before.call(this, a, stateOf(this))
        } catch {}
        return o.apply(this, a)
      }
    }
    const lifecycle = (what, key) => {
      const make = P['create' + what]
      if (typeof make !== 'function') return
      P['create' + what] = function (...a) {
        const obj = make.apply(this, a)
        if (obj) (alive.add(obj), live[key]++, ver++)
        return obj
      }
      const del = P['delete' + what]
      P['delete' + what] = function (obj) {
        if (obj && alive.delete(obj)) (live[key]--, ver++, free(obj))
        return del.call(this, obj)
      }
    }
    lifecycle('Program', 'programs')
    lifecycle('Texture', 'textures')
    lifecycle('Buffer', 'buffers')
    lifecycle('Renderbuffer', 'renderbuffers')
    lifecycle('Framebuffer', 'framebuffers')

    // textures: a cube map's faces share one binding point
    const target = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t)
    const bound = (s, t) => s.textures.get(s.unit + ':' + target(t))
    wrap('activeTexture', (a, s) => (s.unit = a[0] - 0x84c0))
    wrap('bindTexture', (a, s) => s.textures.set(s.unit + ':' + target(a[0]), a[1]))
    wrap('texImage2D', (a, s) => {
      const tex = bound(s, a[0])
      if (!tex) return
      // (target, level, internalformat, width, height, border, format, type, data) or (…, internalformat, format, type, source)
      let w, h, type
      if (a.length >= 8) [w, h, type] = [a[3], a[4], a[7]]
      else {
        const src = a[5]
        w = src.naturalWidth || src.videoWidth || src.displayWidth || src.width
        h = src.naturalHeight || src.videoHeight || src.displayHeight || src.height
        type = a[4]
      }
      setLevel(tex, 'textures', a[0] + ':' + a[1], w * h * perTexel(a[2], type))
    })
    wrap('texImage3D', (a, s) => {
      const tex = bound(s, a[0])
      if (tex) setLevel(tex, 'textures', a[0] + ':' + a[1], a[3] * a[4] * a[5] * perTexel(a[2], a[8]))
    })
    wrap('compressedTexImage2D', (a, s) => {
      const tex = bound(s, a[0])
      if (tex) setLevel(tex, 'textures', 'c' + a[0] + ':' + a[1], typeof a[6] === 'number' ? a[6] : a[6].byteLength)
    })
    // the whole mip chain at once: a cube map has six faces, a 3D texture halves its depth with the rest
    const storage = (a, s, depth) => {
      const tex = bound(s, a[0])
      if (!tex) return
      const [levels, format, w, h] = [a[1], a[2], a[3], a[4]]
      const per = perTexel(format)
      let n = 0
      for (let l = 0; l < levels; l++) n += Math.max(1, w >> l) * Math.max(1, h >> l) * (depth === undefined ? 1 : a[0] === 0x806f ? Math.max(1, depth >> l) : depth)
      const r = hold(tex, 'textures')
      r.levels.clear()
      r.mips = levels > 1
      setLevel(tex, 'textures', 'storage', n * per * (a[0] === 0x8513 ? 6 : 1))
    }
    wrap('texStorage2D', (a, s) => storage(a, s))
    wrap('texStorage3D', (a, s) => storage(a, s, a[5]))
    // the chain generateMipmap adds to a texture specified level 0 only: a third more (an eighth for 3D)
    wrap('generateMipmap', (a, s) => {
      const tex = bound(s, a[0])
      const r = tex && held.get(tex)
      if (!r || r.mips) return
      r.mips = true
      setLevel(tex, 'textures', 'mips', r.total / (a[0] === 0x806f ? 7 : 3))
    })

    // buffers: the element array binding belongs to the bound vertex array
    wrap('bindVertexArray', (a, s) => (s.vao = a[0]))
    wrap('bindBuffer', (a, s) => (a[0] === 0x8893 ? s.elements.set(s.vao, a[1]) : s.buffers.set(a[0], a[1])))
    wrap('bufferData', (a, s) => {
      const buf = a[0] === 0x8893 ? s.elements.get(s.vao) : s.buffers.get(a[0])
      if (!buf) return
      const d = a[1]
      const size = typeof d === 'number' ? d : a[4] ? a[4] * (d.BYTES_PER_ELEMENT || 1) : d.byteLength - (a[3] || 0) * (d.BYTES_PER_ELEMENT || 1)
      setLevel(buf, 'buffers', 'data', size)
    })

    // renderbuffers: × samples
    wrap('bindRenderbuffer', (a, s) => (s.rb = a[1]))
    wrap('renderbufferStorage', (a, s) => {
      if (s.rb) setLevel(s.rb, 'renderbuffers', 'storage', a[2] * a[3] * perTexel(a[1]))
    })
    wrap('renderbufferStorageMultisample', (a, s) => {
      if (s.rb) setLevel(s.rb, 'renderbuffers', 'storage', Math.max(1, a[1]) * a[3] * a[4] * perTexel(a[2]))
    })

    patchDraws(P, false)
    if (!webgl2) {
      // WebGL1 has instancing only through the extension; patch its object once, where getExtension hands it out
      const get = P.getExtension
      const patched = new WeakSet()
      P.getExtension = function (name) {
        const ext = get.call(this, name)
        if (ext && name === 'ANGLE_instanced_arrays' && !patched.has(ext)) {
          patched.add(ext)
          patchDraws(Object.getPrototypeOf(ext), true)
        }
        return ext
      }
    }
  }
  if (window.WebGL2RenderingContext) patchContext(WebGL2RenderingContext.prototype, true)
  if (window.WebGLRenderingContext) patchContext(WebGLRenderingContext.prototype, false)

  // ---- the API
  const last = (n) => frames.slice(-n)
  window.__glcount = {
    frames,
    live,
    bytes,
    mark() {
      markAt = total
    },
    stable(n) {
      const k = frames.length
      if (total - markAt < n || k < n) return false
      const f = frames[k - 1]
      for (let i = k - n; i < k; i++) if (frames[i].calls !== f.calls || frames[i].triangles !== f.triangles || vers[i] !== ver) return false
      return true
    },
    median(n) {
      const f = last(n)
      const mid = (key) => (f.length ? f.map((x) => x[key]).sort((a, b) => a - b)[f.length >> 1] : 0)
      return { calls: mid('calls'), triangles: mid('triangles') }
    },
  }
})()
