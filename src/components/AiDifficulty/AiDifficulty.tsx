import type { AiDifficulty } from '../../types/game'

const levels: { id: AiDifficulty; title: string }[] = [
  { id: 'easy', title: 'Capivara' },
  { id: 'medium0', title: 'Rabisco' },
  { id: 'medium', title: 'Sagaz' },
  { id: 'hard', title: 'Mister Dot' },
]

export function AiDifficulty({ selected, busy, onSelect, onBack }: {
  selected: AiDifficulty
  busy: boolean
  onSelect: (difficulty: AiDifficulty) => void
  onBack: () => void
}) {
  return (
    <>
      <header className="difficulty-title">
        <p className="eyebrow">Modo de jogo</p>
        <h1>Jogar contra IA</h1>
        <p>Escolha seu oponente.</p>
      </header>
      <div className="difficulty-list" role="group" aria-label="Oponentes">
        {levels.map((level, index) => (
          <button
            key={level.id}
            className={'difficulty-card' + (selected === level.id ? ' selected' : '')}
            disabled={busy}
            onClick={() => onSelect(level.id)}
            aria-pressed={selected === level.id}
          >
            <span className="difficulty-icon" aria-hidden="true">{index + 1}</span>
            <strong>{level.title}</strong>
            <span className="difficulty-arrow" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      <button disabled={busy} onClick={onBack}>Voltar</button>
    </>
  )
}
