import type { TrainingScenario } from '../types.ts'
import { BB, bbText, legalActions, potTotal, type HandFrame, type HandState } from './engine.ts'
import { preflopReference } from './preflopReference.ts'

/** Include the hero and players present immediately before the hand ended. */
export function resultParticipantIndices(state: HandState): number[] {
  const ending = [...state.frames].reverse().find(frame => frame.phase !== 'complete') ?? state
  return state.players.flatMap((player, index) => player.initialStack > 0 && (index === state.hero || !ending.players[index].folded) ? [index] : [])
}

export function handScenario(state: HandState, frame: HandFrame | HandState = state): TrainingScenario {
  const legal = legalActions(frame)
  const hero = frame.players[state.hero]
  const heroActing = frame.phase === 'betting' && frame.actor === state.hero
  const reveal = state.phase === 'complete' && frame === state
  const lastWager = frame.lastWager
  const log = state.log.slice(0, 'logLength' in frame ? frame.logLength : state.log.length)
  const chart = preflopReference({ ...state, ...frame, log })
  const button = frame.players.filter(player => player.initialStack > 0).length === 2 ? 4 : 3
  return {
    id: `hand-${state.id}-${state.log.length}`, source: 'simulation', street: frame.street, handNumber: state.id,
    preflopChartId: chart?.chart.id,
    preflopChartUnavailable: frame.street === 'Preflop' && !chart,
    handSummary: { heroStreet: hero.committed / BB, heroTotal: hero.contributed / BB,
      aggressor: lastWager ? { position: frame.players[lastWager.player].position, action: lastWager.action, amount: lastWager.amount / BB } : null },
    blinds: [0.5, 1], pot: potTotal(frame) / BB, board: frame.board,
    seats: frame.players.map((player, i) => ({ position: player.position, name: i === state.hero ? 'You' : player.id ? `${player.position} · ${player.id}` : player.position, stack: player.stack / BB,
      status: player.status || undefined, isHero: i === state.hero, isActive: i === frame.actor, isDealer: i === button, isWinner: reveal && state.awards.some(award => award.winners.includes(i)),
      cards: player.initialStack > 0 && (i === state.hero || reveal) ? player.cards : undefined })),
    revealed: reveal,
    actionHistory: state.log.slice(0, 'logLength' in frame ? frame.logLength : state.log.length).map(event => event.text),
    availableActions: !heroActing ? [] : [
      ...(legal.canFold ? [{ action: 'fold' as const, label: 'Fold' }] : []),
      ...(legal.canCheck ? [{ action: 'check' as const, label: 'Check' }] : [{ action: 'call' as const, label: 'Call', amount: legal.toCall / BB }]),
      ...(legal.canRaise ? [{ action: frame.currentBet === 0 ? 'bet' as const : 'raise' as const, label: frame.currentBet === 0 ? 'Bet' : 'Raise', min: legal.minRaiseTo / BB, max: legal.maxRaiseTo / BB }] : []),
    ],
    prompt: heroActing ? `${frame.street}: your turn` : frame.actor === null ? 'Betting round complete' : `${frame.players[frame.actor].position} is acting`,
    contextLabel: `Six-handed hand · ${frame.players.filter(p => !p.folded).length} players remain`,
    effectiveStack: hero.stack / BB,
    ...(lastWager ? { currentWager: { position: frame.players[lastWager.player].position, action: lastWager.action,
      amount: lastWager.amount / BB, isAllIn: lastWager.allIn, toCall: Math.min(hero.stack, Math.max(0, frame.currentBet - hero.committed)) / BB } } : {}),
  }
}
export function handResult(state: HandState): string {
  if (state.players[state.hero].folded && state.phase !== 'complete') return 'You folded. Review the hand or deal another.'
  if (state.phase !== 'complete') return ''
  const delta = state.players[state.hero].stack - state.players[state.hero].initialStack
  return `You: ${delta > 0 ? '+' : delta < 0 ? '−' : ''}${bbText(Math.abs(delta))} BB this hand`
}
