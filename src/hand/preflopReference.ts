import data from '../data/preflop-charts.json' with { type: 'json' }
import { BB, type HandState } from './engine.ts'
import { preflopClass } from './preflopPractice.ts'

/** Published opening/single-open charts cannot represent limps, callers or reraises. */
export function preflopReference(state: HandState) {
  if (state.street !== 'Preflop' || state.phase !== 'betting' || state.players[state.hero].folded) return null
  if (state.players.some(player => player.initialStack !== 100 * BB)) return null
  const actions = state.log.filter(event => event.street === 'Preflop' && event.action)
  if (actions.some(event => event.player === state.hero || !['fold', 'raise'].includes(event.action!))) return null
  const raises = actions.filter(event => event.action === 'raise')
  if (raises.length > 1) return null
  const open = raises[0]
  const opener = open?.player === undefined ? null : state.players[open.player]
  if (opener && opener.stack === 0) return null
  if (state.currentBet !== (open?.amount ?? BB)) return null
  const hero = state.players[state.hero]
  const chart = data.charts.find(item => item.hero === hero.position && item.opener === (opener?.position ?? null))
  if (!chart) return null
  const frequencies = (chart.hands as Record<string, number[]>)[preflopClass(hero.cards)]
  const sizeMatches = !opener || open.amount === (opener.position === 'SB' ? 300 : 200)
  return { chart, frequencies, sizeMatches, assumptions: data.assumptions, url: data.url }
}
