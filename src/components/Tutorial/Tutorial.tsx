import { useEffect, useState } from 'react'
import { emptyBoard, play } from '../../game/rules'
import { GameBoard } from '../GameBoard/GameBoard'
import { playAreaCapture, playTutorialResult } from '../../services/turnSound'
import type { Board, Edge, Point, Room } from '../../types/game'

const player = 'tutorial-player'
const missions: { objective: string; target: Edge; initial: Edge[]; illegal?: 'target' | 'any'; capturesRequired?: number; highlightedPoints?: Point[]; instruction?: string }[] = [
  { objective: 'Conecte os pontos amarelos na horizontal', target: [[0, 1], [1, 1]], initial: [] },
  { objective: 'Conecte os pontos amarelos na vertical', target: [[1, 1], [1, 2]], initial: [] },
  { objective: 'Jogada ilegal', target: [[0, 0], [2, 0]], initial: [], illegal: 'target',
    instruction: 'Tente conectar' },
  { objective: 'Jogada Ilegal 2', target: [[0, 0], [1, 1]], initial: [], illegal: 'any',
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
  { objective: 'Jogada Extra', target: [[4, 4], [5, 4]], capturesRequired: 1, instruction: 'Ganhe uma jogada extra', initial: [
    [[4, 4], [4, 5]], [[5, 4], [5, 5]], [[4, 5], [5, 5]],
  ] },
  { objective: 'Jogada Extra 2', target: [[3, 1], [4, 1]], capturesRequired: 2, highlightedPoints: [[1, 1], [2, 1], [3, 1], [4, 1]],
    instruction: 'Ganhe jogadas extras consecutivas', initial: [
      [[1, 2], [2, 2]], [[1, 1], [1, 2]], [[2, 1], [2, 2]],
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
  const extraStage = board.regions.length
  const [extraNotice, setExtraNotice] = useState(false)
  const mission = missions[index]

  useEffect(() => {
    if (!extraNotice || result) return
    const timer = window.setTimeout(() => setExtraNotice(false), 1800)
    return () => window.clearTimeout(timer)
  }, [extraNotice, extraStage, result])

  useEffect(() => {
    if (!result) return
    setShowFeedback(true)
    const timer = window.setTimeout(() => setShowFeedback(false), 1000)
    return () => window.clearTimeout(timer)
  }, [result])

  useEffect(() => {
    if (completed) playTutorialResult(true)
  }, [completed])

  function finish(edge?: Edge) {
    if (result) return
    if (mission.capturesRequired) {
      const move = edge && play(board, ...edge, player)
      const needsCapture = extraStage < mission.capturesRequired
      if (!move || (needsCapture && !move.extraTurn)) {
        setResult('failure')
        playTutorialResult(false)
        return
      }
      setBoard(move.board)
      if (needsCapture || (mission.capturesRequired === 2 && move.extraTurn)) {
        setExtraNotice(true)
        playAreaCapture()
        return
      }
      setResult('success')
      playTutorialResult(true)
      return
    }
    if (mission.illegal) {
      const passed = mission.illegal === 'any' || (edge && matches(edge, mission.target))
      setResult(passed ? 'success' : 'failure')
      playTutorialResult(false)
      return
    }
    const success = !!edge && matches(edge, mission.target)
    if (success) setBoard(previous => play(previous, ...mission.target, player).board)
    setResult(success ? 'success' : 'failure')
    playTutorialResult(success)
  }

  function advance() {
    if (result === 'failure') {
      setBoard(setup(index))
      setResult(null)
      setExtraNotice(false)
    } else if (index < missions.length - 1) {
      setIndex(index + 1)
      setBoard(setup(index + 1))
      setResult(null)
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
      <p>{mission.capturesRequired === 2 && extraStage > 0
        ? extraStage === 1 ? 'Conquiste outra área com a jogada extra.' : 'Faça uma conexão válida em qualquer lugar.'
        : mission.instruction ?? 'Toque em dois pontos ou arraste para fazer a conexão.'}</p>
    </header>
    <GameBoard room={room} player={player} disabled={result !== null}
      highlighted={mission.capturesRequired === 2 && extraStage >= 2 ? undefined : mission.target}
      highlightedPoints={mission.highlightedPoints}
      showHighlightedEdge={!result && index === 3}
      onMove={finish}
      onInvalid={edge => finish(mission.illegal ? edge : undefined)} />
    <div className="tutorial-progress" aria-label={`Progresso do tutorial: missão ${index + 1} de ${missions.length}`}>
      <div className="track">
        <div style={{ width: `${(index + (result === 'success' ? 1 : 0)) / missions.length * 100}%` }} />
      </div>
    </div>
    {showFeedback && <div className={'tutorial-feedback ' + (result === 'failure' ? 'failure' : '')} role="status" aria-live="polite">
      {result === 'success' ? 'Sucesso!' : 'Tente novamente'}
    </div>}
    {extraNotice && !result && <div key={extraStage} className="extra-turn tutorial-extra" role="status">Jogada extra!</div>}
    <div className="tutorial-actions">
      <button className="primary" disabled={!result} onClick={advance}>
        {result === 'failure' ? 'Tentar novamente' : index === missions.length - 1 ? 'Concluir' : 'Próximo'}
      </button>
      <button onClick={onExit}>Sair</button>
    </div>
  </section>
}
