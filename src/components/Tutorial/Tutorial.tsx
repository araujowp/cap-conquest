import { useEffect, useState } from 'react'
import { emptyBoard, play } from '../../game/rules'
import { GameBoard } from '../GameBoard/GameBoard'
import { playAreaCapture, playTutorialResult } from '../../services/turnSound'
import type { Board, Edge, Point, Room } from '../../types/game'

const player = 'tutorial-player'
const missions: { objective: string; target: Edge; initial: Edge[]; illegal?: boolean; extraTargets?: Edge[]; highlightedPoints?: Point[]; instruction?: string }[] = [
  { objective: 'Conecte os pontos amarelos na horizontal', target: [[0, 1], [1, 1]], initial: [] },
  { objective: 'Conecte os pontos amarelos na vertical', target: [[1, 1], [1, 2]], initial: [] },
  { objective: 'Jogada ilegal', target: [[0, 0], [2, 0]], initial: [], illegal: true,
    instruction: 'Tente conectar' },
  { objective: 'Jogada Ilegal 2', target: [[0, 0], [1, 1]], initial: [], illegal: true,
    instruction: 'Tente conectar' },
  { objective: 'Conquiste uma área', target: [[1, 2], [2, 2]], initial: [
    [[1, 1], [2, 1]], [[1, 1], [1, 2]], [[2, 1], [2, 2]],
  ] },
  { objective: 'Conquiste uma área', target: [[2, 4], [3, 4]], initial: [
    [[1, 4], [2, 4]], [[3, 4], [4, 4]],
    [[1, 5], [2, 5]], [[2, 5], [3, 5]], [[3, 5], [4, 5]],
    [[1, 4], [1, 5]], [[4, 4], [4, 5]],
  ] },
  { objective: 'Conquiste uma área', target: [[2, 5], [3, 5]], initial: [
    [[1, 4], [2, 4]], [[1, 4], [1, 5]], [[1, 5], [1, 6]],
    [[2, 4], [2, 5]], [[3, 5], [3, 6]],
    [[1, 6], [2, 6]], [[2, 6], [3, 6]],
  ] },
  { objective: 'Conquiste uma área', target: [[4, 1], [4, 2]], initial: [
    [[1, 1], [2, 1]], [[2, 1], [3, 1]], [[3, 1], [4, 1]],
    [[1, 4], [2, 4]], [[2, 4], [3, 4]], [[3, 4], [4, 4]],
    [[1, 1], [1, 2]], [[1, 2], [1, 3]], [[1, 3], [1, 4]],
    [[4, 2], [4, 3]], [[4, 3], [4, 4]],
  ] },
  { objective: 'Jogada Extra', target: [[4, 4], [5, 4]], extraTargets: [[[4, 4], [5, 4]]], instruction: 'Ganhe uma jogada extra', initial: [
    [[4, 4], [4, 5]], [[5, 4], [5, 5]], [[4, 5], [5, 5]],
  ] },
  { objective: 'Jogada Extra 2', target: [[3, 1], [4, 1]], extraTargets: [[[3, 1], [4, 1]]], highlightedPoints: [[1, 1], [2, 1], [3, 1], [4, 1]],
    instruction: 'Ganhe jogadas extras consecutivas', initial: [
      [[1, 1], [2, 1]], [[1, 1], [1, 2]], [[2, 1], [2, 2]],
      [[3, 2], [4, 2]], [[3, 1], [3, 2]], [[4, 1], [4, 2]],
    ] },
]

function setup(index: number): Board {
  return missions[index].initial.reduce((board, edge) => play(board, ...edge, player).board, emptyBoard())
}

function matches(a: Edge, b: Edge) {
  return (a[0][0] === b[0][0] && a[0][1] === b[0][1] && a[1][0] === b[1][0] && a[1][1] === b[1][1]) ||
    (a[0][0] === b[1][0] && a[0][1] === b[1][1] && a[1][0] === b[0][0] && a[1][1] === b[0][1])
}

