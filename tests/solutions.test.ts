import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createLibraryClient, validateManifest, allSpots, type LibraryManifest } from '../src/data/solutions.ts'
import { solvedResult, evaluateSolved } from '../src/solver/precomputed.ts'
import { solvedFixture } from './fixtures.ts'
import type { SolvedDecision } from '../src/solver/library.ts'
import { packBatch, unpackBatch } from '../src/data/solutionBatch.ts'

function library(groups: SolvedDecision[][]) {
  const bodies = new Map<string, string>()
  const shards = groups.map(entries => {
    const body = JSON.stringify(entries)
    const sha256 = createHash('sha256').update(body).digest('hex')
    const file = `decisions-${sha256}.json`
    bodies.set(`/data/solutions/${file}`, body)
    return { file, sha256, count: entries.length, bytes: Buffer.byteLength(body), street: entries[0].scenario.street, position: entries[0].scenario.seats.find(s => s.isHero)!.position }
  })
  const manifest: LibraryManifest = { version: 1, decisions: groups.flat().length, trees: 1, streetCounts: {}, bytes: shards.reduce((s, b) => s + b.bytes, 0), shards }
  const calls: string[] = []
  const fetcher: typeof fetch = async input => {
    const url = String(input)
    calls.push(url)
    return new Response(bodies.get(url) ?? 'missing', { status: bodies.has(url) ? 200 : 404 })
  }
  return { manifest, fetcher, bodies, calls }
}

test('uses exported EVs and distinguishes different sizes of the same action', () => {
  const fixture = solvedFixture()
  fixture.solution.actions[1].evBb = 2
  fixture.solution.actions.push({ action: 'bet', amount: 6, probability: 0, evBb: 3 })
  const result = solvedResult(fixture)
  const small = evaluateSolved(result, { action: 'bet', amount: 3 }, 6.5)
  const large = evaluateSolved(result, { action: 'bet', amount: 6 }, 6.5)
  assert.equal(small.evLoss, 1)
  assert.equal(large.evLoss, 0)
  assert.equal(large.matchedAction?.amount, 6)
  assert.equal(result.actions[2].probability, 0)
  assert.throws(() => evaluateSolved(result, { action: 'bet', amount: 4 }, 6.5), /not in the solved tree/)
})

test('packed batches preserve all decisions and isolate shared contexts', () => {
  const entries = [solvedFixture('one'), solvedFixture('two')]
  entries[1].solution.nodeId = entries[0].solution.nodeId
  entries[1].solution.sampling!.localRegretBb = 0.05
  entries[1].solution.actions[1].evBb = 2.9
  const packed = packBatch(entries)
  assert.equal(packed.contexts.length, 1)
  const restored = unpackBatch(JSON.parse(JSON.stringify(packed)))
  assert.deepEqual(JSON.parse(JSON.stringify(restored)), JSON.parse(JSON.stringify(entries)))
  restored[0].scenario.pot = 99
  assert.notEqual(restored[1].scenario.pot, 99)
  assert.throws(() => unpackBatch({ contexts: [], records: [{ context: 9 }] }))
})

test('loads only the selected batch and avoids repeats until the filtered pool is exhausted', async () => {
  const river = solvedFixture('river')
  river.scenario.street = 'River'
  river.scenario.board.push({ rank: '3', suit: 'clubs' }, { rank: '4', suit: 'diamonds' })
  const transport = library([[solvedFixture('first'), solvedFixture('second')], [river]])
  const client = createLibraryClient(transport.manifest, transport.fetcher)
  const filter = { street: 'Flop', position: 'All' } as const
  assert.equal(client.count(filter), 2)
  assert.equal((await client.next(filter, () => 0)).scenario.id, 'first')
  assert.equal((await client.next(filter, () => 0)).scenario.id, 'second')
  assert.equal(transport.calls.length, 1)
  assert.equal((await client.next(filter, () => 0)).scenario.id, 'first')
  assert.equal((await client.next({ street: 'River', position: 'All' }, () => 0)).scenario.id, 'river')
  await assert.rejects(client.next({ street: 'Preflop', position: 'All' }), /No solved spots/)
})

test('rejects corrupted batches and retries without caching a rejected response', async () => {
  const transport = library([[solvedFixture()]])
  const url = [...transport.bodies.keys()][0]
  const original = transport.bodies.get(url)!
  transport.bodies.set(url, `${original} `)
  const client = createLibraryClient(transport.manifest, transport.fetcher)
  await assert.rejects(client.next(allSpots), /integrity/)
  transport.bodies.set(url, original)
  assert.equal((await client.next(allSpots)).scenario.id, 'test')
  assert.equal(transport.calls.length, 2)
})

test('rejects path traversal and incorrect manifest totals', () => {
  const { manifest } = library([[solvedFixture()]])
  const bad = structuredClone(manifest)
  bad.shards[0].file = '../../anything.json'
  assert.throws(() => validateManifest(bad))
  manifest.decisions++
  assert.throws(() => validateManifest(manifest), /count mismatch/)
})

test('does not substitute estimated feedback when a solver batch fails', async () => {
  const { manifest } = library([[solvedFixture()]])
  const client = createLibraryClient(manifest, async () => new Response('unavailable', { status: 503 }))
  await assert.rejects(client.next(allSpots), /503/)
})

test('restores an exact saved spot and excludes it from the next draw', async () => {
  const transport = library([[solvedFixture('one'), solvedFixture('two')]])
  const client = createLibraryClient(transport.manifest, transport.fetcher)
  assert.equal((await client.getById('two')).scenario.id, 'two')
  assert.equal((await client.next(allSpots, () => 0)).scenario.id, 'one')
  await assert.rejects(client.getById('not-a-real-spot'), /not in the current library/)
})
