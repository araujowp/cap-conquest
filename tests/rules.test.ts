import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyBoard, invalidMove, play, score, winner } from '../src/game/rules.ts'
import { formatTime, milliseconds } from '../src/game/clock.ts'
import type { Point, Room } from '../src/types/game.ts'

function draw(path: Point[]) {
  let result = { board: emptyBoard(), extraTurn: false, finished: false }
  for (let i = 1; i < path.length; i++) {
    result = play(result.board, path[i - 1], path[i], i === path.length - 1 ? 'A' : 'B')
  }
  return result
}

test('rejeita diagonais, saltos, pontos externos e conexões invertidas já feitas', () => {
  const { board } = draw([[5,6],[5,5]])
  for (const p of [[4,5],[5,4],[5,7],[5,5]] as Point[]) assert.ok(invalidMove(board, [5,6], p))
  assert.equal(invalidMove(board, [5,6], [4,6]), null)
})

test('bordas neutras são fixas e fecham a célula vizinha sem pontuar o X', () => {
  const corners: Point[] = [[2,2],[3,2],[3,3],[2,3],[2,2]]
  for (let i = 1; i < corners.length; i++) {
    assert.match(invalidMove(emptyBoard(), corners[i-1], corners[i]) ?? '', /borda branca/)
    assert.match(invalidMove(emptyBoard(), corners[i], corners[i-1]) ?? '', /borda branca/)
  }
  const { board, extraTurn } = draw([[2,2],[2,1],[3,1],[3,2]])
  assert.deepEqual(board.regions, [{ playerId: 'A', cells: [13] }])
  assert.equal(board.edges.length, 3)
  assert.equal(extraTurn, true)
})

test('polígono em L, autoria da última linha e captura consecutiva', () => {
  const { board, extraTurn } = draw([[0,0],[1,0],[2,0],[2,1],[1,1],[1,2],[0,2],[0,1],[0,0]])
  assert.equal(extraTurn, true)
  assert.deepEqual(board.regions, [{ playerId: 'A', cells: [0,1,6] }])
  assert.ok(invalidMove(board, [1,0], [1,1]))
  const next = play(board, [1,2], [2,2], 'B')
  assert.equal(next.extraTurn, false)
  const closed = play(next.board, [2,2], [2,1], 'A')
  assert.equal(closed.extraTurn, true)
  assert.deepEqual(score(closed.board.regions, 'A'), { largestArea: 3, totalArea: 4 })
  assert.deepEqual(closed.board.blockedPoints, [[1,1]])
  assert.ok(invalidMove(closed.board, [1,1], [0,1]))
  assert.equal(invalidMove(closed.board, [2,1], [3,1]), null)
})

test('fechar o perímetro inteiro termina a partida com 29 células jogáveis', () => {
  const path: Point[] = []
  for (let i=0;i<6;i++) path.push([i,0])
  for (let i=1;i<7;i++) path.push([5,i])
  for (let i=4;i>=0;i--) path.push([i,6])
  for (let i=5;i>=0;i--) path.push([0,i])
  const result = draw(path)
  assert.equal(result.finished, true)
  assert.equal(score(result.board.regions, 'A').largestArea, 29)
})

test('maior área total e empate', () => {
  const a = { largestArea: 6, totalArea: 9 }
  assert.equal(winner(a, { largestArea: 5, totalArea: 30 }), 2)
  assert.equal(winner(a, { largestArea: 20, totalArea: 10 }), 2)
  assert.equal(winner(a, { largestArea: 20, totalArea: 9 }), null)
  assert.equal(winner(a, a), null)
})

test('só o relógio ativo diminui e o último milissegundo ainda aparece', () => {
  const room = { current_player_id: 'A', player_one_id: 'A', player_one_time_ms: 180000,
    player_two_time_ms: 42000, turn_deadline: new Date(60000).toISOString() } as Room
  assert.equal(formatTime(milliseconds(room, 'A', 59999)), '00:01')
  assert.equal(formatTime(milliseconds(room, 'A', 90000)), '00:00')
  assert.equal(formatTime(milliseconds(room, 'B', 90000)), '00:42')
})
