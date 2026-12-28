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
  player_one_time_ms bigint not null default 120000 check (player_one_time_ms >= 0),
  player_two_time_ms bigint not null default 120000 check (player_two_time_ms >= 0),
  turn_started_at timestamptz,
  turn_deadline timestamptz,
  winner_id uuid references auth.users(id) on delete restrict,
  end_reason text check (end_reason in ('score', 'timeout', 'draw', 'resignation', 'cancelled')),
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

-- Funções RPC: o cliente nunca escreve diretamente nas tabelas.
-- As funções abaixo usam o relógio do PostgreSQL e validam auth.uid().
-- O cliente pode usar Supabase Auth anônimo, sem cadastro ou senha. A sessão
-- anônima ainda fornece um UUID real em auth.users para RLS e matchmaking.
create or replace function public.process_matchmaking()
returns table (room_id uuid, player_one_id uuid, player_two_id uuid)
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_ids uuid[];
  v_players uuid[];
  v_room_id uuid;
begin
  select array_agg(q.id order by q.joined_at, q.id), array_agg(q.player_id order by q.joined_at, q.id)
    into v_ids, v_players
  from (
    select id, player_id, joined_at
    from public.matchmaking_queue
    where status = 'waiting'
      and last_seen_at >= now() - interval '15 seconds'
    order by joined_at, id
    for update skip locked
    limit 2
  ) q;

  if coalesce(array_length(v_ids, 1), 0) < 2 then
    return;
  end if;

  insert into public.rooms (player_one_id, player_two_id, status, created_at)
  values (v_players[1], v_players[2], 'countdown', clock_timestamp())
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
set search_path = pg_catalog
as $$
declare
  v_queue_id uuid;
  v_room_id uuid;
  v_status public.matchmaking_status;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;


  -- Serializa as tentativas do mesmo usuário (inclusive em várias abas).
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select r.id into v_room_id from public.rooms r
  where auth.uid() in (r.player_one_id, r.player_two_id)
    and r.status in ('countdown','active')
  order by r.created_at desc limit 1;
  if found then
    return query select null::uuid, v_room_id, 'matched'::public.matchmaking_status;
    return;
  end if;

  select q.id, q.status into v_queue_id, v_status
  from public.matchmaking_queue q
  where q.player_id = auth.uid() and q.status in ('waiting','matched')
  order by q.created_at desc, q.id desc limit 1 for update;
  -- A fila pode ter sido pareada enquanto aguardávamos o bloqueio.
  if v_status = 'matched' then
    select r.id into v_room_id from public.matchmaking_queue q
      join public.rooms r on r.id = q.room_id
      where q.id = v_queue_id and r.status in ('countdown','active');
    if found then
      return query select v_queue_id, v_room_id, v_status;
      return;
    end if;
    v_queue_id := null;
  end if;

  if v_queue_id is null then
    insert into public.matchmaking_queue as q (player_id)
    values (auth.uid())
    returning q.id, q.room_id, q.status into v_queue_id, v_room_id, v_status;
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
set search_path = pg_catalog
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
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

create or replace function public.claim_timeout(p_room_id uuid)
returns public.rooms
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_room public.rooms;
  v_loser uuid;
  v_now timestamptz;
  v_start timestamptz;
begin
  select * into v_room from public.rooms
  where id = p_room_id
    and (player_one_id = auth.uid() or player_two_id = auth.uid())
  for update;
  if not found then raise exception using errcode = '42501', message = 'Room access denied'; end if;
  v_now := clock_timestamp();
  v_start := v_room.created_at + interval '3 seconds';
  -- O prazo independe da primeira consulta após a contagem.
  if v_room.status = 'countdown' and v_now >= v_start then
    update public.rooms
       set status = 'active', started_at = v_start,
           current_player_id = player_one_id, turn_started_at = v_start,
           turn_deadline = v_start + player_one_time_ms * interval '1 millisecond'
     where id = p_room_id returning * into v_room;
  end if;
  if v_room.status <> 'active' or v_room.turn_deadline is null or v_now < v_room.turn_deadline then
    return v_room;
  end if;

  v_loser := v_room.current_player_id;
  update public.rooms
     set status = 'finished', winner_id = case when v_loser = player_one_id then player_two_id else player_one_id end,
         end_reason = 'timeout', finished_at = v_room.turn_deadline,
         current_player_id = null, turn_started_at = null,
         player_one_time_ms = case when v_loser = player_one_id then 0 else player_one_time_ms end,
         player_two_time_ms = case when v_loser = player_two_id then 0 else player_two_time_ms end,
         turn_deadline = null
   where id = p_room_id
   returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.start_room(p_room_id uuid)
