import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database, users } from './database.ts'

test('histórico privado inclui a última jogada e preserva um registro por partida', async t => {
  const { db } = await database()
  t.after(() => db.close())
  const [a, b] = users
  const { rows: [room] } = await db.query<{ id: string }>(
    'insert into rooms(player_one_id, player_two_id) values ($1,$2) returning id', [a, b])
  await db.transaction(async tx => {
    // A mesma ordem de gravação da RPC de jogada.
    await tx.query(`update rooms set status = 'finished', winner_id = player_one_id,
      started_at = now() - interval '25 seconds', finished_at = now(), end_reason = 'score',
      score_one = '{"totalArea":29}' where id = $1`, [room.id])
    await tx.query(`insert into moves(room_id, move_number, player_id, from_point, to_point, resulting_board_state)
      values ($1,1,$2,'[0,0]','[0,1]','{}')`, [room.id, a])
  })
  await db.query('update rooms set updated_at = now() where id = $1', [room.id])
  const { rows } = await db.query<any>('select * from match_stats.match_history')
  assert.equal(rows.length, 1)
  const log = rows[0]
  assert.equal(log.match_type, 'PVP')
  assert.equal(log.game_version, '3.0.4')
  assert.equal(log.winner, 'P1')
  assert.equal(log.player_one_area, 29)
  assert.equal(Number(log.duration_seconds), 25)
  assert.deepEqual([log.total_moves, log.player_one_moves, log.player_two_moves], [1, 1, 0])
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(db.transaction(async tx => {
      await tx.exec(`set local role ${role}`)
      await tx.exec('select * from match_stats.match_history')
    }), /permission denied/)
  }
})

test('tempo esgotado sem jogadas registra vitória de P2', async t => {
  const { db, rpc } = await database()
  t.after(() => db.close())
  const [a, b] = users
  await db.query(`insert into rooms(player_one_id, player_two_id, created_at)
    values ($1,$2,now() - interval '184 seconds')`, [a, b])
  await rpc(a, 'sync_room', { id: null })
  const result = await db.query(`select winner, end_reason, total_moves, player_one_time_ms::int
    from match_stats.match_history`)
  assert.deepEqual(result.rows, [{ winner: 'P2', end_reason: 'timeout', total_moves: 0, player_one_time_ms: 0 }])
})
