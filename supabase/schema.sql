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
    'rows', 6,
    'columns', 7,
    'edges', '[]'::jsonb,
    'blockedPoints', '[]'::jsonb,
    'regions', '[]'::jsonb
  ),
  -- Pontuação derivada e mantida pelo servidor/RPC.
  score_one jsonb not null default jsonb_build_object('largestArea', 0, 'totalArea', 0),
  score_two jsonb not null default jsonb_build_object('largestArea', 0, 'totalArea', 0),
  current_player_id uuid references auth.users(id) on delete restrict,
  -- Os relógios são armazenados em milissegundos para evitar perda de precisão.
  player_one_time_ms bigint not null default 180000 check (player_one_time_ms >= 0),
  player_two_time_ms bigint not null default 180000 check (player_two_time_ms >= 0),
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

-- Oponentes virtuais usam um UUID por sala, sem conta, login ou sessão em auth.users.
create schema capbot;
revoke all on schema capbot from public, anon, authenticated;

create table capbot.settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  wait_seconds integer not null default 3 check (wait_seconds between 1 and 300),
  difficulty text not null default 'medium0' check (difficulty in ('easy','medium0','medium','hard'))
);
insert into capbot.settings default values;

create table capbot.participants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete restrict,
  check (user_id is null or user_id = id)
);

-- Mantém as referências ao Auth dos humanos antes de substituir as FKs comuns.
insert into capbot.participants(id, user_id)
select id, id from (
  select player_one_id as id from public.rooms
  union select player_two_id from public.rooms where player_two_id is not null
  union select player_id from public.moves
) existing;

alter table public.rooms
  drop constraint rooms_player_two_id_fkey,
  drop constraint rooms_current_player_id_fkey,
  drop constraint rooms_winner_id_fkey,
  add foreign key (player_two_id) references capbot.participants(id),
  add foreign key (current_player_id) references capbot.participants(id),
  add foreign key (winner_id) references capbot.participants(id);
alter table public.moves
  drop constraint moves_player_id_fkey,
  add foreign key (player_id) references capbot.participants(id);

create function capbot.register_humans() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  insert into capbot.participants(id,user_id)
    select id,id from auth.users where id in (new.player_one_id,new.player_two_id)
    order by id on conflict (id) do nothing;
  return new;
end;
$$;
create trigger register_humans before insert on public.rooms
  for each row execute function capbot.register_humans();

create table capbot.games (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  difficulty text not null check (difficulty in ('easy','medium0','medium','hard')),
  strategy text not null default 'v3',
  dispatched_at timestamptz,
  timeout_pending boolean not null default false
);
create index capbot_pending_idx on capbot.games(room_id) where timeout_pending;

create function capbot.try_match(p_entry uuid) returns void
language plpgsql set search_path = pg_catalog as $$
declare
  v_config capbot.settings;
  v_entry public.matchmaking_queue;
  v_bot uuid;
  v_room uuid;
begin
  select * into v_config from capbot.settings where enabled;
  if not found then return; end if;
  select * into v_entry from public.matchmaking_queue
    where id = p_entry and status = 'waiting' and player_id = auth.uid()
      and joined_at <= clock_timestamp() - make_interval(secs => v_config.wait_seconds)
    for update;
  if not found then return; end if;
  if exists (select from public.matchmaking_queue
    where status = 'waiting' and id <> p_entry
      and last_seen_at >= now() - interval '15 seconds') then return; end if;

  insert into capbot.participants default values returning id into v_bot;
  insert into public.rooms(player_one_id, player_two_id, created_at)
    values (v_entry.player_id, v_bot, clock_timestamp()) returning id into v_room;
  insert into capbot.games(room_id, difficulty) values (v_room, v_config.difficulty);
  update public.matchmaking_queue set status = 'matched', room_id = v_room where id = p_entry;
end;
$$;

create or replace function public.join_ai_match(p_difficulty text)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_player uuid := auth.uid();
  v_bot uuid;
  v_room uuid;
