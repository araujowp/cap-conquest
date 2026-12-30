begin;

-- CapBot 3.1.0: medium sem previsão de sequência.
alter table public.rooms alter column game_version set default '3.1.0';
alter table capbot.games alter column strategy set default 'v2';
update capbot.games g
set strategy = 'v2'
from public.rooms r
where r.id = g.room_id and r.status in ('countdown', 'active');

commit;
