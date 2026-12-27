-- Candidate only; do not apply to production without approval.
begin;
create table karaoke_v13.song_practice_videos (
 song_id uuid primary key references karaoke_v13.songs(id) on delete cascade,
 video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 youtube_checked_at timestamptz not null default now()
);
create index song_practice_videos_checked_idx on karaoke_v13.song_practice_videos(youtube_checked_at);
alter table karaoke_v13.song_practice_videos enable row level security;
revoke all on karaoke_v13.song_practice_videos from public, anon, authenticated;
grant select,insert,update,delete on karaoke_v13.song_practice_videos to service_role;
-- Server must verify active membership before any user-initiated operation.
-- First confirmed mapping: INSERT ... ON CONFLICT (song_id) DO NOTHING;
-- Then read the winning row in a separate statement.
-- Refresh/delete must compare the original youtube_checked_at and video_id
-- to avoid overwriting a newer concurrent check.
-- Never return rows with youtube_checked_at <= now() - interval '720 hours'.
commit;
