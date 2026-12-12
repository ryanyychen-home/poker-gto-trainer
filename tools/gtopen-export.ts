import { createHash } from 'node:crypto'
import type { CardValue, Position, PokerAction, Street } from '../src/types.ts'
import { validateSolvedDecision, type SolvedDecision } from '../src/solver/library.ts'

export const REVISION = '3785ce5a18b1c297ad34aab61665f13f6755731b'
export type PathStep = { type: 'action'; index: number } | { type: 'card'; card: string }
export interface HandView { combo: string; weight: number; reach: number; valid: number; ev: number | null; strategy?: number[]; evs?: (number | null)[] }
export interface NodeView {
  node_type: string; street: number; board: string[]; pot: number; put: [number, number]; player: number | null
  actions: { kind: PokerAction; amount: number; label: string }[]
  available_cards: string[] | null; players: { hands: HandView[] }[]
  history: { kind: string; player: number | null; chosen: number | null; card: string | null; actions: { label: string }[] }[]
}
export interface SpotRequest {
  board: string; range_oop: string; range_ip: string; starting_pot: number; effective_stack: number
  rake_pct: number; rake_cap: number; allin_threshold: number; add_allin: boolean; max_raises: number
  oop: { bet: string; raise: string; donk: string }[]; ip: { bet: string; raise: string; donk: string }[]
  positions: [Position, Position]
}
export interface StudyContext {
  label: string; rangeSource: string; history: string[]; positions: [Position, Position]
  parentTreeId?: string; parentPath?: PathStep[]
}
export interface SolveStatus { state: string; error: string; gpu: boolean; iteration: number; exploit_chips: number; exploit_pct: number; elapsed_secs: number }
const seats: Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']
const streets: Street[] = ['Flop', 'Turn', 'River']
export function treeId(spot: SpotRequest): string { return createHash('sha256').update(JSON.stringify({ revision: REVISION, spot })).digest('hex') }
export function parseCards(text: string): CardValue[] {
  if (!/^(?:[2-9TJQKA][cdhs])+$/.test(text)) throw new Error(`Invalid cards: ${text}`)
  return text.match(/../g)!.map(card => ({ rank: (card[0] === 'T' ? '10' : card[0]) as CardValue['rank'], suit: ({ c: 'clubs', d: 'diamonds', h: 'hearts', s: 'spades' } as const)[card[1] as 'c' | 'd' | 'h' | 's'] }))
}
function jointMass(node: NodeView): number { return node.players[0].hands.reduce((sum, h) => sum + h.reach * h.valid, 0) }
export function actionFrequencies(node: NodeView): number[] {
  if (node.player === null) return []
  const hands = node.players[node.player].hands
  const mass = hands.reduce((sum, h) => sum + h.reach * h.valid, 0)
  return node.actions.map((_, index) => mass > 0 ? hands.reduce((sum, h) => sum + h.reach * h.valid * (h.strategy?.[index] ?? 0), 0) / mass : 0)
}
export function historyOf(node: NodeView, context: StudyContext): string[] {
  return [...context.history, ...node.history.flatMap(step => {
    if (step.kind === 'card' && step.card) return [`Dealt ${step.card}`]
    if (step.kind === 'action' && step.chosen !== null && step.player !== null) return [`${context.positions[step.player]}: ${step.actions[step.chosen].label}`]
    return []
  })]
}
export function exportNode(spot: SpotRequest, context: StudyContext, status: SolveStatus, root: NodeView, node: NodeView, path: PathStep[], limit = 48): SolvedDecision[] {
  if (node.node_type !== 'action' || node.player === null || node.actions.length < 2) return []
  if (status.state !== 'done' || !Number.isFinite(status.exploit_chips) || status.exploit_pct > 0.25) throw new Error('Cannot export an unconverged solve')
  const actor = node.player
  const branchReach = jointMass(node) / jointMass(root)
  const opponentMass = node.players[1 - actor].hands.reduce((sum, h) => sum + h.reach, 0)
  const rootOpponentMass = root.players[1 - actor].hands.reduce((sum, h) => sum + h.reach, 0)
  const opponentReach = opponentMass / rootOpponentMass
  if (branchReach < 0.01 || opponentReach < 0.01) return []
  const id = treeId(spot)
  const nodeId = path.length ? path.map(step => step.type === 'action' ? `a${step.index}` : `c${step.card}`).join('-') : 'root'
  const history = historyOf(node, context)
  const candidates = node.players[actor].hands.flatMap(hand => {
    if (!hand.strategy || !hand.evs || hand.strategy.length !== node.actions.length || hand.evs.length !== node.actions.length || !hand.evs.every(value => typeof value === 'number' && Number.isFinite(value))) return []
    const handReach = hand.reach / hand.weight
    if (!(hand.weight > 0 && hand.valid > 0 && handReach >= 0.01)) return []
    const sum = hand.strategy.reduce((a, b) => a + b, 0)
    if (Math.abs(sum - 1) > 0.001) return []
    const evs = hand.evs as number[]
    const probabilities = hand.strategy.map(p => p / sum)
    const weightedEv = evs.reduce((total, ev, i) => total + probabilities[i] * ev, 0)
    if (hand.ev === null || Math.abs(weightedEv - hand.ev) > Math.max(0.0001, spot.starting_pot * 0.00001)) throw new Error('Per-hand EV does not match its strategy-weighted action EVs')
    const bestEv = Math.max(...evs)
    const regret = Math.max(0, bestEv - weightedEv)
    const maxLocalRegretBb = Math.max(0.01, spot.starting_pot * 0.02)
    if (regret > maxLocalRegretBb) return []
    const availableActions = node.actions.map(action => ({
      action: action.kind, label: action.kind[0].toUpperCase() + action.kind.slice(1),
      ...(action.kind === 'bet' || action.kind === 'raise' ? { amount: action.amount } : action.kind === 'call' ? { amount: node.put[1 - actor] - node.put[actor] } : {}),
    }))
    const remaining = node.put.map(put => spot.effective_stack - (put - spot.starting_pot / 2))
    const entry: SolvedDecision = {
      scenario: {
        id: `${id}-${nodeId}-${hand.combo}`, source: 'solver', street: streets[node.street], handNumber: 1,
        blinds: [0.5, 1], pot: node.pot, board: parseCards(node.board.join('')),
        seats: seats.map(position => {
          const player = context.positions.indexOf(position)
          return { position, name: player === actor ? 'You' : position, stack: player >= 0 ? Math.max(0, remaining[player]) : 0,
            isHero: player === actor, isActive: player === actor, isDealer: position === 'BTN',
            ...(player < 0 ? { status: 'Folded' } : player === actor ? { cards: parseCards(hand.combo) } : {}),
          }
        }),
        actionHistory: history, availableActions, prompt: `${streets[node.street]} action is on you`,
        contextLabel: context.label, effectiveStack: Math.min(remaining[actor], remaining[1 - actor] + Math.max(0, node.put[1 - actor] - node.put[actor])),
      },
      solution: {
        engine: 'GTOpen DCFR', treeId: id, nodeId, ranges: { oop: spot.range_oop, ip: spot.range_ip }, treeConfig: JSON.stringify(spot),
        rake: { rate: spot.rake_pct / 100, capBb: spot.rake_cap },
        exploitabilityBb: status.exploit_chips, targetExploitabilityBb: spot.starting_pot * 0.0025,
        provenance: { revision: REVISION, rangeSource: context.rangeSource, parentTreeId: context.parentTreeId, parentPath: context.parentPath },
        sampling: { branchReach, handReach, opponentReach, localRegretBb: regret, maxLocalRegretBb },
        actions: availableActions.map((action, i) => ({ action: action.action, amount: action.amount, probability: probabilities[i], evBb: evs[i] })),
      },
    }
    validateSolvedDecision(entry)
    const hash = createHash('sha256').update(entry.scenario.id).digest().readUInt32BE(0)
    const u = (hash + 1) / (0xffffffff + 2)
    // Weighted, reproducible sampling; interleave dominant actions for strategic variety.
    return [{ entry, dominant: probabilities.indexOf(Math.max(...probabilities)), score: -Math.log(u) / (hand.reach * hand.valid) }]
  })
  const groups = node.actions.map((_, i) => candidates.filter(c => c.dominant === i).sort((a, b) => a.score - b.score))
  const output: SolvedDecision[] = []
  while (output.length < limit && groups.some(group => group.length)) {
    for (const group of groups) { const item = group.shift(); if (item && output.length < limit) output.push(item.entry) }
  }
  return output
}

