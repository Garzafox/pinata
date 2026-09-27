// PROTOTYPE (throwaway UI variants) — how should a part's colours be picked on the Vestidor? Four pickers, switchable
// with ?variant=A|B|C|D on the real /prototype/vestidor page (and ← → or the bar at the bottom):
//   A  Muestras      each colour a swatch; tapping one opens ONE palette under it (hue columns × shades)
//   B  Combinaciones ready-made named colourways, ◀ ▶ and a strip of cards; no single-colour picking
//   C  Ambas         B's colourways, plus a pencil to fine-tune any one colour with A's palette
//   D  Libre         each colour a swatch; tapping one opens hue / saturation / light sliders and recent colours
// Once one wins, fold it into VestidorStage properly and move this file to a throwaway branch.
import { useEffect, useState } from 'react'
import type { Colors } from './contract'
import type { PartDef } from './contract'
import s from './pickers.prototype.module.css'

export type PickerVariant = 'A' | 'B' | 'C' | 'D'
export const PICKER_VARIANTS: { key: PickerVariant; name: string }[] = [
  { key: 'A', name: 'Muestras + paleta' },
  { key: 'B', name: 'Combinaciones' },
  { key: 'C', name: 'Ambas' },
  { key: 'D', name: 'Libre' },
]

export interface PickerProps {
  part: PartDef
  colors: Colors
  /** set one of the part's colours */
  onPick: (i: 0 | 1 | 2, hex: string) => void
  /** set all three at once (a colourway) */
  onAll: (c: Colors) => void
}

const ROLE = ['principal', 'segundo', 'detalle'] as const

/** a wider Saner-style palette: ten families (columns), light to dark (rows) */
const FAMILIES: { name: string; shades: string[] }[] = [
  { name: 'rosa', shades: ['#f7a8cc', '#e8488a', '#c72970', '#7d1747'] },
  { name: 'rojo', shades: ['#f59a86', '#e8452c', '#b81f24', '#6b1414'] },
  { name: 'naranja', shades: ['#fbc38a', '#f28c1b', '#d0621a', '#8a3c12'] },
  { name: 'amarillo', shades: ['#fbe79a', '#f5c22b', '#d99a17', '#8f6412'] },
  { name: 'verde', shades: ['#b9e6a4', '#43c03c', '#23823a', '#164a26'] },
  { name: 'turquesa', shades: ['#a6ebe4', '#22b3b0', '#0f7f86', '#0b4a52'] },
  { name: 'azul', shades: ['#a9c4f2', '#3d73d6', '#303d6b', '#212b61'] },
  { name: 'morado', shades: ['#d4bdf2', '#8e5bd6', '#5b2f9e', '#34195e'] },
  { name: 'barro', shades: ['#e3c29b', '#b87a4b', '#7a4a26', '#3d2414'] },
  { name: 'neutro', shades: ['#f7f5ed', '#dbcca8', '#8a8580', '#1d1a1c'] },
]

/** ready-made colourways: principal, segundo, detalle */
const COLORWAYS: { name: string; colors: Colors }[] = [
  { name: 'Feria', colors: ['#e8488a', '#f5c22b', '#22b3b0'] },
  { name: 'Noche', colors: ['#212b61', '#8e5bd6', '#f5c22b'] },
  { name: 'Barro', colors: ['#7a4a26', '#e3c29b', '#b81f24'] },
  { name: 'Cempasúchil', colors: ['#f28c1b', '#f5c22b', '#7d1747'] },
  { name: 'Talavera', colors: ['#f7f5ed', '#3d73d6', '#f5c22b'] },
  { name: 'Jacaranda', colors: ['#8e5bd6', '#d4bdf2', '#43c03c'] },
  { name: 'Mar', colors: ['#0f7f86', '#a6ebe4', '#f28c1b'] },
  { name: 'Alebrije', colors: ['#43c03c', '#e8452c', '#8e5bd6'] },
  { name: 'Luto', colors: ['#1d1a1c', '#f7f5ed', '#c72970'] },
]

/** the part's own colours first, then the rest */
const waysFor = (part: PartDef) => [{ name: 'Original', colors: part.colors }, ...COLORWAYS]
const same = (a: Colors, b: Colors, n: number) => a.slice(0, n).every((c, i) => c.toLowerCase() === b[i]!.toLowerCase())

function Swatches({ part, colors, open, setOpen }: { part: PartDef; colors: Colors; open: number | null; setOpen: (i: number | null) => void }) {
  return (
    <div className={s.swatchRow}>
      {colors.slice(0, part.tints).map((c, i) => (
        <button key={i} type="button" className={s.big} aria-pressed={open === i} onClick={() => setOpen(open === i ? null : i)}>
          <span className={s.dot} style={{ background: c }} />
          {ROLE[i]}
        </button>
      ))}
    </div>
  )
}

