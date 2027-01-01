import type { Room } from '../../types/game'
import { Scoreboard } from '../Scoreboard/Scoreboard'
import { GameBoard } from '../GameBoard/GameBoard'

export function GameOver({ room, player, again, onExit, busy, opponentName }: {
  room: Room; player: string; again: () => void; onExit: () => void; busy: boolean; opponentName?: string
}) {
  const isBotMatch = Boolean(opponentName)
  const title = !room.winner_id ? 'Empate'
    : room.winner_id === player ? 'Você venceu!'
    : `${opponentName ?? 'Adversário'} venceu`
  const reason = room.end_reason === 'timeout' ? 'Tempo esgotado'
    : room.end_reason === 'resignation' ? 'Desistência' : 'Pontuação final'
  return (
    <>
      <header className="result" role="status">
        <h1 className={room.winner_id === room.player_two_id ? 'pink' : 'blue'}>{title}</h1>
        <p>{reason}</p>
      </header>
      <Scoreboard room={room} player={player} now={0} opponentName={opponentName} />
      <GameBoard room={room} player={player} disabled />
      <div className="result-actions">
        <button disabled={busy} className="again-button" onClick={again}>{isBotMatch ? 'Revanche' : 'Jogar novamente'}</button>
        <button disabled={busy} className="exit-button" onClick={onExit}>Sair</button>
      </div>
    </>
  )
}
