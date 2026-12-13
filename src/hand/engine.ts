import type { CardValue, PokerAction, Position, Street } from '../types.ts'
import { evaluateHand } from './evaluator.ts'

// Integer hundredths of a big blind throughout the engine.
export const BB = 100
export const POSITIONS: Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']
export const STREETS: Street[] = ['Preflop', 'Flop', 'Turn', 'River']
export interface HandPlayer {
  id?: string
  position: Position; cards: CardValue[]; initialStack: number; stack: number
  committed: number; contributed: number; folded: boolean; actedAt: number | null; status: string
}
export interface HandAction { action: PokerAction; amount?: number }
export interface HandEvent { street: Street; player?: number; text: string; action?: PokerAction; amount?: number }
export interface HandFrame {
  street: Street; board: CardValue[]; players: HandPlayer[]; actor: number | null
  currentBet: number; lastFullRaise: number; pending: number[]; phase: 'betting' | 'deal' | 'complete'
  lastWager: { player: number; action: 'bet' | 'raise'; amount: number; allIn: boolean } | null; logLength: number
}
export interface PotAward { amount: number; eligible: number[]; winners: number[] }
export interface HandState extends Omit<HandFrame, 'logLength'> {
  id: number; hero: number; deck: CardValue[]; runoutDeck: CardValue[]; log: HandEvent[]; frames: HandFrame[]
  awards: PotAward[]; result?: 'fold' | 'showdown'
}
export interface LegalActions { toCall: number; canCheck: boolean; canFold: boolean; canRaise: boolean; minRaiseTo: number; maxRaiseTo: number }
export const bbText = (amount: number) => (amount / BB).toFixed(2)
export function newDeck(random: () => number = Math.random): CardValue[] {
  const deck: CardValue[] = []
  for (const suit of ['clubs', 'diamonds', 'hearts', 'spades'] as const) for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const) deck.push({ rank, suit })
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
  return deck
}
function saveFrame(state: HandState) {
  state.frames.push(structuredClone({ street: state.street, board: state.board, players: state.players, actor: state.actor, currentBet: state.currentBet,
    lastFullRaise: state.lastFullRaise, pending: state.pending, phase: state.phase, lastWager: state.lastWager, logLength: state.log.length }))
}
export function potTotal(state: Pick<HandState, 'players'>): number { return state.players.reduce((sum, player) => sum + player.contributed, 0) }
function clockwise(after: number, indices: number[]): number[] { return [...indices].sort((a, b) => ((a - after + 5) % 6) - ((b - after + 5) % 6)) }
const active = (state: Pick<HandState, 'players'>) => state.players.flatMap((p, i) => !p.folded ? [i] : [])
const canAct = (state: Pick<HandState, 'players'>) => active(state).filter(i => state.players[i].stack > 0)
function pay(player: HandPlayer, amount: number) { player.stack -= amount; player.contributed += amount; player.committed += amount }

export function createHand(options: { hero?: number; stacks?: number[]; playerIds?: string[]; deck?: CardValue[]; random?: () => number; id?: number } = {}): HandState {
  const deck = structuredClone(options.deck ?? newDeck(options.random))
  if (deck.length !== 52 || new Set(deck.map(card => `${card.rank}:${card.suit}`)).size !== 52) throw new Error('A hand needs a complete unique deck')
  const stacks = options.stacks ?? Array(6).fill(100 * BB)
  const hero = options.hero ?? 3
  if (!Number.isInteger(hero) || hero < 0 || hero > 5 || stacks.length !== 6 || stacks.some(stack => !Number.isSafeInteger(stack) || stack < 0) || stacks.filter(stack => stack > 0).length < 2 || stacks[4] <= 0 || stacks[5] <= 0 || stacks[hero] <= 0) throw new Error('Invalid funded seats or blinds')
  if (options.playerIds && (options.playerIds.length !== 6 || new Set(options.playerIds).size !== 6)) throw new Error('Player identities must be unique')
  const players = POSITIONS.map((position, i): HandPlayer => ({ id: options.playerIds?.[i], position, cards: [], initialStack: stacks[i], stack: stacks[i], committed: 0, contributed: 0, folded: stacks[i] === 0, actedAt: null, status: stacks[i] === 0 ? 'Out' : '' }))
  for (let round = 0; round < 2; round++) for (const player of players) player.cards.push(deck.shift()!)
  pay(players[4], Math.min(50, players[4].stack)); pay(players[5], Math.min(BB, players[5].stack))
  players[4].status = `SB ${bbText(players[4].committed)} BB`; players[5].status = `BB ${bbText(players[5].committed)} BB`
  const state: HandState = { id: options.id ?? 1, hero, players, deck, runoutDeck: structuredClone(deck), board: [], street: 'Preflop', currentBet: BB, lastFullRaise: BB,
    pending: [], actor: null, phase: 'betting', lastWager: null, log: [], frames: [], awards: [] }
  state.log.push({ street: 'Preflop', text: `SB posts ${bbText(players[4].committed)} BB; BB posts ${bbText(players[5].committed)} BB` })
  state.pending = clockwise(5, canAct(state)); state.actor = state.pending[0] ?? null
  settleActionRound(state)
  saveFrame(state)
  return state
}

