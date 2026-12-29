begin;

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
alter table public.rooms alter column game_version set default '3.0.0';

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
       case when r.board_state->>'columns' = '7' then r.game_version end as game_version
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

commit;
