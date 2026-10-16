// usage: node mapline.mjs src/path.ts:LINE ...  → original line via the dev server's inline source map
import { TraceMap, originalPositionFor } from '/Users/gerardogalan/Code/portfolio-pinata/node_modules/.pnpm/@jridgewell+trace-mapping@0.3.31/node_modules/@jridgewell/trace-mapping/dist/trace-mapping.mjs'
for (const a of process.argv.slice(2)) {
  const [p, l] = a.split(':')
  const text = await (await fetch(`http://localhost:3003/src/${p.replace(/^src\//, '')}`)).text()
  const m = text.match(/sourceMappingURL=data:application\/json;(?:charset=utf-8;)?base64,([A-Za-z0-9+/=]+)/)
  if (!m) { console.log(a, 'no map'); continue }
  const map = new TraceMap(JSON.parse(Buffer.from(m[1], 'base64').toString()))
  const genLine = text.split('\n')[Number(l) - 1] ?? ''
  // first non-space column
  const col = Math.max(0, genLine.search(/\S/))
  const o = originalPositionFor(map, { line: Number(l), column: col })
  console.log(a, '->', `${p}:${o.line}`, '|', genLine.trim().slice(0, 110))
}
