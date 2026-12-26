// PROTOTYPE — the gardener's hands on screen (docs/pinata-logic-and-behaviour.md, decisions 34, 42, 43 and 50): the
// chip at the bottom showing what's in the hand (tap it for the inventory, swipe it or press Q for the next thing in
// the bag), the E / R / G buttons beside it on a phone (E: the useful thing within reach, R held: hold the food out, G:
// throw it), the keys on a keyboard (I for the inventory, M for the deck, L to release at the garden), a line for what just happened, the gardener's level with
// a thin bar of the way to the next (decision 84), and the inventory: the bag (and an empty hand), and the deck of
// Lotería cards (Deck.tsx: also the deck button, the notice after a catch and the offer to release at the garden). And a resident's details when one is picked (decision 79): how it is, what it wants and lacks, the days
// left if it's unhappy, its genes, and folding it back into its card. The bat (part 3): X (or slot 1) swaps to it
// and back, and on a phone the swing button swings it (on a desktop the mouse does), with the dodge and eat buttons
// near it (TouchFight.tsx); the candy by the level; a card
// resting after a beating can't go back to the garden until tomorrow, and a timid resident wants cover. With the bat
// in hand a line says how to swing it. The controls: ? (or H) shows every key and button, open by itself the first
// time the park is played.
// The hearts are in a row above the level, with their numbers (decisions 22 and 117). C eats the food in hand.
// The screen goes dark during a faint. Reads the game four times a second.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { FAINT } from '../humano/pose'
import { PINATAS } from '../fauna/pinatas'
import { DWELLERS, met } from '../jardin/species'
import { LEAVE_DAYS, type Mood, timid } from '../mundo/dwellers'
import { levelOf } from '../mundo/levels'
import type { Card } from '../fauna/deck'
import { KINDS } from '../fauna/kinds'
import { ITEMS, ITEM_INFO, type ItemKey, isFood } from '../mundo/items'
import { REACH } from '../mundo/controls'
import { type FaunaGame, hasCover, residentMet } from './faunaGame'
import { CardDetails, DeckButton, Genes, LIFE_LINE, LoteriaCard, Notice, ReleaseOffer, guideToGarden, releaseCard } from './Deck'
import { atGarden, cardState, offered } from './deckGuide'
import { typingIn, usePress } from './press'
import { TouchFight } from './TouchFight'
import s from './Hands.module.css'
import ds from './Deck.module.css'

/** how far a swipe on the chip must go to cycle (px), and how long a message stays (s) */
const SWIPE = 30
const SAID_S = 2.5
const SAID_TICK_MS = 250
/** how long the notice of a catch or a release stays (s) */
const NOTICE_S = 8
/** remembered once the controls have been seen (they open by themselves until then) */
const SEEN = 'parque.controls.seen'

/** a phone or a tablet: its buttons, not keys */
const coarse = () => matchMedia('(pointer: coarse)').matches

