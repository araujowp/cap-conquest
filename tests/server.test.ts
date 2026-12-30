import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { database, users } from './database.ts'
import { emptyBoard, play } from '../src/game/rules.ts'
import type { Edge, Point } from '../src/types/game.ts'

test('fila, turnos, capturas, prazo e revanche com RPCs do PostgreSQL', async t => {
  const { db, rpc } = await database()
  t.after(() => db.close())
  const [a, b, stranger] = users
  const join = async (u: string) => (await rpc(u, 'join_matchmaking'))[0].room_id
  const sync = async (u: string, id: string | null = null) => (await rpc(u, 'sync_room', { id })).room
  const move = (u: string, id: string, [from, to]: Edge) => rpc(u, 'submit_move', { id, from, to })
  assert.equal(await sync(a), null)
  assert.equal(await join(a), null)
  await rpc(a, 'cancel_matchmaking')
  assert.equal(await join(b), null)
  const id = await join(a)
  assert.ok(id)
  assert.equal(await join(b), id)
  assert.equal((await sync(a)).status, 'countdown')
  await assert.rejects(sync(stranger, id), /access denied/)
  await assert.rejects(move(b, id, [[0,0],[0,1]]), /not your turn/)
  await db.exec("update rooms set created_at = clock_timestamp() - interval '5 seconds'")
  const started = await sync(b)
  assert.equal(started.current_player_id, b)
  assert.equal(Date.parse(started.turn_deadline) - Date.parse(started.created_at), 183000)
  await assert.rejects(move(a, id, [[0,0],[0,1]]), /not your turn/)
  await assert.rejects(move(b, id, [[0,0],[1,1]]), /adjacent/)
  const path: Point[] = [[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1],[0,0]]
  let room = started
  let board = emptyBoard()
  for (let i=1; i<path.length; i++) {
    const edge: Edge = [path[i-1], path[i]]
    const player = room.current_player_id
    const previous = room
    room = await move(player, id, edge)
    board = play(board, ...edge, player).board
    assert.deepEqual(room.board_state, board)
    if (i === 1) {
      assert.ok(room.player_one_time_ms <= 178000)
      await assert.rejects(move(a, id, [[1,0],[0,0]]), /already exists/)
    }
    if (i === path.length - 1) {
      assert.equal(room.current_player_id, player)
      assert.equal(room.turn_deadline, previous.turn_deadline)
      assert.equal(room.turn_started_at, previous.turn_started_at)
      assert.equal(room.score_two.largestArea, 4)
    }
  }
  await assert.rejects(move(a, id, [[1,1],[1,0]]), /blocked/)
  const result = await rpc(b, 'resign_room', { id })
  assert.equal(result.winner_id, a)
  assert.equal(result.end_reason, 'resignation')
  assert.equal(await sync(a), null)
  assert.equal(await join(a), null)
  const next = await join(b)
  assert.notEqual(next, id)
  await db.exec("update rooms set created_at = now() - interval '184 seconds' where status = 'countdown'")
  const timeout = await sync(a)
  assert.equal(timeout.winner_id, b)
  assert.equal(timeout.end_reason, 'timeout')
  assert.equal(timeout.player_one_time_ms, 0)
  assert.equal((await rpc(b, 'resign_room', { id: next })).end_reason, 'timeout')
  await db.exec(readFileSync('supabase/migrations/20261229150000_release_v3_board_rules.sql','utf8'))
  await db.exec(readFileSync('supabase/migrations/20261229160000_neutral_border.sql','utf8'))
  await db.exec(readFileSync('supabase/migrations/20261230100000_board_6x7.sql','utf8'))
  assert.equal(await join(b), null)
  const finalId = await join(a)
  await db.exec("update rooms set created_at = now() - interval '4 seconds' where status = 'countdown'")
  let finalRoom = await sync(a)
  await assert.rejects(move(finalRoom.current_player_id, finalId, [[3,3],[2,3]]), /Neutral border/)
  const perimeter: Point[] = []
  for (let x = 0; x < 6; x++) perimeter.push([x,0])
  for (let y = 1; y < 7; y++) perimeter.push([5,y])
  for (let x = 4; x >= 0; x--) perimeter.push([x,6])
  for (let y = 5; y >= 0; y--) perimeter.push([0,y])
  for (let i = 1; i < perimeter.length; i++) {
    finalRoom = await move(finalRoom.current_player_id, finalId, [perimeter[i-1], perimeter[i]])
  }
  assert.equal(finalRoom.end_reason, 'score')
  assert.equal(finalRoom.winner_id, a)
  assert.deepEqual(finalRoom.score_two, { largestArea: 29, totalArea: 29 })
  assert.equal(finalRoom.turn_deadline, null)
  await db.transaction(async tx => {
    await tx.exec(`set local role authenticated; set local request.jwt.claim.sub = '${stranger}'`)
    for (const table of ['rooms', 'moves', 'matchmaking_queue']) {
      assert.equal((await tx.query('select * from public.' + table)).rows.length, 0)
    }
  })
  await assert.rejects(db.transaction(async tx => {
    await tx.exec(`set local role authenticated; set local request.jwt.claim.sub = '${a}'`)
    await tx.exec('update rooms set player_one_time_ms = 180000')
  }), /permission denied/)
})
