# REV-215 — isolation only

## Reproduce Edge deployments
From repository root (Node 22+):
- `node scripts/build-prc-edge.cjs video` emits the flat ESM upload JSON array for `prc-shared-video-test`.
- `node scripts/build-prc-edge.cjs maintenance` emits the upload array for `prc-video-maintenance-test`.
- Deploy each array with entrypoint `index.ts`, JWT verification enabled, project **mpewcakridmkfwefcilm** exclusively. No API keys are included in source.
- Set the isolated project's Edge secret `YOUTUBE_API_KEY` (Google Cloud key restricted to YouTube Data API v3) via the secure Supabase dashboard. Never print its value.
- The maintenance endpoint accepts POST only and requires the isolated project's exact service_role JWT in addition to the gateway check. JSON {"action":"health"} returns only whether the key is configured; {"action":"maintain"} executes the bounded maintenance run and returns aggregate counts. Do not send that credential to browsers.
- Review the maintenance response: complete=false or HTTP 503 means the bounded run did not finish; retry/investigate on the next scheduled run without treating it as complete. Per-video transient errors are counted as retry and do not extend validity.

## Daily scheduler (not activated by the code)
Check the isolated project's Supabase Cron/pg_cron and pg_net availability. Enable them only if permitted and supported without additional costs.
Create Vault secret `prc_video_maintenance_service_role` via the secure dashboard, containing the same **isolated** legacy service_role JWT, not the production key. Verify the secret by name only.
Apply `sql/prc-video-maintenance-schedule-candidate.sql` only to the isolated project after checking prerequisites. It schedules 03:15 JST daily. Verify `cron.job` and `cron.job_run_details` with no secret values, and inspect the endpoint counts. No automatic substitute or re-search.
A missing Vault credential, unavailable extensions, or scheduler response failure is an unresolved deployment issue.

## Isolated UI / integration
Use `practice-isolated.html#recordId=<isolated-owned-visible-record-uuid>` from a separately authorized HTTPS test deployment on the existing allowed origin. Do not copy the production session or production record ID. The client verifies its own Supabase origin and refuses every non-isolated project; isolated authentication and the singing_practice feature must already be available.
The production practice-preview path remains on its previous behavior pending separate production approval. The isolated page has not been published by this branch.
Native YouTube iframe remains user-controlled; autoplay disabled. Candidate confirmation requires the matching iframe to load, rights checkbox and explicit content confirmation. An iframe load is not proof of actual playback.
Run affected backend tests via `node --test tests/prc-*.test.cjs`; the synthetic picker browser fixture (requires Playwright Chromium) via `node tests/prc-video-picker-browser.cjs`. Real API, cross-project token denial and concurrent DB writes require separate isolated integration checks.
