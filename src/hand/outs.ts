import type { CardValue } from '../types.ts'
import { evaluateHand, rankValue } from './evaluator.ts'
import { handName } from './handName.ts'

export function drawingOuts(hole: CardValue[], board: CardValue[]) {
  if (hole.length !== 2 || (board.length !== 3 && board.length !== 4)) return null
  const known = [...hole, ...board]
  const current = evaluateHand(known)
  const groups = new Map<string, CardValue[]>()
  let unseen = 0
  for (const suit of ['clubs', 'diamonds', 'hearts', 'spades'] as const) {
    for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const) {
      const card = { rank, suit }
      if (known.some(visible => visible.rank === rank && visible.suit === suit)) continue
      unseen++
      const next = evaluateHand([...known, card])
      // Count category improvements and higher made straights/flushes, not kicker changes.
      if (next.category < current.category || next.category === current.category && !([4, 5, 8].includes(next.category) && Math.floor(next.score / 15 ** 4) % 15 > Math.floor(current.score / 15 ** 4) % 15)) continue
      const first = Math.floor(next.score / 15 ** 4) % 15
      const second = Math.floor(next.score / 15 ** 3) % 15
      // A new pair on the board alone is not an out for the user's holding.
      const holeRanks = hole.map(rankValue)
      if ([1, 3, 7].includes(next.category) && !holeRanks.includes(first)) continue
      if ([2, 6].includes(next.category) && !holeRanks.some(rank => rank === first || rank === second)) continue
      const nextBoard = [...board, card]
      if (nextBoard.length === 5 && evaluateHand(nextBoard).score >= next.score) continue
      const label = handName(hole, [...board, card]).replace(/ · [^·]+ kicker$/, '')
      groups.set(label, [...(groups.get(label) ?? []), card])
    }
  }
  const total = [...groups.values()].reduce((sum, cards) => sum + cards.length, 0)
  return { total, unseen, probability: total / unseen, groups: [...groups].map(([name, cards]) => ({ name, cards })) }
}
