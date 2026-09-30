// PROTOTYPE — the wild piñatas' debug panel, top right (docs/pinata-logic-and-behaviour.md, decision 1 and part 2): the
// brain in use (switched live); what the gardener holds, holding it out, throwing it, picking up and shaking a tree
// (stand-ins for the real controls to come); the bag, the deck and the day; the piñatas near you, and for the one
// selected its genes, trust, what it senses, each intent's score, and the log of its changes of mind. Redrawn four
// times a second from the simulation.
import { useEffect, useState } from 'react'
import type { DayClock } from '../cielo/clock'
import { FOODS, ITEMS, ITEM_INFO, addItem, takeItem } from '../mundo/items'
import type { Partida } from '../mundo/partida'
import { type Pickups, TREE_FOOD, TREE_KINDS } from '../mundo/pickups'
import type { Saver, Store } from '../mundo/store'
import { type BrainKey, INTENTS } from './brain.ts'
import { BRAINS } from './brains.ts'
import { tryCatch } from './deck.ts'
import { INTENT_ICON } from './Fauna'
import { KINDS } from './kinds.ts'
import type { FaunaSim, HandItem } from './sim.ts'
import { BODY, TEMPERAMENT } from './stats.ts'
import { TAME, handTrust } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

/** how far ahead a throw lands, how far a pick-up reaches, how close a tree must be to shake (m) */
const THROW = 4
const PICK = 2
const SHAKE_REACH = 3

export interface PanelGame {
  partida: Partida
  pickups: Pickups
  store: Store
  saver: Saver
  clock: DayClock
  gardener: { pos: { x: number; z: number }; yaw: number }
}

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

export function FaunaPanel({ sim, game, selected, onSelect, labels, onLabels }: { sim: FaunaSim; game: PanelGame; selected: number | null; onSelect: (id: number | null) => void; labels: boolean; onLabels: (on: boolean) => void }) {
  const [, redraw] = useState(0)
  const again = () => redraw((n) => n + 1)
  useEffect(() => {
    const id = setInterval(again, 250)
    return () => clearInterval(id)
  }, [])
  const [open, setOpen] = useState(true)
  const [said, say] = useState('')
  const { partida, pickups, clock, gardener } = game
  const bag = partida.bag
  const g = sim.gardener
  const w = sim.wilds.find((x) => x.id === selected) ?? null
  const hand = sim.hand

  const throwIt = () => {
    if (!hand || hand === 'bat') return say('Nothing to throw: hold a food')
    if (bag[hand] < 1) return say(`No ${ITEM_INFO[hand].name} left`)
    const id = sim.throwFood(hand, gardener.pos.x + Math.cos(gardener.yaw) * THROW, gardener.pos.z - Math.sin(gardener.yaw) * THROW)
    if (id === null) return say('Nowhere for it to land')
    takeItem(bag, hand)
    say(`Threw ${ITEM_INFO[hand].icon}`)
  }
  const pickUp = () => {
    const got: string[] = []
    for (const p of pickups.near(gardener.pos.x, gardener.pos.z, PICK)) {
      if (!addItem(bag, p.item)) continue
      pickups.take(p.id)
      got.push(ITEM_INFO[p.item].icon)
    }
    say(got.length ? `Picked up ${got.join(' ')}` : `Nothing within ${PICK} m`)
  }
  const shake = () => {
    const trees = pickups.world.trees
    let best = -1
    let bestD = SHAKE_REACH
    for (let t = 0; t < trees.length / 4; t++) {
      if (!TREE_FOOD[TREE_KINDS[trees[t * 4 + 2]!] ?? 'sabino']) continue
      const d = Math.hypot(trees[t * 4]! - gardener.pos.x, trees[t * 4 + 1]! - gardener.pos.z)
      if (d < bestD) {
        bestD = d
        best = t
      }
    }
    if (best < 0) return say(`No encino or palo verde within ${SHAKE_REACH} m`)
    const drops = pickups.shake(best)
    say(drops.length ? `Shook down ${drops.map((d) => ITEM_INFO[d.item].icon).join(' ')}` : 'Already shaken today')
  }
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
              <select value={sim.brain.key} onChange={(e) => { sim.setBrain(BRAINS[e.target.value as BrainKey]); again() }}>
                {Object.keys(BRAINS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Hand{' '}
              <select value={hand ?? ''} onChange={(e) => { sim.hand = (e.target.value || null) as HandItem; again() }}>
                <option value="">nothing</option>
                {FOODS.map((f) => (
                  <option key={f} value={f}>
                    {ITEM_INFO[f].icon} {ITEM_INFO[f].name} ×{bag[f]}
                  </option>
                ))}
                <option value="bat">bat</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={sim.offering} onChange={(e) => { sim.offering = e.target.checked; again() }} /> Hold out (R)
            </label>
            <label>
              <input type="checkbox" checked={labels} onChange={(e) => onLabels(e.target.checked)} /> Labels
            </label>
          </div>
          <div className={s.controls}>
            <button type="button" onClick={throwIt}>Throw ahead (G)</button>
            <button type="button" onClick={pickUp}>Pick up (E)</button>
            <button type="button" onClick={shake}>Shake tree</button>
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
          {said && <p className={s.mono}>{said}</p>}
          <ul className={s.list}>
            {sim.wilds.map((x) => (
              <li key={x.id}>
                <button type="button" className={x.id === selected ? s.on : undefined} onClick={() => onSelect(x.id === selected ? null : x.id)}>
                  {KINDS[x.kind].icon} #{x.id} {INTENT_ICON[x.intent]} {x.intent} · {Math.hypot(x.x - g.x, x.z - g.z).toFixed(0)} m{x.trust > 0 ? ` · ♥${Math.round(x.trust)}` : ''}
                </button>
              </li>
            ))}
          </ul>
          {w && <Details w={w} sim={sim} onCatch={() => {
            const r = tryCatch(sim, bag, partida.deck, w.id, partida.day)
            say(r.ok ? `Caught: ${r.card.name} (${r.card.number})` : r.why === 'no-card' ? 'No blank card in the bag' : `Not yet: it must be tame (${TAME}) and within reach`)
            if (r.ok) onSelect(null)
          }} />}
        </>
      )}
    </aside>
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
        {kind.icon} {kind.name} #{w.id} · {w.sex} · {kind.type}
      </h3>
      <p>
        {INTENT_ICON[w.intent]} <b>{w.intent}</b> for {w.since.toFixed(1)} s · body {w.state} · {w.decision?.reason}
      </p>
      <Bar label={w.trust >= TAME ? '💞 trust (tame)' : '♥ trust'} value={w.trust} max={TAME} digits={0} />
      <p className={s.mono}>takes from the hand at ♥ {Math.round(handTrust(w.genes.temperament))}</p>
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
