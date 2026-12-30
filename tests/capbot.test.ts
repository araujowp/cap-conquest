import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyBoard, invalidMove, play } from '../src/game/rules.ts'
import type { Edge, Point } from '../src/types/game.ts'
import { chooseMove } from '../supabase/functions/capbot/strategy.ts'
import { createWorker } from '../supabase/functions/capbot/worker.ts'
import { database, users } from './database.ts'

test('nível médio prioriza a maior área e evita entregar uma captura', () => {
  const path: Point[] = [[0,0],[0,1],[1,1],[1,0]]
  let board = emptyBoard()
  for (let i = 1; i < path.length; i++) board = play(board, path[i-1], path[i], 'a').board
  assert.deepEqual(chooseMove(board, 'medium', () => 0), [[0,0],[1,0]])
  const big: Point[] = [[3,0],[3,1],[3,2],[4,2],[4,1],[4,0]]
  for (let i = 1; i < big.length; i++) board = play(board, big[i-1], big[i], 'b').board
  assert.deepEqual(chooseMove(board, 'medium', () => 0), [[3,0],[4,0]])
  assert.deepEqual(chooseMove(board, 'medium0', () => 0.499), [[3,0],[4,0]])
  const smaller = chooseMove(board, 'medium0', () => 0.5)!
  assert.equal(play(board, ...smaller, 'bot').board.regions.at(-1)?.cells.length, 1)
  const start = play(play(emptyBoard(), [0,0], [0,1], 'a').board, [0,1], [1,1], 'b').board
  const selected = chooseMove(start, 'medium', () => 0.5)!
  assert.equal(invalidMove(start, ...selected), null)
})

test('faixas de risco dos quatro perfis em 100 sorteios controlados', () => {
  const board = play(play(emptyBoard(), [0,0], [0,1], 'a').board, [0,1], [1,1], 'b').board
  // O primeiro lance livre tem risco 1. O primeiro seguro começa em (0,1).
  for (const [level, expected] of [['easy',75],['medium0',50],['medium',15],['hard',0]] as const) {
    let risky = 0
    for (let i = 0; i < 100; i++) {
      const draws = [i / 100, 0]
      const edge = chooseMove(board, level, () => draws.shift()!)!
      if (edge[0][0] === 0 && edge[0][1] === 0) risky++
    }
    assert.equal(risky, expected, level)
  }
  const at = (roll: number) => {
    const draws = [roll, 0.5]
    return chooseMove(board, 'medium0', () => draws.shift()!)
  }
  assert.deepEqual(at(0.50), [[1,0],[1,1]])
  assert.deepEqual(at(0.899), [[1,0],[1,1]])
  assert.notDeepEqual(at(0.90), [[1,0],[1,1]])
})

test('quatro níveis completam tabuleiros sem conexões inválidas', () => {
  for (const level of ['easy','medium0','medium','hard'] as const) {
    let board = emptyBoard()
    let seed = 71
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
    for (let i = 0; i < 110; i++) {
      const edge = chooseMove(board, level, random)
      assert.ok(edge)
      assert.equal(invalidMove(board, ...edge), null)
      const result = play(board, ...edge, 'bot')
      board = result.board
      if (result.finished) break
    }
    assert.equal(board.regions.flatMap(r => r.cells).length, 29)
    assert.equal(chooseMove(board, level), null)
  }
})

