import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { validateManifest, createLibraryClient } from '../src/data/solutions.ts'
import { unpackBatch } from '../src/data/solutionBatch.ts'
import { validateSolvedDecision } from '../src/solver/library.ts'
import { studyReplay, studySnapshots } from '../src/hand/studyHistory.ts'
import { STREETS } from '../src/hand/engine.ts'

test('published library has valid hashes, unique decisions, reached quality gates and complete coverage', async () => {
  const directory = new URL('../public/data/solutions/', import.meta.url)
  const manifest: unknown = JSON.parse(await readFile(new URL('manifest.json', directory), 'utf8'))
  validateManifest(manifest)
  const ids = new Set<string>()
  const trees = new Set<string>()
  const counts: Record<string, number> = {}
  let bytes = 0
  const reviewed = new Set<string>()
  for (const shard of manifest.shards) {
    const raw = await readFile(new URL(shard.file, directory))
    assert.equal(createHash('sha256').update(raw).digest('hex'), shard.sha256)
    assert.equal(raw.length, shard.bytes)
    bytes += raw.length
    const entries = unpackBatch(JSON.parse(raw.toString('utf8')))
    assert.equal(entries.length, shard.count)
    for (const entry of entries) {
      validateSolvedDecision(entry)
      assert.equal(entry.scenario.street, shard.street)
      assert.equal(entry.scenario.seats.find(seat => seat.isHero)!.position, shard.position)
      assert.ok(entry.solution.sampling)
      assert.match(entry.solution.provenance!.revision, /^[a-f0-9]{40}$/)
      assert.equal(entry.solution.engine, 'GTOpen DCFR')
      assert.ok(!ids.has(entry.scenario.id))
      ids.add(entry.scenario.id); trees.add(entry.solution.treeId)
      counts[entry.scenario.street] = (counts[entry.scenario.street] ?? 0) + 1
      const config = JSON.parse(entry.solution.treeConfig)
      assert.ok(entry.solution.targetExploitabilityBb <= config.starting_pot * 0.0025 + 1e-9)
      assert.equal(entry.scenario.availableActions.length, entry.solution.actions.length)
      const key = `${entry.solution.treeId}:${entry.solution.nodeId}`
      if (!reviewed.has(key)) {
        reviewed.add(key)
        const snapshots = studySnapshots(entry.scenario)
        const replay = studyReplay(entry.scenario)
        assert.ok(replay.length >= 7, `Missing replay for ${key}`)
        assert.equal(replay[0].street, 'Preflop')
        assert.equal(replay[0].pot, 1.5)
        assert.equal(replay.at(-1)!.pot, entry.scenario.pot)
        assert.equal(replay.at(-1)!.street, entry.scenario.street)
        let previousBoardLength = 0
        for (const frame of replay) {
          assert.ok(frame.board.length >= previousBoardLength)
          assert.deepEqual(frame.board, entry.scenario.board.slice(0, frame.board.length))
          assert.ok(frame.seats.every(seat => !seat.cards || seat.isHero))
          assert.deepEqual(frame.seats.find(seat => seat.isHero)!.cards, entry.scenario.seats.find(seat => seat.isHero)!.cards)
          previousBoardLength = frame.board.length
        }
        const index = STREETS.indexOf(entry.scenario.street)
        assert.equal(Object.keys(snapshots).length, index, `Missing earlier states for ${key}`)
        for (const [street, snapshot] of Object.entries(snapshots)) {
          const prior = STREETS.indexOf(street as typeof STREETS[number])
          assert.ok(prior < index)
          assert.equal(snapshot.board.length, [0, 3, 4, 5][prior])
          assert.deepEqual(snapshot.board, entry.scenario.board.slice(0, snapshot.board.length))
          assert.ok(snapshot.seats.every(seat => !seat.cards || seat.isHero))
        }
        if (index > 1) assert.ok(Math.abs(snapshots[STREETS[index - 1]]!.pot - config.starting_pot) <= 0.021, `Historical pot mismatch for ${key}`)
      }
    }
  }
  assert.equal(ids.size, manifest.decisions)
  assert.equal(trees.size, manifest.trees)
  assert.equal(bytes, manifest.bytes)
  assert.deepEqual(counts, manifest.streetCounts)
  assert.ok(counts.Flop > 0 && counts.Turn > 0 && counts.River > 0)
  // Exercise the browser's packed-batch loader against the files actually shipped.
  const client = createLibraryClient(manifest, async input => new Response(await readFile(new URL(String(input).split('/').at(-1)!, directory), 'utf8')))
  for (const street of ['Flop', 'Turn', 'River'] as const) {
    const entry = await client.next({ street, position: 'All' }, () => 0)
    assert.equal(entry.scenario.street, street)
  }
})
