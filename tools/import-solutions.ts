import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { validateSolvedDecision, type SolvedDecision } from '../src/solver/library.ts'
import { packBatch } from '../src/data/solutionBatch.ts'

const input = process.argv[2]
if (!input) throw new Error('Usage: node tools/import-solutions.ts <decisions.json> [output-directory]')
const output = resolve(process.argv[3] ?? resolve(dirname(fileURLToPath(import.meta.url)), '../public/data/solutions'))
const data: unknown = JSON.parse(await readFile(resolve(input), 'utf8'))
if (!Array.isArray(data) || !data.length) throw new Error('Input must be a nonempty array of solved decisions')
const ids = new Set<string>()
const nodes = new Set<string>()
for (const [index, entry] of data.entries()) {
  try { validateSolvedDecision(entry) } catch (error) { throw new Error(`Decision ${index}: ${error instanceof Error ? error.message : error}`, { cause: error }) }
  if (ids.has(entry.scenario.id)) throw new Error(`Duplicate scenario id: ${entry.scenario.id}`)
  // Each node may have many hero holdings. Card identity distinguishes those records.
  const hero = entry.scenario.seats.find(seat => seat.isHero)!
  const holding = hero.cards!.map(card => `${card.rank}:${card.suit}`).sort().join(',')
  const key = JSON.stringify([entry.solution.treeId, entry.solution.nodeId, holding])
  if (nodes.has(key)) throw new Error(`Duplicate tree/node/holding: ${key}`)
  nodes.add(key)
  ids.add(entry.scenario.id)
}
const entries = data as SolvedDecision[]
await mkdir(output, { recursive: true })
const shards = []
let totalBytes = 0
let compressedBytes = 0
const groups = new Map<string, SolvedDecision[]>()
for (const entry of entries) {
  const key = `${entry.scenario.street}:${entry.scenario.seats.find(seat => seat.isHero)!.position}`
  const group = groups.get(key) ?? []
  group.push(entry)
  groups.set(key, group)
}
for (const group of groups.values()) for (let i = 0; i < group.length; i += 250) {
  const chunk = group.slice(i, i + 250)
  const body = JSON.stringify(packBatch(chunk))
  const bytes = Buffer.byteLength(body)
  const hash = createHash('sha256').update(body).digest('hex')
  const file = `decisions-${hash}.json`
  await writeFile(resolve(output, file), body)
  const treeIds = Array.from(new Set(chunk.map(entry => entry.solution.treeId)))
  shards.push({ file, count: chunk.length, bytes, sha256: hash, street: chunk[0].scenario.street, position: chunk[0].scenario.seats.find(seat => seat.isHero)!.position, treeIds })
  totalBytes += bytes
  compressedBytes += gzipSync(body).length
}
const streetCounts: Record<string, number> = {}
const treeIds = new Set<string>()
for (const entry of entries) {
  streetCounts[entry.scenario.street] = (streetCounts[entry.scenario.street] ?? 0) + 1
  treeIds.add(entry.solution.treeId)
}
const report = {
  version: 2, decisions: entries.length, trees: treeIds.size, streetCounts,
  bytes: totalBytes, gzipBytes: compressedBytes,
  bytesPerDecision: Math.round(totalBytes / entries.length),
  projectedBytes: Object.fromEntries([10000, 100000, 1000000].map(count => [count, Math.ceil(totalBytes / entries.length * count)])),
  shards,
}
// Publish the manifest last; content-addressed old shards remain valid for existing readers.
const temporary = resolve(output, `manifest-${process.pid}.tmp`)
await writeFile(temporary, `${JSON.stringify(report, null, 2)}\n`)
await rename(temporary, resolve(output, 'manifest.json'))
console.log(JSON.stringify(report, null, 2))