export function legalActions(state: HandFrame | HandState): LegalActions {
  const empty: LegalActions = { toCall: 0, canCheck: false, canFold: false, canRaise: false, minRaiseTo: 0, maxRaiseTo: 0 }
  if (state.phase !== 'betting' || state.actor === null) return empty
  const player = state.players[state.actor]
  const owed = Math.max(0, state.currentBet - player.committed)
  const maxRaiseTo = player.committed + player.stack
  const reopened = player.actedAt === null || state.currentBet - player.actedAt >= state.lastFullRaise
  const opponentCanCall = state.players.some((opponent, i) => i !== state.actor && !opponent.folded && opponent.stack > 0 && opponent.stack + opponent.committed > state.currentBet)
  return { toCall: Math.min(player.stack, owed), canCheck: owed === 0, canFold: owed > 0,
    canRaise: reopened && opponentCanCall && maxRaiseTo > state.currentBet,
    minRaiseTo: Math.min(maxRaiseTo, state.currentBet === 0 ? BB : state.currentBet + state.lastFullRaise), maxRaiseTo }
}

function refundUncalled(state: HandState) {
  const sorted = state.players.map((p, i) => ({ i, amount: p.committed })).sort((a, b) => b.amount - a.amount)
  const excess = sorted[0].amount - sorted[1].amount
  if (excess <= 0) return
  const p = state.players[sorted[0].i]
  p.stack += excess; p.committed -= excess; p.contributed -= excess
  state.currentBet = sorted[1].amount
  state.log.push({ street: state.street, player: sorted[0].i, text: `${p.position}: ${bbText(excess)} BB uncalled wager returned` })
}

export function settlePots(players: HandPlayer[], board: CardValue[]): PotAward[] {
  const levels = [...new Set(players.map(p => p.contributed).filter(n => n > 0))].sort((a, b) => a - b)
  const awards: PotAward[] = []
  let previous = 0
  for (const level of levels) {
    const contributors = players.flatMap((p, i) => p.contributed >= level ? [i] : [])
    const amount = (level - previous) * contributors.length
    const eligible = contributors.filter(i => !players[i].folded)
    if (!eligible.length) throw new Error('Pot has no eligible player')
    const scores = eligible.map(i => eligible.length === 1 ? 0 : evaluateHand([...players[i].cards, ...board]).score)
    const best = Math.max(...scores)
    const button = players.filter(player => player.initialStack > 0).length === 2 ? 4 : 3
    const winners = clockwise(button, eligible.filter((_, index) => scores[index] === best))
    const last = awards.at(-1)
    if (last && last.eligible.join(',') === eligible.join(',')) last.amount += amount
    else awards.push({ amount, eligible, winners })
    previous = level
  }
  return awards
}

function finish(state: HandState, result: 'fold' | 'showdown') {
  refundUncalled(state)
  state.awards = settlePots(state.players, state.board)
  for (const award of state.awards) for (const [index, winner] of award.winners.entries()) {
    state.players[winner].stack += Math.floor(award.amount / award.winners.length) + (index < award.amount % award.winners.length ? 1 : 0)
  }
  state.phase = 'complete'; state.actor = null; state.pending = []; state.result = result
  const winners = [...new Set(state.awards.flatMap(award => award.winners))]
  state.log.push({ street: state.street, text: `${result === 'showdown' ? 'Showdown' : 'Everyone else folded'}: ${winners.map(i => state.players[i].position).join(', ')} ${winners.length === 1 ? 'wins' : 'win'} the pot${state.awards.length > 1 ? 's' : ''}` })
}
function settleActionRound(state: HandState) {
  if (active(state).length === 1) { finish(state, 'fold'); return }
  const able = canAct(state)
  state.pending = state.pending.filter(i => able.includes(i))
  if (able.length <= 1 && able.every(i => state.players[i].committed >= Math.max(0, ...state.players.filter((player, index) => index !== i && !player.folded).map(player => player.committed)))) state.pending = []
  if (!state.pending.length) {
    refundUncalled(state)
    state.actor = null
    if (state.street === 'River') finish(state, 'showdown')
    else state.phase = 'deal'
  } else { state.actor = state.pending[0]; state.phase = 'betting' }
}

