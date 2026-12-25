// PROTOTYPE — the wild piñatas' debug panel, top right (docs/pinata-logic-and-behaviour.md, decision 1 and part 2): the
// brain in use (switched live); the bag, the deck and the day (with Next day and Reset save); the piñatas near you, and
// for the one selected its level, genes, trust, what it senses, each intent's score, the log of its changes of mind, and
// two shortcuts (startle it, catch it); the gardener's level and the wild level rule's tuning (decision 80), changed
// live. The hands themselves are ../parque/Hands.tsx's. Redrawn four times a second.
import { NO_CARDS } from '../mundo/feeding'
import { useEffect, useState } from 'react'
import type { DayClock } from '../cielo/clock'
import { ITEMS, ITEM_INFO } from '../mundo/items'
import { WILD, levelOf } from '../mundo/levels'
import type { Partida } from '../mundo/partida'
import type { Saver, Store } from '../mundo/store'
import { type BrainKey, INTENTS } from './brain.ts'
import { BRAINS } from './brains.ts'
import { tryCatch } from './deck.ts'
import { INTENT_ICON } from './Fauna'
import { KINDS } from './kinds.ts'
import type { FaunaSim } from './sim.ts'
import { BODY, TEMPERAMENT } from './stats.ts'
import { TAME, handTrust } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

export interface PanelGame {
  partida: Partida
  store: Store
  saver: Saver
  clock: DayClock
}

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

export function FaunaPanel({ sim, game, selected, onSelect, labels, onLabels }: { sim: FaunaSim; game: PanelGame; selected: number | null; onSelect: (id: number | null) => void; labels: boolean; onLabels: (on: boolean) => void }) {
  const [, redraw] = useState(0)
  const again = () => redraw((n) => n + 1)
  useEffect(() => {
    const id = setInterval(again, 250)
    return () => clearInterval(id)
  }, [])
  // folded on a phone, where it would sit over the park's garden bar (as the jardín's panel)
  const [open, setOpen] = useState(() => typeof window === 'undefined' || (window.innerWidth > 700 && window.innerHeight > 520))
  const [said, say] = useState('')
  const { partida, clock } = game
  const bag = partida.bag
  const g = sim.gardener
  const w = sim.wilds.find((x) => x.id === selected) ?? null
  const nextDay = () => {
    clock.set(6)
    clock.day += 1
  }
  const reset = async () => {
    // stop saving first, or the pending save (and the reload's last flush) would write the old game back
    game.saver.stop()
    await partida.reset(game.store)
    location.reload()
  }

  return (
    <aside className={open ? s.panel : `${s.panel} ${s.folded}`}>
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
              <select value={sim.brain.key} onChange={(e) => { sim.setBrain(BRAINS[e.target.value as BrainKey]); again() }}>
                {Object.keys(BRAINS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" checked={labels} onChange={(e) => onLabels(e.target.checked)} /> Labels
            </label>
          </div>
          <p className={s.mono}>
            Bag {ITEMS.filter((k) => bag[k] > 0).map((k) => `${ITEM_INFO[k].icon}${bag[k]}`).join(' ') || 'empty'} · deck {partida.deck.length}
            {partida.deck.length ? ` (${partida.deck.map((c) => c.name).join(', ')})` : ''}
          </p>
          <div className={s.controls}>
            <span className={s.mono}>
              Day {clock.day} · {hhmm(clock.hours)}
            </span>
            <button type="button" onClick={nextDay}>Next day</button>
            <button type="button" onClick={() => void reset()}>Reset save</button>
          </div>
          <details>
            <summary className={s.mono}>
              Nivel {partida.progress.level} · {levelOf(partida.progress.xp).into}/{levelOf(partida.progress.xp).need} xp
            </summary>
            <Knob label="m per wild level" value={WILD.perDistance} min={100} max={800} step={50} onChange={(v) => { WILD.perDistance = v; again() }} />
            <Knob label="your levels per wild level" value={WILD.perGardener} min={1} max={4} step={0.5} onChange={(v) => { WILD.perGardener = v; again() }} />
            <Knob label="give or take" value={WILD.spread} min={0} max={5} step={1} onChange={(v) => { WILD.spread = v; again() }} />
          </details>
          {said && <p className={s.mono}>{said}</p>}
          <ul className={s.list}>
            {sim.wilds.map((x) => (
              <li key={x.id}>
                <button type="button" className={x.id === selected ? s.on : undefined} onClick={() => onSelect(x.id === selected ? null : x.id)}>
                  {KINDS[x.kind].icon} #{x.id} Nv{x.level} {INTENT_ICON[x.intent]} {x.intent} · {Math.hypot(x.x - g.x, x.z - g.z).toFixed(0)} m{x.trust > 0 ? ` · ♥${Math.round(x.trust)}` : ''}{x.tired ? ' · tired' : ''}
                </button>
              </li>
            ))}
          </ul>
          {w && <Details w={w} sim={sim} onCatch={() => {
            const r = tryCatch(sim, bag, partida.deck, w.id, partida.day)
            say(r.ok ? `Caught: ${r.card.name} (${r.card.number})` : r.why === 'no-card' ? NO_CARDS : `Not yet: it must be tame (${TAME}) and within reach`)
            if (r.ok) onSelect(null)
          }} />}
        </>
      )}
    </aside>
  )
}

/** a tuning slider: applies at once, to piñatas appearing from now on */
function Knob({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className={s.bar}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span>{value}</span>
    </label>
  )
}

function Bar({ label, value, max = 1, best = false, digits = 2 }: { label: string; value: number; max?: number; best?: boolean; digits?: number }) {
  return (
    <div className={best ? s.barBest : s.bar}>
      <span>{label}</span>
      <meter min={0} max={max} value={value} />
      <span>{value.toFixed(digits)}</span>
    </div>
  )
}

function Details({ w, sim, onCatch }: { w: Wild; sim: FaunaSim; onCatch: () => void }) {
  const kind = KINDS[w.kind]
  const sn = w.senses
  const scores = w.decision?.scores ?? null
  const top = scores ? Math.max(1, ...INTENTS.map((i) => scores[i])) : 1
  return (
    <section className={s.details}>
      <h3>
        {kind.icon} {kind.name} #{w.id} · Nv {w.level} · {w.sex} · {kind.type}
      </h3>
      <p>
        {INTENT_ICON[w.intent]} <b>{w.intent}</b> for {w.since.toFixed(1)} s · body {w.state} · {w.decision?.reason}
      </p>
      <Bar label={w.trust >= TAME ? '💞 trust (tame)' : '♥ trust'} value={w.trust} max={TAME} digits={0} />
      <p className={s.mono}>takes from the hand at ♥ {Math.round(handTrust(w.genes.temperament))}</p>
      <Bar label={w.tired ? '😮‍💨 breath (tired)' : 'breath'} value={w.breath} />
      <div className={s.controls}>
        <button type="button" onClick={() => sim.startle(w.id)}>
          Startle (as if hit)
        </button>
        <button type="button" onClick={onCatch}>
          Catch (🃏)
        </button>
      </div>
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
          {sn.ground > 0 ? ` · food on the ground ${sn.ground.toFixed(2)}` : ''}
          {sn.intruding ? ' · in its territory' : ''}
        </p>
      )}
      <h4>{scores ? 'Scores' : `No scores (${sim.brain.key} brain${w.trust >= TAME ? ', tame' : ''})`}</h4>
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
