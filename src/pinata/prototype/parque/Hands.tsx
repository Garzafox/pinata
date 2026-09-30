// PROTOTYPE — the gardener's hands on screen (docs/pinata-logic-and-behaviour.md, decisions 34, 42, 43 and 50): the chip
// at the bottom showing what's in the hand (tap it for the inventory, swipe it or press Q for the next thing in the
// bag), the E / R / G buttons beside it on a phone (E: the useful thing within reach, R held: hold the food out, G:
// throw it), the keys on a keyboard (and I for the inventory), a line for what just happened, and the inventory: the
// bag, and the deck of Lotería cards with each caught piñata's portrait and details. Reads the game four times a second.
import { useEffect, useRef, useState } from 'react'
import { PINATAS } from '../fauna/pinatas'
import type { Card } from '../fauna/deck'
import { TEMPERAMENT } from '../fauna/stats'
import { ITEMS, ITEM_INFO, type ItemKey } from '../mundo/items'
import type { FaunaGame } from './faunaGame'
import s from './Hands.module.css'

/** how far a swipe on the chip must go to cycle (px), and how long a message stays (s) */
const SWIPE = 30
const SAID_S = 2.5

export function Hands({ game }: { game: FaunaGame }) {
  const [, redraw] = useState(0)
  const [open, setOpen] = useState(false)
  const [said, setSaid] = useState('')
  const f = game.feeding
  useEffect(() => {
    // a message shows for SAID_S seconds once: each say() bumps the game's counter (the same words twice are two messages)
    const m = { n: f.saidN, at: 0, on: false }
    const id = setInterval(() => {
      const now = performance.now()
      if (f.saidN !== m.n) {
        m.n = f.saidN
        m.at = now
        m.on = true
        setSaid(f.said)
      } else if (m.on && now - m.at > SAID_S * 1000) {
        m.on = false
        setSaid('')
      }
      redraw((n) => n + 1)
    }, 250)
    return () => clearInterval(id)
  }, [f])
  useEffect(() => {
    const typing = () => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement
    const down = (e: KeyboardEvent) => {
      if (typing() || e.repeat) return
      const k = e.key.toLowerCase()
      if (k === 'e') f.pressE()
      else if (k === 'g') f.pressG()
      else if (k === 'q') f.cycle()
      else if (k === 'r') f.holdR(true)
      else if (k === 'i') setOpen((o) => !o)
      else return
      redraw((n) => n + 1)
    }
    const up = (e: KeyboardEvent) => void (e.key.toLowerCase() === 'r' && f.holdR(false))
    // losing the window with R down never sends its keyup: let go of the offer, or the gardener stays frozen in the pose
    const release = () => f.holdR(false)
    const hide = () => void (document.hidden && f.holdR(false))
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', release)
    document.addEventListener('visibilitychange', hide)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', hide)
      f.holdR(false)
    }
  }, [f])
  const swipe = useRef<number | null>(null)
  // whether the gesture on the chip was a swipe (then the click that follows it doesn't open the bag)
  const swiped = useRef(false)
  const hand = f.hand
  const bag = game.partida.bag
  return (
    <>
      <div className={s.hands}>
        {said && <p className={s.said}>{said}</p>}
        <div className={s.row}>
          <button type="button" className={s.act} onClick={() => f.pressE()} aria-label="E: pick up, shake, catch">
            E
          </button>
          <button
            type="button"
            className={s.chip}
            onPointerDown={(e) => {
              swipe.current = e.clientX
              swiped.current = false
            }}
            onPointerUp={(e) => {
              const dx = swipe.current === null ? 0 : e.clientX - swipe.current
              swipe.current = null
              if (Math.abs(dx) > SWIPE) {
                swiped.current = true
                f.cycle()
              }
            }}
            // the bag opens on the click, not the pointer-up: on a touch screen the click is aimed at whatever is under
            // the finger once the bag is drawn, which would be its backdrop, and close it again
            onClick={() => (swiped.current ? (swiped.current = false) : setOpen(true))}
            aria-label="What's in the hand: tap for the bag, swipe for the next thing"
          >
            <span className={s.icon}>{hand ? ITEM_INFO[hand].icon : '✋'}</span>
            <span>{hand ? `${ITEM_INFO[hand].name} ×${bag[hand]}` : 'Nothing in hand'}</span>
          </button>
          <button type="button" className={s.act} onPointerDown={() => f.holdR(true)} onPointerUp={() => f.holdR(false)} onPointerLeave={() => f.holdR(false)} onPointerCancel={() => f.holdR(false)} aria-label="R: hold it out">
            R
          </button>
          <button type="button" className={s.act} onClick={() => f.pressG()} aria-label="G: throw it">
            G
          </button>
        </div>
      </div>
      {open && <Inventory game={game} onClose={() => setOpen(false)} />}
    </>
  )
}

function Inventory({ game, onClose }: { game: FaunaGame; onClose: () => void }) {
  const [tab, setTab] = useState<'bolsa' | 'baraja'>('bolsa')
  const [card, setCard] = useState<Card | null>(null)
  const bag = game.partida.bag
  const deck = game.partida.deck
  const pick = (k: ItemKey) => {
    game.feeding.choose(k)
    onClose()
  }
  return (
    <div className={s.shade} onClick={onClose}>
      <section className={s.inventory} onClick={(e) => e.stopPropagation()} aria-label="Inventory">
        <header className={s.tabs}>
          <button type="button" aria-pressed={tab === 'bolsa'} onClick={() => setTab('bolsa')}>
            Bolsa
          </button>
          <button type="button" aria-pressed={tab === 'baraja'} onClick={() => setTab('baraja')}>
            Baraja · {deck.length}
          </button>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        {tab === 'bolsa' ? (
          <div className={s.grid}>
            {ITEMS.map((k) => (
              <button key={k} type="button" className={s.item} disabled={!bag[k]} aria-pressed={game.feeding.hand === k} onClick={() => pick(k)}>
                <span className={s.icon}>{ITEM_INFO[k].icon}</span>
                <span>{ITEM_INFO[k].name}</span>
                <b>×{bag[k]}</b>
              </button>
            ))}
          </div>
        ) : card ? (
          <CardDetails card={card} onBack={() => setCard(null)} />
        ) : (
          <div className={s.deck}>
            {deck.length ? deck.map((c) => <LoteriaCard key={c.id} card={c} onClick={() => setCard(c)} />) : <p>No piñatas yet: feed one until it's tame, then throw a blank card at it (E).</p>}
          </div>
        )}
      </section>
    </div>
  )
}

/** a Lotería card: its number, the piñata's portrait, its name in a banner */
function LoteriaCard({ card, onClick }: { card: Card; onClick?: () => void }) {
  return (
    <button type="button" className={s.card} onClick={onClick}>
      <span className={s.number}>{card.number}</span>
      {card.portrait ? <img src={card.portrait} alt="" /> : <span className={s.noPortrait}>{PINATAS[card.kind].icon}</span>}
      <span className={s.name}>{card.name}</span>
    </button>
  )
}

function CardDetails({ card, onBack }: { card: Card; onBack: () => void }) {
  return (
    <div className={s.details}>
      <LoteriaCard card={card} />
      <div>
        <p>
          <b>{card.name}</b> · {PINATAS[card.kind].type} · caught on day {card.caught.day}
        </p>
        {TEMPERAMENT.map((k) => (
          <p key={k} className={s.gene}>
            <span>{k}</span>
            <meter min={0} max={1} value={card.genes.temperament[k]} />
          </p>
        ))}
        <button type="button" onClick={onBack}>
          Back to the deck
        </button>
      </div>
    </div>
  )
}