export function act(state: HandState, decision: HandAction): HandState {
  const legal = legalActions(state)
  if (state.actor === null || state.phase !== 'betting') throw new Error('No player can act now')
  const next = structuredClone(state)
  const actor = state.actor
  const player = next.players[actor]
  let paid = 0
  let amount = player.committed
  if (decision.action === 'fold') {
    if (!legal.canFold) throw new Error('Cannot fold when checking is free')
    player.folded = true; player.status = 'Folded'
  } else if (decision.action === 'check') {
    if (!legal.canCheck) throw new Error('Cannot check facing a bet')
    player.status = 'Checked'
  } else if (decision.action === 'call') {
    if (legal.toCall <= 0) throw new Error('Nothing to call')
    paid = legal.toCall; pay(player, paid); amount = player.committed
    player.status = `${player.stack === 0 ? 'All-in call' : 'Called'} ${bbText(paid)} BB`
  } else {
    if (!legal.canRaise || (state.currentBet === 0 ? decision.action !== 'bet' : decision.action !== 'raise')) throw new Error('Betting or raising is not available')
    if (!Number.isSafeInteger(decision.amount) || decision.amount! < legal.minRaiseTo || decision.amount! > legal.maxRaiseTo) throw new Error('Invalid bet or raise amount')
    amount = decision.amount!; paid = amount - player.committed
    const increment = amount - next.currentBet
    pay(player, paid)
    if (increment >= next.lastFullRaise) next.lastFullRaise = increment
    next.currentBet = amount
    player.status = `${player.stack === 0 ? 'All-in to' : decision.action === 'bet' ? 'Bet' : 'Raised to'} ${bbText(amount)} BB`
    next.lastWager = { player: actor, action: decision.action, amount, allIn: player.stack === 0 }
  }
  player.actedAt = next.currentBet
  const remaining = next.pending.filter(i => i !== actor)
  if (next.currentBet > state.currentBet) {
    for (const i of canAct(next)) if (i !== actor && next.players[i].committed < next.currentBet && !remaining.includes(i)) remaining.push(i)
  }
  next.pending = clockwise(actor, remaining)
  next.log.push({ street: next.street, player: actor, action: decision.action, amount: decision.action === 'call' ? paid : amount, text: `${player.position}: ${player.status}` })
  settleActionRound(next); saveFrame(next)
  return next
}

export function dealNextStreet(state: HandState): HandState {
  if (state.phase !== 'deal') throw new Error('Betting must finish before the next street')
  const next = structuredClone(state)
  const index = STREETS.indexOf(state.street) + 1
  if (index >= STREETS.length) throw new Error('No street after the river')
  next.street = STREETS[index]
  next.deck.shift() // burn
  for (let i = 0; i < (next.street === 'Flop' ? 3 : 1); i++) next.board.push(next.deck.shift()!)
  for (const p of next.players) { p.committed = 0; p.actedAt = null; p.status = p.initialStack === 0 ? 'Out' : p.folded ? 'Folded' : p.stack === 0 ? 'All-in' : '' }
  next.currentBet = 0; next.lastFullRaise = BB; next.lastWager = null
  const button = next.players.filter(player => player.initialStack > 0).length === 2 ? 4 : 3
  next.pending = clockwise(button, canAct(next)); next.actor = next.pending[0] ?? null; next.phase = 'betting'
  next.log.push({ street: next.street, text: `${next.street} dealt: ${next.board.map(card => `${card.rank}${card.suit[0]}`).join(' ')}` })
  settleActionRound(next); saveFrame(next)
  return next
}

export function streetFrame(state: HandState, street: Street): HandFrame | undefined {
  const frames = state.frames.filter(frame => frame.street === street)
  return [...frames].reverse().find(frame => frame.phase === 'betting' && frame.actor === state.hero) ?? frames.at(-1)
}

export function rewindHand(state: HandState, frame: HandFrame): HandState {
  const index = state.frames.indexOf(frame)
  if (index < 0 || frame.phase !== 'betting' || frame.actor !== state.hero) throw new Error('Replay must start at one of your saved decisions')
  const { logLength, ...snapshot } = structuredClone(frame)
  const burned = STREETS.indexOf(frame.street)
  return { ...structuredClone(state), ...snapshot, deck: structuredClone(state.runoutDeck.slice(frame.board.length + burned)),
    log: state.log.slice(0, logLength), frames: structuredClone(state.frames.slice(0, index + 1)), awards: [], result: undefined }
}
