import type { Street } from '../types'

export function PracticeStreetSwitch({ street, onChange, disabled = false }: { street: Street | 'All'; onChange: (street: Street) => void; disabled?: boolean }) {
  return <section className="practice-street-filter"><span>Practice street</span><nav className="practice-street-switch" aria-label="Practice street">{(['Preflop', 'Flop', 'Turn', 'River'] as const).map(value => <button type="button" key={value} disabled={disabled} aria-pressed={street === value} onClick={() => { if (street !== value) onChange(value) }}>{value}</button>)}</nav></section>
}
