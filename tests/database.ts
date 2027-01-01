import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

export const users = [1, 2, 3].map(n => '00000000-0000-4000-8000-00000000000' + n)

// Substitui somente o contexto de autenticação do Supabase na base em memória.
export async function database() {
  const db = new PGlite()
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub')::uuid
    $$;
    grant usage on schema auth to authenticated;
    insert into auth.users values ${users.map(u => "('" + u + "')").join(',')};
  `)
  const schema = readFileSync('supabase/schema.sql', 'utf8')
  await db.exec(schema.replace('create extension if not exists pgcrypto;', ''))
  await db.exec(readFileSync('supabase/migrations/20261230100000_board_6x7.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/20261230120000_capbot_medium_v2.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/20261230133000_ai_difficulty_choice.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/20261231150000_release_3_5_0.sql', 'utf8'))
  async function rpc(user: string, name: string, params: Record<string, unknown> = {}) {
    const allowed = ['join_matchmaking','join_ai_match','cancel_matchmaking','sync_room','submit_move','resign_room']
    if (!allowed.includes(name) || !users.includes(user)) throw new Error('RPC inválida')
    return db.transaction(async tx => {
      await tx.exec(`set local role authenticated; set local request.jwt.claim.sub = '${user}'`)
      const args = Object.values(params).map((_, i) => '$' + (i + 1)).join(',')
      const values = Object.values(params).map(v => Array.isArray(v) ? JSON.stringify(v) : v)
      const query = `select * from public.${name}(${args})`
      const { rows } = await tx.query<any>(query, values)
      if (name === 'join_matchmaking') return rows
      if (name === 'join_ai_match') return rows[0].join_ai_match
      if (name === 'sync_room') return rows[0].sync_room
      return JSON.parse(JSON.stringify(rows[0]))
    })
  }
  return { db, rpc }
}
