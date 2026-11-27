// A streaming aggregator for a V8 heap snapshot as CDP sends it (HeapProfiler.addHeapSnapshotChunk): never holds the
// whole JSON, keeps per node only its type, name and self size, skips the edges, and groups by type and name.
export class HeapAgg {
  constructor() {
    this.phase = 'header'
    this.head = ''
    this.num = 0
    this.inNum = false
    this.field = 0
    this.node = 0
    this.tail = ''
    this.inStr = false
    this.esc = false
    this.raw = ''
    this.strings = []
    this.done = false
  }
  feed(chunk) {
    if (this.done) return
    let s = chunk
    while (s.length && !this.done) {
      if (this.phase === 'header') {
        this.head += s
        const at = this.head.indexOf('"nodes":[')
        if (at < 0) return
        const meta = JSON.parse(this.head.slice(0, at).replace(/,\s*$/, '') + '}').snapshot
        this.F = meta.meta.node_fields.length
        this.types = meta.meta.node_types[0]
        this.n = meta.node_count
        this.type = new Uint8Array(this.n)
        this.name = new Int32Array(this.n)
        this.size = new Float64Array(this.n)
        this.iType = meta.meta.node_fields.indexOf('type')
        this.iName = meta.meta.node_fields.indexOf('name')
        this.iSize = meta.meta.node_fields.indexOf('self_size')
        s = this.head.slice(at + 9)
        this.head = ''
        this.phase = 'nodes'
        continue
      }
      if (this.phase === 'nodes') {
        let i = 0
        for (; i < s.length; i++) {
          const c = s.charCodeAt(i)
          if (c >= 48 && c <= 57) {
            this.num = this.num * 10 + (c - 48)
            this.inNum = true
          } else if (c === 44 || c === 93) {
            if (this.inNum) {
              const f = this.field
              if (f === this.iType) this.type[this.node] = this.num
              else if (f === this.iName) this.name[this.node] = this.num
              else if (f === this.iSize) this.size[this.node] = this.num
              this.field++
              if (this.field === this.F) {
                this.field = 0
                this.node++
              }
            }
            this.num = 0
            this.inNum = false
            if (c === 93) {
              this.phase = 'seek'
              i++
              break
            }
          }
        }
        s = s.slice(i)
        continue
      }
      if (this.phase === 'seek') {
        const t = this.tail + s
        const at = t.indexOf('"strings":[')
        if (at < 0) {
          this.tail = t.slice(-16)
          return
        }
        s = t.slice(at + 11)
        this.tail = ''
        this.phase = 'strings'
        continue
      }
      if (this.phase === 'strings') {
        let i = 0
        let start = this.inStr ? 0 : -1
        for (; i < s.length; i++) {
          const c = s.charCodeAt(i)
          if (this.inStr) {
            if (this.esc) this.esc = false
            else if (c === 92) this.esc = true
            else if (c === 34) {
              this.raw += s.slice(start, i)
              let v
              try {
                v = JSON.parse('"' + this.raw + '"')
              } catch {
                v = this.raw
              }
              this.strings.push(v)
              this.raw = ''
              this.inStr = false
            }
          } else if (c === 34) {
            this.inStr = true
            start = i + 1
          } else if (c === 93) {
            this.done = true
            break
          }
        }
        if (this.inStr) this.raw += s.slice(start)
        return
      }
    }
  }
  /** groups: key -> [count, bytes] */
  result() {
    const g = new Map()
    let total = 0
    const strName = (k) => this.strings[k] ?? '?'
    for (let i = 0; i < this.node; i++) {
      const t = this.types[this.type[i]]
      let key
      switch (t) {
        case 'string':
        case 'concatenated string':
        case 'sliced string':
          key = '(string)'
          break
        case 'number':
          key = '(number)'
          break
        case 'code':
          key = '(code)'
          break
        case 'object shape':
          key = '(object shape)'
          break
        case 'closure':
          key = `closure ${strName(this.name[i]).slice(0, 60)}`
          break
        default:
          key = `${t} ${strName(this.name[i]).slice(0, 80)}`
      }
      const r = g.get(key) ?? [0, 0]
      r[0]++
      r[1] += this.size[i]
      g.set(key, r)
      total += this.size[i]
    }
    // closures: also all together
    let cc = 0
    let cb = 0
    for (const [k, [n, b]] of g) if (k.startsWith('closure ')) (cc += n), (cb += b)
    g.set('(all closures)', [cc, cb])
    return { nodes: this.node, totalMB: total / 2 ** 20, groups: Object.fromEntries([...g].sort((a, b) => b[1][1] - a[1][1])) }
  }
}

/** b − a, by group: the biggest growth first */
export function diffAgg(a, b, top = 80) {
  const keys = new Set([...Object.keys(a.groups), ...Object.keys(b.groups)])
  const rows = []
  for (const k of keys) {
    const [n0, b0] = a.groups[k] ?? [0, 0]
    const [n1, b1] = b.groups[k] ?? [0, 0]
    rows.push({ k, dn: n1 - n0, dMB: (b1 - b0) / 2 ** 20, n0, n1, mb1: b1 / 2 ** 20 })
  }
  return {
    byBytes: rows.sort((x, y) => y.dMB - x.dMB).slice(0, top),
    byCount: [...rows].sort((x, y) => y.dn - x.dn).slice(0, top),
  }
}
