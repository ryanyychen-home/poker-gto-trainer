import { Crown } from 'lucide-react'
import { bbText, type HandState } from '../hand/engine'
import { handName } from '../hand/handName'
import { PlayingCard } from './PlayingCard'
import { resultParticipantIndices } from '../hand/display'

export function HandReveal({ state }: { state: HandState }) {
  const winners = new Set(state.awards.flatMap(award => award.winners))
  const order = resultParticipantIndices(state).sort((a, b) => Number(winners.has(b)) - Number(winners.has(a)) || Number(b === state.hero) - Number(a === state.hero) || a - b)
  return <>
    {winners.size > 0 && <div className="showdown-winner-banner"><Crown size={22} /><strong>{winners.size === 1 ? 'Winner' : 'Pot winners'}: {[...winners].map(index => index === state.hero ? `You (${state.players[index].position})` : state.players[index].position).join(' · ')}</strong></div>}
    {state.board.length > 0 && <section className="showdown-board" aria-label="Showdown board"><h3>Board</h3><div>{state.board.map(card => <PlayingCard compact card={card} key={`${card.rank}-${card.suit}`} />)}</div></section>}
    {state.awards.map((award, index) => <p key={index}>{index === 0 ? 'Main pot' : `Side pot ${index}`}: {bbText(award.amount)} BB → {award.winners.map(winner => state.players[winner].position).join(' / ')}</p>)}
    <section className="showdown-results" aria-label="Revealed hands"><h3>Hands</h3>{order.map(index => {
      const player = state.players[index]
      return <div className={`showdown-row ${winners.has(index) ? 'winning-hand' : ''}`} key={player.position}>
        <div className="showdown-cards">{player.cards.map(card => <PlayingCard compact card={card} key={`${card.rank}-${card.suit}`} />)}{winners.has(index) && <Crown className="winner-crown" size={22} aria-label="Winning hand" />}</div>
        <div><strong>{index === state.hero ? `You · ${player.position}` : player.position}</strong>{player.folded && <span className="revealed-fold"> · Folded</span>}<p>{handName(player.cards, state.board)}</p>{winners.has(index) && <span className="showdown-winner">{state.awards.some(award => award.winners.includes(index) && award.winners.length > 1) ? 'Split pot winner' : 'Pot winner'}</span>}</div>
      </div>
    })}</section>
  </>
}
