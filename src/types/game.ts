// A primeira coordenada do banco é o eixo horizontal na tela em retrato.
export type Point = [number, number]
export type Edge = [Point, Point]
export type Region = { playerId: string; cells: number[] }
export type Score = { largestArea: number; totalArea: number }

export interface Board {
  rows: number
  columns: number
  edges: Edge[]
  edgeOwners?: string[]
  regions: Region[]
  blockedPoints: Point[]
}

export interface Room {
  id: string
  status: 'countdown' | 'active' | 'finished' | 'cancelled'
  created_at: string
  turn_started_at: string | null
  turn_deadline: string | null
  current_player_id: string | null
  player_one_id: string
  player_two_id: string
  player_one_time_ms: number
  player_two_time_ms: number
  score_one: Score
  score_two: Score
  board_state: Board
  winner_id: string | null
  end_reason: 'score' | 'timeout' | 'draw' | 'resignation' | 'cancelled' | null
}

export type Connection = 'Conectado' | 'Reconectando...' | 'Desconectado'
export const difficulties = ['easy', 'medium0', 'medium', 'hard'] as const
export type AiDifficulty = typeof difficulties[number]
export type MatchMode = 'online' | 'ai'
export const aiNames: Record<AiDifficulty, string> = {
  easy: 'Capivara',
  medium0: 'Rabisco',
  medium: 'Sagaz',
  hard: 'Mister Dot',
}
