import type { CardValue, Street, StreetSnapshot, TrainingScenario } from '../types.ts'
import { act, BB, createHand, dealNextStreet, newDeck, POSITIONS, STREETS, type HandState } from './engine.ts'
import { handScenario } from './display.ts'

/** Reconstruct the known authored setup and recorded line of the initial study
 * library. Printed historical sizes have cent-BB precision; live solve data stays
 * untouched. Unsupported study formats return no fabricated snapshots.
 */
function reconstructStudy(scenario: TrainingScenario): { snapshots: Partial<Record<Street, StreetSnapshot>>; replay: TrainingScenario[] } | undefined {
  if (scenario.streetSnapshots) return { snapshots: scenario.streetSnapshots, replay: [] }
  if (scenario.source !== 'solver' || scenario.street === 'Preflop') return
  const start = scenario.contextLabel.match(/(\d+) BB start/)
  const supported = /^(BB vs BTN|BB vs CO|SB vs BTN) · (Single-raised pot|3-bet pot)/.test(scenario.contextLabel)
  const hero = scenario.seats.findIndex(seat => seat.isHero)
  if (!supported || !start || hero < 0 || !scenario.seats[hero].cards) return
  try {
    const hole = scenario.seats[hero].cards!
    const reserved = [...hole, ...scenario.board]
    const pool = newDeck(() => 0.5).filter(card => !reserved.some(known => known.rank === card.rank && known.suit === card.suit))
    const dealt: CardValue[] = Array.from({ length: 12 }, (_, i) => i === hero ? hole[0] : i === hero + 6 ? hole[1] : pool.shift()!)
    const board: CardValue[] = Array.from({ length: 5 }, (_, i) => scenario.board[i] ?? pool.shift()!)
    const runout = [pool.shift()!, ...board.slice(0, 3), pool.shift()!, board[3], pool.shift()!, board[4], ...pool]
    let state = createHand({ hero, stacks: Array(6).fill(Number(start[1]) * BB), deck: [...dealt, ...runout] })
    const threeBet = scenario.contextLabel.startsWith('SB vs BTN')
    const opener = scenario.contextLabel.startsWith('BB vs CO') ? 2 : 3
    // These are the actual three authored preflop setup lines, including folds
    // omitted from the compact text history.
    while (state.phase === 'betting') {
      const actor = state.actor!
      if (actor === opener && state.players[actor].committed === 0) state = act(state, { action: 'raise', amount: 250 })
      else if (threeBet && actor === 4) state = act(state, { action: 'raise', amount: 1000 })
      else if (threeBet && actor === opener || !threeBet && actor === 5) state = act(state, { action: 'call' })
      else state = act(state, { action: 'fold' })
    }
    const snapshots: Partial<Record<Street, StreetSnapshot>> = {}
    function capture(value: HandState) {
      if (STREETS.indexOf(value.street) >= STREETS.indexOf(scenario.street)) return
      const view = handScenario(value)
      snapshots[value.street] = { street: value.street, pot: view.pot, board: view.board, seats: view.seats, actionHistory: view.actionHistory, handSummary: view.handSummary }
    }
    capture(state)
    state = dealNextStreet(state)
    const beginning = scenario.actionHistory.findIndex(line => /^Flop\b/.test(line))
    if (beginning < 0) return
    for (const text of scenario.actionHistory.slice(beginning + 1)) {
      if (/^Dealt\b/.test(text)) { capture(state); state = dealNextStreet(state); continue }
      const match = text.match(/^(UTG|HJ|CO|BTN|SB|BB):\s*(Check|Bet|Raise|All-in|Call|Fold)(?:\s+(\d+(?:\.\d+)?))?/i)
      if (!match) continue
      if (state.actor !== POSITIONS.indexOf(match[1] as typeof POSITIONS[number])) return
      const verb = match[2].toLowerCase()
      if (verb === 'all-in') state = act(state, { action: state.currentBet === 0 ? 'bet' : 'raise', amount: state.players[state.actor!].stack + state.players[state.actor!].committed })
      else if (verb === 'bet' || verb === 'raise') state = act(state, { action: verb, amount: Math.round(Number(match[3]) * BB) })
      else state = act(state, { action: verb as 'check' | 'call' | 'fold' })
    }
    const replay = state.frames.map(frame => ({ ...handScenario(state, frame), availableActions: [] }))
    replay.push({ ...scenario, availableActions: [] })
    return { snapshots, replay }
  } catch { return }
}

export function studySnapshots(scenario: TrainingScenario): Partial<Record<Street, StreetSnapshot>> {
  return reconstructStudy(scenario)?.snapshots ?? {}
}
export function studyReplay(scenario: TrainingScenario): TrainingScenario[] {
  return reconstructStudy(scenario)?.replay ?? []
}
