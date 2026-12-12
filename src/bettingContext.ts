import type { PokerAction, Position, TrainingScenario } from './types.ts'

export function formatBb(amount: number): string { return amount.toFixed(2) }
export interface BettingContext {
  lastAction?: { position: Position; action: PokerAction; amount?: number; isAllIn: boolean; label: string }
  toCall: number
  headline: string
  potBeforeWager?: number
}

/** The existing exported spots are heads-up roots or first-action responses.
 * Keep the exact call amount from the solve; printed history sizes are rounded.
 */
export function getBettingContext(scenario: TrainingScenario): BettingContext {
  if (scenario.currentWager) {
    const wager = scenario.currentWager
    const size = `${formatBb(wager.amount)} BB`
    const label = wager.isAllIn ? `All-in to ${size}` : wager.action === 'raise' ? `Raised to ${size}` : `Bet ${size}`
    return { toCall: wager.toCall, lastAction: { position: wager.position, action: wager.action, amount: wager.amount, isAllIn: wager.isAllIn, label },
      headline: `${wager.position} ${label.toLowerCase()}` }
  }
  const toCall = scenario.availableActions.find(action => action.action === 'call')?.amount ?? 0
  const hero = scenario.seats.find(seat => seat.isHero)
  let last: RegExpMatchArray | null = null
  for (const line of [...scenario.actionHistory].reverse()) {
    if (/^(Dealt\b|Flop\b|Turn\b|River\b|Next street dealt\b)/i.test(line)) break
    const match = line.match(/^(UTG|HJ|CO|BTN|SB|BB):\s*(Check|Bet|Raise|All-in|Call|Fold)(?:\s+(\d+(?:\.\d+)?))?/i)
    if (match) { last = match; break }
  }
  if (!last) return { toCall, headline: toCall > 0 ? `You face a wager · ${formatBb(toCall)} BB to call` : `${hero?.position ?? 'You'} to act · no bet to you` }
  const position = last[1] as Position
  const actor = scenario.seats.find(seat => seat.position === position)
  const allIn = last[2].toLowerCase() === 'all-in'
  const verb = last[2].toLowerCase()
  const action: PokerAction = allIn ? 'bet' : verb as PokerAction
  // Every current library response has no prior hero street commitment.
  // A raise target comes from history; its extra call amount stays separate.
  const amount = toCall > 0 && (action === 'bet') ? toCall : last[3] ? Number(last[3]) : undefined
  const isAllIn = allIn || ((action === 'bet' || action === 'raise') && actor?.stack === 0)
  const size = amount === undefined ? '' : ` ${formatBb(amount)} BB`
  const label = isAllIn ? `All-in${size}` : action === 'raise' ? `Raised to${size}` : action === 'bet' ? `Bet${size}` : action === 'check' ? 'Checked' : action === 'call' ? 'Called' : 'Folded'
  const headline = isAllIn ? `${position} is all-in for${size}` : action === 'raise' ? `${position} raised to${size}` : action === 'bet' ? `${position} bet${size}` : action === 'check' ? `${position} checked · your turn` : `${position} ${label.toLowerCase()} · your turn`
  return {
    lastAction: { position, action, amount, isAllIn, label }, toCall, headline,
    ...(toCall > 0 && action === 'bet' ? { potBeforeWager: Math.max(0, scenario.pot - toCall) } : {}),
  }
}
