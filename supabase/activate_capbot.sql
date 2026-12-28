-- Execute no SQL Editor após publicar a função e cadastrar capbot_url e capbot_secret no Vault.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$
begin
  if not exists (select from vault.decrypted_secrets
    where name = 'capbot_url' and decrypted_secret ~ '^https://[a-z0-9-]+[.]supabase[.]co/functions/v1/capbot$')
    or not exists (select from vault.decrypted_secrets
    where name = 'capbot_secret' and length(decrypted_secret) >= 32) then
    raise exception 'Verifique capbot_url e capbot_secret no Vault antes de ativar.';
  end if;
end;
$$;

-- As jogadas normais disparam pelo trigger. O Cron cobre falhas e desconexões.
select cron.schedule('capbot-recovery', '10 seconds', 'select capbot.tick()');
update capbot.settings set enabled = true;
commit;
