-- Candidate for isolated project ONLY. Do not apply to production without separate approval.
-- Prerequisites: pg_cron, synchronous http, Vault, deployed JWT-protected
-- prc-video-maintenance-test, Edge PRC_MAINTENANCE_TOKEN (>=32 random chars),
-- matching Vault prc_video_maintenance_token, and isolated legacy public anon JWT
-- in Vault prc_video_maintenance_anon_jwt.
-- pg_net is not used because its plaintext header queue cannot be restricted
-- by the current managed Postgres role. No secret literal is included here.
select cron.schedule(
 'prc-video-maintenance-test-daily',
 '15 18 * * *', -- 03:15 JST when cron.timezone = GMT
 $job$
 do $maintenance$
 declare response extensions.http_response;
 begin
  if not exists(select 1 from vault.secrets where name='prc_video_maintenance_anon_jwt')
   or not exists(select 1 from vault.secrets where name='prc_video_maintenance_token')
  then raise exception 'PRC maintenance credential absent'; end if;
  perform set_config('http.curlopt_timeout_ms','110000',true);
  select * into response from extensions.http((
    'POST','https://mpewcakridmkfwefcilm.supabase.co/functions/v1/prc-video-maintenance-test',
    array[extensions.http_header('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='prc_video_maintenance_anon_jwt')),
          extensions.http_header('X-PRC-Maintenance-Token',(select decrypted_secret from vault.decrypted_secrets where name='prc_video_maintenance_token'))],
    'application/json','{"action":"maintain"}'
  )::extensions.http_request);
  if response.status is distinct from 200 then
   raise exception 'PRC maintenance failed: HTTP %',response.status;
  end if;
 end $maintenance$;
 $job$
);
