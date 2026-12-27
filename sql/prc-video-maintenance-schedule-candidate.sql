-- Candidate for isolated project ONLY. Do not apply to production without separate approval.
-- Prerequisites: pg_cron, pg_net, Vault, deployed JWT-protected
-- prc-video-maintenance-test, Edge PRC_MAINTENANCE_TOKEN (>=32 random chars),
-- matching Vault prc_video_maintenance_token, and isolated legacy public anon JWT
-- in Vault prc_video_maintenance_anon_jwt. NEVER enqueue a service_role key.
-- Check queue privileges before scheduling; never put secret values in this file.
select cron.schedule(
 'prc-video-maintenance-test-daily',
 '15 18 * * *', -- 03:15 JST
 $job$
 select net.http_post(
   url := 'https://mpewcakridmkfwefcilm.supabase.co/functions/v1/prc-video-maintenance-test',
   headers := jsonb_build_object('Content-Type','application/json',
     'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='prc_video_maintenance_anon_jwt'),
     'X-PRC-Maintenance-Token',(select decrypted_secret from vault.decrypted_secrets where name='prc_video_maintenance_token')),
   body := '{"action":"maintain"}'::jsonb,
   timeout_milliseconds := 120000
 )
 where exists(select 1 from vault.secrets where name='prc_video_maintenance_anon_jwt')
 and exists(select 1 from vault.secrets where name='prc_video_maintenance_token');
 $job$
);
