-- Candidate for isolated project ONLY. Do not apply to production without separate approval.
-- Prerequisites: pg_cron, pg_net, Vault, deployed JWT-protected
-- prc-video-maintenance-test, and Vault secret prc_video_maintenance_service_role
-- containing this ISOLATED project's legacy service_role JWT (set via secure dashboard).
-- Run once after prerequisites are checked; never put secret values in this file or logs.
select cron.schedule(
 'prc-video-maintenance-test-daily',
 '15 18 * * *', -- 03:15 JST
 $job$
 select net.http_post(
   url := 'https://mpewcakridmkfwefcilm.supabase.co/functions/v1/prc-video-maintenance-test',
   headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='prc_video_maintenance_service_role')),
   body := '{"action":"maintain"}'::jsonb,
   timeout_milliseconds := 120000
 )
 where exists(select 1 from vault.decrypted_secrets where name='prc_video_maintenance_service_role');
 $job$
);
