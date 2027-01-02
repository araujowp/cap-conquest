import { memo, useEffect, useRef, useState, type PointerEvent } from 'react'
import { BLOCKED_CELLS, cellAt, HEIGHT, invalidMove, pointAt, pointId, points, WIDTH } from '../../game/rules'
import type { Edge, Point, Room } from '../../types/game'
import { Grid } from './Grid'

type Props = {
  room: Room
  player?: string
  disabled: boolean
  onMove?: (edge: Edge) => void
  onInvalid?: (edge: Edge) => void
  highlighted?: Edge
  showHighlightedEdge?: boolean
  tutorialAccent?: 'green'
  highlightedPoints?: Point[]
}

function coords([a, b]: Edge) {
  return { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }
}

function center(cells: number[]) {
  const all = cells.map(cellAt)
  const x = all.reduce((n, p) => n + p[0], 0) / all.length
  const y = all.reduce((n, p) => n + p[1], 0) / all.length
  const distance = ([a, b]: Point) => (a - x) ** 2 + (b - y) ** 2
  // A média pode ficar fora de uma região côncava.
  return all.reduce((best, p) => distance(p) < distance(best) ? p : best)
}

const Drawing = memo(function Drawing({ room, player, burstCells }: { room: Room; player?: string; burstCells: number[] }) {
  const board = room.board_state
  const color = (id?: string) => id ? id === player ? 'blue' : 'pink' : ''
  const ends = new Map<number, string>()
  board.edges.forEach((edge, i) => edge.forEach(p => ends.set(pointId(p), color(board.edgeOwners?.[i]))))
  const blocked = new Set(board.blockedPoints.map(pointId))
  return (
    <>
      {board.regions.map(({ cells, playerId }, i) => {
        const [x, y] = center(cells)
        return (
          <g key={i} className={'territory ' + color(playerId)}>
            <path d={cells.map(c => `M${cellAt(c).join(' ')}h1v1h-1Z`).join('')} />
            <text x={x + .5} y={y + .65} textAnchor="middle">{cells.length}</text>
          </g>
        )
      })}
      {burstCells.length > 0 && (() => {
        const [x, y] = center(burstCells)
        return <g className="capture-burst" aria-hidden="true">
          {[[-.2, -.2], [0, -.28], [.2, -.2], [.28, 0], [.2, .2], [0, .28], [-.2, .2], [-.28, 0]].map(([dx, dy], i) =>
            <circle key={i} className="capture-particle" cx={x + .5 + dx} cy={y + .5 + dy} r=".045" />
          )}
        </g>
      })()}
      <Grid />
      {BLOCKED_CELLS.map(cell => {
        const [x, y] = cellAt(cell)
        return (
          <g key={cell} transform={`translate(${x} ${y})`} strokeWidth=".06">
            <rect x=".03" y=".03" width=".94" height=".94" fill="#05070b" stroke="white" />
            <path d="M.32 .32L.68 .68M.68 .32L.32 .68" stroke="#b0bed2" strokeLinecap="round" />
          </g>
        )
      })}
      {points.map(([x, y], i) => blocked.has(i) ?
        <path className="locked" key={i} d={`M${x-.065} ${y-.065}l.13 .13m0 -.13l-.13 .13`} /> :
        <circle key={i} cx={x} cy={y} r={ends.has(i) ? .132 : .101}
          className={'dot ' + (ends.get(i) ?? '')} />
      )}
      {board.edges.map((edge, i) =>
        <line key={i} {...coords(edge)} className={'edge ' + color(board.edgeOwners?.[i]) +
          (i === board.edges.length - 1 ? ' latest' : '') +
          (i === board.edges.length - 1 && board.edgeOwners?.[i] !== player ? ' opponent-latest' : '')} />
      )}
    </>
  )
})

function locate(e: PointerEvent<HTMLDivElement>): number | null {
  const box = e.currentTarget.getBoundingClientRect()
  const x = Math.floor((e.clientX - box.left) * WIDTH / box.width)
  const y = Math.floor((e.clientY - box.top) * HEIGHT / box.height)
  return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT ? pointId([x, y]) : null
}