export function Tutorial({ onExit }: { onExit: () => void }) {
  const [index, setIndex] = useState(0)
  const [board, setBoard] = useState(() => setup(0))
  const [result, setResult] = useState<'success' | 'failure' | null>(null)
  const [showFeedback, setShowFeedback] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [extraStage, setExtraStage] = useState(0)
  const [extraNotice, setExtraNotice] = useState(false)
  const mission = missions[index]

  useEffect(() => {
    if (!result) return
    setShowFeedback(true)
    const timer = window.setTimeout(() => setShowFeedback(false), 1000)
    return () => window.clearTimeout(timer)
  }, [result])

  useEffect(() => {
    if (completed) playTutorialResult(true)
  }, [completed])

  function finish(success: boolean, edge?: Edge) {
    if (result) return
    if (mission.extraTargets) {
      if (extraStage < mission.extraTargets.length) {
        const expected = mission.extraTargets[extraStage]
        if (!success || !edge || !matches(edge, expected)) { setResult('failure'); playTutorialResult(false); return }
        setBoard(previous => play(previous, ...expected, player).board)
        setExtraStage(extraStage + 1)
        setExtraNotice(true)
        playAreaCapture()
        window.setTimeout(() => setExtraNotice(false), 1800)
        return
      }
      if (edge) {
        setBoard(previous => play(previous, ...edge, player).board)
        setResult('success')
        playTutorialResult(true)
      } else { setResult('failure'); playTutorialResult(false) }
      return
    }
    if (mission.illegal) {
      setResult('success')
      playTutorialResult(false)
      return
    }
    if (success) setBoard(previous => play(previous, ...mission.target, player).board)
    setResult(success ? 'success' : 'failure')
    playTutorialResult(success)
  }

  function advance() {
    if (result === 'failure') {
      setBoard(setup(index))
      setResult(null)
      setExtraStage(0)
      setExtraNotice(false)
    } else if (index < missions.length - 1) {
      setIndex(index + 1)
      setBoard(setup(index + 1))
      setResult(null)
      setExtraStage(0)
      setExtraNotice(false)
    } else setCompleted(true)
  }

  const room = {
    id: `tutorial-${index}`, status: 'active', board_state: board,
    current_player_id: player,
  } as Room

  if (completed) return <section className="tutorial-screen tutorial-complete" aria-label="Tutorial concluído">
    <h1>Parabéns você completou o tutorial</h1>
    <p>Agora você já pode jogar online ou desafiar a IA.</p>
    <button className="primary" onClick={onExit}>Voltar</button>
  </section>

  return <section className="tutorial-screen" aria-label="Tutorial interativo">
    <header className="tutorial-heading">
      <span className="eyebrow">Tutorial</span>
      <h1>{index + 1} {mission.objective}</h1>
      <p>{mission.instruction ?? 'Toque em dois pontos ou arraste para fazer a conexão.'}</p>
    </header>
    <GameBoard room={room} player={player} disabled={result !== null}
      highlighted={mission.extraTargets?.[extraStage] ?? mission.target}
      highlightedPoints={mission.highlightedPoints}
      showHighlightedEdge={!result && index === 3}
      onMove={edge => finish(matches(edge, mission.extraTargets?.[extraStage] ?? mission.target), edge)}
      onInvalid={() => finish(false)} />
    <div className="tutorial-progress" aria-label={`Progresso do tutorial: missão ${index + 1} de ${missions.length}`}>
      <div className="track">
        <div style={{ width: `${(index + (result === 'success' ? 1 : 0)) / missions.length * 100}%` }} />
      </div>
    </div>
    {showFeedback && <div className={'tutorial-feedback ' + (result === 'failure' ? 'failure' : '')} role="status" aria-live="polite">
      {result === 'success' ? 'Sucesso!' : 'Tente novamente'}
    </div>}
    {extraNotice && <div className="extra-turn tutorial-extra" role="status">Jogada extra!</div>}
    <div className="tutorial-actions">
      <button className="primary" disabled={!result} onClick={advance}>
        {result === 'failure' ? 'Tentar novamente' : index === missions.length - 1 ? 'Concluir' : 'Próximo'}
      </button>
      <button onClick={onExit}>Sair</button>
    </div>
  </section>
}