/** every control, for a keyboard and mouse or for a touch screen */
const CONTROLS: Record<'keys' | 'touch', [string, string][]> = {
  keys: [
    ['W A S D / arrows', 'walk — or click the ground'],
    ['Shift', 'sprint, till it tires (the ring by its head; run dry, it walks slower till it gets its breath back)'],
    ['into the water', 'wade, then swim (Shift: faster, till it tires); hands busy till the shore'],
    ['left drag · two-finger swipe', 'turn the camera'],
    ['pinch · wheel (or Ctrl + wheel)', 'zoom'],
    ['1 · 2 · 3', 'quick slots: the bat · the blank card · your last food'],
    ['Q · I', 'next thing in hand · the bag'],
    ['M', 'tu baraja de piñatas atrapadas'],
    ['L', 'en tu jardín: soltar la última piñata atrapada'],
    ['E', 'catch a tame or dazed piñata up close (whatever you hold); pick up, shake a tree'],
    ['R (held) · G', 'hold food out · throw it'],
    ['R with the bat or a card', 'throw a card at a tame or dazed piñata ahead (with a card and none ahead: straight on)'],
    ['X', 'take the bat (again: back to what you held)'],
    ['click', 'swing the bat, stepping in (again mid-swing: one more follows)'],
    ['mouse', 'aims the swing; with the bat, turn the camera with a two-finger swipe or a right drag'],
    ['Space', 'with the bat: dodge · without it: jump'],
    ['C', 'eat the food in hand, for hearts'],
    ['H or ?', 'these controls'],
    ['ⓘ (top left)', 'show or hide the park info'],
  ],
  touch: [
    ['joystick', 'walk; push it to the rim to sprint'],
    ['🏃', 'sprint on or off, till it tires (the ring by its head)'],
    ['into the water', 'wade, then swim (🏃: faster, till it tires); hands busy till the shore'],
    ['drag · pinch', 'turn the camera · zoom (with a second finger while you walk)'],
    ['the hand chip', 'tap: the bag · swipe: next thing'],
    ['the three slots', 'the bat (again: back to what you held) · the blank card · your last food'],
    ['🎴', 'tu baraja de piñatas atrapadas'],
    ['E', 'catch a tame or dazed piñata up close (whatever you hold); pick up, shake a tree'],
    ['R (held) · G', 'hold food out · throw it'],
    ['R with the bat or a card', 'throw a card at a tame or dazed piñata ahead (with a card and none ahead: straight on)'],
    ['💥', 'swing at the nearest piñata, stepping in (again mid-swing: one more follows)'],
    ['🌀', 'dodge'],
    ['😋', 'eat the food in hand, for hearts'],
    ['?', 'these controls'],
    ['ⓘ (top left)', 'show or hide the park info'],
  ],
}

