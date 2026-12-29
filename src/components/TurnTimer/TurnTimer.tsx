import { formatTime, INITIAL_TIME_MS } from '../../game/clock'

export function TurnTimer({ ms, color }: { ms: number; color: string }) {
  return (
    <div className={`turn-timer ${color}`}>
      <div className="track" role="progressbar" aria-label="Tempo restante da vez"
          aria-valuemin={0} aria-valuemax={INITIAL_TIME_MS / 1000} aria-valuenow={Math.ceil(ms / 1000)}>
        <div style={{ width: Math.min(100, ms / (INITIAL_TIME_MS / 100)) + '%' }} />
      </div>
      <time>{formatTime(ms)}</time>
    </div>
  )
}
