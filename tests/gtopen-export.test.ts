import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportNode, continuationSpot, type NodeView, type SpotRequest, type StudyContext, type SolveStatus } from '../tools/gtopen-export.ts'

const spot: SpotRequest = { board: 'Kh7d2c', range_oop: 'AhAd,AcAs', range_ip: 'QhQd', starting_pot: 6, effective_stack: 10, rake_pct: 0, rake_cap: 0, allin_threshold: 67, add_allin: true, max_raises: 1, oop: [], ip: [], positions: ['BB', 'BTN'] }
const context: StudyContext = { label: 'Test', rangeSource: 'TEST ONLY', history: ['Test flop'], positions: ['BB', 'BTN'] }
const status: SolveStatus = { state: 'done', error: '', gpu: true, iteration: 100, exploit_chips: 0.001, exploit_pct: 0.0167, elapsed_secs: 1 }
function root(): NodeView {
  return { node_type: 'action', street: 0, board: ['Kh', '7d', '2c'], pot: 6, put: [3, 3], player: 0,
    actions: [{ kind: 'check', amount: 0, label: 'Check' }, { kind: 'bet', amount: 5, label: 'Bet 5' }], available_cards: null, history: [],
    players: [{ hands: [{ combo: 'AhAd', weight: 1, reach: 1, valid: 1, ev: 3, strategy: [0.5, 0.5], evs: [3, 3] }] }, { hands: [{ combo: 'QhQd', weight: 1, reach: 1, valid: 1, ev: 3 }] }] }
}

test('exports actual action frequencies, EVs and remaining stacks', () => {
  const node = root()
  const entries = exportNode(spot, context, status, node, node, [])
  assert.equal(entries.length, 1)
  assert.equal(entries[0].solution.actions[1].amount, 5)
  assert.equal(entries[0].solution.actions[1].evBb, 3)
  assert.equal(entries[0].scenario.seats.find(s => s.isHero)!.stack, 10)
})

test('all-in response uses the extra call amount and remains a valid training decision', () => {
  const node = root()
  node.player = 1; node.put = [13, 6]; node.pot = 19
  node.actions = [{ kind: 'fold', amount: 0, label: 'Fold' }, { kind: 'call', amount: 10, label: 'Call' }]
  node.players[1].hands[0] = { combo: 'QhQd', weight: 1, reach: 1, valid: 1, strategy: [0.5, 0.5], evs: [0, 0], ev: 0 }
  const [entry] = exportNode(spot, context, status, root(), node, [{ type: 'action', index: 1 }])
  assert.equal(entry.scenario.availableActions[1].amount, 7)
  assert.equal(entry.scenario.effectiveStack, 7)
  assert.equal(entry.scenario.seats.find(s => s.position === 'BB')!.stack, 0)
})

test('rejects inconsistent per-hand EVs and skips low-reach branches', () => {
  const node = root()
  node.players[0].hands[0].ev = 9
  assert.throws(() => exportNode(spot, context, status, root(), node, []), /EV does not match/)
  node.players[0].hands[0].ev = 3
  node.players[0].hands[0].reach = 0.0001
  assert.deepEqual(exportNode(spot, context, status, root(), node, []), [])
})

test('continuations use conditional reach weights and the matched pot and stacks', () => {
  const node = root()
  node.board.push('9s'); node.street = 1; node.put = [8, 8]; node.pot = 16
  node.players[0].hands.push({ combo: 'AcAs', weight: 1, reach: 0.2, valid: 1, ev: 3 })
  const next = continuationSpot(spot, context, node, [{ type: 'action', index: 0 }, { type: 'card', card: '9s' }])
  assert.equal(next.spot.starting_pot, 16)
  assert.equal(next.spot.effective_stack, 5)
  assert.match(next.spot.range_oop, /AcAs:0.20000000/)
  assert.equal(next.context.parentPath?.length, 2)
  node.put[1] = 9
  assert.throws(() => continuationSpot(spot, context, node, []), /matched new street/)
})
