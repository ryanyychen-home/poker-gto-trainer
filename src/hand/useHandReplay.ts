import { useEffect, useState } from 'react'
import type { TrainingScenario } from '../types'

export function useHandReplay(frames: TrainingScenario[]) {
  const [index, setIndex] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const active = index !== null && frames[index] !== undefined
  useEffect(() => {
    if (!active || !playing || index === null) return
    const timer = window.setTimeout(() => {
      if (index + 1 < frames.length) setIndex(index + 1)
      else { setIndex(null); setPlaying(false) }
    }, 950)
    return () => window.clearTimeout(timer)
  }, [active, playing, index, frames])
  return {
    active, playing, frame: active ? frames[index!] : null, step: (index ?? 0) + 1, total: frames.length,
    start() { if (frames.length) { setIndex(0); setPlaying(true) } },
    stop() { setIndex(null); setPlaying(false) },
    toggle() { setPlaying(value => !value) },
  }
}
