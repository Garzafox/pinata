// PROTOTYPE tooling — the park's ground in motion, for before/after: sequences of frames with the camera moving
// steadily (placed by the script for each frame, so a run is repeatable and every frame is what that camera sees), at
// the user's own angles over the water:
//   lake     Lago Aceración from ~80 m up, oblique, from its west end (the islands)
//   canal    Canal Santa Lucía's east end (its fork and the pond-like arm with its island), from ~60 m
//   lakefar  the lake from ~150 m, far and oblique
//   grove    the treest 60 m square within 250 m of the lake's west tip (the user's corner) from ~70 m, oblique (the
//            trees' painted shadows)
// each with a motion: fly (the fly camera's 100 m/s, forward), drift (10 m/s, forward) or orbit (6°/s round the target).
// Frames are 0.25 s apart on the camera's path (the page runs freely in between, so the ripples move as they would).
// Writes OUT/<view>-<motion>-<look>-<time>/NN.png (and track.json), a contact sheet OUT/<view>-<motion>-<look>-<time>.png
// and its tracked crops (…-track.png: a few shore points followed frame to frame, a row each, at 2×; needs python3 with
// Pillow for the sheets).
// usage: OUT=dir node scripts/parque/motion.mjs [http://localhost:3003] [--look=A] [--time=12]
//        [--views=lake,canal,lakefar,grove] [--motions=fly,drift,orbit] [--frames=12] [--dt=0.25] [--aa=0]
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { acquire } from '../pinata/slot.mjs'

const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:3003'
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d
const look = arg('look', 'A')
const time = arg('time', '12')
const aa = arg('aa', '')
const views = arg('views', 'lake,canal,lakefar').split(',').filter(Boolean)
const motions = arg('motions', 'fly,drift,orbit').split(',').filter(Boolean)
const frames = Number(arg('frames', '12'))
const dt = Number(arg('dt', '0.25'))
const out = process.env.OUT ?? path.join(os.tmpdir(), 'parque-motion')
fs.mkdirSync(out, { recursive: true })

// one of a few machine-wide shoot slots (pinata/slot.mjs), at low priority (Chrome inherits it): parallel builders
// queue here instead of opening ten browsers at once
await acquire('shoot')
os.setPriority(10)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 2000)))
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 2000)))
// the page, flying, panels hidden, marked (another session's edit can reload it under us: the mark says it didn't)
async function ready() {
  await page.goto(`${base}/prototype/parque?${new URLSearchParams({ time, look, ...(aa ? { aa } : {}) })}`)
  await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin, null, { timeout: 120000 })
  await page.waitForTimeout(9000)
  await page.keyboard.press('p') // fold the perf panel
  await page.keyboard.press('f') // fly: the gardener's follow camera lets go
  await page.waitForTimeout(1500)
  // only the canvas: the page's panels hidden
  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    let box = c
    while (box.parentElement && box.parentElement.children.length === 1) box = box.parentElement
    for (const e of box.parentElement.children) if (e !== box) e.style.display = 'none'
    window.__motion = true
  })
}
const intact = () => page.evaluate(() => window.__motion === true).catch(() => false)
await ready()

