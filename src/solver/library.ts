import type { TrainingScenario, PokerAction } from '../types.ts'

/** Portable output from an offline solve; all chip amounts are in big blinds. */
export interface SolvedDecision {
  scenario: TrainingScenario
  solution: {
    engine: string
    treeId: string
    nodeId: string
    ranges: { oop: string; ip: string }
    treeConfig: string
    rake: { rate: number; capBb: number }
    exploitabilityBb: number
    targetExploitabilityBb: number
    provenance?: { revision: string; rangeSource: string; parentTreeId?: string; parentPath?: unknown[] }
    sampling?: { branchReach: number; handReach: number; opponentReach: number; localRegretBb: number; maxLocalRegretBb: number }
    actions: { action: PokerAction; amount?: number; probability: number; evBb: number }[]
  }
}

const actions = new Set(['fold', 'check', 'call', 'bet', 'raise'])
const positions = new Set(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'])
const boardSizes: Record<string, number> = { Preflop: 0, Flop: 3, Turn: 4, River: 5 }
const ranks = new Set(['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'])
const suits = new Set(['spades', 'hearts', 'diamonds', 'clubs'])

function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
function object(value: unknown): Record<string, unknown> {
  requireValue(value !== null && typeof value === 'object' && !Array.isArray(value), 'Expected an object')
  return value as Record<string, unknown>
}
function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}
function nonnegative(value: unknown): value is number {
  return finite(value) && value >= 0
}
export function actionKey(value: { action: string; amount?: number }): string {
  return `${value.action}:${value.amount ?? ''}`
}

/** Reject incomplete exports instead of silently falling back to estimated feedback. */
export function validateSolvedDecision(value: unknown): asserts value is SolvedDecision {
  const entry = object(value)
  const scenario = object(entry.scenario)
  const solution = object(entry.solution)
  requireValue(nonempty(scenario.id) && scenario.source === 'solver', 'A solver scenario needs an id and source=solver')
  requireValue(typeof scenario.street === 'string' && Object.hasOwn(boardSizes, scenario.street), 'Invalid street')
  requireValue(Array.isArray(scenario.board) && scenario.board.length === boardSizes[scenario.street], 'Board does not match street')
  requireValue(finite(scenario.pot) && scenario.pot > 0 && finite(scenario.effectiveStack) && scenario.effectiveStack > 0, 'Invalid pot or stack')
  requireValue(Array.isArray(scenario.blinds) && scenario.blinds.length === 2 && scenario.blinds.every(nonnegative) && scenario.blinds[1] > 0 && scenario.blinds[0] <= scenario.blinds[1], 'Invalid blinds')
  requireValue(Number.isInteger(scenario.handNumber) && Number(scenario.handNumber) > 0, 'Invalid hand number')
  requireValue(nonempty(scenario.prompt) && nonempty(scenario.contextLabel), 'Missing scenario description')
  requireValue(Array.isArray(scenario.actionHistory) && scenario.actionHistory.every(nonempty), 'Invalid action history')
  // History snapshots are reconstructed by the importer only when supplied by a trusted adapter.
  requireValue(scenario.streetSnapshots === undefined, 'Export decisions without streetSnapshots')
  requireValue(Array.isArray(scenario.seats) && scenario.seats.length === 6, 'Expected six table seats')
  const seats = scenario.seats.map(object)
  requireValue(new Set(seats.map(seat => seat.position)).size === 6, 'Duplicate seat positions')
  for (const seat of seats) {
    requireValue(positions.has(String(seat.position)) && nonempty(seat.name) && nonnegative(seat.stack), 'Invalid seat')
    for (const flag of ['isHero', 'isActive', 'isDealer']) requireValue(seat[flag] === undefined || typeof seat[flag] === 'boolean', 'Invalid seat flag')
    requireValue(seat.status === undefined || typeof seat.status === 'string', 'Invalid seat status')
  }
  const heroes = seats.filter(seat => seat.isHero === true)
  requireValue(heroes.length === 1 && Array.isArray(heroes[0].cards) && heroes[0].cards.length === 2, 'Expected one hero with two cards')
  const cards = [...scenario.board]
  for (const seat of seats) {
    if (seat.cards !== undefined) {
      requireValue(Array.isArray(seat.cards) && seat.cards.length === 2, 'Invalid hole cards')
      cards.push(...seat.cards)
    }
  }
  const cardKeys = cards.map(card => {
    const c = object(card)
    requireValue(ranks.has(String(c.rank)) && suits.has(String(c.suit)), 'Invalid card')
    return `${c.rank}:${c.suit}`
  })
  requireValue(new Set(cardKeys).size === cardKeys.length, 'Duplicate cards')
  for (const field of ['engine', 'treeId', 'nodeId', 'treeConfig']) requireValue(nonempty(solution[field]), `Missing ${field}`)
  const ranges = object(solution.ranges)
  requireValue(nonempty(ranges.oop) && nonempty(ranges.ip), 'Both player ranges are required')
  const rake = object(solution.rake)
  requireValue(nonnegative(rake.rate) && rake.rate <= 1 && nonnegative(rake.capBb), 'Invalid rake')
  requireValue(nonnegative(solution.exploitabilityBb) && finite(solution.targetExploitabilityBb) && solution.targetExploitabilityBb > 0, 'Missing convergence measurements')
  requireValue(solution.exploitabilityBb <= solution.targetExploitabilityBb, 'Solve has not reached its convergence target')
  if (solution.provenance !== undefined) {
    const provenance = object(solution.provenance)
    requireValue(nonempty(provenance.revision) && nonempty(provenance.rangeSource), 'Missing solver provenance')
  }
  if (solution.sampling !== undefined) {
    const sampling = object(solution.sampling)
    for (const key of ['branchReach', 'handReach', 'opponentReach']) requireValue(finite(sampling[key]) && sampling[key] >= 0.01 && sampling[key] <= 1.001, 'Insufficient sampling reach')
    requireValue(nonnegative(sampling.localRegretBb) && nonnegative(sampling.maxLocalRegretBb) && sampling.localRegretBb <= sampling.maxLocalRegretBb, 'Unstable per-hand strategy')
  }
  requireValue(Array.isArray(solution.actions) && solution.actions.length >= 1, 'Missing solution actions')
  requireValue(Array.isArray(scenario.availableActions) && scenario.availableActions.length === solution.actions.length, 'Available and solved actions must match')
  const keys: string[] = []
  let probability = 0
  for (const raw of solution.actions) {
    const a = object(raw)
    requireValue(actions.has(String(a.action)) && nonnegative(a.probability) && a.probability <= 1 && finite(a.evBb), 'Invalid action result')
    requireValue(a.amount === undefined || nonnegative(a.amount), 'Invalid action amount')
    if (a.action === 'bet' || a.action === 'raise') requireValue(finite(a.amount) && a.amount > 0, 'Aggressive actions need an explicit size')
    keys.push(actionKey(a as SolvedDecision['solution']['actions'][number]))
    probability += a.probability
  }
  requireValue(new Set(keys).size === keys.length && Math.abs(probability - 1) <= 0.001, 'Action frequencies must be unique and sum to one')
  const availableKeys = scenario.availableActions.map(raw => {
    const a = object(raw)
    requireValue(nonempty(a.label) && a.min === undefined && a.max === undefined, 'Solver decisions require fixed action sizes')
    return actionKey(a as { action: string; amount?: number })
  })
  requireValue(new Set(availableKeys).size === keys.length && availableKeys.every(key => keys.includes(key)), 'Available actions differ from the solved tree')
}
