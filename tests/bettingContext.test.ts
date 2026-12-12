import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getBettingContext } from '../src/bettingContext.ts'
import { solvedFixture } from './fixtures.ts'

test('the reported river example names SB and retains the precise wager and pot amounts', () => {
  const { scenario } = solvedFixture()
  scenario.street = 'River'
  scenario.pot = 91.875
  scenario.availableActions = [{ action: 'fold', label: 'Fold' }, { action: 'call', label: 'Call', amount: 39.375 }, { action: 'raise', label: 'Raise', amount: 74.25 }]
  scenario.actionHistory = ['SB: Bet 15.75 (75%)', 'BTN: Call', 'Dealt 9s', 'SB: Check', 'BTN: Check', 'Dealt 3h', 'SB: Bet 39.38 (75%)']
  const betting = getBettingContext(scenario)
  assert.equal(betting.headline, 'SB bet 39.38 BB')
  assert.equal(betting.toCall, 39.375)
  assert.equal(betting.lastAction?.amount, 39.375)
  assert.equal(betting.potBeforeWager, 52.5)
})

test('does not carry a previous-street wager into the new street', () => {
  const { scenario } = solvedFixture()
  scenario.actionHistory = ['SB: Bet 15.75 (75%)', 'BTN: Call', 'Dealt 9s']
  const betting = getBettingContext(scenario)
  assert.equal(betting.toCall, 0)
  assert.equal(betting.lastAction, undefined)
  assert.match(betting.headline, /no bet to you/)
  scenario.actionHistory.push('BB: Check')
  assert.equal(getBettingContext(scenario).lastAction?.label, 'Checked')
})

test('all-ins and raises distinguish the total raise target from the extra call amount', () => {
  const { scenario } = solvedFixture()
  scenario.availableActions = [{ action: 'fold', label: 'Fold' }, { action: 'call', label: 'Call', amount: 7 }]
  scenario.actionHistory = ['Dealt 9s', 'BB: Raise 10']
  assert.equal(getBettingContext(scenario).headline, 'BB raised to 10.00 BB')
  assert.equal(getBettingContext(scenario).toCall, 7)
  scenario.actionHistory = ['Dealt 9s', 'BB: All-in 7']
  assert.equal(getBettingContext(scenario).headline, 'BB is all-in for 7.00 BB')
})
