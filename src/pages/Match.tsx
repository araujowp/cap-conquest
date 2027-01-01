import { useEffect, useRef, useState } from 'react'
import { GameBoard } from '../components/GameBoard/GameBoard'
import { Scoreboard } from '../components/Scoreboard/Scoreboard'
import { TurnTimer } from '../components/TurnTimer/TurnTimer'
import { countdownEnd, milliseconds } from '../game/clock'
import type { Edge, Room } from '../types/game'
import { playInvalidMove } from '../services/turnSound'

export function Match({ room, player, now, busy, connected, onMove, onResign, opponentName }: {
  room: Room; player: string; now: number; busy: boolean; connected: boolean
  onMove: (edge: Edge) => void; onResign: () => void; opponentName?: string
}) {
  const previous = useRef(room)
  const extraTurnTimer = useRef<number | null>(null)
  const lowTimeNoticeTimer = useRef<number | null>(null)
  const lowTimeNoticeTurn = useRef('')
  const lowTimeNoticeShown = useRef(false)
  const [extraTurn, setExtraTurn] = useState(false)
  const [lowTimeNotice, setLowTimeNotice] = useState(false)
  const starting = room.status === 'countdown'
  const turn = room.current_player_id ?? room.player_one_id
  const mine = turn === player
  const color = mine ? 'blue' : 'pink'
  const left = milliseconds(room, turn, now)
  const countdown = Math.max(0, Math.ceil((countdownEnd(room) - now) / 1000))
  useEffect(() => {
    return () => {
      if (extraTurnTimer.current !== null) window.clearTimeout(extraTurnTimer.current)
      if (lowTimeNoticeTimer.current !== null) window.clearTimeout(lowTimeNoticeTimer.current)
    }
  }, [])
  useEffect(() => {
    const turnKey = `${room.id}:${room.current_player_id ?? ''}:${room.turn_started_at ?? ''}`
    if (turnKey !== lowTimeNoticeTurn.current) {
      lowTimeNoticeTurn.current = turnKey
      lowTimeNoticeShown.current = false
      setLowTimeNotice(false)
    }
    if (room.status === 'active' && mine && left <= 30_000 && left > 0 && !lowTimeNoticeShown.current) {
      lowTimeNoticeShown.current = true
      setLowTimeNotice(true)
      lowTimeNoticeTimer.current = window.setTimeout(() => {
        lowTimeNoticeTimer.current = null
        setLowTimeNotice(false)
      }, 2000)
    }
  }, [room, mine, left, lowTimeNotice])
  useEffect(() => {
    const old = previous.current
    const captured = room.board_state.regions.length > old.board_state.regions.length
    const keptTurn = room.current_player_id !== null && room.current_player_id === old.current_player_id
    if (room.id === old.id && room.status === 'active' && captured && keptTurn) {
      setExtraTurn(true)
      if (extraTurnTimer.current !== null) window.clearTimeout(extraTurnTimer.current)
      extraTurnTimer.current = window.setTimeout(() => {
        extraTurnTimer.current = null
        setExtraTurn(false)
      }, 2000)
      previous.current = room
    } else previous.current = room
  }, [room])
  return (
    <>
      <h2 className="turn" aria-live="polite">
        {starting ? 'Partida encontrada' : <>{mine && <span className="turn-badge">Sua vez!</span>}Vez de: <strong className={color}>{mine ? 'Você' : opponentName ?? 'Adversário'}</strong></>}
      </h2>
      {extraTurn && <div className="extra-turn" role="status">Turno extra!</div>}
      <Scoreboard room={room} player={player} now={now} opponentName={opponentName} />
      <div className={'playfield' + (mine && !starting ? ' my-turn' : '') + (!mine && !starting ? ' waiting-turn' : '')}>
        <GameBoard room={room} player={player} disabled={!mine || !connected || busy || !left || starting}
          onMove={onMove} onInvalid={playInvalidMove} />
        {!mine && !starting && <div className="waiting-turn-label" role="status">Aguardando sua vez</div>}
        {starting && <div role="status" className="countdown">Começa em<b>{countdown || 'Já!'}</b></div>}
      </div>
      {lowTimeNotice && <div className="low-time" role="status">Pouco tempo!</div>}
      <TurnTimer ms={left} color={color} urgent={mine && left <= 30_000} critical={mine && left <= 10_000} />
      <button disabled={busy || !connected} onClick={onResign}>Desistir</button>
    </>
  )
}
