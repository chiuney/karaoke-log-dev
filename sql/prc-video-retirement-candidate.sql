begin;
create table karaoke_v13.song_practice_video_retirements (
 song_id uuid primary key references karaoke_v13.songs(id) on delete cascade,
 retired_at timestamptz not null default now()
);
alter table karaoke_v13.song_practice_video_retirements enable row level security;
revoke all on karaoke_v13.song_practice_video_retirements from public, anon, authenticated;
grant select on karaoke_v13.song_practice_video_retirements to service_role;
create function karaoke_v13.retire_song_practice_video(p_song_id uuid,p_video_id text,p_checked_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 perform 1 from karaoke_v13.songs where id=p_song_id for update;
 delete from karaoke_v13.song_practice_videos
 where song_id=p_song_id and video_id=p_video_id and youtube_checked_at=p_checked_at;
 if not found then return false; end if;
 insert into karaoke_v13.song_practice_video_retirements(song_id) values(p_song_id) on conflict do nothing;
 return true;
end;
$$;
revoke all on function karaoke_v13.retire_song_practice_video(uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function karaoke_v13.retire_song_practice_video(uuid,text,timestamptz) to service_role;
create function karaoke_v13.guard_practice_video_retirement()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 perform 1 from karaoke_v13.songs where id=new.song_id for update;
 if exists(select 1 from karaoke_v13.song_practice_video_retirements where song_id=new.song_id) then
 raise exception 'mapping_retired';
 end if;
 return new;
end;
$$;
revoke all on function karaoke_v13.guard_practice_video_retirement() from public, anon, authenticated;
create trigger guard_practice_video_retirement before insert on karaoke_v13.song_practice_videos
for each row execute function karaoke_v13.guard_practice_video_retirement();
commit;