begin
  if v_player is null then raise exception 'Authentication required'; end if;
  if p_difficulty is null or p_difficulty not in ('easy','medium0','medium','hard') then
    raise exception using errcode = '22023', message = 'Invalid AI difficulty';
  end if;
  perform pg_advisory_xact_lock(173661, 1);
  perform pg_advisory_xact_lock(hashtextextended(v_player::text, 0));
  select id into v_room from public.rooms
    where v_player in (player_one_id, player_two_id) and status in ('countdown','active')
    order by created_at desc limit 1;
  if found then return v_room; end if;
  if not exists (select from capbot.settings where enabled) then
    raise exception using errcode = '22023', message = 'AI disabled';
  end if;
  update public.matchmaking_queue set status = 'cancelled', updated_at = now()
    where player_id = v_player and status = 'waiting';
  insert into capbot.participants default values returning id into v_bot;
  insert into public.rooms(player_one_id, player_two_id, created_at)
    values (v_player, v_bot, clock_timestamp()) returning id into v_room;
  insert into capbot.games(room_id, difficulty) values (v_room, p_difficulty);
  return v_room;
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


  -- Uma decisão por vez: não pular outro humano ainda bloqueado por uma busca concorrente.
  perform pg_advisory_xact_lock(173661, 1);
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
       set joined_at = case when last_seen_at < now() - interval '15 seconds'
         then now() else joined_at end, last_seen_at = now(), updated_at = now()
     where id = v_queue_id;
  end if;

  perform public.process_matchmaking();
  perform capbot.try_match(v_queue_id);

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

create function capbot.advance_clock(p_room_id uuid)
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

create or replace function public.claim_timeout(p_room_id uuid)
returns public.rooms
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if not exists (select from public.rooms where id = p_room_id
    and auth.uid() in (player_one_id, player_two_id)) then
    raise exception using errcode = '42501', message = 'Room access denied';
  end if;
  return capbot.advance_clock(p_room_id);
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
    -- Entrega uma única vez o timeout concluído pelo agendador durante a desconexão.
    if not found then
      select r.id into p_room_id from capbot.games g join public.rooms r on r.id = g.room_id
        where g.timeout_pending and r.player_one_id = auth.uid()
        order by r.created_at desc limit 1 for update of g;
    end if;
  end if;
  if p_room_id is not null then
    v_room := public.claim_timeout(p_room_id);
    if v_room.status = 'finished' then
      update capbot.games set timeout_pending = false where room_id = p_room_id and timeout_pending;
    end if;
  end if;
  return jsonb_build_object('room', case when v_room.id is not null then to_jsonb(v_room) end,
                            'server_now', clock_timestamp());
end;
$$;

