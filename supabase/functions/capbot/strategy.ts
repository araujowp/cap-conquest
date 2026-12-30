import { BLOCKED_CELLS, cellAt, HEIGHT, WIDTH, invalidMove, play, pointId, points } from '../../../src/game/rules.ts'
import type { Board, Edge } from '../../../src/types/game.ts'

import type { AiDifficulty } from '../../../src/types/game.ts'

export type Difficulty = AiDifficulty
export const version = 'v3'

const lines: Edge[] = []
for (const p of points) {
  const [x, y] = p
  if (x + 1 < WIDTH) lines.push([p, [x + 1, y]])
  if (y + 1 < HEIGHT) lines.push([p, [x, y + 1]])
}

// Só há fechamento se as extremidades já estiverem ligadas por outro caminho.
// Duas linhas possíveis entre os mesmos componentes formam uma ameaça em um lance.
function options(board: Board) {
  const groups = points.map(pointId)
  // As bordas neutras ligam os quatro cantos sem consumir jogadas.
  for (const cell of BLOCKED_CELLS) {
    const [x, y] = cellAt(cell)
    const root = pointId([x, y])
    groups[pointId([x + 1, y])] = root
    groups[pointId([x, y + 1])] = root
    groups[pointId([x + 1, y + 1])] = root
  }
  for (const [a, b] of board.edges) {
    const left = groups[pointId(a)]
    const right = groups[pointId(b)]
    if (left !== right) {
      for (let i = 0; i < groups.length; i++) if (groups[i] === right) groups[i] = left
    }
  }
  const counts = new Map<number, number>()
  const moves = []
  for (const edge of lines) {
    if (invalidMove(board, ...edge)) continue
    const a = groups[pointId(edge[0])]
    const b = groups[pointId(edge[1])]
    const pair = Math.min(a, b) * points.length + Math.max(a, b)
    counts.set(pair, (counts.get(pair) ?? 0) + 1)
    moves.push({ edge, pair, closes: a === b })
  }
  return moves.map(m => ({ ...m, risk: counts.get(m.pair)! - 1 }))
}

function capture(board: Board, edge: Edge) {
  const next = play(board, ...edge, 'capbot').board
  const size = next.regions[board.regions.length]?.cells.length ?? 0
  return { next, size }
}

export function chooseMove(board: Board, level: Difficulty, random = Math.random, strategy = version): Edge | null {
  const moves = options(board)
  if (!moves.length) return null
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]
  if (level === 'easy' && random() < 0.75) return pick(moves).edge

  const captures = moves.filter(m => m.closes).map(({ edge }) => {
    const { size, next } = capture(board, edge)
    let largest = size
    let total = size
    if (level === 'hard') {
      // Uma captura mantém a vez. Compare também a melhor continuação.
      for (const follow of options(next)) {
        if (!follow.closes) continue
        const extra = capture(next, follow.edge).size
        largest = Math.max(largest, extra)
        total = Math.max(total, size + extra)
      }
    }
    return { edge, value: largest * 100 + total }
  })
  if (captures.length) {
    const best = Math.max(...captures.map(m => m.value))
    const bestMoves = captures.filter(m => m.value === best)
    if (strategy === 'v2' && level === 'medium' && random() >= 0.5) return pick(captures).edge
    if (level === 'medium0' && bestMoves.length < captures.length && random() >= 0.5) {
      return pick(captures.filter(m => m.value < best)).edge
    }
    return pick(bestMoves).edge
  }
  if (level === 'easy') {
    if (strategy === 'v2') return pick(moves).edge
  } else if (level === 'medium0' || (strategy === 'v2' && level === 'medium')) {
    const ordered = [...new Set(moves.map(m => m.risk))].sort((a, b) => a - b)
    const lowest = moves.filter(m => m.risk === ordered[0])
    const second = ordered[1] === undefined ? lowest : moves.filter(m => m.risk === ordered[1])
    const roll = random()
    if (strategy === 'v2') {
      if (roll < 0.15) return pick(moves).edge
      return pick(roll < 0.50 ? lowest : second).edge
    }
    if (roll < 0.50) return pick(lowest).edge
    return pick(roll < 0.90 ? second : moves).edge
  } else if (level === 'medium' && random() < 0.15) return pick(moves).edge
  const min = Math.min(...moves.map(m => m.risk))
  return pick(moves.filter(m => m.risk === min)).edge
}