function Controls({ onClose }: { onClose: () => void }) {
  const rows = CONTROLS[coarse() ? 'touch' : 'keys']
  return (
    <div className={s.shade} onClick={onClose}>
      <section className={s.controls} onClick={(e) => e.stopPropagation()} aria-label="Controls">
        <header className={s.tabs}>
          <b>Controls</b>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <dl>
          {rows.map(([k, what]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

function BatHint() {
  return <p className={s.batHint}>{coarse() ? '💥 swings · 🌀 dodges' : 'Click to swing at the mouse · Space dodges · swipe or right drag: camera'}</p>
}

/** the gardener's level and a thin bar of the way to the next (decision 84), and their candy */
function Level({ xp, candy }: { xp: number; candy: number }) {
  const { level, into, need } = levelOf(xp)
  return (
    <div className={s.level} title={`${into}/${need} xp to level ${level + 1}`}>
      <span>Nv {level}</span>
      <span className={s.levelBar}>
        <span style={{ width: `${(100 * into) / need}%` }} />
      </span>
      <span title="Candy">🍬 {candy}</span>
    </div>
  )
}

function Hearts({ hearts, max }: { hearts: number; max: number }) {
  return (
    <div className={s.heartRow} title={`${hearts}/${max} hearts`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={s.heart}>
          <span style={{ width: `${Math.max(0, Math.min(1, hearts - i)) * 100}%` }} />
        </span>
      ))}
      <small>
        {Math.round(hearts * 100) / 100}/{max}
      </small>
    </div>
  )
}

const MOOD: Record<Mood, string> = { feliz: '😊 contenta', bien: '🙂 bien', triste: '😢 triste' }

export function Hands({ game, resident, onResident, onMenu }: { game: FaunaGame; resident: number | null; onResident: (id: number | null) => void; onMenu: (open: boolean) => void }) {
  const [, redraw] = useState(0)
  const [open, setOpen] = useState<{ tab: 'bolsa' | 'baraja'; id?: number } | null>(null)
  const [notice, setNotice] = useState<FaunaGame['news']>(null)
  // the controls: open by themselves until they've been seen once
  const [help, setHelp] = useState(() => {
    try {
      return !localStorage.getItem(SEEN)
    } catch {
      return false
    }
  })
  const closeHelp = () => {
    setHelp(false)
    try {
      localStorage.setItem(SEEN, '1')
    } catch {
      // private window: they'll open again next time
    }
  }
  const residentShown = resident !== null && game.life.has(resident)
  const menu = !!open || help || residentShown
  const menuRef = useRef(menu)
  useLayoutEffect(() => {
    menuRef.current = menu
    onMenu(menu)
  }, [menu, onMenu])
  useLayoutEffect(() => () => onMenu(false), [onMenu])
  const [said, setSaid] = useState('')
  const f = game.feeding
  useEffect(() => {
    // a message shows for SAID_S seconds once: each say() bumps the game's counter (the same words twice are two messages)
    const m = { n: f.saidN, left: 0 }
    const note = { n: game.news?.n ?? 0, left: 0 }
    const id = setInterval(() => {
      if (f.saidN !== m.n) {
        m.n = f.saidN
        m.left = SAID_S * 1000
        setSaid(f.said)
      } else if (m.left > 0 && !menuRef.current && (m.left -= SAID_TICK_MS) <= 0) setSaid('')
      if (game.news && game.news.n !== note.n) {
        note.n = game.news.n
        note.left = NOTICE_S * 1000
        setNotice(game.news)
      } else if (note.left > 0 && !menuRef.current && (note.left -= SAID_TICK_MS) <= 0) setNotice(null)
      redraw((n) => n + 1)
    }, SAID_TICK_MS)
    return () => clearInterval(id)
  }, [f, game])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typingIn(document.activeElement) || e.repeat) return
      const k = e.key.toLowerCase()
      if (menuRef.current && k !== 'i' && k !== 'm' && k !== 'h' && k !== '?') return
      if (k === 'e') f.pressE()
      else if (k === 'g') f.pressG()
      else if (k === 'q') f.cycle()
      else if (k === 'r') f.holdR(true)
      else if (k === 'x') f.swapBat()
      else if (k === 'c') f.eat()
      else if (k === '1' || k === '2' || k === '3') f.slot(Number(k) as 1 | 2 | 3)
      else if (k === 'i') setOpen((o) => (o ? null : { tab: 'bolsa' }))
      else if (k === 'm') setOpen((o) => (o ? null : { tab: 'baraja' }))
      else if (k === 'l') {
        const at = f.game.gardener.pos
        const card = atGarden(at.x, at.z) ? offered(game.partida.deck, game.life, game.partida.day) : null
        if (!card) return
        releaseCard(game, card)
      }
      else if (k === 'h' || e.key === '?') setHelp((o) => !o)
      else return
      // a focused list would take the letter as its own
      if (document.activeElement instanceof HTMLSelectElement) e.preventDefault()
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
  }, [f, game])
  const pressE = usePress(() => f.pressE())
  const holdR = usePress(() => f.holdR(true), () => f.holdR(false))
  const pressG = usePress(() => f.pressG())
  const swing = usePress(() => game.swing())
  const swipe = useRef<number | null>(null)
  // whether the gesture on the chip was a swipe (then the click that follows it doesn't open the bag)
  const swiped = useRef(false)
  const hand = f.hand
  const bag = game.partida.bag
  const at = f.game.gardener.pos
  const byCard = !f.busy && game.pickups.near(at.x, at.z, REACH.card).some((p) => p.item === 'carta')
  const prompt = f.prompt()
  const offer = atGarden(at.x, at.z) ? offered(game.partida.deck, game.life, game.partida.day) : null
  const see = (id: number) => {
    setOpen(null)
    setNotice(null)
    onResident(id)
  }
  return (
    <>
      <div className={s.hands}>
        {said && said !== prompt && <p className={s.said}>{said}</p>}
        {prompt && <p className={s.said}>{prompt}</p>}
        {byCard && <p className={s.said}>E: pick up the card</p>}
        {f.batOut && !prompt && <BatHint />}
        {offer && !menu && <ReleaseOffer game={game} card={offer} onOther={() => setOpen({ tab: 'baraja' })} />}
        <Hearts hearts={game.fight.guard.hearts} max={game.fight.guard.max} />
        <Level xp={game.partida.progress.xp} candy={game.partida.candy} />
        <div className={s.dock}>
          <div className={s.slots}>
            {([1, 2, 3] as const).map((n) => {
              const k = f.slotItem(n)
              return <Slot key={n} n={n} item={k} count={k ? bag[k] : 0} on={!!k && hand === k} onPress={() => f.slot(n)} />
            })}
            <DeckButton game={game} onPress={() => setOpen({ tab: 'baraja' })} />
          </div>
          <div className={s.row}>
            <button ref={pressE} type="button" className={s.act} aria-label="E: pick up, shake, catch">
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
              onClick={() => (swiped.current ? (swiped.current = false) : setOpen({ tab: 'bolsa' }))}
              aria-label="What's in the hand: tap for the bag, swipe for the next thing"
            >
              <span className={s.icon}>{hand ? ITEM_INFO[hand].icon : '✋'}</span>
              <span>{hand ? `${ITEM_INFO[hand].name} ×${bag[hand]}` : 'Nothing in hand'}</span>
            </button>
            <button ref={holdR} type="button" className={s.act} aria-label="R: hold it out">
              R
            </button>
            <button ref={pressG} type="button" className={s.act} aria-label="G: throw it">
              G
            </button>
            <button type="button" className={s.act} onClick={() => setHelp(true)} aria-label="Controls" title="H: controls">
              ?
            </button>
          </div>
        </div>
      </div>
      {/* on a touch screen, the bat's swing (outside the hands' row: a fixed button of its own) */}
      {hand === 'bate' && (
        <button ref={swing} type="button" className={s.swing} aria-label="Swing the bat">
          💥
        </button>
      )}
      <TouchFight onDodge={() => game.dodge()} onEat={() => f.eat()} canEat={!!hand && isFood(hand)} />
      <div className={s.faint} data-on={!menu && game.fight.down !== null && game.fight.down > FAINT.down ? '' : undefined} />
      {notice && !menu && (
        <Notice
          game={game}
          kind={notice.kind}
          id={notice.id}
          onOpen={() => (game.life.has(notice.id) ? see(notice.id) : (setNotice(null), setOpen({ tab: 'baraja', id: notice.id })))}
          onClose={() => setNotice(null)}
        />
      )}
      {open && <Inventory game={game} start={open} onClose={() => setOpen(null)} onSee={see} />}
      {help && <Controls onClose={closeHelp} />}
      {residentShown && <ResidentDetails game={game} id={resident} onClose={() => onResident(null)} />}
    </>
  )
}

