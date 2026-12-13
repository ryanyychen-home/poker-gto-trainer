import type { Street } from '../types.ts'
import { act, createHand, dealNextStreet, type HandState } from './engine.ts'
import { chooseOpponentAction, createPracticeHand } from './opponents.ts'

export type SessionRule = 'first-bust' | 'last-opponent'

export function sessionEnd(state: HandState, rule: SessionRule): string | null {
  if (state.phase !== 'complete') return null
  if (state.players[state.hero].stack === 0) return 'You are out of chips'
  if (state.players.filter(player => player.stack > 0).length === 1) return 'You won the table'
  if (rule === 'first-bust' && state.players.some(player => player.initialStack > 0 && player.stack === 0)) return 'A player is out of chips'
  return null
}

/** Hero has already folded: resolve only the remaining bots, without timers. */
export function finishAfterFold(state: HandState, random: () => number = Math.random): HandState {
  if (!state.players[state.hero].folded) throw new Error('Hero must fold before automatic completion')
  let complete = state
  for (let step = 0; step < 2000 && complete.phase !== 'complete'; step++) {
    complete = complete.phase === 'deal' ? dealNextStreet(complete) : act(complete, chooseOpponentAction(complete, random))
  }
  if (complete.phase !== 'complete') throw new Error('Hand did not finish')
  return complete
}

export function startSession(street: Street, position = -1, random: () => number = Math.random): HandState {
  const hero = position < 0 ? Math.floor(random() * 6) : position
  let bot = 0
  return createPracticeHand({ street, hero, random, playerIds: Array.from({ length: 6 }, (_, index) => index === hero ? 'hero' : `P${++bot}`) })
}

/** A clockwise button moves every continuing player one position earlier.
 * Remove busted seats and preserve all chips and identities. */
export function nextSessionHand(state: HandState, options: { street: Street; rule: SessionRule; random?: () => number }): HandState {
  if (state.phase !== 'complete') throw new Error('Finish the current hand first')
  const ended = sessionEnd(state, options.rule)
  if (ended) throw new Error(ended)
  const live = state.players.filter(player => player.stack > 0)
  const out = state.players.filter(player => player.stack === 0)
  const positions = Array.from({ length: live.length }, (_, index) => 6 - live.length + index)
  const oldHero = live.findIndex(player => player === state.players[state.hero])
  const oldButton = state.players.filter(player => player.initialStack > 0).length === 2 ? 4 : 3
  const nextButton = Array.from({ length: 6 }, (_, offset) => state.players[(oldButton + offset + 1) % 6]).find(player => player.stack > 0)!
  const shift = positions.indexOf(live.length === 2 ? 4 : 3) - live.indexOf(nextButton)
  const nextHero = (oldHero + shift + live.length) % live.length
  const stacks = Array<number>(6).fill(0)
  const playerIds = Array<string>(6).fill('')
  live.forEach((player, index) => {
    const target = positions[(index + shift + live.length) % live.length]
    stacks[target] = player.stack
    playerIds[target] = player.id ?? `seat-${state.players.indexOf(player)}`
  })
  out.forEach((player, index) => { playerIds[index] = player.id ?? `seat-${state.players.indexOf(player)}` })
  const settings = { hero: positions[nextHero], stacks, playerIds, id: state.id + 1, random: options.random }
  return options.street === 'Preflop' ? createHand(settings) : createPracticeHand({ ...settings, street: options.street })
}
