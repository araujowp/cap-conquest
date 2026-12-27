-- Repara dependências ausentes em bancos que já receberam live_game.
-- Mantém a validação de timeout da versão atual de resign_room.
begin;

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

revoke all on function public.resign_room(uuid) from public, anon, authenticated;
grant execute on function public.resign_room(uuid) to authenticated;

alter table public.rooms drop constraint if exists rooms_end_reason_check;
alter table public.rooms add constraint rooms_end_reason_check
  check (end_reason in ('score', 'timeout', 'draw', 'resignation', 'cancelled'));

commit;
