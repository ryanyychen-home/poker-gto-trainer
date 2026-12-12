import { demoScenario } from '../src/demoScenario.ts'
import type { SolvedDecision } from '../src/solver/library.ts'

/** Synthetic validation fixture, never published as training content. */
export function solvedFixture(id = 'test'): SolvedDecision {
  return {
    scenario: { ...structuredClone(demoScenario), source: 'solver', id,
      availableActions: [{ action: 'check', label: 'Check' }, { action: 'bet', label: 'Bet', amount: 3 }] },
    solution: {
      engine: 'TEST ONLY', treeId: 'test-tree', nodeId: id, ranges: { oop: 'AA', ip: 'JJ' }, treeConfig: 'test-only',
      rake: { rate: 0, capBb: 0 }, exploitabilityBb: 0.001, targetExploitabilityBb: 0.01,
      provenance: { revision: 'test', rangeSource: 'Synthetic fixture' },
      sampling: { branchReach: 1, handReach: 1, opponentReach: 1, localRegretBb: 0, maxLocalRegretBb: 0.1 },
      actions: [{ action: 'check', probability: 0.5, evBb: 3 }, { action: 'bet', amount: 3, probability: 0.5, evBb: 3 }],
    },
  }
}
