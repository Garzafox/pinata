// PROTOTYPE — a part's colours on the Vestidor: one swatch per colour it uses (PartDef.tints, named by its labels);
// tapping a swatch opens the palette under it (ten Saner-style families in columns, light to dark down each), and one
// palette is open at a time on the whole panel (the page holds which). Picked from four prototyped pickers (branch
// prototype/vestidor-color-pickers).
import type { Colors, PartDef } from './contract'
import s from './Vestidor.module.css'

const ROLE = ['principal', 'segundo', 'detalle', 'cuarto'] as const

export const FAMILIES: { name: string; shades: string[] }[] = [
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

export function PartColors({
  part,
  colors,
  open,
  onOpen,
  onPick,
}: {
  part: PartDef
  colors: Colors
  /** which of its colours has the palette open, if any */
  open: number | null
  onOpen: (i: number | null) => void
  onPick: (i: 0 | 1 | 2 | 3, hex: string) => void
}) {
  const at = open !== null && open < part.tints ? open : null
  const label = (i: number) => part.labels?.[i] ?? ROLE[i]!
  return (
    <div className={s.colors}>
      <div className={s.swatches}>
        {colors.slice(0, part.tints).map((c, i) => (
          <button key={ROLE[i]} type="button" className={s.swatch} aria-expanded={at === i} onClick={() => onOpen(at === i ? null : i)}>
            <span className={s.dot} style={{ background: c }} />
            {label(i)}
          </button>
        ))}
      </div>
      {at !== null && (
        <div className={s.palette} role="radiogroup" aria-label={`${part.name}: ${label(at)}`}>
          {FAMILIES.map((f) => (
            <div key={f.name} className={s.family}>
              {f.shades.map((c, k) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={colors[at]?.toLowerCase() === c}
                  aria-label={`${f.name} ${k + 1}`}
                  title={f.name}
                  className={s.cell}
                  style={{ background: c }}
                  onClick={() => onPick(at as 0 | 1 | 2 | 3, c)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
