import { useId, useState } from 'react'
import type { CardValue, Position } from '../types'
import { handName } from '../hand/handName'
import { drawingOuts } from '../hand/outs'
import { PreflopChart } from './PreflopChart'
import { DetailSheet } from './ResponsiveDetails'
import { PlayingCard } from './PlayingCard'
import { usePhoneLayout } from '../usePhoneLayout'

export function HeroHolding({ cards, board, position, chartId, chartUnavailable }: { cards: CardValue[]; board: CardValue[]; position: Position; chartId?: string; chartUnavailable?: boolean }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const preflop = board.length === 0
  const phone = usePhoneLayout()
  const outs = open && !preflop ? drawingOuts(cards, board) : null
  const symbols = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' }
  const content = <div className="outs-panel">
      {preflop ? <PreflopChart key={chartId ?? position} cards={cards} position={position} initialId={chartId} unmatched={chartUnavailable} /> : outs ? <><div className="outs-overview"><div><strong>{outs.total}</strong><span>Improving outs</span></div><div><strong>{(outs.probability * 100).toFixed(1)}%</strong><span>On the next card</span></div></div>
        <p className="outs-intro">Cards that can improve your made hand. They may also help opponents.</p>
        {outs.groups.length ? <ul className="outs-groups">{outs.groups.map(group => <li key={group.name}><div className="outs-group-title"><strong>{group.name}</strong><span>{group.cards.length} {group.cards.length === 1 ? 'out' : 'outs'}</span></div><div className="out-cards">{group.cards.map(card => <span className={`out-card ${card.suit === 'hearts' || card.suit === 'diamonds' ? 'red' : ''}`} aria-label={`${card.rank} of ${card.suit}`} key={`${card.rank}-${card.suit}`}>{card.rank}{symbols[card.suit]}</span>)}</div></li>)}</ul> : <p>No qualifying one-card improvements.</p>}
        <details className="outs-method"><summary>How these outs are counted</summary><p>Counts stronger hand categories and higher straight/flush high cards using your hole cards. Excludes kicker-only changes and board-only hands. Each card counts once, using only your cards and the visible board ({outs.unseen} unseen cards). These are not guaranteed winning outs or your chance to win the pot.</p></details>
      </> : <h3>{board.length === 0 ? 'Outs available after the flop' : 'No cards left to draw'}</h3>}
    </div>
  return <section className="hero-holding" aria-label="Your current hand">
    <div className="holding-topline"><div className="mobile-hole-cards">{cards.map(card => <PlayingCard key={`${card.rank}-${card.suit}`} card={card} compact />)}</div><div className="holding-name"><span>Your hand · {position}</span><strong>{handName(cards, board)}</strong></div><button aria-expanded={open} aria-controls={panelId} aria-haspopup={phone ? 'dialog' : undefined} onClick={() => setOpen(value => !value)}>{preflop ? open ? 'Hide Chart' : 'Preflop Chart' : open ? 'Hide Outs' : 'Show Outs'}</button></div>
    {phone ? <DetailSheet id={panelId} title={preflop ? 'Preflop Chart' : 'Your Outs'} open={open} onClose={() => setOpen(false)}>{content}</DetailSheet> : open && <div id={panelId} className="desktop-hand-details">{content}</div>}
  </section>
}