function Slot({ n, item, count, on, onPress }: { n: number; item: ItemKey | null; count: number; on: boolean; onPress: () => void }) {
  const name = item ? ITEM_INFO[item].name : 'Food'
  return (
    <button ref={usePress(onPress)} type="button" className={s.slot} aria-pressed={on} data-empty={count ? undefined : ''} aria-label={`${n}: ${name}, ${count}`} title={`${n}: ${name}`}>
      <small>{n}</small>
      <span className={s.icon}>{item ? ITEM_INFO[item].icon : '🍽️'}</span>
      {item !== 'bate' && <b>×{count}</b>}
    </button>
  )
}

function Inventory({ game, start, onClose, onSee }: { game: FaunaGame; start: { tab: 'bolsa' | 'baraja'; id?: number }; onClose: () => void; onSee: (id: number) => void }) {
  const [tab, setTab] = useState(start.tab)
  const [card, setCard] = useState<Card | null>(() => game.partida.deck.find((c) => c.id === start.id) ?? null)
  // a card looked at is not new any more
  useEffect(() => void delete card?.fresh, [card])
  const bag = game.partida.bag
  const deck = game.partida.deck
  const pick = (k: ItemKey | null) => {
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
          <span className={s.levelTag}>Nivel {game.partida.progress.level} · 🍬 {game.partida.candy}</span>
          <button type="button" className={s.close} onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </header>
        {tab === 'bolsa' ? (
          <div className={s.grid}>
            <button type="button" className={s.item} aria-pressed={game.feeding.hand === null} onClick={() => pick(null)}>
              <span className={s.icon}>✋</span>
              <span>Nada (manos libres)</span>
            </button>
            {ITEMS.map((k) => (
              <button key={k} type="button" className={s.item} disabled={!bag[k]} aria-pressed={game.feeding.hand === k} onClick={() => pick(k)}>
                <span className={s.icon}>{ITEM_INFO[k].icon}</span>
                <span>{ITEM_INFO[k].name}</span>
                <b>×{bag[k]}</b>
              </button>
            ))}
          </div>
        ) : card ? (
          <CardDetails game={game} card={card} onBack={() => setCard(null)} onClose={onClose} onSee={() => onSee(card.id)} />
        ) : (
          <div className={ds.deck}>
            {deck.length ? (
              deck.map((c) => <LoteriaCard key={c.id} card={c} state={cardState(c, game.partida.day, game.life.has(c.id))} onClick={() => setCard(c)} />)
            ) : (
              <p>Todavía no tienes piñatas: dale de comer a una hasta que se amanse y lánzale una carta en blanco (E).</p>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

/** a resident's details: its card, how it is, what it wants (✓ had, ○ lacking; its food today; no rival), the days
 * left if it's unhappy, its genes, and folding it back into its card */
function ResidentDetails({ game, id, onClose }: { game: FaunaGame; id: number; onClose: () => void }) {
  const { life, partida } = game
  const r = life.residents.find((x) => x.id === id)!
  const card = partida.deck.find((c) => c.id === id)
  const f = game.facts.current
  const sp = DWELLERS[r.kind]
  const layout = f ? residentMet(game, r, f) : true
  const shy = !!card && timid(card)
  const mood = life.mood(r, layout)
  const g = game.feeding.game.gardener.pos
  const near = atGarden(g.x, g.z)
  const name = card?.name ?? PINATAS[r.kind].name
  const days = life.daysLeft(r)
  const fold = () => {
    life.fold(id)
    game.feeding.say(`${name} está de vuelta en la baraja`)
    onClose()
  }
  return (
    <div className={s.shade} onClick={onClose}>
      <section className={s.inventory} onClick={(e) => e.stopPropagation()} aria-label="Una piñata en el jardín">
        <header className={s.tabs}>
          <b>{name}</b>
          <button type="button" className={s.close} onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </header>
        <div className={s.details}>
          {card && <LoteriaCard card={card} state="garden" />}
          <div>
            <p>
              {card && `Nv ${card.level} · `}
              {MOOD[mood]}
              {mood !== 'feliz' && ` · se va en ${days} día${days === 1 ? '' : 's'} si no consigue lo que quiere`}
            </p>
            <p>{LIFE_LINE}</p>
            <p>
              <b>Para quedarse necesita:</b>
            </p>
            <ul className={s.wants}>
              {f &&
                sp.wants.map((w) => (
                  <li key={w.label} data-met={met(w, f)}>
                    {met(w, f) ? '✓' : '○'} {w.icon} {w.label}
                  </li>
                ))}
              {f && shy && (
                <li data-met={hasCover(f)}>
                  {hasCover(f) ? '✓' : '○'} 🌳 un árbol o un nopal para esconderse (es tímida)
                </li>
              )}
              <li data-met={r.fed}>{r.fed ? '✓' : '○'} 🍽️ comida esta mañana</li>
              <li data-met={!life.rival(r)}>{life.rival(r) ? '○' : '✓'} 🤝 ningún rival en el jardín</li>
            </ul>
            <p>
              Si algo le falta al amanecer, se pone triste. Con {LEAVE_DAYS} amaneceres así, se va: pierdes su carta, te queda una en blanco
              {r.kind in KINDS ? ' y vuelve a ser salvaje.' : '.'}
            </p>
            <div className={s.residentActions}>
              <button type="button" onClick={fold}>
                Guardar en baraja
              </button>
              {!near && (
                <button
                  type="button"
                  onClick={() => {
                    guideToGarden(game)
                    onClose()
                  }}
                >
                  Llévame al jardín
                </button>
              )}
            </div>
            {card && <Genes card={card} />}
          </div>
        </div>
      </section>
    </div>
  )
}
