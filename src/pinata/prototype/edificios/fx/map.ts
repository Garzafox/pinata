// PROTOTYPE — the intro's paper map: a parchment sheet under the site with the building's plan inked on it, as the
// first frame of the rise and the page of the pop-up (then it fades). The plan is the tagged geometry itself seen from
// above (every triangle rasterised into a mask, so any building draws its own true footprints): the ground parts as a
// pale wash with a fine line, everything standing as a hatched wash with a bold ink outline, over a survey grid, with a
// compass rose and a deckled edge.
import * as THREE from 'three'
import { trackCanvas } from '../../jardin/canvases'
import { FX_PART } from './tag'

export interface Plan {
  /** the square the map covers: centre (x, z) and side, metres */
  cx: number
  cz: number
  side: number
}

/** fills every tagged triangle whose part passes `keep`, seen from above, into ctx (one path, all wound one way) */
export function rasterize(ctx: CanvasRenderingContext2D, geometries: THREE.BufferGeometry[], keep: (part: number) => boolean, plan: Plan, size: number) {
  const k = size / plan.side
  const x0 = plan.cx - plan.side / 2
  const z0 = plan.cz - plan.side / 2
  ctx.beginPath()
  for (const g of geometries) {
    const tag = g.attributes[FX_PART] as THREE.BufferAttribute | undefined
    if (!tag) continue
    const pos = g.attributes.position as THREE.BufferAttribute
    const idx = g.index
    const count = idx ? idx.count : pos.count
    for (let t = 0; t + 2 < count; t += 3) {
      const a = idx ? idx.getX(t) : t
      const b = idx ? idx.getX(t + 1) : t + 1
      const c = idx ? idx.getX(t + 2) : t + 2
      if (!keep(Math.round(tag.getX(a)))) continue
      const ax = (pos.getX(a) - x0) * k
      const ay = (pos.getZ(a) - z0) * k
      let bx = (pos.getX(b) - x0) * k
      let by = (pos.getZ(b) - z0) * k
      let cx = (pos.getX(c) - x0) * k
      let cy = (pos.getZ(c) - z0) * k
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
      if (Math.abs(area) < 0.02) continue
      if (area < 0) {
        ;[bx, cx] = [cx, bx]
        ;[by, cy] = [cy, by]
      }
      ctx.moveTo(ax, ay)
      ctx.lineTo(bx, by)
      ctx.lineTo(cx, cy)
      ctx.closePath()
    }
  }
  ctx.fillStyle = '#000'
  ctx.fill('nonzero')
}

function canvas(size: number) {
  const c = trackCanvas(document.createElement('canvas'), 'fx maps')
  c.width = c.height = size
  return c
}

/** a mask canvas recoloured (keeping its alpha) */
function tint(mask: HTMLCanvasElement, fill: string | CanvasPattern) {
  const c = canvas(mask.width)
  const x = c.getContext('2d')!
  x.drawImage(mask, 0, 0)
  x.globalCompositeOperation = 'source-in'
  x.fillStyle = fill
  x.fillRect(0, 0, c.width, c.height)
  return c
}

function hatch(x: CanvasRenderingContext2D) {
  const t = canvas(14)
  const h = t.getContext('2d')!
  h.fillStyle = '#c99d63'
  h.fillRect(0, 0, 14, 14)
  h.strokeStyle = 'rgba(80,46,22,0.55)'
  h.lineWidth = 1.6
  h.beginPath()
  for (const o of [-14, 0, 14]) {
    h.moveTo(o, 14)
    h.lineTo(o + 14, 0)
  }
  h.stroke()
  return x.createPattern(t, 'repeat')!
}

