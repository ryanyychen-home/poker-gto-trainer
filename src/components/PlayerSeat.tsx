import { PlayingCard } from './PlayingCard'
import { Crown } from 'lucide-react'
import type { PlayerSeat as PlayerSeatData } from '../types'

interface PlayerSeatProps {
  seat: PlayerSeatData
  seatIndex: number
  isBettor?: boolean
}

export function PlayerSeat({ seat, seatIndex, isBettor }: PlayerSeatProps) {
  const classes = [
    'player-seat',
    `seat-${seatIndex}`,
    seat.isHero ? 'hero' : '',
    seat.isActive ? 'active' : '',
    isBettor ? 'bettor' : '',
    seat.status === 'Folded' || seat.status === 'Out' ? 'folded' : '',
    seat.isWinner ? 'winner' : '',
    seat.status && !['Folded', 'Out'].includes(seat.status) ? 'has-action' : '',
  ].filter(Boolean).join(' ')

  return (
    <div className={classes}>
      {seat.isDealer && <span className="dealer-button">D</span>}
      <div className="seat-cards">
        {seat.cards?.map((card) => <PlayingCard card={card} compact key={`${card.rank}-${card.suit}`} />)}
        {seat.isWinner && <Crown className="table-winner-crown" size={20} aria-label="Pot winner" />}
        {!seat.cards && !['Folded', 'Out'].includes(seat.status ?? '') && (
          <>
            <PlayingCard hidden compact />
            <PlayingCard hidden compact />
          </>
        )}
      </div>
      <div className="seat-panel">
        <div className="seat-name-row">
          <span className="seat-name">{seat.name}</span>
          <span className="seat-position">{seat.position}</span>
        </div>
        <div className="seat-stack">{seat.stack.toFixed(2)} <small>BB behind</small></div>
        {seat.status && (
          <span className="seat-status" aria-label={seat.status}>
            {!['Folded', 'Out'].includes(seat.status) && <i aria-hidden="true" />}
            <span className="seat-status-full">{seat.status}</span>
            <span className="seat-status-short">{seat.status.replace(/^Raised to /, 'Raise ').replace(/^Called /, 'Call ').replace(/^Checked$/, 'Check')}</span>
          </span>
        )}
      </div>
    </div>
  )
}
