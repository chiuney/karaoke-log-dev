# REV-215 — isolation only

## Reproduce Edge deployments
From repository root (Node 22+):
- `node scripts/build-prc-edge.cjs video` emits the flat ESM upload JSON array for `prc-shared-video-test`.
- `node scripts/build-prc-edge.cjs maintenance` emits the upload array for `prc-video-maintenance-test`.
- Deploy each array with entrypoint `index.ts`, JWT verification enabled, project **mpewcakridmkfwefcilm** exclusively. No API keys are included in source.
- Set the isolated project's Edge secret `YOUTUBE_API_KEY` (Google Cloud key restricted to YouTube Data API v3) via the secure Supabase dashboard. Never print its value.
- The maintenance endpoint accepts POST only and requires the dedicated `PRC_MAINTENANCE_TOKEN` secret in `X-PRC-Maintenance-Token` in addition to the gateway JWT check. Use the isolated legacy anon JWT for gateway authentication; never put a service role key into the scheduled HTTP request. JSON {"action":"health"} returns only whether the key is configured; {"action":"maintain"} executes the bounded maintenance run and returns aggregate counts. Do not send that credential to browsers.
- Review the maintenance response: complete=false or HTTP 503 means the bounded run did not finish; retry/investigate on the next scheduled run without treating it as complete. Per-video transient errors are counted as retry and do not extend validity.

## Daily scheduler (not activated by the code)
Check the isolated project's Supabase Cron/pg_cron and synchronous http extension availability. The isolated Data API exposes public, not karaoke_v13. Apply sql/prc-video-rpc-candidate.sql only after isolated approval, without enabling the private schema or granting base-table access. The owner-context RPC checks the existing active-member and feature gates with the user's JWT; the mapping RPC is invoker and service_role-only.
Generate a random dedicated token of at least 32 characters through a secure local secret-management workflow. Set it as Edge secret `PRC_MAINTENANCE_TOKEN` and Vault secret `prc_video_maintenance_token`. Add Vault secret `prc_video_maintenance_anon_jwt` containing only the isolated project's legacy anon JWT. Never use a service_role JWT, secret API key, or production credential as a cron header. Verify secret names only; do not enqueue credentials through pg_net: the managed owner's public queue grant could not be revoked. The candidate instead references Vault directly in a synchronous HTTP request, and checks status without printing headers.
Apply `sql/prc-video-maintenance-schedule-candidate.sql` only to the isolated project after checking prerequisites. It schedules 03:15 JST daily. Verify `cron.job` and `cron.job_run_details` with no secret values, and inspect the endpoint counts. No automatic substitute or re-search.
A missing Vault credential, unavailable extensions, or scheduler response failure is an unresolved deployment issue. Verify GMT cron timezone; successful direct HTTP invocation alone is not a timed run.

## Isolated UI / integration
Use `practice-isolated.html#recordId=<isolated-owned-visible-record-uuid>` from a separately authorized HTTPS test deployment on the existing allowed origin. Do not copy the production session or production record ID. The client verifies its own Supabase origin and refuses every non-isolated project; isolated authentication and the singing_practice feature must already be available.
The production practice-preview path remains on its previous behavior pending separate production approval. The isolated page has not been published by this branch.
Native YouTube iframe remains user-controlled; autoplay disabled. Candidate confirmation requires the matching iframe to load, rights checkbox and explicit content confirmation. An iframe load is not proof of actual playback.
Run affected backend tests via `node --test tests/prc-*.test.cjs`; the synthetic picker browser fixture (requires Playwright Chromium) via `node tests/prc-video-picker-browser.cjs`. Real API, cross-project token denial and concurrent DB writes require separate isolated integration checks.

## Minimal release path (candidate; not yet authorized)
The synthetic picker browser CI and concurrency/expiry checks already passed; do not repeat unchanged checks. An independently hosted isolation page is not a mandatory release gate if the live API is checked with a valid isolated member's JWT and the existing browser fixture covers the UI. Keep the actual search, explicit confirmation, registration/reuse and owner/non-owner request checks in scope; never send production JWTs to the isolated API. The isolated Google provider is currently disabled, and the test memberships lack the feature grant. Use an authorized isolated test session and grant only the necessary test permission; never change production authentication or access grants to perform a test.

Production candidate connection uses the fixed production project and function name `prc-shared-video` in `prc-video-client.js`, but `PRODUCTION_SHARED_VIDEO_ENABLED=false` preserves the previous production player behavior. Only after separate production approval:
1. Review/apply the three candidate DB SQL migrations to the production project (mapping, retirement, RPC), in dependency order. Verify the grants and feature access policy, not the private schema exposure.
2. Deploy the same reviewed Edge build to production as `prc-shared-video` and `prc-video-maintenance` with JWT verification; configure the production project's API key and separate maintenance token/Vault values. No isolated JWT or secret may be reused in production. Adapt the isolated scheduler SQL to the approved production endpoint/job name and verify the target before application.
3. Verify deployment health, then enable `PRODUCTION_SHARED_VIDEO_ENABLED` in the approved release commit. Client endpoint validation binds the production client to the production project and the isolated client to isolation. Merge only after the explicit release approval; do not activate by URL/query input.
4. Confirm the approved rollout and update the ledger. If deployment is not ready, leave the constant false and retain the existing user experience.
