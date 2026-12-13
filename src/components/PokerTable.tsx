import { PlayingCard } from './PlayingCard'
import { PlayerSeat } from './PlayerSeat'
import type { TrainingScenario } from '../types'
import { formatBb, getBettingContext } from '../bettingContext'
import { HeroHolding } from './HeroHolding'

interface PokerTableProps {
  scenario: TrainingScenario
}

export function PokerTable({ scenario }: PokerTableProps) {
  const heroIndex = scenario.seats.findIndex((seat) => seat.isHero)
  const betting = getBettingContext(scenario)

  const visualSeatIndex = (seatIndex: number) => {
    if (heroIndex === -1) return seatIndex

    const clockwiseOffsetFromHero = (seatIndex - heroIndex + scenario.seats.length) % scenario.seats.length
    return (4 + clockwiseOffsetFromHero) % scenario.seats.length
  }

  return (
    <><section className={`table-stage${scenario.revealed ? ' reveal-cards' : ''}`} aria-label="Poker table">
      <div className="table-rail">
        <div className="table-felt">
          <div className="felt-grain" />
          <div className="table-center">
            <div className="pot-label">POT <strong>{formatBb(scenario.pot)} BB</strong></div>
            <div className="community-cards">
              {scenario.board.map((card) => <PlayingCard card={card} key={`${card.rank}-${card.suit}`} />)}
              {Array.from({ length: 5 - scenario.board.length }).map((_, index) => (
                <div className="card-placeholder" key={index} />
              ))}
            </div>
            <div className="street-label">{scenario.street}</div>
          </div>
        </div>
      </div>
      {scenario.seats.map((seat, index) => {
        const lastActor = betting.lastAction?.position === seat.position
        return <PlayerSeat seat={lastActor ? { ...seat, status: betting.lastAction!.label } : seat} seatIndex={visualSeatIndex(index)} key={seat.position} isBettor={lastActor && betting.toCall > 0} />
      })}
    </section>
    {scenario.seats[heroIndex]?.cards && <HeroHolding key={scenario.handNumber} cards={scenario.seats[heroIndex].cards} board={scenario.board} position={scenario.seats[heroIndex].position} chartId={scenario.preflopChartId} chartUnavailable={scenario.preflopChartUnavailable} />}
    </>
  )
}
