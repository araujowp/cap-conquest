-- A partir desta versão, novas salas começam com dois minutos por jogador.
alter table public.rooms
  alter column player_one_time_ms set default 120000,
  alter column player_two_time_ms set default 120000;