export function mapTexture(geometries: THREE.BufferGeometry[], ground: (part: number) => boolean, plan: Plan, size = 2048) {
  const c = canvas(size)
  const x = c.getContext('2d')!
  const px = size / plan.side
  let seed = 3
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

  // the deckled sheet
  const inset = size * 0.02
  x.save()
  x.beginPath()
  const edge = (fx: number, fy: number, tx: number, ty: number) => {
    const n = 40
    for (let i = 0; i < n; i++) {
      const u = i / n
      x.lineTo(fx + (tx - fx) * u + (rnd() - 0.5) * size * 0.006, fy + (ty - fy) * u + (rnd() - 0.5) * size * 0.006)
    }
  }
  x.moveTo(inset, inset)
  edge(inset, inset, size - inset, inset)
  edge(size - inset, inset, size - inset, size - inset)
  edge(size - inset, size - inset, inset, size - inset)
  edge(inset, size - inset, inset, inset)
  x.closePath()
  x.clip()
  x.fillStyle = '#ecdcb6'
  x.fillRect(0, 0, size, size)
  // stains and fibre
  for (let i = 0; i < 90; i++) {
    const r = size * (0.02 + rnd() * 0.08)
    const g = x.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, `rgba(170,128,70,${0.03 + rnd() * 0.05})`)
    g.addColorStop(1, 'rgba(170,128,70,0)')
    x.save()
    x.translate(rnd() * size, rnd() * size)
    x.fillStyle = g
    x.fillRect(-r, -r, 2 * r, 2 * r)
    x.restore()
  }
  const vig = x.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.72)
  vig.addColorStop(0, 'rgba(120,80,40,0)')
  vig.addColorStop(1, 'rgba(120,80,40,0.35)')
  x.fillStyle = vig
  x.fillRect(0, 0, size, size)
  // the survey grid: 10 m, bolder every 50 m
  const x0 = plan.cx - plan.side / 2
  const z0 = plan.cz - plan.side / 2
  for (let m = Math.ceil(x0 / 10) * 10; m < x0 + plan.side; m += 10) {
    const p = (m - x0) * px
    x.strokeStyle = m % 50 === 0 ? 'rgba(90,60,30,0.28)' : 'rgba(90,60,30,0.12)'
    x.lineWidth = m % 50 === 0 ? 2 : 1
    x.beginPath()
    x.moveTo(p, 0)
    x.lineTo(p, size)
    x.stroke()
  }
  for (let m = Math.ceil(z0 / 10) * 10; m < z0 + plan.side; m += 10) {
    const p = (m - z0) * px
    x.strokeStyle = m % 50 === 0 ? 'rgba(90,60,30,0.28)' : 'rgba(90,60,30,0.12)'
    x.lineWidth = m % 50 === 0 ? 2 : 1
    x.beginPath()
    x.moveTo(0, p)
    x.lineTo(size, p)
    x.stroke()
  }

  // the plan: the ground's wash and fine line, then the standing parts' hatched wash and bold outline
  const gm = canvas(size)
  rasterize(gm.getContext('2d')!, geometries, ground, plan, size)
  const sm = canvas(size)
  rasterize(sm.getContext('2d')!, geometries, (p) => !ground(p), plan, size)
  const line = (mask: HTMLCanvasElement, color: string, w: number) => {
    const t = tint(mask, color)
    for (let a = 0; a < 8; a++) x.drawImage(t, Math.cos((a * Math.PI) / 4) * w, Math.sin((a * Math.PI) / 4) * w)
  }
  line(gm, 'rgba(74,47,28,0.55)', 1.5)
  x.drawImage(tint(gm, '#dcc697'), 0, 0)
  line(sm, '#3b2414', 2.6)
  x.drawImage(tint(sm, hatch(x)), 0, 0)

  // the compass rose, bottom right (north is up: −z)
  const R = size * 0.06
  x.save()
  x.translate(size - inset - R * 1.6, size - inset - R * 1.6)
  x.strokeStyle = '#3b2414'
  x.fillStyle = '#3b2414'
  x.lineWidth = 2
  x.beginPath()
  x.arc(0, 0, R * 0.8, 0, Math.PI * 2)
  x.stroke()
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 - Math.PI / 2
    const r = k % 2 ? R * 0.55 : R
    x.beginPath()
    x.moveTo(0, 0)
    x.lineTo(Math.cos(a - 0.18) * r * 0.3, Math.sin(a - 0.18) * r * 0.3)
    x.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    x.closePath()
    k % 4 === 0 ? x.fill() : x.stroke()
  }
  x.font = `bold ${Math.round(R * 0.42)}px Georgia, serif`
  x.textAlign = 'center'
  x.fillText('N', 0, -R * 1.12)
  x.restore()
  // a double border
  x.strokeStyle = 'rgba(59,36,20,0.8)'
  x.lineWidth = 4
  x.strokeRect(inset * 2, inset * 2, size - inset * 4, size - inset * 4)
  x.lineWidth = 1.5
  x.strokeRect(inset * 2.6, inset * 2.6, size - inset * 5.2, size - inset * 5.2)
  x.restore()

  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** the sheet itself, just above the ground (lit, so it darkens at night) */
export function mapMesh(texture: THREE.Texture, plan: Plan) {
  const g = new THREE.PlaneGeometry(plan.side, plan.side).rotateX(-Math.PI / 2).translate(plan.cx, 0.05, plan.cz)
  const m = new THREE.MeshLambertMaterial({ map: texture, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  const mesh = new THREE.Mesh(g, m)
  mesh.receiveShadow = true
  mesh.renderOrder = -1
  mesh.raycast = () => {}
  mesh.visible = false
  return mesh
}
