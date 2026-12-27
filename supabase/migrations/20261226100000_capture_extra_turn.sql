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

-- Uma captura mantém o prazo original até a primeira jogada sem captura.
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
  select * into v_room from public.rooms
  where id = p_room_id
    and (player_one_id = auth.uid() or player_two_id = auth.uid())
  for update;
  if not found then raise exception using errcode = '42501', message = 'Room access denied'; end if;
  if v_room.status <> 'active' or v_room.current_player_id <> auth.uid() then
    raise exception using errcode = '22023', message = 'It is not your turn';
  end if;
  v_now := clock_timestamp();
  if v_room.turn_deadline is null or v_now >= v_room.turn_deadline then
    raise exception using errcode = '22023', message = 'Turn expired; claim timeout first';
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