-- Células (linha * 6 + coluna) alcançáveis do exterior sem cruzar linhas.
-- A célula 14 do tabuleiro 6 x 6 é uma área neutra permanente.
create or replace function public.open_cells(p_edges jsonb)
returns integer[]
language sql immutable
set search_path = pg_catalog
as $$
  with recursive passages as (
    select r * 6 + c as cell, side.neighbor
    from generate_series(0, 4) as rows_(r)
    cross join generate_series(0, 5) as cols_(c)
    cross join lateral (values
      (case when r > 0 then (r-1)*6+c end, r,c,r,c+1),
      (case when r < 4 then (r+1)*6+c end, r+1,c,r+1,c+1),
      (case when c > 0 then r*6+c-1 end, r,c,r+1,c),
      (case when c < 5 then r*6+c+1 end, r,c+1,r+1,c+1)
    ) as side(neighbor,r1,c1,r2,c2)
    where not exists (
      select 1 from jsonb_array_elements(p_edges) as drawn(edge)
      where edge = to_jsonb(array[[r1,c1],[r2,c2]])
    )
  ), reachable(cell) as (
    select cell from passages where neighbor is null and cell <> 14
    union
    select p.cell from passages p join reachable a on p.neighbor = a.cell where p.cell <> 14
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
create function capbot.apply_move(
  p_room_id uuid,
  p_from jsonb,
  p_to jsonb,
  p_player_id uuid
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
  v_room := capbot.advance_clock(p_room_id);
  if v_room.status = 'finished' then return v_room; end if;
  if v_room.status <> 'active' or v_room.current_player_id is distinct from p_player_id then
    raise exception using errcode = '22023', message = 'It is not your turn';
  end if;
  v_now := clock_timestamp();
  if v_room.turn_deadline is null or v_now >= v_room.turn_deadline then
    return capbot.advance_clock(p_room_id);
  end if;
  if p_from is null or p_to is null or jsonb_typeof(p_from) <> 'array' or jsonb_typeof(p_to) <> 'array'
     or jsonb_array_length(p_from) <> 2 or jsonb_array_length(p_to) <> 2 then
    raise exception using errcode = '22023', message = 'Invalid point';
  end if;

  v_from_r := (p_from->>0)::integer; v_from_c := (p_from->>1)::integer;
  v_to_r := (p_to->>0)::integer; v_to_c := (p_to->>1)::integer;
  if v_from_r is null or v_to_r is null or v_from_c is null or v_to_c is null
     or v_from_r not between 0 and 5 or v_to_r not between 0 and 5
     or v_from_c not between 0 and 6 or v_to_c not between 0 and 6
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

  -- Os quatro lados da célula neutra (2,2) já estão ocupados.
  if v_from_r between 2 and 3 and v_to_r between 2 and 3
     and v_from_c between 2 and 3 and v_to_c between 2 and 3 then
    raise exception using errcode = '22023', message = 'Neutral border is occupied';
  end if;

  -- Uma linha interna não encosta em nenhuma célula aberta.
  v_before := public.open_cells(v_edges);
  if not (v_before && case when v_from_r = v_to_r then
      array[(v_r-1)*6+v_c, v_r*6+v_c]
    else
      array[case when v_c > 0 then v_r*6+v_c-1 end, case when v_c < 6 then v_r*6+v_c end]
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
    )) || jsonb_build_array(p_player_id));
  v_after := public.open_cells(v_edges);
  v_cells := array(select id from unnest(v_before) as cells(id) where not (id = any(v_after)));
  v_size := cardinality(v_cells);
  if v_size > 0 then
    v_regions := jsonb_build_array(jsonb_build_object('playerId', p_player_id, 'cells', v_cells));
    v_room.board_state := jsonb_set(v_room.board_state, '{regions}',
      (v_room.board_state->'regions') || v_regions);
    -- Um ponto interno não toca nenhuma célula ainda aberta.
    v_room.board_state := jsonb_set(v_room.board_state, '{blockedPoints}', (
      select coalesce(jsonb_agg(jsonb_build_array(r,c) order by r,c), '[]'::jsonb)
      from generate_series(1,4) as rows_(r)
      cross join generate_series(1,5) as cols_(c)
      where not (v_after && array[(r-1)*6+c-1, (r-1)*6+c, r*6+c-1, r*6+c])
    ));
    v_score := case when p_player_id = v_room.player_one_id then v_room.score_one else v_room.score_two end;
    v_score := jsonb_build_object('largestArea', greatest((v_score->>'largestArea')::integer, v_size),
                                  'totalArea', (v_score->>'totalArea')::integer + v_size);
    if p_player_id = v_room.player_one_id then
      v_room.score_one := v_score;
    else
      v_room.score_two := v_score;
    end if;
  end if;

  if v_size = 0 or cardinality(v_after) = 0 then
    -- Desconta a sequência inteira uma única vez.
    if p_player_id = v_room.player_one_id then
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
      when (v_room.score_one->>'totalArea')::int = (v_room.score_two->>'totalArea')::int then null
      when (v_room.score_one->>'totalArea')::int > (v_room.score_two->>'totalArea')::int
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
  values (p_room_id, v_move_number, p_player_id, p_from, p_to, v_regions, v_room.board_state);
  return v_room;
end;
$$;

create or replace function public.submit_move(p_room_id uuid, p_from jsonb, p_to jsonb)
returns public.rooms
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if not exists (select from public.rooms where id = p_room_id
      and auth.uid() in (player_one_id, player_two_id)) then
    raise exception using errcode = '42501', message = 'Room access denied';
  end if;
  return capbot.apply_move(p_room_id, p_from, p_to, auth.uid());
end;
$$;

-- Une a decisão à versão exata do tabuleiro. Uma repetição não joga duas vezes,
-- nem mesmo numa sequência de capturas do mesmo participante.
create function public.submit_capbot_move(p_room_id uuid, p_move_count integer,
  p_from jsonb, p_to jsonb, p_strategy text)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_room public.rooms;
begin
  select r.* into v_room from public.rooms r join capbot.games g on g.room_id = r.id
    where r.id = p_room_id and g.strategy = p_strategy and r.status = 'active'
      and r.current_player_id = r.player_two_id
      and jsonb_array_length(r.board_state->'edges') = p_move_count
    for update of r;
  if not found then return false; end if;
  v_room := capbot.apply_move(p_room_id, p_from, p_to, v_room.player_two_id);
  return v_room.end_reason is distinct from 'timeout';
