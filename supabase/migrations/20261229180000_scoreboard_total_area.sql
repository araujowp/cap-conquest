begin;

alter table public.rooms alter column game_version set default '3.0.3';

commit;
