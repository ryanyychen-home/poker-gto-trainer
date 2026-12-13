import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, createHand, dealNextStreet, legalActions, newDeck, type HandState } from '../src/hand/engine.ts'
import { finishAfterFold, nextSessionHand, sessionEnd, startSession } from '../src/hand/session.ts'
import { handScenario, resultParticipantIndices } from '../src/hand/display.ts'
import { chooseOpponentAction, seededRandom } from '../src/hand/opponents.ts'
import { parseCards } from '../tools/gtopen-export.ts'

function finishPassive(initial: HandState) {
  let state = initial
  for (let step = 0; step < 100 && state.phase !== 'complete'; step++) state = state.phase === 'deal' ? dealNextStreet(state) : act(state, { action: legalActions(state).canCheck ? 'check' : 'call' })
  assert.equal(state.phase, 'complete')
  return state
}

function quadsWin(stacks: number[], hero = 1) {
  const holes = parseCards('2c3dAsAhKcKdQsQhJsJhTsTh')
  const start = [...Array.from({ length: 6 }, (_, index) => holes[index * 2]), ...Array.from({ length: 6 }, (_, index) => holes[index * 2 + 1]), ...parseCards('4cAcAd4s5c7d6c9c')]
  const deck = [...start, ...newDeck().filter(card => !start.some(used => card.rank === used.rank && card.suit === used.suit))]
  return finishPassive(createHand({ hero, stacks, deck, playerIds: Array.from({ length: 6 }, (_, index) => index === hero ? 'hero' : `P${index}`) }))
}

test('all identities and bankrolls persist as UTG becomes BB, SB, BTN, CO and HJ', () => {
  let state = startSession('Preflop', 0, seededRandom(29))
  const positions = [state.players[state.hero].position]
  for (let hand = 0; hand < 6; hand++) {
    const complete = finishPassive(state)
    const ledger = new Map(complete.players.map(player => [player.id, player.stack]))
    const oldSmallBlind = complete.players[4].id
    state = nextSessionHand(complete, { street: 'Preflop', rule: 'last-opponent', random: seededRandom(hand + 1) })
    positions.push(state.players[state.hero].position)
    assert.equal(state.players[state.hero].id, 'hero')
    assert.equal(state.players[3].id, oldSmallBlind, 'Button advances clockwise to the former SB')
    assert.equal(state.players.reduce((sum, player) => sum + player.stack + player.contributed, 0), 60000)
    for (const player of state.players) assert.equal(player.initialStack, ledger.get(player.id))
  }
  assert.deepEqual(positions, ['UTG', 'BB', 'SB', 'BTN', 'CO', 'HJ', 'UTG'])
})

test('a hero fold resolves every bot instantly, allocates pots and preserves total chips', () => {
  const start = startSession('Preflop', 0, seededRandom(47))
  const folded = act(start, { action: 'fold' })
  assert.equal(folded.players.filter(player => !player.folded).length, 5)
  const complete = finishAfterFold(folded, seededRandom(82))
  assert.equal(complete.phase, 'complete')
  assert.ok(complete.awards.length > 0)
  assert.equal(complete.players.reduce((sum, player) => sum + player.stack, 0), 60000)
  assert.ok(handScenario(complete).seats.every(seat => seat.cards?.length === 2))
  assert.throws(() => finishAfterFold(start), /must fold/)
})

test('first-bust rule stops; continuation removes busted seats without replacing chips', () => {
  const complete = quadsWin([100, 10000, 10000, 10000, 10000, 10000])
  assert.equal(complete.players[0].stack, 0)
  assert.equal(sessionEnd(complete, 'first-bust'), 'A player is out of chips')
  assert.throws(() => nextSessionHand(complete, { street: 'Preflop', rule: 'first-bust' }), /out of chips/)
  const next = nextSessionHand(complete, { street: 'Preflop', rule: 'last-opponent' })
  assert.equal(next.players.filter(player => player.initialStack > 0).length, 5)
  assert.equal(next.players[0].status, 'Out')
  assert.equal(next.players[0].stack, 0)
  assert.equal(next.players.reduce((sum, player) => sum + player.stack + player.contributed, 0), 50100)
  assert.equal(next.players[4].committed, 50)
  assert.equal(next.players[5].committed, 100)
})

