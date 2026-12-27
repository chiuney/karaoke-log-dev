-- Isolated candidate; production requires separate approval.
-- Keep karaoke_v13 unexposed. Split an owner-context RPC (user JWT) from
-- the mapping RPC (service_role only), with no base-table grant changes.
begin;
create function karaoke_v13.prc_video_record_context(p_record_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid; result jsonb;
begin
 u:=karaoke_v13.require_active_member();
 if u is null or u is distinct from auth.uid()
 or coalesce(auth.jwt()->>'is_anonymous','false')='true'
 or not karaoke_v13.can_use_feature('singing_practice')
 or not exists(select 1 from karaoke_v13.memberships m where m.user_id=u and m.is_active and m.revoked_at is null and m.deletion_requested_at is null)
 then raise exception 'forbidden' using errcode='42501'; end if;
 select jsonb_build_object('id',s.id,'title',s.title,'artist',s.artist)
 into result from karaoke_v13.singing_records r join karaoke_v13.songs s on s.id=r.song_id
 where r.id=p_record_id and r.user_id=u and r.is_visible=true;
 if result is null then raise exception 'song_not_found' using errcode='P0002'; end if;
 return result;
end $$;
revoke all on function karaoke_v13.prc_video_record_context(uuid) from public,anon,authenticated,service_role;
grant execute on function karaoke_v13.prc_video_record_context(uuid) to authenticated;
create function public.prc_video_record_context(p_record_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select karaoke_v13.prc_video_record_context(p_record_id)
$$;
revoke all on function public.prc_video_record_context(uuid) from public,anon,authenticated,service_role;
grant execute on function public.prc_video_record_context(uuid) to authenticated;
-- The service role already has CRUD grants to the two mapping tables.
-- This SECURITY INVOKER wrapper only bridges the private schema; it does not
-- add any base-table access or expose history/member records.
create function public.prc_video_mapping(
 p_action text,p_song_id uuid default null,p_video_id text default null,
 p_checked_at timestamptz default null,p_new_checked_at timestamptz default null,
 p_cutoff timestamptz default null,p_limit integer default 50,
 p_cursor_id uuid default null,p_cursor_at timestamptz default null
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare result jsonb; affected integer;
begin
 if p_action='mapping' then
  select jsonb_build_object('song_id',v.song_id,'video_id',v.video_id,'youtube_checked_at',v.youtube_checked_at) into result
  from karaoke_v13.song_practice_videos v where v.song_id=p_song_id;
  return result;
 elsif p_action='retired' then
  return to_jsonb(exists(select 1 from karaoke_v13.song_practice_video_retirements r where r.song_id=p_song_id));
 elsif p_action='insert_first' then
  insert into karaoke_v13.song_practice_videos(song_id,video_id,youtube_checked_at)
  values(p_song_id,p_video_id,p_checked_at) on conflict(song_id) do nothing;
  select jsonb_build_object('song_id',v.song_id,'video_id',v.video_id,'youtube_checked_at',v.youtube_checked_at) into result
  from karaoke_v13.song_practice_videos v where v.song_id=p_song_id;
  return result;
 elsif p_action='due' then
  if p_limit is null or p_limit not between 1 and 50 or p_cutoff is null
  or ((p_cursor_id is null)<>(p_cursor_at is null)) then raise exception 'invalid_limit'; end if;
  select coalesce(jsonb_agg(to_jsonb(v) order by v.youtube_checked_at,v.song_id),'[]'::jsonb) into result from (
   select song_id,video_id,youtube_checked_at from karaoke_v13.song_practice_videos
   where youtube_checked_at<=p_cutoff and (p_cursor_id is null or (youtube_checked_at,song_id)>(p_cursor_at,p_cursor_id))
   order by youtube_checked_at,song_id limit p_limit
  ) v;
  return result;
 elsif p_action='refresh' then
  update karaoke_v13.song_practice_videos set youtube_checked_at=p_new_checked_at,updated_at=p_new_checked_at
  where song_id=p_song_id and video_id=p_video_id and youtube_checked_at=p_checked_at;
  get diagnostics affected=row_count;
  return to_jsonb(affected=1);
 elsif p_action='retire' then
  return to_jsonb(karaoke_v13.retire_song_practice_video(p_song_id,p_video_id,p_checked_at));
 else raise exception 'invalid_action'; end if;
end $$;
revoke all on function public.prc_video_mapping(text,uuid,text,timestamptz,timestamptz,timestamptz,integer,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.prc_video_mapping(text,uuid,text,timestamptz,timestamptz,timestamptz,integer,uuid,timestamptz) to service_role;
commit;
