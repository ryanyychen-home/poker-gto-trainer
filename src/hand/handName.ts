import type { CardValue } from '../types.ts'
import { evaluateHand, rankValue } from './evaluator.ts'

const singular = ['', '', 'Deuce', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace']
const plural = ['', '', 'Deuces', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces']

/** Describe only the cards visible at this street, including board-made hands. */
export function handName(hole: CardValue[], board: CardValue[]): string {
  if (hole.length !== 2) return ''
  if (board.length === 0) {
    const [high, low] = hole.map(rankValue).sort((a, b) => b - a)
    return high === low ? `Pair of ${plural[high]}` : `${singular[high]}–${singular[low]} ${hole[0].suit === hole[1].suit ? 'suited' : 'offsuit'}`
  }
  const result = evaluateHand([...hole, ...board])
  const first = Math.floor(result.score / 15 ** 4) % 15
  const second = Math.floor(result.score / 15 ** 3) % 15
  const third = Math.floor(result.score / 15 ** 2) % 15
  switch (result.category) {
    case 0: return `${singular[first]} high`
    case 1: return `Pair of ${plural[first]} · ${singular[second]} kicker`
    case 2: return `Two pair · ${plural[first]} and ${plural[second]} · ${singular[third]} kicker`
    case 3: return `${hole.every(card => rankValue(card) === first) ? 'Set of' : 'Three of a kind ·'} ${plural[first]}${hole.every(card => rankValue(card) === first) ? '' : ' (trips)'}`
    case 4: return `${singular[first]}-high straight`
    case 5: return `${singular[first]}-high flush`
    case 6: return `Full house · ${plural[first]} full of ${plural[second]}`
    case 7: return `Four of a kind · ${plural[first]}`
    case 8: return first === 14 ? 'Royal flush' : `${singular[first]}-high straight flush`
    default: return result.name
  }
}