returns public.rooms
language sql security definer
set search_path = pg_catalog
as $$
  select public.claim_timeout(p_room_id);
$$;

-- Consulta autenticada, início e timeout na mesma transação.
create or replace function public.sync_room(p_room_id uuid default null)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_room public.rooms;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_room_id is null then
    select r.id into p_room_id from public.rooms r
      where auth.uid() in (r.player_one_id, r.player_two_id)
        and r.status in ('countdown','active')
      order by r.created_at desc limit 1;
  end if;
  if p_room_id is not null then
    v_room := public.claim_timeout(p_room_id);
  end if;
  return jsonb_build_object('room', case when v_room.id is not null then to_jsonb(v_room) end,
                            'server_now', clock_timestamp());
end;
$$;

-- Células (linha * 8 + coluna) alcançáveis do exterior sem cruzar linhas.
-- Cada célula do tabuleiro 6 x 8 tem quatro possíveis passagens.
create or replace function public.open_cells(p_edges jsonb)
returns integer[]
language sql immutable
set search_path = pg_catalog
as $$
  with recursive passages as (
    select r * 8 + c as cell, side.neighbor
    from generate_series(0, 5) as rows_(r)
    cross join generate_series(0, 7) as cols_(c)
    cross join lateral (values
      (case when r > 0 then (r-1)*8+c end, r,c,r,c+1),
      (case when r < 5 then (r+1)*8+c end, r+1,c,r+1,c+1),
      (case when c > 0 then r*8+c-1 end, r,c,r+1,c),
      (case when c < 7 then r*8+c+1 end, r,c+1,r+1,c+1)
    ) as side(neighbor,r1,c1,r2,c2)
    where not exists (
      select 1 from jsonb_array_elements(p_edges) as drawn(edge)
      where edge = to_jsonb(array[[r1,c1],[r2,c2]])
    )
  ), reachable(cell) as (
    select cell from passages where neighbor is null
    union
    select p.cell from passages p join reachable a on p.neighbor = a.cell
  )
  select array(select cell from reachable order by cell);
$$;

revoke all on function public.open_cells(jsonb) from public, anon, authenticated;

-- Sair voluntariamente encerra a partida como desistência.
create or replace function public.resign_room(p_room_id uuid)
returns public.rooms
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_room public.rooms;
  v_winner uuid;
begin
  v_room := public.claim_timeout(p_room_id);
  if v_room.status not in ('countdown', 'active') then return v_room; end if;
  v_winner := case when auth.uid() = v_room.player_one_id then v_room.player_two_id else v_room.player_one_id end;
  update public.rooms
     set status = 'finished', winner_id = v_winner, end_reason = 'resignation',
         finished_at = clock_timestamp(), current_player_id = null,
         player_one_time_ms = case when current_player_id = player_one_id then
           greatest(0, ceil(extract(epoch from (turn_deadline - clock_timestamp())) * 1000))
           else player_one_time_ms end,
         player_two_time_ms = case when current_player_id = player_two_id then
           greatest(0, ceil(extract(epoch from (turn_deadline - clock_timestamp())) * 1000))
           else player_two_time_ms end,
         turn_started_at = null, turn_deadline = null
   where id = p_room_id returning * into v_room;
  return v_room;
end;
$$;

-- Uma captura mantém o prazo original até a primeira jogada sem captura.
create or replace function public.submit_move(
  p_room_id uuid,
  p_from jsonb,
  p_to jsonb
)
returns public.rooms
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_room public.rooms;
  v_move_number integer;
  v_now timestamptz;
  v_edges jsonb;
  v_before integer[];
  v_after integer[];
  v_cells integer[];
  v_size integer;
  v_regions jsonb := '[]';
  v_score jsonb;
  v_r integer;
  v_c integer;
  v_edge jsonb;
  v_from_r integer;
  v_from_c integer;
  v_to_r integer;
  v_to_c integer;
