import type { Board, Edge, Point, Region, Score } from '../types/game.ts'

export const WIDTH = 6
export const HEIGHT = 7
const stride = HEIGHT - 1
const area = (WIDTH - 1) * stride
export const BLOCKED_CELLS = [2 * stride + 2]
export const pointAt = (id: number): Point => [Math.floor(id / HEIGHT), id % HEIGHT]
export const pointId = ([x, y]: Point) => x * HEIGHT + y
export const points = Array.from({ length: WIDTH * HEIGHT }, (_, i) => pointAt(i))
export const cellAt = (id: number): Point => [Math.floor(id / stride), id % stride]

export function emptyBoard(): Board {
  return { rows: WIDTH, columns: HEIGHT, edges: [], edgeOwners: [], regions: [], blockedPoints: [] }
}

function inside([x, y]: Point) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT
}

function cell(x: number, y: number) {
  return x < 0 || x >= WIDTH - 1 || y < 0 || y >= stride ? -1 : x * stride + y
}

function key(a: Point, b: Point) {
  return Math.min(pointId(a), pointId(b)) * WIDTH * HEIGHT + Math.max(pointId(a), pointId(b))
}

export function invalidMove(board: Board, a: Point, b: Point): string | null {
  if (!inside(a) || !inside(b) || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) {
    return 'Escolha pontos vizinhos na horizontal ou vertical.'
  }
  if (board.edges.some(([u, v]) => key(u, v) === key(a, b))) return 'Essa linha já existe.'
  const x = Math.min(a[0], b[0])
  const y = Math.min(a[1], b[1])
  const other = a[0] === b[0] ? cell(x - 1, y) : cell(x, y - 1)
  if (BLOCKED_CELLS.includes(other) || BLOCKED_CELLS.includes(cell(x, y))) {
    return 'A borda branca da célula neutra já está ocupada.'
  }
  const taken = new Set(board.regions.flatMap(r => r.cells))
  if (board.blockedPoints.some(p => pointId(p) === pointId(a) || pointId(p) === pointId(b)) ||
      [other, cell(x, y)].every(id => id === -1 || taken.has(id))) {
    return 'O interior desta área está bloqueado.'
  }
  return null
}

// Inundação a partir do exterior. Cada passagem atravessa uma aresta sem linha.
function openCells(edges: Edge[]) {
  const walls = new Set(edges.map(([a, b]) => key(a, b)))
  const exterior = -1
  const graph = new Map<number, number[]>()
  for (let i = exterior; i < area; i++) if (!BLOCKED_CELLS.includes(i)) graph.set(i, [])
  function passage(i: number, next: number, a: Point, b: Point) {
    if (walls.has(key(a, b))) return
    if (next !== -1 && BLOCKED_CELLS.includes(next)) return
    graph.get(i)?.push(next)
    if (next === exterior) graph.get(exterior)!.push(i)
  }
  for (let i = 0; i < area; i++) {
    const [x, y] = cellAt(i)
    passage(i, cell(x - 1, y), [x, y], [x, y + 1])
    passage(i, cell(x + 1, y), [x + 1, y], [x + 1, y + 1])
    passage(i, cell(x, y - 1), [x, y], [x + 1, y])
    passage(i, cell(x, y + 1), [x, y + 1], [x + 1, y + 1])
  }
  const reached = new Set([exterior])
  for (const i of reached) for (const neighbor of graph.get(i)!) reached.add(neighbor)
  reached.delete(exterior)
  return reached
}

export function play(board: Board, a: Point, b: Point, playerId: string) {
  const error = invalidMove(board, a, b)
  if (error) throw new Error(error)
  const edge: Edge = pointId(a) < pointId(b) ? [a, b] : [b, a]
  const edges = [...board.edges, edge]
  const open = openCells(edges)
  const cells = [...openCells(board.edges)].filter(i => !open.has(i)).sort((u, v) => u - v)
  const regions = cells.length ? [...board.regions, { playerId, cells }] : board.regions
  const blockedPoints = points.filter(([x, y]) => x > 0 && y > 0 && x < WIDTH - 1 && y < HEIGHT - 1 &&
    ![cell(x, y), cell(x - 1, y), cell(x, y - 1), cell(x - 1, y - 1)].some(i => open.has(i)))
  const edgeOwners = [...(board.edgeOwners ?? board.edges.map(() => '')), playerId]
  return {
    board: { ...board, edges, edgeOwners, regions, blockedPoints },
    extraTurn: cells.length > 0 && open.size > 0,
    finished: open.size === 0,
  }
}

export function score(regions: Region[], playerId: string): Score {
  const areas = regions.filter(r => r.playerId === playerId).map(r => r.cells.length)
  return { largestArea: Math.max(0, ...areas), totalArea: areas.reduce((a, b) => a + b, 0) }
}

export function winner(one: Score, two: Score) {
  const diff = one.totalArea - two.totalArea
  return diff === 0 ? null : diff > 0 ? 1 : 2
}
