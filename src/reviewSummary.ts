import type { TrainingScenario } from './types.ts'
import { formatBb } from './bettingContext.ts'

/** Describe only the action visible in this snapshot, never a later street. */
export function reviewSummary(scenario: TrainingScenario): { headline: string; detail: string } {
  const actions: string[] = []
  for (const text of [...scenario.actionHistory].reverse()) {
    if (/^(?:Dealt\b|(?:Flop|Turn|River)(?:\s+dealt|\s+[2-9TJQKA]))/i.test(text)) break
    if (/^(UTG|HJ|CO|BTN|SB|BB):/.test(text)) actions.unshift(text)
  }
  const meaningful = actions.filter(text => !/:\s*Fold/i.test(text))
  const chosen = (meaningful.length ? meaningful : actions).slice(-2)
  const heroToAct = scenario.seats.some(seat => seat.isHero && seat.isActive)
  let headline = chosen.map(text => text.replace(/:\s*(.)/, (_, initial: string) => ` ${initial.toLowerCase()}`)).join(' · ')
  if (chosen.length === 1 && /:\s*Check/i.test(chosen[0]) && heroToAct) headline += ' to you'
  if (!headline) headline = scenario.street === 'Preflop' ? 'Blinds posted' : 'No bets yet on this street'
  const toCall = scenario.currentWager?.toCall ?? scenario.availableActions.find(action => action.action === 'call')?.amount ?? 0
  const players = scenario.seats.filter(seat => seat.status !== 'Folded').length
  return { headline, detail: `${formatBb(scenario.pot)} BB pot · ${players} players remain · ${toCall > 0 ? `${formatBb(toCall)} BB to call` : 'Nothing to call'}` }
}
