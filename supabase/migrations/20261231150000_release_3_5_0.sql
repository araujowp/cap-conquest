begin;

-- Cap-Conquest 3.5.0: IA direta, revanche com dificuldade preservada e áudio/placar revisados.
alter table public.rooms alter column game_version set default '3.5.0';

commit;
