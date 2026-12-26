// PROTOTYPE — the caught piñatas on screen (docs/pinata-logic-and-behaviour.md, the decision on finding and releasing a
// catch): the deck button by the quick slots, the Lotería card with its state, a card's details with the release or the
// way to the garden, the notice after a catch or a release, and the offer to release at the garden.
import * as THREE from 'three'
import type { Card } from '../fauna/deck'
import { PINATAS } from '../fauna/pinatas'
import { TEMPERAMENT, type TemperamentKey } from '../fauna/stats'
import { CAP } from '../mundo/dwellers'
import { type CardState, atGarden, cardAction, cardState, release } from './deckGuide'
import type { FaunaGame } from './faunaGame'
import { usePress } from './press'
import s from './Deck.module.css'

const LOCATE_S = 10

export const LIFE_LINE = 'En el jardín pasea, come y duerme de noche; contenta, te da experiencia cada día. Todavía no te ayuda ni pelea.'

const STATE: Record<CardState, string> = { deck: 'En la baraja', garden: 'En el jardín', resting: 'Descansa' }

const GENE: Record<TemperamentKey, string> = { boldness: 'valor', curiosity: 'curiosidad', aggression: 'agresividad', sociability: 'sociable', vigilance: 'alerta', appetite: 'apetito' }

/** a phone or a tablet shows no key hints */
const coarse = () => matchMedia('(pointer: coarse)').matches

export function releaseCard(game: FaunaGame, card: Card) {
  if (!release(card, game.life, game.partida.day)) return
  const g = game.feeding.game.gardener.pos
  game.spawn.set(card.id, new THREE.Vector3(g.x, g.y, g.z))
  game.where.set(card.id, new THREE.Vector3(g.x, g.y, g.z))
  game.guide = false
  game.locate = { id: card.id, left: LOCATE_S }
  game.news = { kind: 'released', id: card.id, n: (game.news?.n ?? 0) + 1 }
}

export function guideToGarden(game: FaunaGame) {
  game.guide = true
  game.locate = null
  game.feeding.say('Sigue la marca verde 🏡 hasta tu jardín')
}

export function DeckButton({ game, onPress }: { game: FaunaGame; onPress: () => void }) {
  const deck = game.partida.deck
  const fresh = deck.filter((c) => c.fresh).length
  return (
    <button ref={usePress(onPress)} type="button" className={s.deckButton} aria-label={`M: tu baraja, ${deck.length} cartas${fresh ? `, ${fresh} nuevas` : ''}`} title="M: baraja">
      <small>M</small>
      <span>🎴</span>
      <b>{deck.length}</b>
      {fresh > 0 && <i className={s.fresh}>{fresh}</i>}
    </button>
  )
}

/** a Lotería card: its number, the piñata's portrait, its name in a banner */
export function LoteriaCard({ card, state, onClick }: { card: Card; state?: CardState; onClick?: () => void }) {
  return (
    <button type="button" className={s.card} onClick={onClick}>
      <span className={s.number}>{card.number}</span>
      {card.portrait ? <img src={card.portrait} alt="" /> : <span className={s.noPortrait}>{PINATAS[card.kind].icon}</span>}
      <span className={s.name}>{card.name}</span>
      {state && (
        <span className={s.state} data-state={state}>
          {STATE[state]}
        </span>
      )}
      {card.fresh && <span className={s.isNew}>¡Nueva!</span>}
    </button>
  )
}

export function Genes({ card }: { card: Card }) {
  return (
    <>
      {TEMPERAMENT.map((k) => (
        <p key={k} className={s.gene}>
          <span>{GENE[k]}</span>
          <meter min={0} max={1} value={card.genes.temperament[k]} />
        </p>
      ))}
    </>
  )
}

export function CardDetails({ game, card, onBack, onClose, onSee }: { game: FaunaGame; card: Card; onBack: () => void; onClose: () => void; onSee: () => void }) {
  const g = game.feeding.game.gardener.pos
  const near = atGarden(g.x, g.z)
  const state = cardState(card, game.partida.day, game.life.has(card.id))
  const action = cardAction(state, near, game.life.room)
  return (
    <div className={s.details}>
      <LoteriaCard card={card} state={state} />
      <div>
        <p>
          <b>{card.name}</b> · Nv {card.level} · {PINATAS[card.kind].type} · atrapada el día {card.caught.day}
        </p>
        <p className={s.line}>{LIFE_LINE}</p>
        <div className={s.actions}>
          {action === 'release' && (
            <button
              type="button"
              className={s.primary}
              onClick={() => {
                releaseCard(game, card)
                onClose()
              }}
            >
              Soltar en el jardín
            </button>
          )}
          {action === 'garden' && (
            <button type="button" className={s.primary} onClick={onSee}>
              Ver en el jardín
            </button>
          )}
          {action === 'resting' && <p className={s.line}>Descansa hasta mañana: todavía no puede salir.</p>}
          {action === 'full' && <p className={s.line}>El jardín está lleno ({CAP}). Guarda una piñata en la baraja para soltar esta.</p>}
          {!near && (
            <button
              type="button"
              className={action === 'guide' ? s.primary : s.secondary}
              onClick={() => {
                guideToGarden(game)
                onClose()
              }}
            >
              Llévame al jardín
            </button>
          )}
          <button type="button" className={s.secondary} onClick={onBack}>
            Volver a la baraja
          </button>
        </div>
        <Genes card={card} />
      </div>
    </div>
  )
}

export function Notice({ game, kind, id, onOpen, onClose }: { game: FaunaGame; kind: 'caught' | 'released'; id: number; onOpen: () => void; onClose: () => void }) {
  const card = game.partida.deck.find((c) => c.id === id)
  if (!card) return null
  return (
    <div className={s.notice} role="status">
      <span className={s.thumb}>{card.portrait ? <img src={card.portrait} alt="" /> : PINATAS[card.kind].icon}</span>
      <p>
        <b>{kind === 'caught' ? `¡Atrapaste a ${card.name}!` : `${card.name} ya vive en tu jardín`}</b>
        <span>{kind === 'caught' ? 'Está en tu baraja, como carta 🎴' : 'Está junto a ti: sigue la marca.'}</span>
      </p>
      <button type="button" className={s.primary} onClick={onOpen}>
        {kind === 'caught' ? 'Ver carta' : 'Ver ficha'}
      </button>
      <button type="button" className={s.dismiss} onClick={onClose} aria-label="Cerrar">
        ×
      </button>
    </div>
  )
}

export function ReleaseOffer({ game, card, onOther }: { game: FaunaGame; card: Card; onOther: () => void }) {
  return (
    <div className={s.offer}>
      <button ref={usePress(() => releaseCard(game, card))} type="button" className={s.primary}>
        🏡 Soltar a {card.name}
        {!coarse() && ' (L)'}
      </button>
      <button type="button" className={s.other} onClick={onOther} aria-label="Elegir otra carta">
        🎴
      </button>
    </div>
  )
}
