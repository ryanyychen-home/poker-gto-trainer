import { validateSolvedDecision, type SolvedDecision } from '../solver/library.ts'
import type { Position, Street } from '../types.ts'
import { unpackBatch } from './solutionBatch.ts'

export interface LibraryShard { file: string; count: number; bytes: number; sha256: string; street: Street; position: Position; treeIds?: string[] }
export interface LibraryManifest { version: 1 | 2; decisions: number; trees: number; streetCounts: Record<string, number>; bytes: number; shards: LibraryShard[] }
export interface LibraryFilter { street: Street | 'All'; position: Position | 'All' }
export const allSpots: LibraryFilter = { street: 'All', position: 'All' }
type Fetcher = typeof fetch
export function validateManifest(value: unknown): asserts value is LibraryManifest {
  const m = value as LibraryManifest | null
  if (!m || ![1, 2].includes(m.version) || !Number.isSafeInteger(m.decisions) || m.decisions < 1 || !Number.isSafeInteger(m.trees) || m.trees < 1 || !Array.isArray(m.shards) || !m.shards.length) throw new Error('Invalid solver library manifest')
  const files = new Set<string>()
  for (const shard of m.shards) {
    if (!shard || !/^[a-f0-9]{64}$/.test(shard.sha256) || shard.file !== `decisions-${shard.sha256}.json` || files.has(shard.file) || !Number.isSafeInteger(shard.count) || shard.count < 1 || shard.count > 250 || !Number.isSafeInteger(shard.bytes) || shard.bytes < 1 || shard.bytes > 10_000_000 || !['Preflop', 'Flop', 'Turn', 'River'].includes(shard.street) || !['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'].includes(shard.position)) throw new Error('Invalid solver library batch')
    files.add(shard.file)
    if (shard.treeIds !== undefined && (!Array.isArray(shard.treeIds) || !shard.treeIds.every(id => /^[a-f0-9]{64}$/.test(id)))) throw new Error('Invalid solver tree index')
  }
  if (m.shards.reduce((sum, shard) => sum + shard.count, 0) !== m.decisions) throw new Error('Solver library count mismatch')
}
export async function loadManifest(fetcher: Fetcher = fetch): Promise<LibraryManifest> {
  const response = await fetcher('/data/solutions/manifest.json', { cache: 'no-cache' })
  if (!response.ok) throw new Error(`Solver library could not load (${response.status})`)
  const value: unknown = await response.json()
  validateManifest(value)
  return value
}

export function createLibraryClient(manifest: LibraryManifest, fetcher: Fetcher = fetch) {
  validateManifest(manifest)
  const cache = new Map<string, Promise<SolvedDecision[]>>()
  const seen = new Map<string, Set<number>>()
  const matching = (filter: LibraryFilter) => manifest.shards.filter(shard => (filter.street === 'All' || filter.street === shard.street) && (filter.position === 'All' || filter.position === shard.position))
  async function read(shard: LibraryShard) {
    let pending = cache.get(shard.file)
    if (!pending) {
      pending = (async () => {
        const response = await fetcher(`/data/solutions/${shard.file}`)
        if (!response.ok) throw new Error(`Solver batch could not load (${response.status})`)
        const body = await response.text()
        const bytes = new TextEncoder().encode(body)
        const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(n => n.toString(16).padStart(2, '0')).join('')
        if (bytes.length !== shard.bytes || hash !== shard.sha256) throw new Error('Solver batch integrity check failed')
        const parsed: unknown = JSON.parse(body)
        const data: unknown = manifest.version === 2 ? unpackBatch(parsed) : parsed
        if (!Array.isArray(data) || data.length !== shard.count) throw new Error('Solver batch count mismatch')
        const ids = new Set<string>()
        for (const entry of data) {
          validateSolvedDecision(entry)
          if (!entry.solution.sampling || !entry.solution.provenance || entry.scenario.street !== shard.street || entry.scenario.seats.find(seat => seat.isHero)?.position !== shard.position || ids.has(entry.scenario.id)) throw new Error('Solver batch metadata mismatch')
          ids.add(entry.scenario.id)
        }
        return data as SolvedDecision[]
      })()
      cache.set(shard.file, pending)
      if (cache.size > 2) cache.delete(cache.keys().next().value!)
    }
    try { return await pending } catch (error) { cache.delete(shard.file); throw error }
  }
  return {
    async getById(id: string): Promise<SolvedDecision> {
      for (const shard of manifest.shards.filter(shard => !shard.treeIds || shard.treeIds.includes(id.slice(0, 64)))) {
        const entries = await read(shard)
        const index = entries.findIndex(entry => entry.scenario.id === id)
        if (index >= 0) { const used = seen.get(shard.file) ?? new Set<number>(); used.add(index); seen.set(shard.file, used); return entries[index] }
      }
      throw new Error('This saved spot is not in the current library')
    },
    count(filter: LibraryFilter) { return matching(filter).reduce((sum, shard) => sum + shard.count, 0) },
    async next(filter: LibraryFilter, random: () => number = Math.random): Promise<SolvedDecision> {
      const shards = matching(filter)
      let remaining = shards.reduce((sum, shard) => sum + shard.count - (seen.get(shard.file)?.size ?? 0), 0)
      if (!shards.length) throw new Error('No solved spots match these filters')
      if (remaining === 0) { for (const shard of shards) seen.delete(shard.file); remaining = shards.reduce((sum, shard) => sum + shard.count, 0) }
      const value = random()
      if (!(value >= 0 && value < 1)) throw new Error('Invalid random sample')
      let index = Math.floor(value * remaining)
      for (const shard of shards) {
        const used = seen.get(shard.file) ?? new Set<number>()
        const available = shard.count - used.size
        if (index >= available) { index -= available; continue }
        const entries = await read(shard)
        for (let local = 0; local < shard.count; local++) {
          if (used.has(local)) continue
          if (index-- === 0) { used.add(local); seen.set(shard.file, used); return entries[local] }
        }
      }
      throw new Error('Solver library selection failed')
    },
  }
}
