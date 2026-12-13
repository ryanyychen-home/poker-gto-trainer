import type { Street } from '../types.ts'
import { evaluateHand, rankValue } from './evaluator.ts'
import { act, BB, createHand, dealNextStreet, legalActions, potTotal, STREETS, type HandAction, type HandState } from './engine.ts'

export function seededRandom(seed: number): () => number {
  let value = seed >>> 0 || 1
  return () => { value ^= value << 13; value ^= value >>> 17; value ^= value << 5; return (value >>> 0) / 4294967296 }
}
/** A disclosed card/price-sensitive simulation policy, not equilibrium feedback.
 * Reads only the acting player's cards and public state; never another hand or the deck.
 */
export function opponentDistribution(state: HandState): { fold: number; passive: number; aggressive: number; raiseTo: number } {
  const legal = legalActions(state)
  if (state.actor === null) return { fold: 0, passive: 1, aggressive: 0, raiseTo: 0 }
  const player = state.players[state.actor]
  const values = player.cards.map(rankValue).sort((a, b) => b - a)
  const suited = player.cards[0].suit === player.cards[1].suit
  const pair = values[0] === values[1]
  let strength = pair ? 0.44 + values[0] / 27 : (values[0] + values[1] - 4) / 28 * 0.56 + values[0] / 14 * 0.15 + (suited ? 0.06 : 0) + (values[0] - values[1] <= 2 ? 0.04 : 0)
  if (state.board.length >= 3) {
    const rank = evaluateHand([...player.cards, ...state.board])
    const categoryStrength = [0.19, 0.48, 0.72, 0.83, 0.89, 0.93, 0.97, 0.99, 1][rank.category]
    const boardPair = state.board.some((card, i) => state.board.some((other, j) => i !== j && card.rank === other.rank))
    const pocketConnects = player.cards.some(card => state.board.some(board => board.rank === card.rank))
    strength = categoryStrength + values[0] / 14 * 0.10 + (pocketConnects ? 0.06 : 0) - (boardPair && !pocketConnects && !pair ? 0.14 : 0)
    if (state.board.length < 5) {
      const cards = [...player.cards, ...state.board]
      if (['clubs', 'diamonds', 'hearts', 'spades'].some(suit => cards.filter(card => card.suit === suit).length === 4 && player.cards.some(card => card.suit === suit))) strength += 0.10
      const unique = new Set(cards.map(rankValue)); if (unique.has(14)) unique.add(1)
      if (Array.from({ length: 10 }, (_, i) => i + 1).some(low => Array.from({ length: 5 }, (_, i) => low + i).filter(rank => unique.has(rank)).length === 4)) strength += 0.06
    }
  }
  strength = Math.max(0.02, Math.min(0.99, strength))
  const pot = Math.max(BB, potTotal(state))
  const odds = legal.toCall / (pot + legal.toCall)
  const position = state.street === 'Preflop' ? (state.actor === 3 ? -0.035 : state.actor < 2 ? 0.025 : 0) : 0
  const threshold = (state.street === 'Preflop' ? 0.27 : 0.19) + 0.075 * Math.log1p(legal.toCall / BB) + odds * 0.45 + position
  const continueRate = 1 / (1 + Math.exp((threshold - strength) * 11))
  const fold = legal.canFold ? Math.min(0.98, Math.max(0.01, 1 - continueRate)) : 0
  const aggressive = legal.canRaise ? (1 - fold) * Math.min(0.80, Math.max(0.015, (strength - (legal.toCall > 0 ? 0.62 : 0.40)) * 1.5 + 0.04)) : 0
  let target: number
  if (state.street === 'Preflop') target = state.currentBet <= BB ? 250 + state.players.filter(p => p.committed === BB && !p.folded).length * 25 : state.currentBet * 3
  else target = state.currentBet === 0 ? Math.round(pot * 0.6) : state.currentBet * 3
  return { fold, passive: 1 - fold - aggressive, aggressive, raiseTo: Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, target)) }
}
export function chooseOpponentAction(state: HandState, random: () => number = Math.random): HandAction {
  const legal = legalActions(state)
  const mix = opponentDistribution(state)
  const sample = random()
  if (sample < mix.fold) return { action: 'fold' }
  if (sample < mix.fold + mix.aggressive) return { action: state.currentBet === 0 ? 'bet' : 'raise', amount: mix.raiseTo }
  return { action: legal.canCheck ? 'check' : 'call' }
}

export function createPracticeHand(options: { street: Street; hero?: number; stacks?: number[]; playerIds?: string[]; random?: () => number; id?: number }): HandState {
  const random = options.random ?? Math.random
  for (let attempt = 0; attempt < 150; attempt++) {
    let state = createHand({ hero: options.hero, stacks: options.stacks, playerIds: options.playerIds, random, id: options.id })
    for (let step = 0; step < 400; step++) {
      if (state.street === options.street && state.phase === 'betting') return state
      if (state.phase === 'complete' || state.players[state.hero].folded || state.players[state.hero].stack === 0) break
      if (STREETS.indexOf(state.street) > STREETS.indexOf(options.street)) break
      state = state.phase === 'deal' ? dealNextStreet(state) : act(state, chooseOpponentAction(state, random))
    }
  }
  throw new Error('Could not create an active hand at this street. Try another starting street.')
}
