import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reviewSummary } from '../src/reviewSummary.ts'
import { solvedFixture } from './fixtures.ts'
import { act, createHand, dealNextStreet, legalActions, streetFrame } from '../src/hand/engine.ts'
import { handScenario } from '../src/hand/display.ts'
import { studySnapshots } from '../src/hand/studyHistory.ts'

test('review banner describes a check to the user rather than a generic decision label', () => {
  const { scenario } = solvedFixture()
  scenario.actionHistory = ['BTN: Raised to 2.50 BB', 'Flop dealt: Ah 7d 2c', 'BB: Checked']
  scenario.seats.filter(seat => !['BTN', 'BB'].includes(seat.position)).forEach(seat => { seat.status = 'Folded' })
  assert.equal(reviewSummary(scenario).headline, 'BB checked to you')
  assert.match(reviewSummary(scenario).detail, /6.50 BB pot · 2 players remain · Nothing to call/)
})
test('street summary includes the bet and call without importing preflop actions', () => {
  const { scenario } = solvedFixture()
  scenario.actionHistory = ['BTN: Raised to 2.50 BB', 'Flop dealt: Ah 7d 2c', 'BB: Bet 3.00 BB', 'BTN: Called 3.00 BB']
  assert.equal(reviewSummary(scenario).headline, 'BB bet 3.00 BB · BTN called 3.00 BB')
})
test('new street does not show the previous street wager as current action', () => {
  const { scenario } = solvedFixture()
  scenario.street = 'Turn'
  scenario.actionHistory = ['BB: Bet 3.00 BB', 'BTN: Called 3.00 BB', 'Dealt 9s']
  assert.equal(reviewSummary(scenario).headline, 'No bets yet on this street')
})

test('review uses contributions and aggressor from that step, including posted blinds', () => {
  let state = createHand({ hero: 5 })
  state = act(state, { action: 'raise', amount: 250 })
  while (state.actor !== 5) state = act(state, { action: 'fold' })
  const preflop = streetFrame(state, 'Preflop')!
  const summary = reviewSummary(handScenario(state, preflop))
  assert.equal(summary.contribution, 'You put in 1.00 BB this street · 1.00 BB total')
  assert.equal(summary.aggressor, 'Aggressor: UTG raised to 2.50 BB')
  state = act(state, { action: 'call' })
  state = dealNextStreet(state)
  const flop = reviewSummary(handScenario(state))
  assert.equal(flop.contribution, 'You put in 0.00 BB this street · 2.50 BB total')
  assert.equal(flop.aggressor, 'No aggressor on this street')
  state = act(state, { action: 'bet', amount: 300 })
  const aggressive = reviewSummary(handScenario(state))
  assert.equal(aggressive.aggressor, 'Aggressor: BB bet 3.00 BB')
  assert.equal(aggressive.contribution, 'You put in 3.00 BB this street · 5.50 BB total')
  assert.deepEqual(reviewSummary(handScenario(state, preflop)), summary, 'Never include later investments or aggression')
})

test('reconstructed solved street snapshots retain exact contributions and aggression', () => {
  let state = createHand({ hero: 3 })
  // Build a supported heads-up line for the study history reconstruction.
  while (state.phase === 'betting') state = act(state, state.actor === 3 ? { action: 'raise', amount: 250 } : state.actor === 5 ? { action: 'call' } : { action: 'fold' })
  state = dealNextStreet(state)
  state = act(state, { action: 'bet', amount: 300 })
  state = act(state, { action: 'call' })
  state = dealNextStreet(state)
  const scenario = handScenario(state)
  scenario.source = 'solver'; scenario.contextLabel = 'BB vs BTN · Single-raised pot · 100 BB start'
  scenario.actionHistory = scenario.actionHistory.map(text => text.replace(/^Turn dealt:/, 'Dealt'))
  const snapshots = studySnapshots(scenario)
  assert.ok(snapshots.Flop?.handSummary)
  assert.equal(snapshots.Flop.handSummary.heroStreet, 3)
  assert.equal(snapshots.Flop.handSummary.heroTotal, 5.5)
  assert.equal(snapshots.Flop.handSummary.aggressor?.position, 'BB')
  assert.equal(legalActions(state).canCheck, true)
})
