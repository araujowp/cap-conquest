import { useEffect, useRef, useState } from 'react'
import { identify } from '../services/supabase'
import { explain, findOpponent, leaveQueue, resign, sendMove, synchronize, watchRoom } from '../services/matches'
import { countdownEnd, milliseconds } from '../game/clock'
import { invalidMove } from '../game/rules'
import { enableAudio, playAreaCapture, playCountdownTick, playGameResult, playInvalidMove, playMatchStart, playValidMove, stopTurnClock, syncTurnClock } from '../services/turnSound'
import type { AiDifficulty, Connection, Edge, MatchMode, Room } from '../types/game'

interface State {
  screen: 'loading' | 'search' | 'idle' | 'ai' | 'match' | 'result'
  player: string
  room: Room | null
  connection: Connection
  offset: number
  waitingSince: number
  busy: boolean
  message: string
  aiDifficulty: AiDifficulty
  mode: MatchMode
}

type Action = 'cancel' | 'search' | 'home' | 'open-ai' | 'retry' | 'resign' |
  `ai-${AiDifficulty}` | Edge
const initial: State = {
  screen: 'loading', player: '', room: null, connection: 'Reconectando...',
  offset: 0, waitingSince: 0, busy: false, message: '',
  aiDifficulty: (localStorage.getItem('cap-conquest-ai-difficulty') as AiDifficulty) || 'medium0',
  mode: 'online',
}

// Uma fila local serializa RPCs. Um evento durante uma consulta solicita nova
// leitura, impedindo que respostas antigas sobrescrevam uma jogada recente.
function connect(render: (state: State) => void) {
  let state = initial
  let stopped = false
  let running = false
  let pending = false
  let command: Action | undefined
  let subscribed = false
  let stopWatching: (() => void) | undefined
  let timer = 0
  let failures = 0
  let reconnect = 0
  let subscriptionVersion = 0

  function update(patch: Partial<State>) {
    if (stopped) return
    state = { ...state, ...patch }
    render(state)
  }

  function disconnect() {
    clearTimeout(reconnect)
    stopWatching?.()
    stopWatching = undefined
    subscribed = false
    subscriptionVersion++
  }

  function watch(id: string) {
    if (stopped || stopWatching) return
    stopWatching = watchRoom(id, wake, ok => {
      subscriptionVersion++
      subscribed = ok
      clearTimeout(reconnect)
      if (ok) {
        wake()
      } else {
        update({ connection: navigator.onLine ? 'Reconectando...' : 'Desconectado' })
        reconnect = window.setTimeout(() => {
          disconnect()
          wake()
        }, 3500)
      }
    })
  }

  function accept(room: Room) {
    if (room.status === 'cancelled') {
      disconnect()
      update({ room: null, screen: 'search', waitingSince: Date.now(), connection: 'Conectado' })
      pending = true
    } else if (room.status === 'finished') {
      disconnect()
      update({ room, screen: 'result', message: '', connection: 'Conectado' })
    } else {
      if (state.room?.id !== room.id) disconnect()
      update({ room, screen: 'match' })
      watch(room.id)
    }
  }

  async function sync(id?: string) {
    const version = subscriptionVersion
    const { room, offset } = await synchronize(id)
    if (stopped) return
    if (room) accept(room)
    const ready = state.screen !== 'match' || (subscribed && version === subscriptionVersion)
    update({ offset, connection: ready ? 'Conectado' : 'Reconectando...', message: '' })
    return room
  }

  async function step(action?: Action) {
    if (!state.player) {
      const player = await identify()
      if (stopped) return
      update({ player })
    }
    if (state.screen === 'loading') {
      if (await sync() || stopped) return
      update({ screen: 'idle', waitingSince: 0 })
    }
    if (action === 'search' || action === 'open-ai' || (typeof action === 'string' && action.startsWith('ai-'))) enableAudio()
    if (action === 'home' && state.screen === 'result') {
      disconnect()
      update({ room: null, screen: 'idle', waitingSince: 0, connection: 'Conectado', message: '' })
      return
    }
    if (action === 'home' && state.screen === 'ai') {
      update({ screen: 'idle', message: '' })
      return
    }
    if (action === 'open-ai' && state.screen === 'idle') {
      update({ screen: 'ai', mode: 'ai', message: '' })
      return
    }
    if (typeof action === 'string' && action.startsWith('ai-') && state.screen === 'ai') {
      const difficulty = action.slice(3) as AiDifficulty
      localStorage.setItem('cap-conquest-ai-difficulty', difficulty)
      update({ aiDifficulty: difficulty, mode: 'ai', message: '' })
      try {
        // Partidas contra a IA não passam pela fila de matchmaking humano.
        // Crie a sala agora e abra diretamente a contagem regressiva.
        const id = await findOpponent(difficulty)
        if (id) await sync(id)
      } catch (error) {
        if ((error as { message?: string }).message === 'AI disabled') {
          update({ screen: 'ai', message: 'IA indisponível no momento.', connection: 'Conectado' })
          return
        }
        throw error
      }
      return
    }
    if (action === 'cancel' && state.screen === 'search') {
      await leaveQueue()
      // O pareamento pode ter vencido a corrida contra o cancelamento.
      if (!await sync()) update({ screen: 'idle' })
      return
    }
    if (action === 'search' && state.screen === 'result' && state.mode === 'ai') {
      // A revanche de uma partida contra a IA mantém o mesmo bot e não entra
      // na fila de jogadores humanos.
      try {
        const id = await findOpponent(state.aiDifficulty)
        if (id) await sync(id)
      } catch (error) {
        if ((error as { message?: string }).message === 'AI disabled') {
          update({ screen: 'ai', message: 'IA indisponível no momento.', connection: 'Conectado' })
          return
        }
        throw error
      }
      return
    }
    if (action === 'search' && ['idle', 'result'].includes(state.screen)) {
      update({ room: null, mode: state.screen === 'result' ? state.mode : 'online', screen: 'search', waitingSince: Date.now(), message: '' })
    }
    if (state.screen === 'search') {
      let id
      try {
        id = await findOpponent(state.mode === 'ai' ? state.aiDifficulty : undefined)
      } catch (error) {
        if ((error as { message?: string }).message !== 'AI disabled') throw error
        update({ screen: 'ai', message: 'IA indisponível no momento.', connection: 'Conectado' })
        return
      }
      if (id) await sync(id)
      else update({ connection: 'Conectado', message: '' })
      return
    }
    const { room, player, offset } = state
    if (!room || state.screen !== 'match') {
      update({ connection: 'Conectado' })
      return
    }
    if (action === 'resign') {
      accept(await resign(room.id))
    } else if (Array.isArray(action)) {
      if (room.current_player_id !== player || state.connection !== 'Conectado' ||
          !milliseconds(room, player, Date.now() + offset) || invalidMove(room.board_state, ...action)) return
      try {
        const before = room.board_state.regions.length
        const next = await sendMove(room.id, action)
        if (next.board_state.regions.length > before) playAreaCapture()
        else playValidMove()
        accept(next)
      } catch (error) {
        if (!['22023', '23505'].includes((error as { code: string }).code)) throw error
        playInvalidMove()
        await sync(room.id)
        update({ message: 'Jogada indisponível. Confira o tabuleiro.' })
      }
    } else {
      await sync(room.id)
    }
  }

  function delay(elapsed: number) {
    if (failures) return Math.min(10000, 1000 * 2 ** (failures - 1))
    if (state.screen === 'search') return Math.max(0, 1000 - elapsed)
    const { room, offset } = state
    if (state.screen !== 'match' || !room) return null
    const end = room.turn_deadline ? Date.parse(room.turn_deadline) : countdownEnd(room)
    return Math.max(100, Math.min(subscribed ? 5000 : 1000, end - Date.now() - offset + 20))
  }

  async function run() {
    if (running || stopped) return
    clearTimeout(timer)
    if (!navigator.onLine) {
      update({ connection: 'Desconectado' })
      return
    }
    running = true
    pending = false
    const action = command
    command = undefined
    const start = Date.now()
    try {
      await step(action)
      failures = 0
    } catch (error) {
      failures++
      if (action === 'cancel') command = action
      update({
        connection: failures > 1 || !navigator.onLine ? 'Desconectado' : 'Reconectando...',
        message: explain(error),
      })
    } finally {
      running = false
      if (!stopped) {
        if (state.busy && !command) update({ busy: false })
        if (!navigator.onLine) update({ connection: 'Desconectado' })
        else {
          const ms = pending ? 0 : delay(Date.now() - start)
          if (ms !== null) timer = window.setTimeout(run, ms)
        }
      }
    }
  }

  function wake() {
    pending = true
    void run()
  }

  function offline() {
    disconnect()
    update({ connection: 'Desconectado' })
  }

  function resume() {
    if (document.hidden || !navigator.onLine) return
    if (state.screen === 'match' || state.connection !== 'Conectado') update({ connection: 'Reconectando...' })
    wake()
  }

  window.addEventListener('offline', offline)
  window.addEventListener('online', resume)
  window.addEventListener('pageshow', resume)
  document.addEventListener('visibilitychange', resume)
  wake()
  return {
    dispatch(action: Action) {
      if (state.busy) return
      command = action
      update({ busy: true, message: '' })
      wake()
    },
    stop() {
      stopped = true
      disconnect()
      clearTimeout(timer)
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', resume)
      window.removeEventListener('pageshow', resume)
      document.removeEventListener('visibilitychange', resume)
    },
  }
}