/** Re-solve a reached street from its actual conditional ranges, not the original preflop priors. */
export function continuationSpot(spot: SpotRequest, context: StudyContext, node: NodeView, path: PathStep[]): { spot: SpotRequest; context: StudyContext } {
  if (node.node_type !== 'action' || node.player !== 0 || Math.abs(node.put[0] - node.put[1]) > 1e-6) throw new Error('Continuation must start a matched new street')
  const ranges = node.players.map(player => {
    const max = Math.max(...player.hands.map(hand => hand.reach))
    if (!(max > 0)) throw new Error('Empty continuation range')
    return player.hands.filter(hand => hand.reach / max >= 0.000001 && hand.valid > 0)
      .map(hand => `${hand.combo}:${(hand.reach / max).toPrecision(8)}`).join(',')
  })
  return {
    spot: { ...spot, board: node.board.join(''), starting_pot: node.pot,
      effective_stack: spot.effective_stack - (node.put[0] - spot.starting_pot / 2), range_oop: ranges[0], range_ip: ranges[1] },
    context: { ...context, history: historyOf(node, context), rangeSource: 'Conditional ranges from reached parent solve; relative weights below 1e-6 pruned. Starting ranges are authored study presets.',
      parentTreeId: treeId(spot), parentPath: path },
  }
}
