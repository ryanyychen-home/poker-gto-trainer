import { actionKey, type SolvedDecision } from './library.ts'
import type { Decision } from '../types.ts'
import type { DecisionEvaluation, DecisionGrade, SolverResult } from './types.ts'

export function solvedResult(entry: SolvedDecision): SolverResult {
  const bestEv = Math.max(...entry.solution.actions.map(action => action.evBb))
  const maxFrequency = Math.max(...entry.solution.actions.map(action => action.probability))
  return {
    scenarioId: entry.scenario.id, engine: entry.solution.engine, fidelity: 'solved',
    convergence: { exploitabilityBb: entry.solution.exploitabilityBb, targetExploitabilityBb: entry.solution.targetExploitabilityBb },
    actions: entry.solution.actions.map(action => ({
      action: action.action, amount: action.amount,
      label: `${action.action[0].toUpperCase() + action.action.slice(1)}${action.amount === undefined ? '' : ` ${action.amount.toFixed(2)} BB`}`,
      probability: action.probability, relativeEv: action.evBb - bestEv, evLoss: Math.max(0, bestEv - action.evBb),
      isDominant: action.probability === maxFrequency,
    })),
    explanation: 'Precomputed strategy and action EVs from the configured heads-up postflop game.',
    assumptions: [
      'Frequencies and EV differences come from the saved solve, subject to its convergence tolerance.',
      'Only the displayed bet sizes were solved. A raise amount is the total committed on this street.',
      entry.solution.provenance?.rangeSource ?? 'Strategy is conditional on the supplied player ranges.',
    ],
  }
}

export function evaluateSolved(result: SolverResult, decision: Decision, pot: number): DecisionEvaluation {
  const matchedAction = result.actions.find(action => actionKey(action) === actionKey(decision))
  if (!matchedAction) throw new Error('That action and size are not in the solved tree')
  const bestAction = result.actions.reduce((best, action) => action.evLoss < best.evLoss ? action : best)
  const loss = matchedAction.evLoss
  let grade: DecisionGrade = 'Blunder'
  if (loss <= 0.001) grade = 'Optimal'
  else if (loss <= Math.max(0.02, pot * 0.0025)) grade = 'Excellent'
  else if (loss <= Math.max(0.05, pot * 0.01)) grade = 'Good'
  else if (loss <= Math.max(0.15, pot * 0.03)) grade = 'Inaccuracy'
  else if (loss <= Math.max(0.5, pot * 0.08)) grade = 'Mistake'
  return { decision, grade, evLoss: loss, matchedAction, bestAction,
    explanation: `${matchedAction.label} is played ${(matchedAction.probability * 100).toFixed(1)}% of the time for your holding. Its solved EV is ${loss.toFixed(3)} BB below the highest action EV. Small differences can reflect solve tolerance.` }
}
