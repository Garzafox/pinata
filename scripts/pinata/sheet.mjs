// PROTOTYPE tooling — a labelled contact sheet of images, for comparing rounds or sending to the user.
// usage: node scripts/pinata/sheet.mjs <out.png> <columns> <cell-width> <image> [<image> ...]
import { chromium } from 'playwright-core'
import { basename } from 'node:path'
import { readFileSync } from 'node:fs'

const [out, cols, width, ...files] = process.argv.slice(2)
if (!out || !files.length) {
  console.error('usage: node scripts/pinata/sheet.mjs <out.png> <columns> <cell-width> <image> ...')
  process.exit(2)
}
const w = Number(width)
const src = (f) => `data:image/${f.endsWith('.webp') ? 'webp' : 'png'};base64,${readFileSync(f).toString('base64')}`
const cell = (f) => `<figure style="margin:0"><img src="${src(f)}" style="width:${w}px"><figcaption>${basename(f)}</figcaption></figure>`
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: Number(cols) * (w + 4), height: 400 } })
await p.setContent(
  `<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:4px;font:600 13px system-ui;background:#fff">${files.map(cell).join('')}</body>`,
)
await p.waitForTimeout(400)
await p.screenshot({ path: out, fullPage: true })
await browser.close()
console.log(`wrote ${out}`)