begin
  v_room := public.claim_timeout(p_room_id);
  if v_room.status = 'finished' then return v_room; end if;
  if v_room.status <> 'active' or v_room.current_player_id is distinct from auth.uid() then
    raise exception using errcode = '22023', message = 'It is not your turn';
  end if;
  v_now := clock_timestamp();
  if v_room.turn_deadline is null or v_now >= v_room.turn_deadline then
    return public.claim_timeout(p_room_id);
  end if;
  if p_from is null or p_to is null or jsonb_typeof(p_from) <> 'array' or jsonb_typeof(p_to) <> 'array'
     or jsonb_array_length(p_from) <> 2 or jsonb_array_length(p_to) <> 2 then
    raise exception using errcode = '22023', message = 'Invalid point';
  end if;

  v_from_r := (p_from->>0)::integer; v_from_c := (p_from->>1)::integer;
  v_to_r := (p_to->>0)::integer; v_to_c := (p_to->>1)::integer;
  if v_from_r is null or v_to_r is null or v_from_c is null or v_to_c is null
     or v_from_r not between 0 and 6 or v_to_r not between 0 and 6
     or v_from_c not between 0 and 8 or v_to_c not between 0 and 8
     or abs(v_from_r - v_to_r) + abs(v_from_c - v_to_c) <> 1 then
    raise exception using errcode = '22023', message = 'Only adjacent horizontal or vertical moves are allowed';
  end if;

  p_from := jsonb_build_array(v_from_r, v_from_c);
  p_to := jsonb_build_array(v_to_r, v_to_c);
  v_r := least(v_from_r, v_to_r);
  v_c := least(v_from_c, v_to_c);
  v_edge := case when v_from_r > v_to_r or v_from_c > v_to_c
                 then jsonb_build_array(p_to, p_from) else jsonb_build_array(p_from, p_to) end;
  v_edges := v_room.board_state->'edges';
  if exists (select 1 from jsonb_array_elements(v_edges) as e(edge) where edge = v_edge) then
    raise exception using errcode = '23505', message = 'Connection already exists';
  end if;

  -- Uma linha interna não encosta em nenhuma célula aberta.
  v_before := public.open_cells(v_edges);
  if not (v_before && case when v_from_r = v_to_r then
      array[(v_r-1)*8+v_c, v_r*8+v_c]
    else
      array[case when v_c > 0 then v_r*8+v_c-1 end, case when v_c < 8 then v_r*8+v_c end]
    end) or exists (
      select 1 from jsonb_array_elements(v_room.board_state->'blockedPoints') as b(point)
      where point in (p_from, p_to)
    ) then
    raise exception using errcode = '22023', message = 'Connection is blocked';
  end if;

  v_edges := v_edges || jsonb_build_array(v_edge);
  v_room.board_state := jsonb_set(v_room.board_state, '{edges}', v_edges);
  -- A lista paralela mantém a cor de cada linha após recarregar.
  v_room.board_state := jsonb_set(v_room.board_state, '{edgeOwners}',
    coalesce(v_room.board_state->'edgeOwners', (
      select coalesce(jsonb_agg(m.player_id order by m.move_number), '[]'::jsonb)
        from public.moves m where m.room_id = p_room_id
    )) || jsonb_build_array(auth.uid()));
  v_after := public.open_cells(v_edges);
  v_cells := array(select id from unnest(v_before) as cells(id) where not (id = any(v_after)));
  v_size := cardinality(v_cells);
  if v_size > 0 then
    v_regions := jsonb_build_array(jsonb_build_object('playerId', auth.uid(), 'cells', v_cells));
    v_room.board_state := jsonb_set(v_room.board_state, '{regions}',
      (v_room.board_state->'regions') || v_regions);
    -- Um ponto interno não toca nenhuma célula ainda aberta.
    v_room.board_state := jsonb_set(v_room.board_state, '{blockedPoints}', (
      select coalesce(jsonb_agg(jsonb_build_array(r,c) order by r,c), '[]'::jsonb)
      from generate_series(1,5) as rows_(r)
      cross join generate_series(1,7) as cols_(c)
      where not (v_after && array[(r-1)*8+c-1, (r-1)*8+c, r*8+c-1, r*8+c])
    ));
    v_score := case when auth.uid() = v_room.player_one_id then v_room.score_one else v_room.score_two end;
    v_score := jsonb_build_object('largestArea', greatest((v_score->>'largestArea')::integer, v_size),
                                  'totalArea', (v_score->>'totalArea')::integer + v_size);
    if auth.uid() = v_room.player_one_id then
      v_room.score_one := v_score;
    else
      v_room.score_two := v_score;
    end if;
  end if;

  if v_size = 0 or cardinality(v_after) = 0 then
    -- Desconta a sequência inteira uma única vez.
    if auth.uid() = v_room.player_one_id then
      v_room.player_one_time_ms := ceil(extract(epoch from (v_room.turn_deadline - v_now)) * 1000);
      v_room.current_player_id := v_room.player_two_id;
      v_room.turn_deadline := v_now + make_interval(secs => v_room.player_two_time_ms / 1000.0);
    else
      v_room.player_two_time_ms := ceil(extract(epoch from (v_room.turn_deadline - v_now)) * 1000);
      v_room.current_player_id := v_room.player_one_id;
      v_room.turn_deadline := v_now + make_interval(secs => v_room.player_one_time_ms / 1000.0);
    end if;
    v_room.turn_started_at := v_now;
  end if;
  if cardinality(v_after) = 0 then
    v_room.status := 'finished';
    v_room.finished_at := v_now;
    v_room.current_player_id := null;
    v_room.turn_started_at := null;
    v_room.turn_deadline := null;
    v_room.winner_id := case
      when v_room.score_one = v_room.score_two then null
      when array[(v_room.score_one->>'largestArea')::int, (v_room.score_one->>'totalArea')::int]
         > array[(v_room.score_two->>'largestArea')::int, (v_room.score_two->>'totalArea')::int]
      then v_room.player_one_id else v_room.player_two_id end;
    v_room.end_reason := case when v_room.winner_id is null then 'draw' else 'score' end;
  end if;

  update public.rooms
     set board_state = v_room.board_state, score_one = v_room.score_one, score_two = v_room.score_two,
         player_one_time_ms = v_room.player_one_time_ms, player_two_time_ms = v_room.player_two_time_ms,
         current_player_id = v_room.current_player_id, turn_started_at = v_room.turn_started_at,
         turn_deadline = v_room.turn_deadline, status = v_room.status, finished_at = v_room.finished_at,
         winner_id = v_room.winner_id, end_reason = v_room.end_reason
   where id = p_room_id returning * into v_room;

  v_move_number := (select count(*) + 1 from public.moves where room_id = p_room_id);
  insert into public.moves (room_id, move_number, player_id, from_point, to_point, captured_regions, resulting_board_state)
  values (p_room_id, v_move_number, auth.uid(), p_from, p_to, v_regions, v_room.board_state);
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

