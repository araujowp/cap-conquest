begin;

alter table public.rooms
  alter column player_one_time_ms set default 180000,
  alter column player_two_time_ms set default 180000,
  alter column game_version set default '3.0.2';

commit;
