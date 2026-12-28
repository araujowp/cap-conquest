-- Atualiza também instalações que já criaram a linha de configuração do CapBot.
begin;
alter table capbot.settings alter column wait_seconds set default 3;
update capbot.settings set wait_seconds = 3 where wait_seconds <> 3;
commit;
