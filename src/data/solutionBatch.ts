import type { CardValue } from '../types.ts'
import type { SolvedDecision } from '../solver/library.ts'

/** Keep common board/range/tree data once per context rather than once per holding. */
export interface PackedBatch {
  contexts: SolvedDecision[]
  records: { context: number; id: string; cards: CardValue[]; actions: SolvedDecision['solution']['actions']; sampling?: { handReach: number; localRegretBb: number } }[]
}
export function packBatch(entries: SolvedDecision[]): PackedBatch {
  const contexts: SolvedDecision[] = []
  const records: PackedBatch['records'] = []
  const indices = new Map<string, number>()
  for (const entry of entries) {
    const shared = structuredClone(entry)
    shared.scenario.id = ''
    shared.scenario.seats.find(seat => seat.isHero)!.cards = []
    shared.solution.actions = []
    if (shared.solution.sampling) { shared.solution.sampling.handReach = 0; shared.solution.sampling.localRegretBb = 0 }
    const key = JSON.stringify(shared)
    let index = indices.get(key)
    if (index === undefined) { index = contexts.length; contexts.push(shared); indices.set(key, index) }
    records.push({ context: index, id: entry.scenario.id, cards: entry.scenario.seats.find(seat => seat.isHero)!.cards!, actions: entry.solution.actions,
      ...(entry.solution.sampling ? { sampling: { handReach: entry.solution.sampling.handReach, localRegretBb: entry.solution.sampling.localRegretBb } } : {}) })
  }
  return { contexts, records }
}
export function unpackBatch(value: unknown): SolvedDecision[] {
  const batch = value as PackedBatch | null
  if (!batch || !Array.isArray(batch.contexts) || !Array.isArray(batch.records) || batch.contexts.length > 250 || batch.records.length > 250) throw new Error('Invalid packed solver batch')
  return batch.records.map(record => {
    if (!record || !Number.isInteger(record.context) || record.context < 0 || record.context >= batch.contexts.length || typeof record.id !== 'string' || !Array.isArray(record.cards) || !Array.isArray(record.actions)) throw new Error('Invalid packed solver decision')
    const entry = structuredClone(batch.contexts[record.context])
    const hero = entry?.scenario?.seats?.find(seat => seat.isHero)
    if (!hero || !entry.solution || Boolean(entry.solution.sampling) !== Boolean(record.sampling)) throw new Error('Invalid packed solver context')
    entry.scenario.id = record.id; hero.cards = record.cards; entry.solution.actions = record.actions
    if (entry.solution.sampling && record.sampling) {
      entry.solution.sampling.handReach = record.sampling.handReach
      entry.solution.sampling.localRegretBb = record.sampling.localRegretBb
    }
    return entry
  })
}
