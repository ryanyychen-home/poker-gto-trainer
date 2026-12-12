import { ArrowRight } from 'lucide-react'
import type { DecisionFeedback } from '../hand/feedback'
import { bbText } from '../hand/engine'

export function HandDecisionFeedback({ feedback, onContinue }: { feedback: DecisionFeedback; onContinue: () => void }) {
  return <section className="action-panel hand-decision-feedback" aria-label="Decision feedback">
    <div className="feedback-topline"><span className="eyebrow">{feedback.street} · decision feedback</span><span className="feedback-source">Simulation reference</span></div>
    <p className="feedback-choice">You chose: <strong>{feedback.chosen}</strong></p>
    <h2>{feedback.headline}</h2>
    <p>{feedback.explanation}</p>
    <dl className="feedback-facts"><div><dt>Your holding</dt><dd>{feedback.holding}</dd></div><div><dt>Pot before your action</dt><dd>{bbText(feedback.pot)} BB</dd></div>
      {feedback.requiredEquity !== null && <div><dt>Simple call threshold</dt><dd>{(feedback.requiredEquity * 100).toFixed(1)}%</dd></div>}
    </dl>
    {feedback.sizing && <p>{feedback.sizing}</p>}
    <div className="feedback-reference" aria-label="Simulation reference choices">{feedback.reference.map(choice => <div key={choice.action}><span>{choice.label}{choice.amount === undefined ? '' : ` ${bbText(choice.amount)} BB`}</span><strong>{(choice.probability * 100).toFixed(1)}%</strong><div className="reference-track"><span style={{ width: `${choice.probability * 100}%` }} /></div></div>)}</div>
    <p className="feedback-disclosure">These are simulation-policy frequencies, not GTO frequencies or action EVs.{feedback.requiredEquity !== null && ' The call threshold uses only the pot you can win now and ignores future betting; it is not an estimate of your hand’s equity.'}</p>
    <button className="next-button" onClick={onContinue}>Continue hand <ArrowRight size={16} /></button>
  </section>
}
