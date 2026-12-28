import { chooseMove, version, type Difficulty } from './strategy.ts'
import type { Board, Edge } from '../../../src/types/game.ts'

interface Job {
  room_id: string
  move_count: number
  board: Board
  difficulty: Difficulty
  strategy: string
}

export function createWorker(secret: string, submit: (job: Job, edge: Edge) => Promise<void>,
  sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))) {
  return async (request: Request) => {
    if (request.method !== 'POST') return new Response(null, { status: 405 })
    if (!secret || request.headers.get('x-capbot-secret') !== secret) {
      return new Response(null, { status: 401 })
    }
    try {
      const job: Job = await request.json()
      if (job.strategy !== version || !['easy', 'medium', 'hard'].includes(job.difficulty) ||
          job.move_count !== job.board.edges.length) return new Response(null, { status: 422 })
      const edge = chooseMove(job.board, job.difficulty)
      if (!edge) return new Response(null, { status: 409 })
      await sleep(800 + Math.floor(Math.random() * 1001))
      await submit(job, edge)
      return new Response(null, { status: 204 })
    } catch {
      console.error('Falha ao processar uma jogada do CapBot.')
      return new Response(null, { status: 500 })
    }
  }
}