revoke all on function public.join_matchmaking() from public, anon, authenticated;
revoke all on function public.cancel_matchmaking() from public, anon, authenticated;
revoke all on function public.keep_matchmaking_alive() from public, anon, authenticated;
revoke all on function public.start_room(uuid) from public, anon, authenticated;
revoke all on function public.claim_timeout(uuid) from public, anon, authenticated;
revoke all on function public.resign_room(uuid) from public, anon, authenticated;
revoke all on function public.submit_move(uuid, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.join_matchmaking() to authenticated;
grant execute on function public.cancel_matchmaking() to authenticated;
grant execute on function public.keep_matchmaking_alive() to authenticated;
grant execute on function public.start_room(uuid) to authenticated;
grant execute on function public.claim_timeout(uuid) to authenticated;
grant execute on function public.resign_room(uuid) to authenticated;
grant execute on function public.submit_move(uuid, jsonb, jsonb) to authenticated;

revoke all on function public.process_matchmaking() from public, anon, authenticated;
revoke all on function public.sync_room(uuid) from public, anon, authenticated;
grant execute on function public.sync_room(uuid) to authenticated;

create index if not exists rooms_live_one_idx on public.rooms(player_one_id, created_at desc)
  where status in ('countdown','active');
create index if not exists rooms_live_two_idx on public.rooms(player_two_id, created_at desc)
  where status in ('countdown','active');

do $$
begin
  if exists (select from pg_publication where pubname = 'supabase_realtime')
    and not exists (select from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms') then
    alter publication supabase_realtime add table public.rooms;
  end if;
end;
$$;
