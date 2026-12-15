import { act, BB, bbText, legalActions, potTotal, type HandAction, type HandState } from './engine.ts'
import { opponentDistribution } from './opponents.ts'
import { evaluateHand } from './evaluator.ts'
import { preflopReference } from './preflopReference.ts'
import { preflopClass } from './preflopPractice.ts'

export interface DecisionFeedback {
  street: HandState['street']; logIndex: number; chosen: string; headline: string; explanation: string
  holding: string; sizing: string | null; pot: number; toCall: number; requiredEquity: number | null
  reference: { label: string; probability: number; action: HandAction['action']; amount?: number }[]
  matchesReference: boolean
  source: 'chart' | 'simulation'; chartId?: string; sourceNote: string; chartSizeMatches?: boolean
}
export interface PendingDecision { before: HandState; after: HandState; feedback: DecisionFeedback }

/** Analyse the decision using only the pre-action public state and hero cards.
 * Use published charts for covered preflop branches; disclose simulation elsewhere.
 */
export function decisionFeedback(state: HandState, decision: HandAction): DecisionFeedback {
  if (state.phase !== 'betting' || state.actor !== state.hero) throw new Error('Feedback requires your decision')
  const legal = legalActions(state)
  const player = state.players[state.hero]
  const model = opponentDistribution(state)
  const published = preflopReference(state)
  const passive = legal.canCheck ? 'check' : 'call'
  const aggressive = state.currentBet === 0 ? 'bet' : 'raise'
  const reference: DecisionFeedback['reference'] = published ? [
    { label: 'Fold', action: 'fold', probability: published.frequencies[2] },
    { label: 'Call', action: 'call', probability: published.frequencies[1] },
    { label: published.chart.opener ? '3-Bet to' : 'Raise to', action: 'raise', amount: published.chart.raiseToBb * BB, probability: published.frequencies[0] },
  ] : [
    ...(legal.canFold ? [{ label: 'Fold', action: 'fold' as const, probability: model.fold }] : []),
    { label: legal.canCheck ? 'Check' : 'Call', action: passive as 'check' | 'call', probability: model.passive },
    ...(legal.canRaise ? [{ label: aggressive === 'bet' ? 'Bet' : 'Raise', action: aggressive as 'bet' | 'raise', amount: model.raiseTo, probability: model.aggressive }] : []),
  ]
  const leading = reference.reduce((best, action) => action.probability > best.probability ? action : best)
  const leadingLabel = leading.amount === undefined ? leading.label : `${leading.label} ${bbText(leading.amount)} BB`
  const chartRaiseTo = published?.chart.raiseToBb === undefined ? null : published.chart.raiseToBb * BB
  const chosenSizeMatches = decision.action !== 'raise' || chartRaiseTo === null || decision.amount === chartRaiseTo
  const matchesReference = decision.action === leading.action && chosenSizeMatches
  const chosen = decision.action === 'raise' ? `Raise to ${bbText(decision.amount!)} BB` : decision.action === 'bet' ? `Bet ${bbText(decision.amount!)} BB` : decision.action === 'call' ? `Call ${bbText(legal.toCall)} BB` : decision.action === 'check' ? 'Check' : 'Fold'
  const headline = published && decision.action === 'raise' && !chosenSizeMatches
    ? `Chart uses ${published.chart.opener ? 'a 3-bet' : 'an open'} to ${published.chart.raiseToBb} BB`
    : matchesReference ? `Matches the ${published ? 'chart’s' : 'simulation’s'} leading action` : `${published ? 'Chart' : 'Simulation'} leans toward ${leadingLabel.toLowerCase()}`
  const sourceNote = published
    ? `Published ART/GTO chart: ${published.chart.id}. ${published.assumptions}. ${published.sizeMatches ? '' : 'The actual opening size differs; these are the unchanged chart frequencies, not a solve for this size. '}The simulation uses zero rake. Frequencies apply to the chart’s recorded raise size; this feedback does not estimate EV for other sizes.`
    : state.street === 'Preflop' ? 'No published chart covers this branch (limps, callers, reraises, all-ins or different stacks). Frequencies below use simulation guidance, not GTO.' : 'Simulation-policy frequencies, not GTO frequencies or action EVs.'
  let explanation = published ? `${leadingLabel} is the published chart’s most frequent action for ${preflopClass(player.cards)}. Mixed actions remain part of the chart strategy.` : `${leadingLabel} is the reference model’s most frequent choice for this holding, position and price. Your choice is ${matchesReference ? 'consistent with that model' : 'a different line from its leading choice'}.`
  if (decision.action === 'fold') explanation += ` Folding gives up your claim to the pot and avoids committing another ${bbText(legal.toCall)} BB.`
  if (decision.action === 'check') explanation += ' Checking keeps the pot unchanged and lets the remaining players act.'
  if (decision.action === 'call') explanation += ` Calling adds ${bbText(legal.toCall)} BB and keeps your hand eligible for the covered pot.`
  const pot = potTotal(state)
  let sizing: string | null = null
  if (decision.action === 'bet' || decision.action === 'raise') {
    const extra = decision.amount! - player.committed
    sizing = decision.action === 'bet'
      ? `Your bet is ${(decision.amount! / Math.max(1, pot) * 100).toFixed(0)}% of the current pot. The reference model uses ${bbText(model.raiseTo)} BB when it bets.`
      : `You add ${bbText(extra)} BB, making your total this street ${bbText(decision.amount!)} BB. The reference model’s raise target is ${bbText(model.raiseTo)} BB.`
    if (published) sizing = `You add ${bbText(extra)} BB, making your total this street ${bbText(decision.amount!)} BB. The chart’s raise target is ${published.chart.raiseToBb} BB.`
    explanation += ' Opponents will respond to your actual size after you continue.'
  }
  const coveredTotal = player.contributed + legal.toCall
  const eligibleExistingPot = state.players.reduce((sum, p) => sum + Math.min(p.contributed, coveredTotal), 0)
  const requiredEquity = legal.toCall > 0 ? legal.toCall / (eligibleExistingPot + legal.toCall) : null
  const holding = state.board.length >= 3 ? evaluateHand([...player.cards, ...state.board]).name
    : player.cards[0].rank === player.cards[1].rank ? `Pocket ${player.cards[0].rank}s`
      : `${player.cards.map(card => card.rank).join('–')} ${player.cards[0].suit === player.cards[1].suit ? 'suited' : 'offsuit'}`
  return { street: state.street, logIndex: state.log.length, chosen, headline, explanation, holding, sizing, pot, toCall: legal.toCall, requiredEquity, reference, matchesReference, source: published ? 'chart' : 'simulation', chartId: published?.chart.id, sourceNote, chartSizeMatches: published ? published.sizeMatches && chosenSizeMatches : undefined }
}

export function stageDecision(state: HandState, action: HandAction): PendingDecision {
  // Validate the action before producing feedback; commit the returned state only
  // when the user continues, including river/showdown and fold decisions.
  const after = act(state, action)
  return { before: state, after, feedback: decisionFeedback(state, action) }
}