test('heads-up dealer posts SB, acts first preflop and last postflop', () => {
  let state = createHand({ hero: 4, stacks: [0, 0, 0, 0, 10000, 10000], playerIds: ['P1', 'P2', 'P3', 'P4', 'hero', 'P5'] })
  assert.equal(state.actor, 4)
  assert.equal(handScenario(state).seats.find(seat => seat.isDealer)?.position, 'SB')
  state = act(state, { action: 'call' })
  assert.equal(state.actor, 5)
  state = act(state, { action: 'check' })
  state = dealNextStreet(state)
  assert.equal(state.actor, 5)
  const complete = finishPassive(state)
  const next = nextSessionHand(complete, { street: 'Preflop', rule: 'last-opponent' })
  assert.equal(next.hero, 5)
  assert.equal(next.players[4].id, 'P5')
  assert.equal(next.players.filter(player => player.initialStack > 0).length, 2)
  assert.equal(next.players.reduce((sum, player) => sum + player.stack + player.contributed, 0), 20000)
})

test('the moving button skips a busted small blind or big blind', () => {
  for (const busted of [4, 5]) {
    const stacks = Array<number>(6).fill(10000); stacks[busted] = 100
    const complete = quadsWin(stacks)
    assert.equal(complete.players[busted].stack, 0)
    const expectedButton = complete.players[busted === 4 ? 5 : 4].id
    const next = nextSessionHand(complete, { street: 'Preflop', rule: 'last-opponent' })
    assert.equal(next.players[3].id, expectedButton)
  }
})

test('sessions stop when hero busts or wins all chips', () => {
  const lost = quadsWin([100, 100, 100, 100, 100, 100], 0)
  assert.equal(sessionEnd(lost, 'last-opponent'), 'You are out of chips')
  const won = quadsWin([100, 100, 100, 100, 100, 100])
  assert.equal(sessionEnd(won, 'last-opponent'), 'You won the table')
  assert.throws(() => nextSessionHand(won, { street: 'Preflop', rule: 'last-opponent' }), /won the table/)
})

test('a short all-in blind does not require a phantom call from the only funded opponent', () => {
  const state = createHand({ hero: 4, stacks: [0, 0, 0, 0, 10000, 25] })
  assert.equal(state.phase, 'deal')
  assert.equal(state.players[4].stack, 9975)
  assert.equal(state.players[4].committed, 25)
  const complete = finishPassive(state)
  assert.equal(complete.players.reduce((sum, player) => sum + player.stack, 0), 10025)
})

test('result popup limits cards to hero and the players in the final decision', () => {
  let state = createHand({ hero: 3 })
  while (state.phase === 'betting') state = act(state, state.actor === 3 ? { action: 'raise', amount: 250 } : state.actor === 5 ? { action: 'call' } : { action: 'fold' })
  state = finishPassive(state)
  assert.deepEqual(resultParticipantIndices(state), [3, 5])
  assert.equal(handScenario(state).seats.filter(seat => seat.cards).length, 6, 'Table still reveals everyone')
  let folded = createHand({ hero: 3 })
  while (folded.phase === 'betting') folded = act(folded, folded.actor === 3 ? { action: 'raise', amount: 250 } : { action: 'fold' })
  assert.deepEqual(resultParticipantIndices(folded), [3, 5], 'Include the last villain who folded')
})

test('random sessions conserve all chips and identities through eliminations', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const random = seededRandom(seed)
    let state = createHand({ hero: 0, stacks: Array(6).fill(500), playerIds: ['hero', 'P1', 'P2', 'P3', 'P4', 'P5'], random })
    for (let hand = 0; hand < 40; hand++) {
      for (let step = 0; step < 500 && state.phase !== 'complete'; step++) state = state.phase === 'deal' ? dealNextStreet(state) : act(state, chooseOpponentAction(state, random))
      assert.equal(state.phase, 'complete')
      assert.equal(state.players.reduce((sum, player) => sum + player.stack, 0), 3000)
      assert.equal(new Set(state.players.map(player => player.id)).size, 6)
      if (sessionEnd(state, 'last-opponent')) break
      const balances = new Map(state.players.map(player => [player.id, player.stack]))
      state = nextSessionHand(state, { street: 'Preflop', rule: 'last-opponent', random })
      assert.equal(state.players[state.hero].id, 'hero')
      for (const player of state.players) assert.equal(player.initialStack, balances.get(player.id))
    }
  }
})
