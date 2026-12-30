import { supabase } from './supabase'
import type { AiDifficulty, Edge, Room } from '../types/game'

async function rpc<T>(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await supabase().rpc(name, args)
  if (error) throw error
  return data as T
}

export async function findOpponent(difficulty?: AiDifficulty) {
  if (difficulty) return rpc<string>('join_ai_match', { p_difficulty: difficulty })
  const [entry] = await rpc<{ room_id: string | null }[]>('join_matchmaking')
  return entry.room_id
}

export const leaveQueue = () => rpc<void>('cancel_matchmaking')

export async function synchronize(roomId?: string) {
  const start = performance.now()
  const data = await rpc<{ room: Room | null; server_now: string }>('sync_room', {
    p_room_id: roomId ?? null,
  })
  // Aproxima o tempo de retorno da resposta com metade da latência de ida e volta.
  const offset = Date.parse(data.server_now) + (performance.now() - start) / 2 - Date.now()
  return { room: data.room, offset }
}

export function sendMove(id: string, [from, to]: Edge) {
  return rpc<Room>('submit_move', { p_room_id: id, p_from: from, p_to: to })
}

export const resign = (id: string) => rpc<Room>('resign_room', { p_room_id: id })

export function watchRoom(id: string, changed: () => void, ready: (ok: boolean) => void) {
  const db = supabase()
  let closed = false
  const channel = db.channel('room-' + id)
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'rooms', filter: 'id=eq.' + id,
    }, () => { if (!closed) changed() })
    .subscribe(status => {
      if (!closed) ready(status === 'SUBSCRIBED')
    })
  return () => {
    closed = true
    void db.removeChannel(channel)
  }
}

export function explain(error: unknown) {
  const { code, message } = error as { code?: string; message?: string }
  if (code === 'anonymous_provider_disabled' || message?.includes('Anonymous sign-ins')) {
    return 'Ative o acesso anônimo no Supabase Auth.'
  }
  if (code === 'PGRST202' || code === '42P01') return 'Atualize o esquema do jogo no Supabase.'
  if (code === 'over_request_rate_limit') return 'Muitas tentativas. Aguarde um momento.'
  if (message?.startsWith('Configure')) return message
  if (message?.includes('Invalid API key')) return 'Confira a chave pública do Supabase.'
  return 'Não foi possível sincronizar com o servidor.'
}
