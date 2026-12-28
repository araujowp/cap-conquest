import { formatTime } from '../../game/clock'

export function TurnTimer({ ms, color }: { ms: number; color: string }) {
  return (
    <div className={`turn-timer ${color}`}>
      <div className="track" role="progressbar" aria-label="Tempo restante da vez"
          aria-valuemin={0} aria-valuemax={120} aria-valuenow={Math.ceil(ms / 1000)}>
        <div style={{ width: Math.min(100, ms / 1200) + '%' }} />
      </div>
      <time>{formatTime(ms)}</time>
    </div>
  )
}
