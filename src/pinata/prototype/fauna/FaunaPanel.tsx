// PROTOTYPE — the wild piñatas' debug panel, top right (docs/pinata-logic-and-behaviour.md, decision 1): the brain in use
// (switched live), what the gardener holds (until feeding and fighting exist), the piñatas near you, and for the one
// selected (tap it, or pick it here) its genes, what it senses, each intent's score, and the log of its changes of mind
// with the reason for each. Redrawn four times a second from the simulation.
import { useEffect, useState } from 'react'
import { type BrainKey, INTENTS } from './brain.ts'
import { BRAINS } from './brains.ts'
import { INTENT_ICON } from './Fauna'
import { KINDS } from './kinds.ts'
import type { FaunaSim, HandItem } from './sim.ts'
import { BODY, TEMPERAMENT } from './stats.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'
import { FOODS } from '../mundo/items'

export function FaunaPanel({ sim, selected, onSelect, labels, onLabels }: { sim: FaunaSim; selected: number | null; onSelect: (id: number | null) => void; labels: boolean; onLabels: (on: boolean) => void }) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [])
  const [open, setOpen] = useState(true)
  const g = sim.gardener
  const w = sim.wilds.find((x) => x.id === selected) ?? null
  return (
    <aside className={s.panel}>
      <header className={s.head}>
        <strong>Piñatas · {sim.wilds.length}</strong>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Collapse' : 'Expand'}>
          {open ? '–' : '+'}
        </button>
      </header>
      {open && (
        <>
          <div className={s.controls}>
            <label>
              Brain{' '}
              <select value={sim.brain.key} onChange={(e) => { sim.setBrain(BRAINS[e.target.value as BrainKey]); redraw((n) => n + 1) }}>
                {Object.keys(BRAINS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Hand{' '}
              <select value={sim.hand ?? ''} onChange={(e) => { sim.hand = (e.target.value || null) as HandItem; redraw((n) => n + 1) }}>
                <option value="">nothing</option>
                {FOODS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
                <option value="bat">bat</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={sim.offering} onChange={(e) => { sim.offering = e.target.checked; redraw((n) => n + 1) }} /> Hold out
            </label>
            <label>
              <input type="checkbox" checked={labels} onChange={(e) => onLabels(e.target.checked)} /> Labels
            </label>
          </div>
          <ul className={s.list}>
            {sim.wilds.map((x) => (
              <li key={x.id}>
                <button type="button" className={x.id === selected ? s.on : undefined} onClick={() => onSelect(x.id === selected ? null : x.id)}>
                  {KINDS[x.kind].icon} #{x.id} {INTENT_ICON[x.intent]} {x.intent} · {Math.hypot(x.x - g.x, x.z - g.z).toFixed(0)} m
                </button>
              </li>
            ))}
          </ul>
          {w && <Details w={w} sim={sim} />}
        </>
      )}
    </aside>
  )
}

function Bar({ label, value, max = 1, best = false }: { label: string; value: number; max?: number; best?: boolean }) {
  return (
    <div className={best ? s.barBest : s.bar}>
      <span>{label}</span>
      <meter min={0} max={max} value={value} />
      <span>{value.toFixed(2)}</span>
    </div>
  )
}

function Details({ w, sim }: { w: Wild; sim: FaunaSim }) {
  const kind = KINDS[w.kind]
  const sn = w.senses
  const scores = w.decision?.scores ?? null
  const top = scores ? Math.max(1, ...INTENTS.map((i) => scores[i])) : 1
  return (
    <section className={s.details}>
      <h3>
        {kind.icon} {kind.name} #{w.id} · {w.sex} · {kind.type}
      </h3>
      <p>
        {INTENT_ICON[w.intent]} <b>{w.intent}</b> for {w.since.toFixed(1)} s · body {w.state} · {w.decision?.reason}
      </p>
      <button type="button" onClick={() => sim.startle(w.id)}>
        Startle (as if hit)
      </button>
      <h4>Temperament</h4>
      {TEMPERAMENT.map((k) => (
        <Bar key={k} label={k} value={w.genes.temperament[k]} />
      ))}
      <h4>Body</h4>
      <p className={s.mono}>{BODY.map((k) => `${k} ${w.genes.body[k].toFixed(1)}`).join(' · ')}</p>
      <h4>Senses</h4>
      {sn && (
        <p className={s.mono}>
          dist {sn.dist.toFixed(1)} m · closing {sn.closing.toFixed(1)} m/s · range {sn.range.toFixed(1)} m · {sn.noticed ? 'noticed' : 'unaware'} · panic {sn.panic.toFixed(2)}
          {sn.intruding ? ' · in its territory' : ''}
        </p>
      )}
      <h4>{scores ? 'Scores' : `No scores (${sim.brain.key} brain)`}</h4>
      {scores && INTENTS.map((i) => <Bar key={i} label={`${INTENT_ICON[i]} ${i}`} value={scores[i]} max={top} best={i === w.intent} />)}
      <h4>Changes of mind</h4>
      <ol className={s.log}>
        {w.log
          .slice()
          .reverse()
          .map((t) => (
            <li key={`${t.t}-${t.to}`}>
              {t.t.toFixed(1)} s · {t.from} → <b>{t.to}</b> · {t.reason}
            </li>
          ))}
      </ol>
    </section>
  )
}
