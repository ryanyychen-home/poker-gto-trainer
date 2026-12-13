import { ArrowRight } from 'lucide-react'
import type { DecisionFeedback } from '../hand/feedback'
import { bbText } from '../hand/engine'
import { ResponsiveDetails } from './ResponsiveDetails'

export function HandDecisionFeedback({ feedback, onContinue, nextLabel = 'Next Decision' }: { feedback: DecisionFeedback; onContinue: () => void; nextLabel?: string }) {
  return <section className="action-panel hand-decision-feedback" aria-label="Decision feedback">
    <div className="feedback-topline"><span className="eyebrow">{feedback.street} · feedback</span><span className="feedback-source">{feedback.source === 'chart' ? feedback.chartSizeMatches ? 'ART/GTO chart' : 'Chart · size differs' : feedback.street === 'Preflop' ? 'Simulation · no chart' : 'Simulation reference'}</span></div>
    <p className="feedback-choice">You chose: <strong>{feedback.chosen}</strong></p>
    <div className="feedback-reference" aria-label={feedback.source === 'chart' ? 'Published chart choices' : 'Simulation reference choices'}>{feedback.reference.map(choice => <div key={choice.action}><span>{choice.label}{choice.amount === undefined ? '' : ` ${bbText(choice.amount)} BB`}</span><strong>{(choice.probability * 100).toFixed(1)}%</strong><div className="reference-track"><span style={{ width: `${choice.probability * 100}%` }} /></div></div>)}</div>
    <div className="feedback-detail-actions"><ResponsiveDetails title="Decision Details" label="Why?" alwaysCollapsible>
    <h3>{feedback.headline}</h3>
    <p>{feedback.explanation}</p>
    <dl className="feedback-facts"><div><dt>Your holding</dt><dd>{feedback.holding}</dd></div><div><dt>Pot before your action</dt><dd>{bbText(feedback.pot)} BB</dd></div>
      {feedback.requiredEquity !== null && <div><dt>Simple call threshold</dt><dd>{(feedback.requiredEquity * 100).toFixed(1)}%</dd></div>}
    </dl>
    {feedback.sizing && <p>{feedback.sizing}</p>}
    <p className="feedback-disclosure">{feedback.sourceNote}{feedback.source === 'chart' && <> <a href="https://artgto.com/learn/ranges/" target="_blank" rel="noreferrer">Source: ART/GTO</a></>}{feedback.requiredEquity !== null && ' The call threshold uses only the pot you can win now and ignores future betting; it is not an estimate of your hand’s equity.'}</p>
    </ResponsiveDetails>
    <button className="next-button" onClick={onContinue}>{nextLabel} <ArrowRight size={16} /></button>
    </div>
  </section>
}