end;
$$;
revoke all on function public.submit_capbot_move(uuid,integer,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.submit_capbot_move(uuid,integer,jsonb,jsonb,text) to service_role;

-- pg_net envia o pedido após o commit. Somente o banco conhece o URL e o segredo.
create function capbot.dispatch(p_room_id uuid) returns void
language plpgsql set search_path = pg_catalog as $$
declare
  v_url text;
  v_secret text;
  v_body jsonb;
begin
  select jsonb_build_object('room_id', r.id, 'board', r.board_state,
      'difficulty', g.difficulty, 'strategy', g.strategy,
      'move_count', jsonb_array_length(r.board_state->'edges'))
    into v_body from capbot.games g join public.rooms r on r.id = g.room_id
    where r.id = p_room_id and r.status = 'active' and r.current_player_id = r.player_two_id;
  if not found then return; end if;
  select decrypted_secret into strict v_url from vault.decrypted_secrets where name = 'capbot_url';
  select decrypted_secret into strict v_secret from vault.decrypted_secrets where name = 'capbot_secret';
  perform net.http_post(url := v_url, body := v_body,
    headers := jsonb_build_object('Content-Type','application/json','x-capbot-secret',v_secret),
    timeout_milliseconds := 10000);
  update capbot.games set dispatched_at = clock_timestamp() where room_id = p_room_id;
exception when others then
  -- Falha de transporte não invalida a jogada humana. O agendador tentará de novo.
  raise warning 'Falha ao acionar CapBot na sala % (SQLSTATE %)', p_room_id, sqlstate;
end;
$$;

create function capbot.after_move() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  perform capbot.dispatch(new.room_id);
  return new;
end;
$$;
create trigger capbot_after_move after insert on public.moves
  for each row execute function capbot.after_move();

-- Recupera falhas de entrega e registra derrotas por tempo mesmo com a aba fechada.
create function capbot.tick() returns void
language plpgsql set search_path = pg_catalog as $$
declare
  v_room public.rooms;
begin
  for v_room in
    select r.* from public.rooms r join capbot.games g on g.room_id = r.id
    where r.status in ('countdown','active') and (
      (r.status = 'countdown' and r.created_at + interval '3 seconds' <= now())
      or r.turn_deadline <= now()
      or (r.current_player_id = r.player_two_id and
        (g.dispatched_at is null or g.dispatched_at < now() - interval '8 seconds')))
    for update of r skip locked
  loop
    v_room := capbot.advance_clock(v_room.id);
    if v_room.status = 'finished' then
      update capbot.games set timeout_pending = true where room_id = v_room.id;
    elsif v_room.current_player_id = v_room.player_two_id then
      perform capbot.dispatch(v_room.id);
    end if;
  end loop;
end;
$$;

-- Uso administrativo no SQL Editor. Não expõe sessões ou resultados na API do jogo.
create view capbot.results as
  select r.id as room_id, g.difficulty, g.strategy, r.finished_at, r.end_reason,
    case when r.winner_id = r.player_two_id then 'bot'
         when r.winner_id = r.player_one_id then 'human' else 'draw' end as winner,
    (r.score_one->>'largestArea')::integer as human_largest,
    (r.score_two->>'largestArea')::integer as bot_largest,
    (r.score_one->>'totalArea')::integer as human_total,
    (r.score_two->>'totalArea')::integer as bot_total,
    jsonb_array_length(r.board_state->'edges') as moves,
    round(extract(epoch from (r.finished_at - coalesce(r.started_at,r.created_at))), 1) as seconds
  from capbot.games g join public.rooms r on r.id = g.room_id
  where r.status = 'finished';

create view capbot.performance as
  select difficulty, strategy, count(*) as games,
    count(*) filter (where winner = 'bot') as bot_wins,
    count(*) filter (where winner = 'human') as human_wins,
    count(*) filter (where winner = 'draw') as draws,
    count(*) filter (where end_reason = 'resignation') as resignations,
    count(*) filter (where end_reason = 'timeout') as timeouts,
    round(100.0 * avg((winner = 'bot')::int), 1) as bot_win_pct,
    count(*) filter (where end_reason in ('score','draw')) as completed_boards,
    round(100.0 * avg((winner = 'bot')::int) filter (where end_reason in ('score','draw')), 1)
      as board_win_pct,
    round(avg(bot_largest) filter (where end_reason in ('score','draw')), 2) as avg_bot_largest,
    round(avg(human_largest) filter (where end_reason in ('score','draw')), 2) as avg_human_largest
  from capbot.results group by difficulty, strategy;

revoke all on all tables in schema capbot from public, anon, authenticated;
revoke all on all functions in schema capbot from public, anon, authenticated;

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
revoke all on function public.join_ai_match(text) from public, anon, authenticated;
revoke all on function public.cancel_matchmaking() from public, anon, authenticated;
revoke all on function public.keep_matchmaking_alive() from public, anon, authenticated;
revoke all on function public.start_room(uuid) from public, anon, authenticated;
revoke all on function public.claim_timeout(uuid) from public, anon, authenticated;
revoke all on function public.resign_room(uuid) from public, anon, authenticated;
revoke all on function public.submit_move(uuid, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.join_matchmaking() to authenticated;
grant execute on function public.join_ai_match(text) to authenticated;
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

-- Histórico administrativo. Requer a estrutura do CapBot, mesmo quando desativado.
create schema match_stats;
revoke all on schema match_stats from public, anon, authenticated;

create table match_stats.match_history (
  room_id uuid primary key,
  created_at timestamptz not null,
  started_at timestamptz,
  finished_at timestamptz,
  duration_seconds numeric(12,3),
  match_type text not null check (match_type in ('PVP', 'BOT')),
  bot_difficulty text,
  player_one_moves integer not null,
  player_two_moves integer not null,
  total_moves integer generated always as (player_one_moves + player_two_moves) stored,
  player_one_area integer not null,
  player_two_area integer not null,
  player_one_time_ms bigint not null,
  player_two_time_ms bigint not null,
  winner text check (winner in ('P1', 'P2')),
  end_reason text,
  game_version text
);
create index match_history_finished_idx on match_stats.match_history (finished_at desc);
alter table match_stats.match_history enable row level security;
revoke all on match_stats.match_history from public, anon, authenticated;

-- A versão é definida na criação da sala. Não atribuir a versão atual a salas antigas.
alter table public.rooms add column game_version text;
alter table public.rooms alter column game_version set default '3.3.0';

-- A mesma consulta serve para importar o histórico e registrar uma nova partida.
create view match_stats.finished_matches as
select r.id as room_id, r.created_at, r.started_at, r.finished_at,
       case when r.started_at is null then 0
            else round(extract(epoch from (r.finished_at - r.started_at)), 3) end as duration_seconds,
       case when g.room_id is null then 'PVP' else 'BOT' end as match_type,
       g.difficulty as bot_difficulty,
       m.p1 as player_one_moves, m.p2 as player_two_moves,
       (r.score_one->>'totalArea')::integer as player_one_area,
       (r.score_two->>'totalArea')::integer as player_two_area,
       r.player_one_time_ms, r.player_two_time_ms,
       case r.winner_id when r.player_one_id then 'P1' when r.player_two_id then 'P2' end as winner,
       r.end_reason,
       case when r.board_state->>'rows' = '6' and r.board_state->>'columns' = '7' then r.game_version end as game_version
from public.rooms r
left join capbot.games g on g.room_id = r.id
cross join lateral (
  select (count(*) filter (where player_id = r.player_one_id))::integer as p1,
         (count(*) filter (where player_id = r.player_two_id))::integer as p2
  from public.moves where room_id = r.id
) m
where r.status = 'finished';
revoke all on match_stats.finished_matches from public, anon, authenticated;

create function match_stats.record_match() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  insert into match_stats.match_history (
    room_id, created_at, started_at, finished_at, duration_seconds, match_type, bot_difficulty,
    player_one_moves, player_two_moves, player_one_area, player_two_area,
    player_one_time_ms, player_two_time_ms, winner, end_reason, game_version
  )
  select * from match_stats.finished_matches where room_id = new.id
  on conflict (room_id) do nothing;
  return null;
end;
$$;
revoke all on function match_stats.record_match() from public, anon, authenticated;

-- A RPC atualiza rooms antes de inserir a última jogada em moves.
create constraint trigger record_finished_match
after insert or update on public.rooms
deferrable initially deferred
for each row when (new.status = 'finished')
execute function match_stats.record_match();

insert into match_stats.match_history (
  room_id, created_at, started_at, finished_at, duration_seconds, match_type, bot_difficulty,
  player_one_moves, player_two_moves, player_one_area, player_two_area,
  player_one_time_ms, player_two_time_ms, winner, end_reason, game_version
)
select * from match_stats.finished_matches
on conflict (room_id) do nothing;
