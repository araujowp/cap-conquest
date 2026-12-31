import type { Room } from '../../types/game'
import { formatTime, milliseconds } from '../../game/clock'

export function Scoreboard({ room, player, now, opponentName = 'Adversário' }: {
  room: Room; player: string; now: number; opponentName?: string
}) {
  return (
    <div className="cards scores">
      {[room.player_one_id, room.player_two_id].map((id, i) => {
        const score = i ? room.score_two : room.score_one
        const active = id === room.current_player_id
        return (
          <div key={id} className={`card ${id === player ? 'blue' : 'pink'} ${active ? 'active' : ''}`}>
            <strong>{id === player ? 'Você' : opponentName}</strong>
            <time>{formatTime(milliseconds(room, id, now))}</time>
            <span>Área total: {score.totalArea}</span>
          </div>
        )
      })}
    </div>
  )
}