function Palette({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  return (
    <div className={s.palette} role="radiogroup">
      {FAMILIES.map((f) => (
        <div key={f.name} className={s.family} title={f.name}>
          {f.shades.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={value.toLowerCase() === c} aria-label={`${f.name} ${c}`} className={s.cell} style={{ background: c }} onClick={() => onPick(c)} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** A — a swatch per colour; one palette opens under the tapped swatch */
function PickerA({ part, colors, onPick }: PickerProps) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className={s.box}>
      <Swatches part={part} colors={colors} open={open} setOpen={setOpen} />
      {open !== null && <Palette value={colors[open]!} onPick={(c) => onPick(open as 0 | 1 | 2, c)} />}
    </div>
  )
}

function Ways({ part, colors, onAll }: Pick<PickerProps, 'part' | 'colors' | 'onAll'>) {
  const ways = waysFor(part)
  const at = ways.findIndex((w) => same(w.colors, colors, part.tints))
  const go = (d: number) => onAll(ways[((at < 0 ? 0 : at) + d + ways.length) % ways.length]!.colors)
  return (
    <div className={s.ways}>
      <div className={s.wayHead}>
        <button type="button" className={s.arrow} onClick={() => go(-1)} aria-label="combinación anterior">
          ◀
        </button>
        <span>{at < 0 ? 'A tu gusto' : ways[at]!.name}</span>
        <button type="button" className={s.arrow} onClick={() => go(1)} aria-label="combinación siguiente">
          ▶
        </button>
      </div>
      <div className={s.strip}>
        {ways.map((w, i) => (
          <button key={w.name} type="button" className={s.card} aria-pressed={i === at} onClick={() => onAll(w.colors)} title={w.name}>
            <span className={s.bars}>
              {w.colors.slice(0, part.tints).map((c, j) => (
                <span key={j} style={{ background: c }} />
              ))}
            </span>
            <span className={s.cardName}>{w.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** B — named colourways only */
function PickerB(p: PickerProps) {
  return (
    <div className={s.box}>
      <Ways {...p} />
    </div>
  )
}

/** C — colourways, plus fine-tuning one colour with the palette */
function PickerC({ part, colors, onPick, onAll }: PickerProps) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className={s.box}>
      <Ways part={part} colors={colors} onAll={onAll} />
      <div className={s.tune}>
        <span className={s.hint}>✎ ajustar:</span>
        {colors.slice(0, part.tints).map((c, i) => (
          <button key={i} type="button" className={s.mini} aria-pressed={open === i} aria-label={`ajustar ${ROLE[i]}`} style={{ background: c }} onClick={() => setOpen(open === i ? null : i)} />
        ))}
      </div>
      {open !== null && <Palette value={colors[open]!} onPick={(c) => onPick(open as 0 | 1 | 2, c)} />}
    </div>
  )
}

// hex ↔ hsl for D's sliders
function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l * 100]
  const d = max - min
  const sat = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, sat * 100, l * 100]
}
function toHex(h: number, sat: number, l: number) {
  const S = sat / 100
  const L = l / 100
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** D — any colour: hue, saturation and light sliders, and the colours used lately */
function PickerD({ part, colors, onPick }: PickerProps) {
  const [open, setOpenState] = useState<number | null>(null)
  const [hsl, setHsl] = useState<[number, number, number]>([0, 0, 0])
  const [recent, setRecent] = useState<string[]>([])
  // the sliders start from the colour opened (not on every drag)
  const setOpen = (i: number | null) => {
    setOpenState(i)
    if (i !== null) setHsl(toHsl(colors[i]!))
  }
  const set = (i: 0 | 1 | 2, v: number) => {
    const n = [...hsl] as [number, number, number]
    n[i] = v
    setHsl(n)
    if (open !== null) onPick(open as 0 | 1 | 2, toHex(...n))
  }
  const remember = () => open !== null && setRecent((r) => [colors[open]!, ...r.filter((c) => c !== colors[open])].slice(0, 10))
  const [h, sat, l] = hsl
  const tracks = [
    { label: 'Tono', max: 360, bg: `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 360].map((x) => toHex(x, sat, l)).join(', ')})` },
    { label: 'Color', max: 100, bg: `linear-gradient(90deg, ${toHex(h, 0, l)}, ${toHex(h, 100, l)})` },
    { label: 'Luz', max: 100, bg: `linear-gradient(90deg, #000, ${toHex(h, sat, 50)}, #fff)` },
  ]
  return (
    <div className={s.box}>
      <Swatches part={part} colors={colors} open={open} setOpen={setOpen} />
      {open !== null && (
        <div className={s.sliders}>
          {tracks.map((t, i) => (
            <label key={t.label} className={s.slider}>
              <span>{t.label}</span>
              <input type="range" min={0} max={t.max} value={hsl[i]} style={{ background: t.bg }} onChange={(e) => set(i as 0 | 1 | 2, Number(e.target.value))} onPointerUp={remember} />
            </label>
          ))}
          <div className={s.recent}>
            <code>{colors[open]}</code>
            {recent.map((c) => (
              <button key={c} type="button" className={s.mini} style={{ background: c }} aria-label={c} onClick={() => (onPick(open as 0 | 1 | 2, c), setHsl(toHsl(c)))} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function ColorPicker({ variant, ...p }: PickerProps & { variant: PickerVariant }) {
  if (variant === 'B') return <PickerB {...p} />
  if (variant === 'C') return <PickerC {...p} />
  if (variant === 'D') return <PickerD {...p} />
  return <PickerA {...p} />
}

/** the floating bar: ◀ variant ▶, and ← → on the keyboard (not while typing) */
export function PickerSwitcher({ current, onChange }: { current: PickerVariant; onChange: (v: PickerVariant) => void }) {
  const i = PICKER_VARIANTS.findIndex((v) => v.key === current)
  const go = (d: number) => onChange(PICKER_VARIANTS[(i + d + PICKER_VARIANTS.length) % PICKER_VARIANTS.length]!.key)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  if (import.meta.env.PROD) return null
  return (
    <div className={s.switcher}>
      <button type="button" onClick={() => go(-1)} aria-label="variante anterior">
        ←
      </button>
      <span>
        {current} · {PICKER_VARIANTS[i]!.name}
      </span>
      <button type="button" onClick={() => go(1)} aria-label="variante siguiente">
        →
      </button>
    </div>
  )
}
