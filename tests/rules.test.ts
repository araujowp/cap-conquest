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
  const { board } = draw([[6,8],[6,7]])
  for (const p of [[5,7],[6,6],[6,9],[6,7]] as Point[]) assert.ok(invalidMove(board, [6,8], p))
  assert.equal(invalidMove(board, [6,8], [5,8]), null)
})

test('polígono em L, autoria da última linha e captura consecutiva', () => {
  const { board, extraTurn } = draw([[0,0],[1,0],[2,0],[2,1],[1,1],[1,2],[0,2],[0,1],[0,0]])
  assert.equal(extraTurn, true)
  assert.deepEqual(board.regions, [{ playerId: 'A', cells: [0,1,8] }])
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

test('fechar o perímetro inteiro termina a partida com 48 células', () => {
  const path: Point[] = []
  for (let i=0;i<6;i++) path.push([i,0])
  for (let i=0;i<8;i++) path.push([6,i])
  for (let i=6;i>0;i--) path.push([i,8])
  for (let i=8;i>=0;i--) path.push([0,i])
  const result = draw(path)
  assert.equal(result.finished, true)
  assert.equal(result.board.blockedPoints.length, 35)
  assert.equal(score(result.board.regions, 'A').largestArea, 48)
})

test('maior área total e empate', () => {
  const a = { largestArea: 6, totalArea: 9 }
  assert.equal(winner(a, { largestArea: 5, totalArea: 30 }), 2)
  assert.equal(winner(a, { largestArea: 20, totalArea: 10 }), 2)
  assert.equal(winner(a, { largestArea: 20, totalArea: 9 }), null)
  assert.equal(winner(a, a), null)
})

test('só o relógio ativo diminui e o último milissegundo ainda aparece', () => {
  const room = { current_player_id: 'A', player_one_id: 'A', player_one_time_ms: 120000,
    player_two_time_ms: 42000, turn_deadline: new Date(60000).toISOString() } as Room
  assert.equal(formatTime(milliseconds(room, 'A', 59999)), '00:01')
  assert.equal(formatTime(milliseconds(room, 'A', 90000)), '00:00')
  assert.equal(formatTime(milliseconds(room, 'B', 90000)), '00:42')
})
