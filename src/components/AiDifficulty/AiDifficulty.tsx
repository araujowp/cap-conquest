import type { AiDifficulty } from '../../types/game'

const levels: { id: AiDifficulty; title: string; detail: string }[] = [
  { id: 'easy', title: 'Capivara', detail: 'Fácil · Joga de forma imprevisível' },
  { id: 'medium0', title: 'Rabisco', detail: 'Médio 0 · Alterna entre capturas' },
  { id: 'medium', title: 'Sagaz', detail: 'Médio · Prioriza a maior captura' },
  { id: 'hard', title: 'Mister Dot', detail: 'Difícil · Antecipa uma captura extra' },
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
        <p>Escolha a dificuldade do seu oponente.</p>
      </header>
      <div className="difficulty-list" role="group" aria-label="Dificuldade da IA">
        {levels.map((level, index) => (
          <button
            key={level.id}
            className={'difficulty-card' + (selected === level.id ? ' selected' : '')}
            disabled={busy}
            onClick={() => onSelect(level.id)}
            aria-pressed={selected === level.id}
          >
            <span className="difficulty-icon" aria-hidden="true">{index + 1}</span>
            <span><strong>{level.title}</strong><small>{level.detail}</small></span>
            <span className="difficulty-arrow" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      <p className="tip difficulty-tip">Você poderá jogar novamente com a mesma sessão anônima.</p>
      <button disabled={busy} onClick={onBack}>Voltar</button>
    </>
  )
}
