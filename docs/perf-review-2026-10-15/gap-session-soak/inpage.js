// Injected before the page's own scripts (page.addInitScript): a GPU-resource ledger kept by wrapping WebGL2's calls
// (live buffers/textures/renderbuffers/programs/shaders/VAOs/framebuffers, their bytes, link and upload time, and
// which program sources were linked more than once), a frame-time collector (rAF deltas), and a long-task observer.
// The soak's sampler reads and resets the windows through window.__soak.
;(() => {
  const W = window
  const now = () => performance.now()
  const S = {
    // windows excluded from frame stats (the sampler's own CDP calls: forced GCs, heap snapshots)
    busy: [],
    busyOn: 0,
    frames: [],
    lastRaf: 0,
    longtasks: [],
    gl: {
      buffers: new Map(), // WebGLBuffer -> bytes
      textures: new Map(), // WebGLTexture -> {levels: Map<key, bytes>, mip: bool}
      renderbuffers: new Map(),
      programs: new Set(),
      shaders: new Set(),
      vaos: new Set(),
      framebuffers: new Set(),
      created: { buffer: 0, texture: 0, renderbuffer: 0, program: 0, shader: 0, vao: 0, framebuffer: 0 },
      deleted: { buffer: 0, texture: 0, renderbuffer: 0, program: 0, shader: 0, vao: 0, framebuffer: 0 },
      // per window, reset by take()
      win: { linkMs: 0, links: 0, relinks: 0, uploadMs: 0, uploads: 0, uploadBytes: 0, bufMs: 0, bufBytes: 0 },
      linkedSigs: new Map(), // program source hash -> {n, sig}
      relinkBySig: new Map(), // sig -> relink count (whole run)
      firstLinkBySig: new Map(),
    },
  }
  W.__soak = S
  S.setBusy = (on) => {
    if (on) S.busyOn = now()
    else {
      S.busy.push([S.busyOn, now() + 400])
      S.busyOn = 0
    }
  }
  const isBusy = (t) => S.busyOn || S.busy.some(([a, b]) => t >= a && t <= b)
  const raf = (t) => {
    if (S.lastRaf) {
      const d = t - S.lastRaf
      if (!isBusy(t) && !isBusy(S.lastRaf)) S.frames.push(d)
    }
    S.lastRaf = t
    requestAnimationFrame(raf)
  }
  requestAnimationFrame(raf)
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!isBusy(e.startTime) && !isBusy(e.startTime + e.duration)) S.longtasks.push(e.duration)
    }).observe({ type: 'longtask', buffered: true })
  } catch {}
  const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor((a.length - 1) * p))] : 0)
  S.take = () => {
    const f = S.frames.slice().sort((a, b) => a - b)
    const lt = S.longtasks
    const g = S.gl.win
    const out = {
      frames: f.length,
      p50: pct(f, 0.5),
      p95: pct(f, 0.95),
      p99: pct(f, 0.99),
      max: f.length ? f[f.length - 1] : 0,
      over33: f.filter((x) => x > 33.4).length,
      over50: f.filter((x) => x > 50).length,
      over100: f.filter((x) => x > 100).length,
      longtasks: lt.length,
      longtaskMs: lt.reduce((a, b) => a + b, 0),
      longtaskMax: lt.length ? Math.max(...lt) : 0,
      gl: { ...g },
    }
    S.frames = []
    S.longtasks = []
    S.busy = S.busy.filter(([, b]) => b > now() - 60000)
    S.gl.win = { linkMs: 0, links: 0, relinks: 0, uploadMs: 0, uploads: 0, uploadBytes: 0, bufMs: 0, bufBytes: 0 }
    return out
  }

  // ── canvases by where they were made (live ones, their pixels) ──
  S.canvases = []
  const site = () => {
    const st = new Error().stack?.split('\n') ?? []
    const f = st.find((l) => l.includes('/src/') && !l.includes('inpage')) ?? st[3] ?? '?'
    const m = /\/src\/(.*?)(\?[^:]*)?:(\d+):\d+/.exec(f)
    return m ? `${m[1]}:${m[3]}` : f.trim().slice(0, 80)
  }
  const ce = Document.prototype.createElement
  Document.prototype.createElement = function (tag, ...rest) {
    const el = ce.call(this, tag, ...rest)
    if (typeof tag === 'string' && tag.toLowerCase() === 'canvas') S.canvases.push({ ref: new WeakRef(el), site: site() })
    return el
  }
  S.canvasSites = () => {
    const by = {}
    S.canvases = S.canvases.filter((c) => {
      const el = c.ref.deref()
      if (!el) return false
      const r = (by[c.site] ??= { n: 0, MB: 0 })
      r.n++
      r.MB += (el.width * el.height * 4) / 2 ** 20
      return true
    })
    return Object.fromEntries(Object.entries(by).sort((a, b) => b[1].MB - a[1].MB).map(([k, v]) => [k, { n: v.n, MB: +v.MB.toFixed(1) }]))
  }
  // ── GPU textures by what in the scene uses them; the rest unreferenced ──
  S.texOwners = (st) => {
    const gl = st.gl
    const props = gl.properties
    const owner = new Map()
    const label = (o) => {
      for (let p = o; p; p = p.parent) if (p.userData && p.userData.perf) return p.userData.perf
      return 'other'
    }
    const addTex = (t, l) => {
      if (!t || !t.isTexture) return
      const wt = props.get(t).__webglTexture
      if (wt && !owner.has(wt)) owner.set(wt, l)
    }
    const geos = new Set()
    st.scene.traverse((o) => {
      if (o.geometry) geos.add(o.geometry)
      if (o.isLight && o.shadow && o.shadow.map) addTex(o.shadow.map.texture, 'shadow map')
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []
      for (const m of mats) {
        const l = `${label(o)} ${m.type}`
        for (const k in m) if (m[k] && m[k].isTexture) addTex(m[k], l)
        const u = props.get(m).uniforms
        if (u) for (const k in u) {
          const v = u[k] && u[k].value
          if (v && v.isTexture) addTex(v, l)
          else if (Array.isArray(v)) for (const x of v) addTex(x, l)
        }
      }
    })
    if (st.scene.background && st.scene.background.isTexture) addTex(st.scene.background, 'background')
    if (st.scene.environment) addTex(st.scene.environment, 'environment')
    const by = {}
    for (const [wt, r] of S.gl.textures) {
      let b = 0
      for (const v of r.levels.values()) b += v
      if (r.mip && !r.levels.has('storage')) b *= 1.333
      const l = owner.get(wt) ?? 'UNREFERENCED'
      const e = (by[l] ??= { n: 0, MB: 0 })
      e.n++
      e.MB += b / 2 ** 20
    }
    return { sceneGeometries: geos.size, textures: Object.fromEntries(Object.entries(by).sort((a, b) => b[1].MB - a[1].MB).map(([k, v]) => [k, { n: v.n, MB: +v.MB.toFixed(1) }])) }
  }

  // ── the WebGL2 ledger ──
  const P = W.WebGL2RenderingContext && W.WebGL2RenderingContext.prototype
  if (!P) return
  const L = S.gl
  const bound = new Map() // target -> buffer
  let vao = null
  const vaoElem = new Map()
  let unit = 0x84c0
  const texBound = new Map() // `${unit}:${target}` -> tex
  let rbBound = null
  const shaderSrc = new WeakMap()
  const progShaders = new WeakMap()
  const bppSized = {
    0x8058: 4, 0x8c43: 4, 0x8051: 4, 0x8c41: 4, 0x822b: 2, 0x8229: 1, 0x881a: 8, 0x881b: 8, 0x822f: 4, 0x822d: 2, 0x8814: 16, 0x8815: 16, 0x8230: 8, 0x822e: 4,
    0x81a5: 2, 0x81a6: 4, 0x88f0: 4, 0x8cac: 4, 0x8cad: 8, 0x84f9: 4, 0x8236: 4, 0x8d70: 16, 0x8d7c: 4, 0x8232: 1, 0x8238: 4, 0x823a: 2, 0x8c3a: 4, 0x8c3d: 4, 0x8059: 4, 0x906f: 4, 0x8d62: 2, 0x8056: 2, 0x8057: 2,
  }
  const typeBytes = { 0x1401: 1, 0x1400: 1, 0x1403: 2, 0x1402: 2, 0x1405: 4, 0x1404: 4, 0x1406: 4, 0x140b: 2, 0x8d61: 2, 0x8033: 2, 0x8034: 2, 0x8363: 2, 0x84fa: 4, 0x8368: 4 }
  const chans = { 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2, 0x1909: 1, 0x190a: 2, 0x1906: 1, 0x1902: 1, 0x84f9: 1, 0x8d99: 4, 0x8d98: 3, 0x8228: 2, 0x8d94: 1 }
  const bppOf = (internal, format, type) => {
    if (bppSized[internal]) return bppSized[internal]
    const c = chans[format] ?? chans[internal] ?? 4
    const t = typeBytes[type] ?? 1
    if (type === 0x8363 || type === 0x8033 || type === 0x8034) return 2
    if (type === 0x84fa || type === 0x8368) return 4
    return c * t
  }
  const texTarget = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t)
  const texRec = (target) => {
    const tex = texBound.get(`${unit}:${texTarget(target)}`)
    if (!tex) return null
    let r = L.textures.get(tex)
    if (!r) L.textures.set(tex, (r = { levels: new Map(), mip: false }))
    return r
  }
  const wrap = (name, fn) => {
    const orig = P[name]
    if (!orig) return
    P[name] = function (...a) {
      return fn.call(this, orig, a)
    }
  }
  wrap('createBuffer', function (o, a) {
    const b = o.apply(this, a)
    L.buffers.set(b, 0)
    L.created.buffer++
    return b
  })
  wrap('deleteBuffer', function (o, a) {
    if (a[0] && L.buffers.delete(a[0])) L.deleted.buffer++
    return o.apply(this, a)
  })
  wrap('bindBuffer', function (o, a) {
    bound.set(a[0], a[1])
    if (a[0] === 0x8893) vaoElem.set(vao, a[1])
    return o.apply(this, a)
  })
  wrap('bindVertexArray', function (o, a) {
    vao = a[0]
    bound.set(0x8893, vaoElem.get(vao) ?? null)
    return o.apply(this, a)
  })
  wrap('createVertexArray', function (o, a) {
    const v = o.apply(this, a)
    L.vaos.add(v)
    L.created.vao++
    return v
  })
  wrap('deleteVertexArray', function (o, a) {
    if (a[0] && L.vaos.delete(a[0])) L.deleted.vao++
    vaoElem.delete(a[0])
    return o.apply(this, a)
  })
  wrap('bufferData', function (o, a) {
    const t0 = now()
    const r = o.apply(this, a)
    const b = bound.get(a[0])
    const bytes = typeof a[1] === 'number' ? a[1] : a[1] ? a[1].byteLength : 0
    if (b && L.buffers.has(b)) L.buffers.set(b, bytes)
    L.win.bufMs += now() - t0
    L.win.bufBytes += bytes
    return r
  })
  wrap('bufferSubData', function (o, a) {
    const t0 = now()
    const r = o.apply(this, a)
    L.win.bufMs += now() - t0
    L.win.bufBytes += a[2] && a[2].byteLength ? a[2].byteLength : 0
    return r
  })
  wrap('createTexture', function (o, a) {
    const t = o.apply(this, a)
    L.textures.set(t, { levels: new Map(), mip: false })
    L.created.texture++
    return t
  })
  wrap('deleteTexture', function (o, a) {
    if (a[0] && L.textures.delete(a[0])) L.deleted.texture++
    return o.apply(this, a)
  })
  wrap('activeTexture', function (o, a) {
    unit = a[0]
    return o.apply(this, a)
  })
  wrap('bindTexture', function (o, a) {
    texBound.set(`${unit}:${a[0]}`, a[1])
    return o.apply(this, a)
  })
  const upload = (bytes, t0) => {
    L.win.uploadMs += now() - t0
    L.win.uploads++
    L.win.uploadBytes += bytes
  }
  wrap('texImage2D', function (o, a) {
    const t0 = now()
    const r = o.apply(this, a)
    const [target, level, internal] = a
    let w, h, format, type
    if (a.length >= 8) [, , , w, h, , format, type] = a
    else {
      ;[, , , format, type] = a
      const src = a[5]
      w = src?.videoWidth || src?.displayWidth || src?.naturalWidth || src?.width || 0
      h = src?.videoHeight || src?.displayHeight || src?.naturalHeight || src?.height || 0
    }
    const rec = texRec(target)
    const bytes = w * h * bppOf(internal, format, type)
    if (rec) rec.levels.set(`${target}:${level}`, bytes)
    upload(bytes, t0)
    return r
  })
  wrap('texImage3D', function (o, a) {
    const t0 = now()
    const r = o.apply(this, a)
    const [target, level, internal, w, h, d, , format, type] = a
    const rec = texRec(target)
    const bytes = w * h * d * bppOf(internal, format, type)
    if (rec) rec.levels.set(`${target}:${level}`, bytes)
    upload(bytes, t0)
    return r
  })
  wrap('texStorage2D', function (o, a) {
    const t0 = now()
    const r = o.apply(this, a)
    const [target, levels, internal, w, h] = a
    const rec = texRec(target)
    let bytes = 0
    for (let l = 0; l < levels; l++) bytes += Math.max(1, w >> l) * Math.max(1, h >> l) * bppOf(internal)
    if (target === 0x8513) bytes *= 6
    if (rec) {
      rec.levels.clear()
      rec.levels.set('storage', bytes)
    }
    upload(0, t0)
    return r
  })
  wrap('texStorage3D', function (o, a) {
    const t0 = now()
    const r = o.apply(this, a)
    const [target, levels, internal, w, h, d] = a
    const rec = texRec(target)
    let bytes = 0
    for (let l = 0; l < levels; l++) bytes += Math.max(1, w >> l) * Math.max(1, h >> l) * (target === 0x806f ? Math.max(1, d >> l) : d) * bppOf(internal)
    if (rec) {
      rec.levels.clear()
      rec.levels.set('storage', bytes)
    }
    upload(0, t0)
    return r
  })
  for (const n of ['texSubImage2D', 'texSubImage3D', 'copyTexSubImage2D', 'compressedTexSubImage2D']) {
    wrap(n, function (o, a) {
      const t0 = now()
      const r = o.apply(this, a)
      upload(0, t0)
      return r
    })
  }
  wrap('compressedTexImage2D', function (o, a) {
    const t0 = now()
    const r = o.apply(this, a)
    const rec = texRec(a[0])
    const bytes = a[6]?.byteLength ?? 0
    if (rec) rec.levels.set(`${a[0]}:${a[1]}`, bytes)
    upload(bytes, t0)
    return r
  })
  wrap('generateMipmap', function (o, a) {
    const rec = texRec(a[0])
    if (rec) rec.mip = true
    return o.apply(this, a)
  })
  wrap('createRenderbuffer', function (o, a) {
    const r = o.apply(this, a)
    L.renderbuffers.set(r, 0)
    L.created.renderbuffer++
    return r
  })
  wrap('deleteRenderbuffer', function (o, a) {
    if (a[0] && L.renderbuffers.delete(a[0])) L.deleted.renderbuffer++
    return o.apply(this, a)
  })
  wrap('bindRenderbuffer', function (o, a) {
    rbBound = a[1]
    return o.apply(this, a)
  })
  wrap('renderbufferStorage', function (o, a) {
    if (rbBound && L.renderbuffers.has(rbBound)) L.renderbuffers.set(rbBound, a[2] * a[3] * bppOf(a[1]))
    return o.apply(this, a)
  })
  wrap('renderbufferStorageMultisample', function (o, a) {
    if (rbBound && L.renderbuffers.has(rbBound)) L.renderbuffers.set(rbBound, a[3] * a[4] * bppOf(a[2]) * Math.max(1, a[1]))
    return o.apply(this, a)
  })
  wrap('createFramebuffer', function (o, a) {
    const f = o.apply(this, a)
    L.framebuffers.add(f)
    L.created.framebuffer++
    return f
  })
  wrap('deleteFramebuffer', function (o, a) {
    if (a[0] && L.framebuffers.delete(a[0])) L.deleted.framebuffer++
    return o.apply(this, a)
  })
  wrap('createProgram', function (o, a) {
    const p = o.apply(this, a)
    L.programs.add(p)
    L.created.program++
    progShaders.set(p, [])
    return p
  })
  wrap('deleteProgram', function (o, a) {
    if (a[0] && L.programs.delete(a[0])) L.deleted.program++
    return o.apply(this, a)
  })
  wrap('createShader', function (o, a) {
    const s = o.apply(this, a)
    L.shaders.add(s)
    L.created.shader++
    return s
  })
  wrap('deleteShader', function (o, a) {
    if (a[0] && L.shaders.delete(a[0])) L.deleted.shader++
    return o.apply(this, a)
  })
  wrap('shaderSource', function (o, a) {
    shaderSrc.set(a[0], a[1])
    return o.apply(this, a)
  })
  wrap('attachShader', function (o, a) {
    progShaders.get(a[0])?.push(a[1])
    return o.apply(this, a)
  })
  const hash = (s) => {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    return (h >>> 0).toString(36)
  }
  const sigOf = (src) => {
    const type = /#define SHADER_TYPE (\S+)/.exec(src)?.[1] ?? '?'
    const name = /#define SHADER_NAME (.*)/.exec(src)?.[1]?.trim() ?? ''
    const us = [...new Set([...src.matchAll(/uniform\s+\w+\s+(u[A-Z]\w*)/g)].map((m) => m[1]))].slice(0, 4).join(',')
    return `${type}${name && name !== type ? `:${name}` : ''}${us ? ` [${us}]` : ''}`
  }
  const pendingLink = new WeakMap()
  wrap('linkProgram', function (o, a) {
    const t0 = now()
    const r = o.apply(this, a)
    const srcs = (progShaders.get(a[0]) ?? []).map((s) => shaderSrc.get(s) ?? '')
    const all = srcs.join('\n//--\n')
    const h = hash(all)
    const sig = sigOf(srcs[1] ?? srcs[0] ?? '')
    const seen = L.linkedSigs.get(h)
    if (seen) {
      seen.n++
      L.win.relinks++
      L.relinkBySig.set(sig, (L.relinkBySig.get(sig) ?? 0) + 1)
    } else {
      L.linkedSigs.set(h, { n: 1, sig })
      L.firstLinkBySig.set(sig, (L.firstLinkBySig.get(sig) ?? 0) + 1)
    }
    L.win.links++
    L.win.linkMs += now() - t0
    pendingLink.set(a[0], true)
    return r
  })
  // the first status query after a link waits for the compile (the stall three takes when it checks)
  wrap('getProgramParameter', function (o, a) {
    if (!pendingLink.get(a[0])) return o.apply(this, a)
    pendingLink.delete(a[0])
    const t0 = now()
    const r = o.apply(this, a)
    L.win.linkMs += now() - t0
    return r
  })
  S.ledger = () => {
    let tb = 0
    for (const r of L.textures.values()) {
      let s = 0
      for (const v of r.levels.values()) s += v
      tb += r.mip && !r.levels.has('storage') ? s * 1.333 : s
    }
    let bb = 0
    for (const v of L.buffers.values()) bb += v
    let rb = 0
    for (const v of L.renderbuffers.values()) rb += v
    return {
      buffers: L.buffers.size,
      bufferMB: bb / 2 ** 20,
      textures: L.textures.size,
      textureMB: tb / 2 ** 20,
      renderbuffers: L.renderbuffers.size,
      renderbufferMB: rb / 2 ** 20,
      programs: L.programs.size,
      shaders: L.shaders.size,
      vaos: L.vaos.size,
      framebuffers: L.framebuffers.size,
      created: { ...L.created },
      deleted: { ...L.deleted },
      uniquePrograms: L.linkedSigs.size,
    }
  }
  S.relinks = () => ({ relink: Object.fromEntries([...L.relinkBySig].sort((a, b) => b[1] - a[1])), first: Object.fromEntries([...L.firstLinkBySig].sort((a, b) => b[1] - a[1])) })
  S.bigTextures = (n = 25) => {
    const out = []
    for (const [t, r] of L.textures) {
      let s = 0
      for (const v of r.levels.values()) s += v
      out.push(s)
    }
    return out.sort((a, b) => b - a).slice(0, n).map((b) => +(b / 2 ** 20).toFixed(2))
  }
})()
