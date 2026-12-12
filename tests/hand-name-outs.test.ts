import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCards as parse } from '../tools/gtopen-export.ts'
import { handName } from '../src/hand/handName.ts'
import { drawingOuts } from '../src/hand/outs.ts'
const parseCards = (text: string) => text ? parse(text.replaceAll(' ', '').replaceAll('10', 'T')) : []

test('hand descriptions name ranks, kickers, sets and board-made hands', () => {
  const cases = [
    ['As Ad', '', 'Pair of Aces'],
    ['As Kh', '', 'Ace–King offsuit'],
    ['As Ks', '', 'Ace–King suited'],
    ['As Kd', 'Ah 7c 2d', 'Pair of Aces · King kicker'],
    ['As Kd', 'Ah Kc 2d', 'Two pair · Aces and Kings · Deuce kicker'],
    ['7s 7d', '7h Kc 2d', 'Set of Sevens'],
    ['As 7d', '7h 7c 2d', 'Three of a kind · Sevens (trips)'],
    ['As Kd', '7h 7c 7d', 'Three of a kind · Sevens (trips)'],
    ['As 2d', '3h 4c 5d', 'Five-high straight'],
    ['As 7s', 'Ks 4s 2s', 'Ace-high flush'],
    ['As Ad', 'Ah Kc Kd', 'Full house · Aces full of Kings'],
    ['As Ad', 'Ah Ac Kd', 'Four of a kind · Aces'],
    ['As Ks', 'Qs Js 10s', 'Royal flush'],
    ['8s 9s', '10s Js Qs', 'Queen-high straight flush'],
  ]
  for (const [hole, board, expected] of cases) assert.equal(handName(parseCards(hole), parseCards(board)), expected)
})

test('outs enumerate visible-information improvements once, including nine flush outs', () => {
  const hole = parseCards('Ah Kh'), board = parseCards('Qh 7h 2c')
  const result = drawingOuts(hole, board)!
  assert.equal(result.unseen, 47)
  assert.equal(result.groups.filter(group => group.name.includes('flush')).reduce((sum, group) => sum + group.cards.length, 0), 9)
  const cards = result.groups.flatMap(group => group.cards).map(card => `${card.rank}:${card.suit}`)
  assert.equal(new Set(cards).size, result.total)
  assert.equal(result.probability, result.total / 47)
  assert.ok(cards.every(key => ![...hole, ...board].some(card => `${card.rank}:${card.suit}` === key)))
})

test('outs respect turn denominators, wheel draws and completed streets', () => {
  const unpaired = drawingOuts(parseCards('5c 4d'), parseCards('6s Ks 9c'))!
  assert.equal(unpaired.total, 6)
  assert.deepEqual(unpaired.groups.map(group => group.name).sort(), ['Pair of Fives', 'Pair of Fours'])
  const flush = drawingOuts(parseCards('Ah 2c'), parseCards('Kh Qh 9h 7h'))!
  assert.equal(flush.total, 0) // Already ace-high: a fifth board heart changes only flush kickers.
  assert.equal(drawingOuts(parseCards('As 2d'), parseCards('3h 4c 9s Kd'))!.groups.filter(group => group.name === 'Five-high straight').flatMap(group => group.cards).length, 4)
  assert.equal(drawingOuts(parseCards('As 2d'), parseCards('3h 4c 9s Kd'))!.unseen, 46)
  assert.equal(drawingOuts(parseCards('As 2d'), []), null)
  assert.equal(drawingOuts(parseCards('As 2d'), parseCards('3h 4c 9s Kd 5c')), null)
})
