import type { Room } from '../types/game.ts'

export const INITIAL_TIME_MS = 180000

export function milliseconds(room: Room, playerId: string, now: number) {
  const stored = room.player_one_id === playerId ? room.player_one_time_ms : room.player_two_time_ms
  if (room.current_player_id !== playerId || !room.turn_deadline) return stored
  return Math.max(0, Math.min(stored, Date.parse(room.turn_deadline) - now))
}

export function formatTime(ms: number) {
  const s = Math.ceil(Math.max(0, ms) / 1000)
  return [Math.floor(s / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':')
}

export function countdownEnd(room: Room) {
  return Date.parse(room.created_at) + 3000
}