// each view: a camera and a target (x, y, z), and the forward direction (x, z) the fly and the drift move along
const setups = await page.evaluate(() => {
  const p = window.__park
  const lake = p.water.filter((w) => w.name === 'Lago Aceración').sort((a, b) => b.ring.length - a.ring.length)[0].ring
  const tip = lake.reduce((a, q) => (q[0] < a[0] ? q : a))
  const mean = (r) => r.reduce((s, q) => [s[0] + q[0] / r.length, s[1] + q[1] / r.length], [0, 0])
  const [lx, lz] = mean(lake)
  // the canal's east end: its fork, the pond-like arm with its island, and the channel on toward the avenue
  const canal = p.water.find((w) => w.name === 'Canal Santa Lucía').ring
  const end = canal.reduce((a, q) => (q[0] > a[0] ? q : a))
  const [cx, cz] = [end[0] - 90, end[1] + 20]
  // shore points followed frame to frame (the tracked crops): the water's ring vertices nearest a place
  const lakeW = p.water.find((w) => w.ring === lake)
  const canalW = p.water.find((w) => w.name === 'Canal Santa Lucía')
  const nearest = (rings, x, z) => rings.flat().reduce((a, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? q : a))
  const at = ([x, z]) => [x, -0.3, z]
  // grove: the user's corner's treest 60 m square (their painted shadows), from ~70 m up, oblique from the south-west
  const cells = new Map()
  for (let t = 0; t < p.trees.length; t += 4) {
    const k = `${Math.floor(p.trees[t] / 60)},${Math.floor(p.trees[t + 1] / 60)}`
    cells.set(k, (cells.get(k) ?? 0) + 1)
  }
  // (the user's corner of the park: the square within 250 m of the lake's west tip with the most trees)
  const near250 = ([k]) => {
    const [i, j] = k.split(',').map(Number)
    return Math.hypot((i + 0.5) * 60 - tip[0], (j + 0.5) * 60 - tip[1]) < 250
  }
  const [gk] = [...cells.entries()].filter(near250).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  const [gi, gj] = gk.split(',').map(Number)
  const [gx, gz] = [(gi + 0.5) * 60, (gj + 0.5) * 60]
  const treeNear = (x, z) => {
    let b = null
    for (let t = 0; t < p.trees.length; t += 4) if (!b || Math.hypot(p.trees[t] - x, p.trees[t + 1] - z) < Math.hypot(b[0] - x, b[1] - z)) b = [p.trees[t], p.trees[t + 1]]
    return b
  }
  return {
    grove: { cam: [gx - 60, 70, gz + 60], target: [gx, 0, gz], fwd: [0.7, -0.7], track: [at(treeNear(gx, gz)), at(treeNear(gx + 30, gz - 20))] },
    // from the south-west of the islands, looking north-east up the lake
    lake: {
      cam: [tip[0] - 40, 80, tip[1] + 90],
      target: [tip[0] + 70, 0, tip[1] - 10],
      fwd: [1, 0],
      track: [at(nearest([lake], tip[0] + 40, tip[1] + 30)), at(nearest(lakeW.holes, tip[0] + 60, tip[1])), at(nearest([lake], tip[0] + 150, tip[1] - 40))],
    },
    // from the south of the canal's end and the pond, looking north
    canal: {
      cam: [cx - 50, 60, cz + 80],
      target: [cx, 0, cz],
      fwd: [0.6, -0.8],
      track: [at(nearest([canalW.ring], cx - 40, cz - 10)), at(nearest([canalW.ring], cx + 20, cz + 20)), at(nearest(canalW.holes, cx, cz))],
    },
    lakefar: { cam: [lx - 260, 150, lz + 200], target: [lx - 40, 0, lz], fwd: [0.8, -0.6], track: [at(nearest([lake], lx - 60, lz + 40)), at(nearest(lakeW.holes, lx - 100, lz))] },
  }
})

// the camera for frame time t of a motion
function place({ s, motion, t, first }) {
  const { camera, controls } = window.__jardin
  controls.maxPolarAngle = 1.45
  let cam = [...s.cam]
  let target = [...s.target]
  if (motion === 'fly' || motion === 'drift') {
    const v = motion === 'fly' ? 100 : 10
    const [fx, fz] = s.fwd
    const l = Math.hypot(fx, fz)
    cam = [cam[0] + (fx / l) * v * t, cam[1], cam[2] + (fz / l) * v * t]
    target = [target[0] + (fx / l) * v * t, target[1], target[2] + (fz / l) * v * t]
  } else {
    const a = ((6 * Math.PI) / 180) * t
    const dx = cam[0] - target[0]
    const dz = cam[2] - target[2]
    cam = [target[0] + dx * Math.cos(a) - dz * Math.sin(a), cam[1], target[2] + dx * Math.sin(a) + dz * Math.cos(a)]
  }
  camera.position.set(...cam)
  controls.target.set(...target)
  controls.update()
  window.__motionCam = cam
  // (damping would carry the last frame's motion on: stop it)
  if (first) controls.enableDamping = false
}

/** a sequence's frames into dir; returns where the tracked shore points were on screen, a list a frame (null if the
 * page reloaded under it) */
