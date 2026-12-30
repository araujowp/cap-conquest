begin;

alter table capbot.settings
  drop constraint settings_difficulty_check,
  add constraint settings_difficulty_check check (difficulty in ('easy','medium0','medium','hard')),
  alter column difficulty set default 'medium0';
update capbot.settings set difficulty = 'medium0';
alter table capbot.games
  drop constraint games_difficulty_check,
  add constraint games_difficulty_check check (difficulty in ('easy','medium0','medium','hard')),
  alter column strategy set default 'v3';
alter table public.rooms alter column game_version set default '3.3.0';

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

revoke all on function public.join_ai_match(text) from public, anon, authenticated;
grant execute on function public.join_ai_match(text) to authenticated;
commit;
