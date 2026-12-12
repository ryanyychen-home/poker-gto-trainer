import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reviewSummary } from '../src/reviewSummary.ts'
import { solvedFixture } from './fixtures.ts'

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