async function sequence(s, motion, name, dir) {
  const track = []
  for (let k = 0; k < frames; k++) {
    await page.evaluate(place, { s, motion, t: k * dt, first: k === 0 })
    // the first frame of a sequence waits for the near trees to stream in; then two frames drawn with this camera
    await page.waitForTimeout(k === 0 ? 4000 : 0)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
    await page.screenshot({ path: path.join(dir, `${String(k).padStart(2, '0')}.png`) })
    // a hot update (another session's edit) can remount the fly camera, which moves it: take the frame again
    const moved = await page
      .evaluate(() => {
        const c = window.__jardin.camera.position
        const w = window.__motionCam
        return !w || Math.hypot(c.x - w[0], c.y - w[1], c.z - w[2]) > 0.01
      })
      .catch(() => true)
    if (moved) {
      // (or it reloaded: start again)
      if (!(await intact())) return null
      console.log('the camera moved under frame', k, 'of', name, '- again')
      k--
      continue
    }
    // where the tracked shore points are on screen (px)
    track[k] = await page.evaluate((pts) => {
      const { camera, gl } = window.__jardin
      const r = gl.domElement.getBoundingClientRect()
      return pts.map((q) => {
        const v = camera.position.clone().set(...q).project(camera)
        return [((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height, v.z < 1]
      })
    }, s.track ?? [])
  }
  return track
}

const sheets = []
for (const view of views) {
  const s = setups[view]
  if (!s) throw new Error(`no view ${view}`)
  for (const motion of motions) {
    const name = `${view}-${motion}-${look}-${time.replace('.', '_')}${aa ? `-aa${aa}` : ''}`
    const dir = path.join(out, name)
    fs.mkdirSync(dir, { recursive: true })
    let track
    for (let tries = 0; ; tries++) {
      track = await sequence(s, motion, name, dir)
      if (track && (await intact())) break
      if (tries >= 3) throw new Error('the page keeps reloading')
      console.log('the page reloaded during', name, '- again')
      await ready()
    }
    fs.writeFileSync(path.join(dir, 'track.json'), JSON.stringify(track))
    console.log('frames', dir)
    sheets.push({ name, dir })
  }
}
await browser.close()

// contact sheets: the frames in a row of 4 × 3, each at half size, numbered
const py = `
import sys, os
from PIL import Image, ImageDraw
src, dst = sys.argv[1], sys.argv[2]
fs = sorted(f for f in os.listdir(src) if f.endswith('.png'))
ims = [Image.open(os.path.join(src, f)).convert('RGB') for f in fs]
w, h = ims[0].size[0] // 2, ims[0].size[1] // 2
cols = 4
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (w * cols, h * rows), 'white')
for k, im in enumerate(ims):
  im = im.resize((w, h), Image.LANCZOS)
  ImageDraw.Draw(im).text((6, 4), str(k), fill=(255, 255, 255))
  sheet.paste(im, ((k % cols) * w, (k // cols) * h))
sheet.save(dst)
# the tracked crops: a row for each shore point, its 12 frames side by side, 2x
import json
tp = os.path.join(src, 'track.json')
if os.path.exists(tp):
  tr = json.load(open(tp))
  n = len(tr[0]) if tr and tr[0] else 0
  cw, ch, z = 150, 90, 2
  if n:
    strip = Image.new('RGB', (cw * z * len(ims), ch * z * n), (90, 90, 90))
    for k, im in enumerate(ims):
      for j in range(n):
        x, y, ok = tr[k][j]
        if not ok or x < 0 or y < 0 or x > im.size[0] or y > im.size[1]: continue
        c = im.crop((int(x - cw / 2), int(y - ch / 2), int(x + cw / 2), int(y + ch / 2))).resize((cw * z, ch * z), Image.NEAREST)
        strip.paste(c, (k * cw * z, j * ch * z))
    strip.save(dst.replace('.png', '-track.png'))
`
for (const s of sheets) {
  try {
    execFileSync('python3', ['-c', py, s.dir, `${s.dir}.png`])
    console.log('sheet', `${s.dir}.png`)
  } catch (e) {
    console.log('no sheet for', s.name, e.message.slice(0, 200))
  }
}
