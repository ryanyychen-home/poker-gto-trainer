import { ArrowRight, CheckCircle2, Cpu, RotateCcw } from 'lucide-react'
import type { DecisionEvaluation, SolverResult } from '../solver/types'
import { ResponsiveDetails } from './ResponsiveDetails'

interface SolverFeedbackProps {
  result: SolverResult
  evaluation: DecisionEvaluation
  onRetry: () => void
  onNext: () => void
}

const gradeClass = (grade: DecisionEvaluation['grade']) => grade.toLowerCase().replace(' ', '-')

export function SolverFeedback({ result, evaluation, onRetry, onNext }: SolverFeedbackProps) {
  return (
    <section className="action-panel solver-feedback">
      <div className="solver-summary">
        <div>
          <span className="eyebrow solver-engine"><Cpu size={12} /> {result.engine}</span>
          <div className="solver-verdict-row">
            <span className={`solver-grade ${gradeClass(evaluation.grade)}`}>{evaluation.grade}</span>
            <h2>{evaluation.evLoss <= 0.0005 ? '0.000 BB EV loss' : `−${evaluation.evLoss.toFixed(3)} BB EV`}</h2>
          </div>
        </div>
      </div>

      <div className="solver-strategy-header">
        <div>
          <span className="eyebrow">{result.fidelity === 'solved' ? 'Solved strategy' : 'Estimated GTO mix'}</span>
          <h3>Action Mix</h3>
        </div>
        <span className="solver-fidelity">{result.fidelity === 'solved' ? 'Precomputed DCFR' : 'PokerBench anchored'}</span>
      </div>

      <div className="solver-actions">
        {result.actions.map((action) => {
          const isChosen = evaluation.matchedAction === action
          return (
            <div className={`solver-action-row ${action.isDominant ? 'dominant' : ''} ${isChosen ? 'chosen' : ''}`} key={`${action.action}-${action.amount ?? 'none'}`}>
              <div className="solver-action-copy">
                <strong>{action.label}</strong>
                <span>
                  {action.isDominant && <><CheckCircle2 size={12} /> Dominant</>}
                  {isChosen && !action.isDominant && 'Your choice'}
                  {!isChosen && !action.isDominant && `ΔEV −${action.evLoss.toFixed(3)} BB`}
                </span>
              </div>
              <div className="solver-frequency">
                <div><span style={{ width: `${action.probability * 100}%` }} /></div>
                <strong>{(action.probability * 100).toFixed(1)}%</strong>
              </div>
            </div>
          )
        })}
      </div>

      <div className="solver-feedback-footer">
      <div className="solver-disclosure">
        <ResponsiveDetails title="Solver Details" label="Why?" alwaysCollapsible>
        <p>{evaluation.explanation}</p>
        <strong>{result.fidelity === 'solved' ? 'Solved for the supplied ranges and bet sizes.' : 'Estimate, not an exact CFR solve.'}</strong>{' '}
        {result.assumptions.join(' ')}
        {result.convergence && <p>Tree exploitability: {result.convergence.exploitabilityBb.toPrecision(3)} BB (target ≤ {result.convergence.targetExploitabilityBb.toPrecision(3)} BB). This is a tree-level accuracy measure.</p>}
        </ResponsiveDetails>
      </div>
      <div className="decision-actions">
        <button className="secondary-button" onClick={onRetry}><RotateCcw size={17} /> Retry</button>
        <button className="next-button" onClick={onNext}>Next spot <ArrowRight size={17} /></button>
      </div>
      </div>
    </section>
  )
}