test('fila, acionamento, repetição, captura, relatório privado e desconexão', async t => {
  const { db, rpc } = await database()
  t.after(() => db.close())
  const [human, second] = users
  const join = async (user = human) => (await rpc(user, 'join_matchmaking'))[0].room_id
  const sync = async () => (await rpc(human, 'sync_room')).room
  const wait = (seconds = 3) => db.query(
    "update matchmaking_queue set joined_at = now() - make_interval(secs => $1) where status = 'waiting'",
    [seconds],
  )
  // Dublês do Vault e do transporte assíncrono. O conteúdo do POST segue até o worker real.
  await db.exec(`
    create schema vault;
    create table vault.decrypted_secrets(name text, decrypted_secret text);
    insert into vault.decrypted_secrets values ('capbot_url','local'),('capbot_secret','test');
    create schema net;
    create table net.jobs(id serial, payload jsonb, headers jsonb);
    create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int)
      returns int language sql as $$ insert into net.jobs(payload,headers) values ($2,$3) returning id $$;
    update capbot.settings set enabled = true;
  `)
  assert.equal(await join(), null)
  await wait()
  assert.ok(await join(second))
  const pvp = await sync()
  assert.equal(pvp.player_two_id, second)
  await rpc(human, 'resign_room', { id: pvp.id })
  assert.equal(await join(), null)
  await wait(2)
  assert.equal(await join(), null)
  await wait()
  await db.exec("update matchmaking_queue set last_seen_at = now() - interval '16 seconds' where status = 'waiting'")
  assert.equal(await join(), null)
  await wait()
  const id = await join()
  assert.ok(id)
  assert.equal(await join(), id)
  assert.equal((await sync()).status, 'countdown')
  await db.exec("update rooms set created_at = now() - interval '4 seconds' where status = 'countdown'")
  await db.exec('select capbot.tick()')
  const humanMove = (from: Point, to: Point) => rpc(human, 'submit_move', { id, from, to })
  const botMove = (count: number, [a,b]: Edge, roomId = id) => db.transaction(async tx => {
    await tx.exec('set local role service_role')
    return (await tx.query("select submit_capbot_move($1,$2,$3,$4,'v3') as ok",
      [roomId, count, JSON.stringify(a), JSON.stringify(b)])).rows[0].ok
  })
  await humanMove([0,0],[1,0])
  await assert.rejects(humanMove([1,0],[1,1]), /not your turn/)
  assert.equal(await botMove(1, [[1,0],[1,1]]), true)
  await humanMove([1,1],[0,1])
  const before = await sync()
  await db.exec("update capbot.games set dispatched_at = now() - interval '15 seconds'; select capbot.tick()")
  const jobs = (await db.query<any>('select * from net.jobs order by id')).rows
  assert.equal(jobs.length, 3)
  const { payload, headers } = jobs[2]
  assert.equal(payload.difficulty, 'medium0')
  assert.equal(payload.strategy, 'v3')
  assert.equal(payload.room_id, id)
  const applied: unknown[] = []
  const worker = createWorker('test', async (job, edge) => {
    applied.push(await botMove(job.move_count, edge))
  }, async () => {})
  const post = (h: HeadersInit) => worker(new Request('https://local', {
    method: 'POST', headers: h, body: JSON.stringify(payload),
  }))
  assert.equal((await post({})).status, 401)
  assert.equal((await post(headers)).status, 204)
  assert.equal((await post(headers)).status, 204)
  assert.deepEqual(applied, [true, false])
  const captured = await sync()
  assert.equal(captured.score_two.largestArea, 1)
  assert.equal(captured.turn_deadline, before.turn_deadline)
  assert.equal(captured.current_player_id, captured.player_two_id)
  assert.equal((await db.query('select * from net.jobs')).rows.length, 4)
  await rpc(human, 'resign_room', { id })
  const history = await db.query(
    'select match_type, bot_difficulty, winner, end_reason, total_moves from match_stats.match_history where room_id = $1',
    [id])
  assert.deepEqual(history.rows, [{
    match_type: 'BOT', bot_difficulty: 'medium0', winner: 'P2', end_reason: 'resignation', total_moves: 4,
  }])
  assert.equal(await botMove(4, [[2,0],[2,1]]), false)
  const summary = (await db.query<any>('select * from capbot.performance')).rows[0]
  assert.equal(Number(summary.games), 1)
  assert.equal(Number(summary.resignations), 1)
  assert.equal(Number(summary.bot_wins), 1)
  assert.equal(summary.board_win_pct, null)
  for (const query of ['select * from capbot.results', 'select submit_capbot_move(null,0,null,null,null)']) {
    await assert.rejects(db.transaction(async tx => {
      await tx.exec('set local role authenticated')
      await tx.exec(query)
    }), /permission denied/)
  }
  await db.exec("update capbot.settings set difficulty = 'hard'")
  assert.equal(await join(), null)
  await wait()
  const next = await join()
  assert.notEqual(next, id)
  await db.exec("update rooms set created_at = now() - interval '185 seconds' where status = 'countdown'; select capbot.tick()")
  assert.equal((await sync()).end_reason, 'timeout')
  assert.equal(await sync(), null)
  assert.equal((await db.query('select * from capbot.performance')).rows.length, 2)

  // Fechamento do perímetro inteiro. Só o tabuleiro completo entra no indicador de estratégia.
  await db.exec("update capbot.settings set difficulty = 'medium'")
  assert.equal(await join(), null)
  await wait()
  const scored = await join()
  await db.exec("update rooms set created_at = now() - interval '4 seconds' where status = 'countdown'")
  const path: Point[] = []
  for (let x = 0; x < 6; x++) path.push([x,0])
  for (let y = 1; y < 7; y++) path.push([5,y])
  for (let x = 4; x >= 0; x--) path.push([x,6])
  for (let y = 5; y >= 0; y--) path.push([0,y])
  for (let i = 1; i < path.length; i++) {
    const [from, to] = [path[i-1],path[i]]
    if (i % 2) await rpc(human, 'submit_move', { id: scored, from, to })
    else assert.equal(await botMove(i - 1, [from, to], scored), true)
  }
  const stats = (await db.query<any>("select * from capbot.performance where difficulty = 'medium'")).rows[0]
  assert.equal(Number(stats.completed_boards), 1)
  assert.equal(Number(stats.board_win_pct), 100)
  assert.equal(Number(stats.avg_bot_largest), 29)
  await assert.rejects(rpc(human, 'join_ai_match', { level: 'invalid' }), /Invalid AI/)
  for (const difficulty of ['easy','medium0','medium','hard']) {
    const room = await rpc(human, 'join_ai_match', { difficulty })
    assert.equal(await rpc(human, 'join_ai_match', { difficulty }), room)
    assert.deepEqual((await db.query('select difficulty, strategy from capbot.games where room_id=$1', [room])).rows,
      [{ difficulty, strategy: 'v3' }])
    await rpc(human, 'resign_room', { id: room })
  }
})
