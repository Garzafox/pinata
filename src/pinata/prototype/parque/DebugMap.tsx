// PROTOTYPE — the park's data seen from above (?map=1), to check it against the satellite view and to choose the plot:
// the cover (lawn, dry grass, canopy, paved), water, plazas and parking, paths, avenues, buildings (heroes in red, the
// city in grey), trees, the fence, the walkable main body (dashed), Zona Oriente, chimneys and gates, and the plot. The
// pointer's position reads out in the plot's frame and in the research's (metres east / north of Horno 3).
import { useEffect, useRef, useState } from 'react'
import type { ParkData } from './data/types'
import type { Ring } from './geo'
import s from './Park.module.css'

const COVER_COLORS = ['#8fc46a', '#d8c48c', '#2f6b3a', '#b9b4ad']
const TREE_COLORS = ['#1f4d2a', '#3f8a3f', '#6fb35a', '#b5c94a']

export function DebugMap({ park, cover }: { park: ParkData; cover: HTMLImageElement }) {
  const [scale, setScale] = useState(0.5)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [at, setAt] = useState('')
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const b = park.bounds
    c.width = Math.round((b.x1 - b.x0) * scale)
    c.height = Math.round((b.z1 - b.z0) * scale)
    const g = c.getContext('2d')!
    g.fillStyle = '#e4ddd2'
    g.fillRect(0, 0, c.width, c.height)
    g.setTransform(scale, 0, 0, scale, -b.x0 * scale, -b.z0 * scale)
    // the cover, recoloured by class
    const small = document.createElement('canvas')
    small.width = cover.width
    small.height = cover.height
    const sg = small.getContext('2d')!
    sg.drawImage(cover, 0, 0)
    const px = sg.getImageData(0, 0, small.width, small.height)
    for (let k = 0; k < px.data.length; k += 4) {
      const hex = COVER_COLORS[Math.round(px.data[k]! / 60)] ?? '#000000'
      px.data[k] = parseInt(hex.slice(1, 3), 16)
      px.data[k + 1] = parseInt(hex.slice(3, 5), 16)
      px.data[k + 2] = parseInt(hex.slice(5, 7), 16)
    }
    sg.putImageData(px, 0, 0)
    g.imageSmoothingEnabled = false
    g.drawImage(small, park.map.x0, park.map.z0, park.map.x1 - park.map.x0, park.map.z1 - park.map.z0)
    const ring = (r: Ring) => {
      g.moveTo(r[0]![0], r[0]![1])
      for (const p of r.slice(1)) g.lineTo(p[0], p[1])
      g.closePath()
    }
    const fill = (rings: Ring[], color: string) => {
      g.fillStyle = color
      g.beginPath()
      for (const r of rings) ring(r)
      g.fill('evenodd')
    }
    const stroke = (lines: { line: [number, number][]; width: number }[], color: string) => {
      g.strokeStyle = color
      g.lineCap = g.lineJoin = 'round'
      for (const l of lines) {
        g.lineWidth = l.width
        g.beginPath()
        g.moveTo(l.line[0]![0], l.line[0]![1])
        for (const p of l.line.slice(1)) g.lineTo(p[0], p[1])
        g.stroke()
      }
    }
    fill(park.areas.map((a) => a.ring), '#cfc8bd')
    stroke(park.roads, '#6b6663')
    stroke(park.paths, '#f7f2ea')
    for (const w of park.water) fill([w.ring, ...w.holes], '#3aa0d8')
    for (const b of park.buildings) fill([b.ring], b.hero ? '#b5574b' : b.city ? '#a9a39b' : b.kind === 'canopy' ? '#e0b060' : '#8a6a4f')
    for (let t = 0; t < park.trees.length; t += 4) {
      g.fillStyle = TREE_COLORS[park.trees[t + 2]!]!
      g.beginPath()
      g.arc(park.trees[t]!, park.trees[t + 1]!, park.trees[t + 3]! * 0.3, 0, Math.PI * 2)
      g.fill()
    }
    g.lineWidth = 2 / scale
    g.strokeStyle = '#2b1d16'
    g.beginPath()
    ring(park.fence)
    g.stroke()
    g.setLineDash([8 / scale, 6 / scale])
    g.strokeStyle = '#d9412b'
    g.beginPath()
    ring(park.walk)
    g.stroke()
    g.setLineDash([])
    g.strokeStyle = '#4f8a4b'
    g.beginPath()
    ring(park.oriente)
    g.stroke()
    g.font = `${12 / scale}px system-ui`
    for (const p of park.points) {
      g.fillStyle = p.kind === 'chimney' ? '#7a2e24' : p.kind === 'gate' ? '#2b1d16' : '#1d6fa0'
      g.beginPath()
      g.arc(p.at[0], p.at[1], 3 / scale, 0, Math.PI * 2)
      g.fill()
      if (p.kind === 'gate' && p.name) g.fillText(p.name, p.at[0] + 4 / scale, p.at[1])
    }
    g.strokeStyle = '#f5c22b'
    g.lineWidth = 3 / scale
    g.strokeRect(-10, -10, 20, 20)
  }, [park, cover, scale])
  // start centred on the plot
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sheet.current
    if (!el) return
    el.scrollLeft = -park.bounds.x0 * scale - el.clientWidth / 2
    el.scrollTop = -park.bounds.z0 * scale - el.clientHeight / 2
  }, [park, scale])
  return (
    <div className={s.map} ref={sheet}>
      <canvas
        ref={canvas}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const x = park.bounds.x0 + (e.clientX - r.left) / scale
          const z = park.bounds.z0 + (e.clientY - r.top) / scale
          setAt(`plot frame x ${x.toFixed(0)}, z ${z.toFixed(0)} · from Horno 3: ${(x + park.origin.e).toFixed(0)} E, ${(park.origin.n - z).toFixed(0)} N`)
        }}
      />
      <div className={s.legend}>
        <strong>Parque Fundidora · data</strong>
        <span style={{ '--c': COVER_COLORS[0] } as React.CSSProperties}>lawn</span>
        <span style={{ '--c': COVER_COLORS[1] } as React.CSSProperties}>dry grass</span>
        <span style={{ '--c': COVER_COLORS[2] } as React.CSSProperties}>canopy</span>
        <span style={{ '--c': COVER_COLORS[3] } as React.CSSProperties}>paved (satellite)</span>
        <span style={{ '--c': '#f5c22b' } as React.CSSProperties}>the plot (20 m)</span>
        <span style={{ '--c': '#d9412b' } as React.CSSProperties}>walkable main body</span>
        <span style={{ '--c': '#b5574b' } as React.CSSProperties}>hero landmarks</span>
        <span>{at || 'point at the map'}</span>
        <span className={s.zoom}>
          {[0.25, 0.5, 1, 2].map((k) => (
            <button key={k} type="button" aria-pressed={scale === k} onClick={() => setScale(k)}>
              {k * 100}%
            </button>
          ))}
        </span>
      </div>
    </div>
  )
}
