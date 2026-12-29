-- Cap-Conquest | Diagnóstico somente de leitura. Execute inteiro no SQL Editor.
-- Compara a estrutura com schema.sql após a migração 20261228120000_capbot.
-- As linhas REVISAR aparecem primeiro. Não consulta dados das partidas.
with tabelas(nome, politica) as (
  values
    ('matchmaking_queue', 'queue participants can read own entries'),
    ('rooms', 'room participants can read rooms'),
    ('moves', 'room participants can read moves')
), objetos as (
  select t.*, c.oid, c.relrowsecurity
  from tabelas t
  left join pg_class c on c.oid = to_regclass('public.' || t.nome) and c.relkind = 'r'
), campos(tabela, tipo, nomes) as (
  values
    ('matchmaking_queue','uuid','id player_id room_id'),
    ('matchmaking_queue','matchmaking_status','status'),
    ('matchmaking_queue','timestamptz','joined_at last_seen_at created_at updated_at'),
    ('rooms','uuid','id player_one_id player_two_id current_player_id winner_id'),
    ('rooms','room_status','status'),
    ('rooms','jsonb','board_state score_one score_two'),
    ('rooms','int8','player_one_time_ms player_two_time_ms'),
    ('rooms','timestamptz','turn_started_at turn_deadline started_at finished_at created_at updated_at'),
    ('rooms','text','end_reason'),
    ('moves','uuid','id room_id player_id'),
    ('moves','int4','move_number'),
    ('moves','jsonb','from_point to_point captured_regions resulting_board_state'),
    ('moves','timestamptz','created_at')
), funcoes(assinatura, acessivel, trecho) as (
  values
    ('join_matchmaking()',true,'capbot.try_match'),
    ('cancel_matchmaking()',true,'pg_advisory_xact_lock'),
    ('keep_matchmaking_alive()',true,'last_seen_at'),
    ('claim_timeout(uuid)',true,'capbot.advance_clock'),
    ('start_room(uuid)',true,'public.claim_timeout'),
    ('sync_room(uuid)',true,'server_now'),
    ('resign_room(uuid)',true,'public.claim_timeout'),
    ('submit_move(uuid,jsonb,jsonb)',true,'capbot.apply_move'),
    ('submit_capbot_move(uuid,integer,jsonb,jsonb,text)',false,'p_move_count'),
    ('process_matchmaking()',false,'skip locked'),
    ('open_cells(jsonb)',false,'reachable')
), rotinas as (
  select f.*, p.oid, p.prosecdef, p.prosrc
  from funcoes f left join pg_proc p on p.oid = to_regprocedure('public.' || f.assinatura)
), indices(tabela, nome) as (
  values
    ('matchmaking_queue','matchmaking_one_active_entry_per_player'),
    ('matchmaking_queue','matchmaking_waiting_order_idx'),
    ('matchmaking_queue','matchmaking_player_idx'),
    ('rooms','rooms_players_idx'), ('rooms','rooms_status_idx'),
    ('rooms','rooms_live_one_idx'), ('rooms','rooms_live_two_idx'),
    ('moves','moves_room_order_idx')
), itens(grupo, item, ok) as (
  select 'Tabela', nome, oid is not null from objetos
  union all
  select 'Coluna', o.nome || '.' || coluna || ' (' || tipo || ')',
    exists (select from pg_attribute a join pg_type t on t.oid = a.atttypid
            where a.attrelid = o.oid and a.attname = coluna
              and not a.attisdropped and t.typname = tipo)
  from campos join objetos o on o.nome = tabela
  cross join lateral unnest(string_to_array(nomes, ' ')) as lista(coluna)
  union all
  select 'Enum', e.nome, (
    select array_agg(enumlabel::text order by enumsortorder)
    from pg_enum where enumtypid = to_regtype('public.' || e.nome)
  ) = e.valores
  from (values
    ('matchmaking_status',array['waiting','matched','cancelled']),
    ('room_status',array['countdown','active','finished','cancelled'])
  ) e(nome,valores)
  union all
  select 'Chave primária', nome, exists (
    select from pg_constraint where conrelid = o.oid and contype = 'p'
  ) from objetos o
  union all
  select 'Restrição', 'rooms.end_reason aceita resignation', exists (
    select from pg_constraint where conrelid = to_regclass('public.rooms')
      and contype = 'c' and pg_get_constraintdef(oid) like '%end_reason%resignation%'
  )
  union all
  select 'Relógio', a.nome || ' inicia em 180000 ms', exists (
    select from pg_attribute c join pg_attrdef d on d.adrelid = c.attrelid and d.adnum = c.attnum
    where c.attrelid = to_regclass('public.rooms') and c.attname = a.nome
      and pg_get_expr(d.adbin,d.adrelid) = '180000'
  ) from (values ('player_one_time_ms'),('player_two_time_ms')) a(nome)
  union all
  select 'Índice', i.nome, exists (
    select from pg_index where indrelid = to_regclass('public.' || i.tabela)
      and indexrelid = to_regclass('public.' || i.nome) and indisvalid
      and (i.nome <> 'matchmaking_one_active_entry_per_player' or indisunique)
  ) from indices i
  union all
  select 'Trigger', nome || '_set_updated_at', exists (
    select from pg_trigger where tgrelid = o.oid and tgname = o.nome || '_set_updated_at'
      and tgfoid = to_regprocedure('public.set_updated_at()') and tgenabled in ('O','A')
  ) from objetos o where nome <> 'moves'
  union all
  select 'RLS', nome, relrowsecurity from objetos
  union all
  select 'Política de leitura', nome, (
    select count(*) = 1 and bool_and(policyname = o.politica and cmd = 'SELECT'
      and 'authenticated' = any(roles) and qual like '%auth.uid()%')
    from pg_policies where schemaname = 'public' and tablename = o.nome
  ) from objetos o
  union all
  select 'Permissões da tabela', nome,
    has_table_privilege('authenticated', oid, 'SELECT')
    and not has_table_privilege('authenticated', oid, 'INSERT,UPDATE,DELETE,TRUNCATE')
    and not has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  from objetos
  union all
  select 'Função', assinatura, oid is not null from rotinas
  union all
  select 'CapBot', nome, to_regclass('capbot.' || nome) is not null
  from (values ('settings'),('participants'),('games'),('results'),('performance')) b(nome)
  union all
  select 'CapBot', 'acesso restrito', not has_schema_privilege('authenticated', oid, 'usage')
    and not has_schema_privilege('anon', oid, 'usage')
  from pg_namespace where nspname = 'capbot'
  union all
  -- Indícios da versão esperada. Não compara o corpo inteiro das funções.
  select 'Trecho esperado na função', assinatura || ' — ' || trecho,
    position(trecho in prosrc) > 0 from rotinas where oid is not null
  union all
  select 'Permissões da função', assinatura,
    has_function_privilege('authenticated', oid, 'EXECUTE') = acessivel
    and not has_function_privilege('anon', oid, 'EXECUTE')
    and (not acessivel or prosecdef)
  from rotinas where oid is not null
  union all
  select 'Realtime', 'supabase_realtime publica atualizações de public.rooms', exists (
    select from pg_publication_tables pt join pg_publication p on p.pubname = pt.pubname
    where pt.pubname = 'supabase_realtime' and pt.schemaname = 'public'
      and pt.tablename = 'rooms' and p.pubupdate
  )
)
select case when bool_and(ok is true) then 'OK' else 'REVISAR' end as resultado,
       grupo, count(*) filter (where ok is not true) as pendencias,
       coalesce(string_agg(item, ', ' order by item) filter (where ok is not true), '—') as detalhes
from itens
group by grupo
order by bool_and(ok is true), grupo;
