import type { CardValue, Position } from '../types.ts'
import { act, createHand, POSITIONS } from './engine.ts'

export interface PreflopReference {
  id: string; hero: string; opener: string | null; raiseToBb: number; hands: Record<string, number[]>
}
export function preflopClass(cards: CardValue[]): string {
  const ranks = 'AKQJT98765432'
  const ordered = cards.map(card => card.rank === '10' ? 'T' : card.rank).sort((a, b) => ranks.indexOf(a) - ranks.indexOf(b))
  return ordered[0] === ordered[1] ? ordered.join('') : ordered.join('') + (cards[0].suit === cards[1].suit ? 's' : 'o')
}
export function preflopPracticeSpot(chart: PreflopReference, id = 1, random: () => number = Math.random) {
  const hero = POSITIONS.indexOf(chart.hero as Position)
  const wantContinue = random() < 0.5
  let state = createHand({ hero, id, random })
  for (let attempt = 0; attempt < 100; attempt++) {
    const frequency = chart.hands[preflopClass(state.players[hero].cards)]
    if ((frequency[0] + frequency[1] > 0.01) === wantContinue) break
    state = createHand({ hero, id, random })
  }
  while (state.actor !== hero) {
    if (state.actor === null || state.phase !== 'betting') throw new Error('Reference chart cannot reach its hero decision')
    const position = state.players[state.actor].position
    state = act(state, position === chart.opener ? { action: 'raise', amount: position === 'SB' ? 300 : 200 } : { action: 'fold' })
  }
  return state
}
