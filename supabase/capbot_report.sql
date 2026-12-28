-- SQL Editor, acesso administrativo. Cada consulta pode ser executada isoladamente.
-- O primeiro percentual inclui todas as partidas. O segundo considera só tabuleiros completos.
select * from capbot.performance order by difficulty, strategy;

-- Últimos 30 dias, com os motivos separados. Vitória e derrota na perspectiva do CapBot.
select difficulty, strategy, end_reason, count(*) as partidas,
       count(*) filter (where winner = 'bot') as vitorias,
       count(*) filter (where winner = 'human') as derrotas,
       count(*) filter (where winner = 'draw') as empates,
       round(avg(moves), 1) as media_jogadas, round(avg(seconds), 1) as media_segundos
from capbot.results
where finished_at >= now() - interval '30 days'
group by difficulty, strategy, end_reason
order by difficulty, strategy, end_reason;

-- Use room_id para conferir as jogadas de uma partida específica em public.moves.
select * from capbot.results order by finished_at desc limit 100;
