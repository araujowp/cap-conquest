alter table public.rooms drop constraint if exists rooms_end_reason_check;
alter table public.rooms
  add constraint rooms_end_reason_check
  check (end_reason in ('score', 'timeout', 'draw', 'resignation', 'cancelled'));

create or replace function public.resign_room(p_room_id uuid)
returns public.rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.rooms;
  v_winner uuid;
begin
  select * into v_room from public.rooms
  where id = p_room_id
    and (player_one_id = auth.uid() or player_two_id = auth.uid())
  for update;
  if not found then raise exception using errcode = '42501', message = 'Room access denied'; end if;
  if v_room.status not in ('countdown', 'active') then return v_room; end if;
  v_winner := case when auth.uid() = v_room.player_one_id then v_room.player_two_id else v_room.player_one_id end;
  update public.rooms
     set status = 'finished', winner_id = v_winner, end_reason = 'resignation',
         finished_at = now(), current_player_id = null,
         turn_started_at = null, turn_deadline = null
   where id = p_room_id returning * into v_room;
  return v_room;
end;
$$;

revoke all on function public.resign_room(uuid) from public, anon, authenticated;
grant execute on function public.resign_room(uuid) to authenticated;
