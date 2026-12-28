import { createWorker } from './worker.ts'

const url = Deno.env.get('SUPABASE_URL')
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const secret = Deno.env.get('CAPBOT_SECRET')
if (!url || !key || !secret) throw new Error('Configuração incompleta do CapBot')

Deno.serve(createWorker(secret, async (job, [from, to]) => {
  const response = await fetch(url + '/rest/v1/rpc/submit_capbot_move', {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      p_room_id: job.room_id, p_move_count: job.move_count,
      p_from: from, p_to: to, p_strategy: job.strategy,
    }),
    signal: AbortSignal.timeout(5000),
  })
  await response.body?.cancel()
  if (!response.ok) throw new Error('Falha no registro da jogada')
}))
