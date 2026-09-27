// PROTOTYPE — the trees' animation panel (/prototype/arboles), floating on the right, folding away: the style and the
// behaviour (the route's ?variant= and ?action=), the target tree and what to do to it, play / pause and the speed,
// the wind, the chop's numbers, the regrow and ripening, auto-chop, and what's going on (the target's hits, the fruit
// collected, the pieces alive). The sliders write the shared settings the scene reads each frame; only the panel
// re-renders.
import { useEffect, useReducer, useState } from 'react'
import { KINDS, type TreeKind } from '../types'
import s from '../Arboles.module.css'
import { ACTIONS, ACTION_NAMES, type Action, type Hub, LIVE_STYLES, type Settings } from './settings'

const SHORT: Record<TreeKind, string> = { sabino: 'sabino', encino: 'encino', anacahuita: 'anacahuita', paloVerde: 'palo verde' }

function Slider({ label, k, min, max, step, hub, fmt, onChange }: { label: string; k: keyof Settings; min: number; max: number; step: number; hub: Hub; fmt?: (v: number) => string; onChange: () => void }) {
  const v = hub.settings[k] as number
  return (
    <label className={s.slider}>
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        onChange={(e) => {
          ;(hub.settings as unknown as Record<string, number>)[k] = Number(e.target.value)
          onChange()
        }}
      />
      <output>{fmt ? fmt(v) : v}</output>
    </label>
  )
}

export function Panel({ hub, variant, action, live, onVariant, onAction }: { hub: Hub; variant: string; action: Action; live: boolean; onVariant: (v: string) => void; onAction: (a: Action) => void }) {
  const [open, setOpen] = useState(true)
  const [, redraw] = useReducer((x: number) => x + 1, 0)
  // the readouts, a few times a second; and the target when a tap changes it
  useEffect(() => {
    const id = setInterval(redraw, 250)
    hub.onTarget = () => redraw()
    return () => {
      clearInterval(id)
      hub.onTarget = null
    }
  }, [hub])
  const st = hub.settings
  const r = hub.readout
  if (!open)
    return (
      <button type="button" className={s.panelToggle} onClick={() => setOpen(true)}>
        Animación ▸
      </button>
    )
  const cmd = hub.cmd
  const harvest = action === 'harvest'
  return (
    <section className={s.panel} aria-label="Animación">
      <header>
        <strong>Animación</strong>
        <button type="button" onClick={() => setOpen(false)} aria-label="Plegar">
          ×
        </button>
      </header>
      <div className={s.group}>
        <span className={s.caption}>Estilo</span>
        <div className={s.seg}>
          {LIVE_STYLES.map((v) => (
            <button key={v} type="button" data-on={v === variant} onClick={() => onVariant(v)}>
              {v}
            </button>
          ))}
        </div>
        {!live && <p className={s.note}>{variant} no se mueve: elige A, C, D o F.</p>}
      </div>
      <div className={s.group}>
        <span className={s.caption}>Comportamiento</span>
        <div className={s.seg}>
          {ACTIONS.map((a) => (
            <button key={a} type="button" data-on={a === action} onClick={() => onAction(a)}>
              {ACTION_NAMES[a]}
            </button>
          ))}
        </div>
      </div>
      <div className={s.group}>
        <span className={s.caption}>Árbol</span>
        <div className={s.seg}>
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              data-on={k === st.target}
              onClick={() => {
                st.target = k
                redraw()
              }}
            >
              {SHORT[k]}
            </button>
          ))}
        </div>
      </div>
      <div className={s.actions}>
        <button type="button" disabled={!cmd} onClick={() => cmd?.fell(st.target)}>
          Talar
        </button>
        {harvest && (
          <button type="button" disabled={!cmd} onClick={() => cmd?.shake(st.target)}>
            Sacudir
          </button>
        )}
        {harvest && (
          <button type="button" disabled={!cmd} onClick={() => cmd?.collect()}>
            Recoger fruta
          </button>
        )}
        <button type="button" disabled={!cmd} onClick={() => cmd?.reset()} data-quiet>
          Reiniciar
        </button>
      </div>
      <dl className={s.readouts}>
        <dt>Golpes</dt>
        <dd>
          {r.hits} / {st.hits} · {SHORT[st.target]}
        </dd>
        <dt>Fruta</dt>
        <dd>{r.collected} recogida</dd>
        <dt>Piezas</dt>
        <dd>{r.pieces}</dd>
        <dt>Jardinero</dt>
        <dd>{r.doing || '—'}</dd>
      </dl>
      <div className={s.play}>
        <button
          type="button"
          onClick={() => {
            st.playing = !st.playing
            redraw()
          }}
          aria-label={st.playing ? 'Pausa' : 'Reproducir'}
        >
          {st.playing ? '❚❚' : '▶'}
        </button>
        <Slider label="Velocidad" k="speed" min={0.1} max={2} step={0.05} hub={hub} fmt={(v) => `${v.toFixed(2)}×`} onChange={redraw} />
      </div>
      <div className={s.sliders}>
        <Slider label="Viento" k="wind" min={0} max={2} step={0.05} hub={hub} fmt={(v) => v.toFixed(2)} onChange={redraw} />
        <Slider label="Ráfagas" k="gusts" min={0} max={1} step={0.05} hub={hub} fmt={(v) => v.toFixed(2)} onChange={redraw} />
        <Slider label="Para talar" k="hits" min={3} max={10} step={1} hub={hub} onChange={redraw} />
        <Slider label="Hojas / golpe" k="leaves" min={0} max={60} step={1} hub={hub} onChange={redraw} />
        <Slider label="Fruta / golpe" k="fruit" min={0} max={6} step={1} hub={hub} onChange={redraw} />
        <Slider label="Rebrote" k="regrow" min={3} max={30} step={1} hub={hub} fmt={(v) => `${v} s`} onChange={redraw} />
        <Slider label="Maduración" k="ripen" min={0.2} max={4} step={0.1} hub={hub} fmt={(v) => `${v.toFixed(1)}×`} onChange={redraw} />
      </div>
      <label className={s.check}>
        <input
          type="checkbox"
          checked={st.auto}
          onChange={(e) => {
            st.auto = e.target.checked
            redraw()
          }}
        />
        Auto-talar: sigue con el siguiente
      </label>
    </section>
  )
}
