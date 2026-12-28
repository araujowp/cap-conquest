import type { Room } from '../../types/game'
import { formatTime, milliseconds } from '../../game/clock'

export function Scoreboard({ room, player, now }: { room: Room; player: string; now: number }) {
  return (
    <div className="cards scores">
      {[room.player_one_id, room.player_two_id].map((id, i) => {
        const score = i ? room.score_two : room.score_one
        const active = id === room.current_player_id
        return (
          <div key={id} className={`card ${id === player ? 'blue' : 'pink'} ${active ? 'active' : ''}`}>
            <strong>{id === player ? 'Você' : 'Adversário'}</strong>
            <time>{formatTime(milliseconds(room, id, now))}</time>
            <span>Maior: {score.largestArea} · Total: {score.totalArea}</span>
          </div>
        )
      })}
    </div>
  )
}
