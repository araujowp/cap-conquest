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

-- Funções RPC: o cliente nunca escreve diretamente nas tabelas. Todas as
-- funções abaixo usam o relógio do PostgreSQL e validam auth.uid().
create or replace function public.process_matchmaking()
returns table (room_id uuid, player_one_id uuid, player_two_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ids uuid[];
  v_players uuid[];
  v_room_id uuid;
begin
  select array_agg(q.id order by q.joined_at), array_agg(q.player_id order by q.joined_at)
    into v_ids, v_players
  from (
    select id, player_id, joined_at
    from public.matchmaking_queue
    where status = 'waiting'
      and last_seen_at >= now() - interval '15 seconds'
    order by joined_at
    for update skip locked
    limit 2
  ) q;

  if coalesce(array_length(v_ids, 1), 0) < 2 then
    return;
  end if;

  insert into public.rooms (player_one_id, player_two_id, status)
  values (v_players[1], v_players[2], 'countdown')
  returning id into v_room_id;

  update public.matchmaking_queue
     set status = 'matched', room_id = v_room_id, updated_at = now()
   where id = any(v_ids);

  return query select v_room_id, v_players[1], v_players[2];
end;
$$;

create or replace function public.join_matchmaking()
returns table (queue_id uuid, room_id uuid, queue_status public.matchmaking_status)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_queue_id uuid;
  v_room_id uuid;
  v_status public.matchmaking_status;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  select id, room_id, status into v_queue_id, v_room_id, v_status
  from public.matchmaking_queue
  where player_id = auth.uid() and status in ('waiting', 'matched')
  order by created_at desc
  limit 1
  for update;

  if v_queue_id is null then
    insert into public.matchmaking_queue (player_id)
    values (auth.uid())
    returning id, room_id, status into v_queue_id, v_room_id, v_status;
  elsif v_status = 'waiting' then
    update public.matchmaking_queue
       set last_seen_at = now(), updated_at = now()
     where id = v_queue_id;
  end if;

  perform public.process_matchmaking();

  select q.room_id, q.status into v_room_id, v_status
  from public.matchmaking_queue q where q.id = v_queue_id;
  return query select v_queue_id, v_room_id, v_status;
end;
$$;

create or replace function public.cancel_matchmaking()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  update public.matchmaking_queue
     set status = 'cancelled', updated_at = now()
   where player_id = auth.uid() and status = 'waiting';
end;
$$;

create or replace function public.keep_matchmaking_alive()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.matchmaking_queue
     set last_seen_at = now(), updated_at = now()
   where player_id = auth.uid() and status = 'waiting';
end;
$$;

create or replace function public.start_room(p_room_id uuid)
returns public.rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.rooms;
begin
  select * into v_room from public.rooms
  where id = p_room_id
    and (player_one_id = auth.uid() or player_two_id = auth.uid())
  for update;

  if not found then raise exception using errcode = '42501', message = 'Room access denied'; end if;
  if v_room.status <> 'countdown' then return v_room; end if;
  if now() < v_room.created_at + interval '3 seconds' then
    raise exception using errcode = '22023', message = 'Countdown has not finished';
  end if;

  update public.rooms
     set status = 'active', started_at = coalesce(started_at, now()),
         current_player_id = player_one_id, turn_started_at = now(),
         turn_deadline = now() + make_interval(secs => player_one_time_ms / 1000.0)
   where id = p_room_id
   returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.claim_timeout(p_room_id uuid)
returns public.rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.rooms;
  v_loser uuid;
begin
  select * into v_room from public.rooms
  where id = p_room_id
    and (player_one_id = auth.uid() or player_two_id = auth.uid())
  for update;
  if not found then raise exception using errcode = '42501', message = 'Room access denied'; end if;
  if v_room.status <> 'active' or v_room.turn_deadline is null or now() < v_room.turn_deadline then
    return v_room;
  end if;

  v_loser := v_room.current_player_id;
  update public.rooms
     set status = 'finished', winner_id = case when v_loser = player_one_id then player_two_id else player_one_id end,
         end_reason = 'timeout', finished_at = now(),
         player_one_time_ms = case when v_loser = player_one_id then 0 else player_one_time_ms end,
         player_two_time_ms = case when v_loser = player_two_id then 0 else player_two_time_ms end,
         turn_deadline = null
   where id = p_room_id
   returning * into v_room;
  return v_room;
end;
$$;

-- Registra uma aresta e troca a vez. O payload do tabuleiro não é aceito do
-- cliente: áreas, bloqueios e pontuação devem ser produzidos pelo motor
-- autoritativo antes de chamar esta operação (ou por uma Edge Function).
create or replace function public.submit_move(
  p_room_id uuid,
  p_from jsonb,
  p_to jsonb
)
returns public.rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.rooms;
  v_move_number integer;
  v_elapsed bigint;
  v_edge jsonb;
  v_from_r integer;
  v_from_c integer;
  v_to_r integer;
  v_to_c integer;
begin
  select * into v_room from public.rooms
  where id = p_room_id
    and (player_one_id = auth.uid() or player_two_id = auth.uid())
  for update;
  if not found then raise exception using errcode = '42501', message = 'Room access denied'; end if;
  if v_room.status <> 'active' or v_room.current_player_id <> auth.uid() then
    raise exception using errcode = '22023', message = 'It is not your turn';
  end if;
  if v_room.turn_deadline is null or now() >= v_room.turn_deadline then
    raise exception using errcode = '22023', message = 'Turn expired; claim timeout first';
  end if;
  if jsonb_typeof(p_from) <> 'array' or jsonb_typeof(p_to) <> 'array'
     or jsonb_array_length(p_from) <> 2 or jsonb_array_length(p_to) <> 2 then
    raise exception using errcode = '22023', message = 'Invalid point';
  end if;

  v_from_r := (p_from->>0)::integer; v_from_c := (p_from->>1)::integer;
  v_to_r := (p_to->>0)::integer; v_to_c := (p_to->>1)::integer;
  if v_from_r not between 0 and 6 or v_to_r not between 0 and 6
     or v_from_c not between 0 and 8 or v_to_c not between 0 and 8
     or abs(v_from_r - v_to_r) + abs(v_from_c - v_to_c) <> 1 then
    raise exception using errcode = '22023', message = 'Only adjacent horizontal or vertical moves are allowed';
  end if;

  v_edge := case when (v_from_r * 9 + v_from_c) < (v_to_r * 9 + v_to_c)
           then jsonb_build_array(p_from, p_to) else jsonb_build_array(p_to, p_from) end;
  if v_room.board_state->'edges' @> jsonb_build_array(v_edge) then
    raise exception using errcode = '23505', message = 'Connection already exists';
  end if;
  if v_room.board_state->'blockedPoints' @> jsonb_build_array(p_from)
     or v_room.board_state->'blockedPoints' @> jsonb_build_array(p_to) then
    raise exception using errcode = '22023', message = 'Point is blocked';
  end if;

  v_move_number := (select count(*) + 1 from public.moves where room_id = p_room_id);
  v_elapsed := greatest(0, floor(extract(epoch from (now() - v_room.turn_started_at)) * 1000)::bigint);
  update public.rooms
     set board_state = jsonb_set(board_state, '{edges}', coalesce(board_state->'edges', '[]'::jsonb) || jsonb_build_array(v_edge)),
         player_one_time_ms = case when current_player_id = player_one_id then greatest(0, player_one_time_ms - v_elapsed) else player_one_time_ms end,
         player_two_time_ms = case when current_player_id = player_two_id then greatest(0, player_two_time_ms - v_elapsed) else player_two_time_ms end,
         current_player_id = case when current_player_id = player_one_id then player_two_id else player_one_id end,
         turn_started_at = now(),
         turn_deadline = now() + make_interval(secs => (case when current_player_id = player_one_id then player_two_time_ms else player_one_time_ms end) / 1000.0)
   where id = p_room_id
   returning * into v_room;

  insert into public.moves (room_id, move_number, player_id, from_point, to_point, resulting_board_state)
  values (p_room_id, v_move_number, auth.uid(), p_from, p_to, v_room.board_state);
  return v_room;
end;
$$;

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

revoke all on function public.process_matchmaking() from public, anon, authenticated;
revoke all on function public.join_matchmaking() from public, anon, authenticated;
revoke all on function public.cancel_matchmaking() from public, anon, authenticated;
revoke all on function public.keep_matchmaking_alive() from public, anon, authenticated;
revoke all on function public.start_room(uuid) from public, anon, authenticated;
revoke all on function public.claim_timeout(uuid) from public, anon, authenticated;
revoke all on function public.submit_move(uuid, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.process_matchmaking() to authenticated;
grant execute on function public.join_matchmaking() to authenticated;
grant execute on function public.cancel_matchmaking() to authenticated;
grant execute on function public.keep_matchmaking_alive() to authenticated;
grant execute on function public.start_room(uuid) to authenticated;
grant execute on function public.claim_timeout(uuid) to authenticated;
grant execute on function public.submit_move(uuid, jsonb, jsonb) to authenticated;

