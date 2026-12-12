import type { CardValue } from '../types.ts'

const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
const names = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush']
export const rankValue = (card: CardValue) => ranks.indexOf(card.rank) + 2
function five(cards: CardValue[]): { score: number; category: number } {
  const values = cards.map(rankValue).sort((a, b) => b - a)
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const flush = cards.every(card => card.suit === cards[0].suit)
  const unique = [...new Set(values)]
  const straight = unique.length === 5 ? unique[0] - unique[4] === 4 ? unique[0] : unique.join(',') === '14,5,4,3,2' ? 5 : 0 : 0
  let category = 0
  let tie = values
  if (flush && straight) { category = 8; tie = [straight] }
  else if (groups[0][1] === 4) { category = 7; tie = groups.map(group => group[0]) }
  else if (groups[0][1] === 3 && groups[1][1] === 2) { category = 6; tie = groups.map(group => group[0]) }
  else if (flush) category = 5
  else if (straight) { category = 4; tie = [straight] }
  else if (groups[0][1] === 3) { category = 3; tie = groups.map(group => group[0]) }
  else if (groups[0][1] === 2 && groups[1][1] === 2) { category = 2; tie = groups.map(group => group[0]) }
  else if (groups[0][1] === 2) { category = 1; tie = groups.map(group => group[0]) }
  return { category, score: [category, ...tie, ...Array(5 - tie.length).fill(0)].reduce((score, value) => score * 15 + value, 0) }
}
export function evaluateHand(cards: CardValue[]): { score: number; category: number; name: string } {
  if (cards.length < 5 || cards.length > 7 || new Set(cards.map(card => `${card.rank}:${card.suit}`)).size !== cards.length) throw new Error('Evaluate five to seven distinct cards')
  let best = { score: -1, category: 0 }
  for (let a = 0; a < cards.length - 4; a++) for (let b = a + 1; b < cards.length - 3; b++) for (let c = b + 1; c < cards.length - 2; c++) for (let d = c + 1; d < cards.length - 1; d++) for (let e = d + 1; e < cards.length; e++) {
    const value = five([cards[a], cards[b], cards[c], cards[d], cards[e]])
    if (value.score > best.score) best = value
  }
  return { ...best, name: names[best.category] }
}
