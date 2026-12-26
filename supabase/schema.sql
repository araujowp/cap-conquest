-- Cap Conquest - schema inicial do Supabase
-- Execute este arquivo no SQL Editor do projeto Supabase.

create extension if not exists pgcrypto;

create type public.matchmaking_status as enum ('waiting', 'matched', 'cancelled');
create type public.room_status as enum ('countdown', 'active', 'finished', 'cancelled');

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  player_one_id uuid not null references auth.users(id) on delete restrict,
  player_two_id uuid references auth.users(id) on delete restrict,
  status public.room_status not null default 'countdown',
  board_state jsonb not null default jsonb_build_object(
    'rows', 7,
    'columns', 9,
    'edges', '[]'::jsonb,
    'blockedPoints', '[]'::jsonb,
    'regions', '[]'::jsonb
  ),
  -- Pontuação derivada e mantida pelo servidor/RPC.
  score_one jsonb not null default jsonb_build_object('largestArea', 0, 'totalArea', 0),
  score_two jsonb not null default jsonb_build_object('largestArea', 0, 'totalArea', 0),
  current_player_id uuid references auth.users(id) on delete restrict,
  -- Os relógios são armazenados em milissegundos para evitar perda de precisão.
  player_one_time_ms bigint not null default 60000 check (player_one_time_ms >= 0),
  player_two_time_ms bigint not null default 60000 check (player_two_time_ms >= 0),
  turn_started_at timestamptz,
  turn_deadline timestamptz,
  winner_id uuid references auth.users(id) on delete restrict,
  end_reason text check (end_reason in ('score', 'timeout', 'draw', 'cancelled')),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (player_one_id <> player_two_id),
  check (current_player_id is null or current_player_id in (player_one_id, player_two_id)),
  check (winner_id is null or winner_id in (player_one_id, player_two_id))
);

create table public.matchmaking_queue (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references auth.users(id) on delete cascade,
  status public.matchmaking_status not null default 'waiting',
  room_id uuid references public.rooms(id) on delete set null,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'matched') = (room_id is not null))
);

create table public.moves (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  move_number integer not null check (move_number > 0),
  player_id uuid not null references auth.users(id) on delete restrict,
  -- Pontos codificados como [linha, coluna], ambos iniciando em zero.
  from_point jsonb not null,
  to_point jsonb not null,
  -- Resultado calculado pelo motor de regras no servidor.
  captured_regions jsonb not null default '[]'::jsonb,
  resulting_board_state jsonb not null,
  created_at timestamptz not null default now(),
  unique (room_id, move_number),
  check (jsonb_typeof(from_point) = 'array'),
  check (jsonb_typeof(to_point) = 'array'),
  check (jsonb_typeof(resulting_board_state) = 'object')
);

create unique index matchmaking_one_active_entry_per_player
  on public.matchmaking_queue (player_id)
  where status = 'waiting';

create index matchmaking_waiting_order_idx
  on public.matchmaking_queue (joined_at)
  where status = 'waiting';

create index matchmaking_player_idx
  on public.matchmaking_queue (player_id, created_at desc);

create index rooms_players_idx
  on public.rooms (player_one_id, player_two_id);

create index rooms_status_idx
  on public.rooms (status, updated_at desc);

create index moves_room_order_idx
  on public.moves (room_id, move_number);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger matchmaking_queue_set_updated_at
before update on public.matchmaking_queue
for each row execute function public.set_updated_at();

create trigger rooms_set_updated_at
before update on public.rooms
for each row execute function public.set_updated_at();

alter table public.matchmaking_queue enable row level security;
alter table public.rooms enable row level security;
alter table public.moves enable row level security;

-- O cliente pode consultar apenas sua fila e salas das quais participa.
create policy "queue participants can read own entries"
  on public.matchmaking_queue for select
  to authenticated
  using (player_id = auth.uid());

create policy "room participants can read rooms"
  on public.rooms for select
  to authenticated
  using (player_one_id = auth.uid() or player_two_id = auth.uid());

create policy "room participants can read moves"
  on public.moves for select
  to authenticated
  using (
    exists (
      select 1
      from public.rooms r
      where r.id = moves.room_id
        and (r.player_one_id = auth.uid() or r.player_two_id = auth.uid())
    )
  );

-- Não há INSERT/UPDATE/DELETE direto para usuários autenticados.
-- A fila, o pareamento, o relógio e as jogadas devem passar por RPCs
-- SECURITY DEFINER ou Edge Functions com validação transacional no servidor.

revoke all on public.matchmaking_queue from anon, authenticated;
revoke all on public.rooms from anon, authenticated;
revoke all on public.moves from anon, authenticated;

grant select on public.matchmaking_queue to authenticated;
grant select on public.rooms to authenticated;
grant select on public.moves to authenticated;

