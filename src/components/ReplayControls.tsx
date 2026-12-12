import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import type { useHandReplay } from '../hand/useHandReplay'

export function ReplayControls({ replay, onStart }: { replay: ReturnType<typeof useHandReplay>; onStart?: () => void }) {
  return <section className="replay-controls" aria-label="Hand replay">
    {!replay.active ? <button className="secondary-button" disabled={!replay.total} onClick={() => { onStart?.(); replay.start() }}><Play size={14} /> Replay Hand</button> : <>
      <button className="secondary-button" onClick={replay.toggle}>{replay.playing ? <Pause size={14} /> : <Play size={14} />}{replay.playing ? 'Pause' : 'Play'}</button>
      <button className="replay-icon" onClick={replay.start} aria-label="Restart replay"><RotateCcw size={15} /></button>
      <button className="secondary-button" onClick={replay.stop}><SkipForward size={14} /> Your Decision</button>
      <span className="replay-progress">{replay.step} / {replay.total}</span>
    </>}
    {replay.active && <p role="status">{replay.frame?.street} · {replay.frame?.actionHistory.at(-1) ?? 'Blinds posted'}</p>}
    {!replay.active && <span className="replay-note">Watch the action from preflop</span>}
  </section>
}