export function GameBoard({ room, player, disabled, onMove, onInvalid, highlighted, showHighlightedEdge, tutorialAccent, highlightedPoints }: Props) {
  const [selected, select] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [burstCells, setBurstCells] = useState<number[]>([])
  const drag = useRef<{ id: number; start: number; previous: number | null; moved: boolean } | null>(null)
  const previousRoomId = useRef(room.id)
  const previousRegions = useRef(room.board_state.regions.length)
  const board = room.board_state
  const blocked = new Set(board.blockedPoints.map(pointId))
  const color = room.current_player_id === player ? 'blue' : 'pink'

  function reset() {
    drag.current = null
    select(null)
    setHover(null)
  }
  useEffect(() => {
    reset()
    setError('')
  }, [disabled, room.id, board.edges.length])

  useEffect(() => {
    if (room.id !== previousRoomId.current) {
      previousRoomId.current = room.id
      previousRegions.current = room.board_state.regions.length
      setBurstCells([])
      return
    }
    const count = room.board_state.regions.length
    if (count > previousRegions.current) {
      const captured = room.board_state.regions.slice(previousRegions.current).flatMap(region => region.cells)
      setBurstCells(captured)
      const timer = window.setTimeout(() => setBurstCells([]), 900)
      previousRegions.current = count
      return () => window.clearTimeout(timer)
    }
    previousRegions.current = count
  }, [room])

  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(''), 2000)
    return () => clearTimeout(t)
  }, [error])

  function finish(a: number | null, b: number) {
    reset()
    if (disabled || a === b) return
    if (a === null) {
      if (blocked.has(b)) setError('Este ponto está bloqueado.')
      else select(b)
      return
    }
    const pair: Edge = [pointAt(a), pointAt(b)]
    const reason = invalidMove(board, ...pair)
    if (reason) { setError(reason); onInvalid?.(pair) }
    else onMove?.(pair)
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary || drag.current) return
    const start = locate(e)
    if (start === null) return
    if (blocked.has(start)) {
      reset()
      setError('Este ponto está bloqueado.')
      return
    }
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, start, previous: selected, moved: false }
    setError('')
    if (selected === null) select(start)
    else setHover(start)
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (disabled || drag.current?.id !== e.pointerId) return
    const target = locate(e)
    if (target !== drag.current.start) {
      drag.current.moved = true
      select(drag.current.start)
    }
    setHover(target)
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    const held = drag.current
    if (disabled || held?.id !== e.pointerId) return
    const end = locate(e)
    if (end === null) reset()
    else finish(held.moved || end !== held.start ? held.start : held.previous, end)
  }

  const preview: Edge | null = selected !== null && hover !== null && selected !== hover ?
    [pointAt(selected), pointAt(hover)] : null
  return (
    <div className={'board ' + color + (tutorialAccent ? ' tutorial-green' : '') + (disabled ? ' disabled' : '')} role="group"
      aria-label="Tabuleiro de 6 por 7 pontos. As bordas brancas da célula com X já estão ocupadas." aria-disabled={disabled}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={reset}
      onLostPointerCapture={() => { if (drag.current) reset() }}
      onKeyDown={e => { if (e.key === 'Escape') reset() }}>
      <svg viewBox={`-.5 -.5 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        <Drawing room={room} player={player} burstCells={burstCells} />
        {highlighted && <g className="tutorial-target" aria-hidden="true">
          {showHighlightedEdge && <line className="tutorial-missing-edge" {...coords(highlighted)} />}
          {(highlightedPoints ?? highlighted).map(([x, y], i) => <circle key={i} cx={x} cy={y} r=".14" />)}
        </g>}
        {!disabled && selected !== null && (
          <g className={preview && invalidMove(board, ...preview) ? 'invalid' : ''}>
            <circle className="origin" cx={points[selected][0]} cy={points[selected][1]} r=".25" />
            {preview && <>
              <line className="preview" {...coords(preview)} />
              <circle className="origin" cx={preview[1][0]} cy={preview[1][1]} r=".21" />
            </>}
          </g>
        )}
      </svg>
      {points.map(([x, y], i) =>
        <button key={i} style={{ gridColumn: x + 1, gridRow: y + 1 }} disabled={disabled || blocked.has(i)}
          aria-label={`Coluna ${x + 1}, linha ${y + 1}`} aria-pressed={selected === i}
          onClick={e => { if (e.detail === 0) { setError(''); finish(selected, i) } }} />
      )}
      {error && <div className="feedback" role="alert">{error}</div>}
    </div>
  )
}