export function useGame() {
  const [state, setState] = useState(initial)
  const [now, setNow] = useState(Date.now)
  const lastTurn = useRef<string | null>(null)
  const session = useRef<ReturnType<typeof connect> | null>(null)
  useEffect(() => {
    const game = connect(setState)
    session.current = game
    const tick = window.setInterval(() => setNow(Date.now()), 100)
    return () => {
      clearInterval(tick)
      game.stop()
    }
  }, [])
  useEffect(() => {
    const room = state.room
    if (!room) {
      stopTurnClock()
      return
    }
    if (state.screen === 'match' && room.status === 'countdown') {
      const countdown = Math.max(0, Math.ceil((countdownEnd(room) - (now + state.offset)) / 1000))
      playCountdownTick(room.id, countdown)
    }
    if (state.screen === 'match' && room.status === 'active') {
      const turn = `${room.id}:${room.current_player_id}:${room.turn_started_at ?? ''}`
      if (lastTurn.current !== turn) {
        lastTurn.current = turn
        playMatchStart(room.id)
      }
      syncTurnClock(room.id, turn, room.current_player_id === state.player,
        state.connection === 'Conectado', milliseconds(room, state.player, now + state.offset))
    } else {
      stopTurnClock()
    }
    if (state.screen === 'result' && room.status === 'finished') {
      playGameResult(room.id, room.winner_id ? room.winner_id === state.player : null)
    }
  }, [state.screen, state.room, state.player, state.connection, now, state.offset])
  return { ...state, now: now + state.offset, dispatch: (action: Action) => session.current?.dispatch(action) }
}
