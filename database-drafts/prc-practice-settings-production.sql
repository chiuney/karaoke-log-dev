-- Production owner-only release. Reuses the verified isolated storage contract.
-- Existing shared-video registration, feature grants and base tables unchanged.
begin;
-- Owner-only production release guard. Fail closed if another active admin
-- appears, the existing release flag changes, or the JWT session is revoked.
create function karaoke_v13.prc_practice_v2_enabled()
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'is_anonymous','false')='false'
  and auth.uid() is not null
  and (select count(*) from karaoke_v13.memberships m
       where m.role='admin' and m.is_active and m.revoked_at is null and m.deletion_requested_at is null)=1
  and exists(select 1 from karaoke_v13.memberships m
       join karaoke_v13.feature_flags f on f.feature_key='singing_practice' and f.release_status='dev'
       where m.user_id=auth.uid() and m.role='admin' and m.is_active
        and m.revoked_at is null and m.deletion_requested_at is null)
  and exists(select 1 from auth.sessions s
       where s.id=case when coalesce(auth.jwt()->>'session_id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                   then (auth.jwt()->>'session_id')::uuid else null end
       and s.user_id=auth.uid() and (s.not_after is null or s.not_after>pg_catalog.now()))
$$;
revoke all on function karaoke_v13.prc_practice_v2_enabled() from public,anon,authenticated,service_role;
grant execute on function karaoke_v13.prc_practice_v2_enabled() to authenticated;
create function public.prc_practice_v2_enabled()
returns boolean language sql stable security invoker set search_path='' as $$
 select karaoke_v13.prc_practice_v2_enabled()
$$;
revoke all on function public.prc_practice_v2_enabled() from public,anon,authenticated,service_role;
grant execute on function public.prc_practice_v2_enabled() to authenticated;

create table karaoke_v13.practice_settings (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 song_id uuid not null references karaoke_v13.songs(id) on delete cascade,
 video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
 playback_rate numeric(3,2) not null default 1 check (playback_rate in (0.25,0.5,0.75,1,1.25,1.5,1.75,2)),
 lead_seconds integer not null default 0 check (lead_seconds in (0,1,2)),
 lyric_id bigint check (lyric_id between 1 and 9007199254740991),
 options_saved boolean not null default false,
 revision integer not null default 0 check (revision >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (user_id,song_id)
);
create index practice_settings_song_idx on karaoke_v13.practice_settings(song_id);
create table karaoke_v13.practice_sections (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 settings_id uuid not null references karaoke_v13.practice_settings(id) on delete cascade,
 start_ms integer not null check (start_ms >= 0),
 end_ms integer not null check (end_ms > start_ms),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index practice_sections_settings_idx on karaoke_v13.practice_sections(settings_id);
alter table karaoke_v13.practice_settings enable row level security;
alter table karaoke_v13.practice_sections enable row level security;
revoke all on karaoke_v13.practice_settings,karaoke_v13.practice_sections from public,anon,authenticated,service_role;

-- One candidate RPC contract; not a reconstruction of the lost approved API.
-- Only the server resolves song/user from the owner's visible history.
-- Entire mutation + returned state in one transaction, revision CAS per song.
create function karaoke_v13.prc_practice_state(
 p_record_id uuid,p_video_id text,p_action text,p_expected_revision integer,p_payload jsonb
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 u uuid; song uuid; ctx jsonb; saved karaoke_v13.practice_settings%rowtype;
 section_id uuid; a integer; b integer; new_rate numeric; new_lead integer; new_lyric bigint;
 sections jsonb:='[]'::jsonb; affected integer; section_count integer;
begin
 if p_record_id is null or p_video_id is null or p_video_id !~ '^[A-Za-z0-9_-]{11}$'
 or p_action is null or p_action not in ('load','save_settings','create_section','update_section','delete_section')
 or pg_catalog.jsonb_typeof(p_payload) is distinct from 'object'
 then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
 if p_action='load' then
  if p_expected_revision is not null or p_payload <> '{}'::jsonb then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
  u:=karaoke_v13.require_active_member();
 else
  if p_expected_revision is null or p_expected_revision<0 then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
  u:=karaoke_v13.lock_active_member();
 end if;
 if u is null or u is distinct from auth.uid() or coalesce(auth.jwt()->>'is_anonymous','false')='true'
 or not karaoke_v13.prc_practice_v2_enabled()
 or not karaoke_v13.can_use_feature('singing_practice')
 or not exists(select 1 from karaoke_v13.memberships m where m.user_id=u and m.is_active and m.revoked_at is null and m.deletion_requested_at is null)
 then raise exception 'PRC_FORBIDDEN' using errcode='42501'; end if;
 ctx:=karaoke_v13.prc_video_record_context(p_record_id);
 song:=(ctx->>'id')::uuid;
 if song is null then raise exception 'PRC_FORBIDDEN' using errcode='42501'; end if;
 -- Same order as existing retirement path: membership (mutations), song,
 -- mapping, settings. Retire/replace cannot overtake a mutating transaction.
 perform 1 from karaoke_v13.songs s where s.id=song for share;
 if not found then raise exception 'PRC_VIDEO_UNAVAILABLE' using errcode='P0002'; end if;
 perform 1 from karaoke_v13.song_practice_videos v
 where v.song_id=song and v.video_id=p_video_id
 and v.youtube_checked_at>pg_catalog.now()-interval '720 hours'
 for share;
 if not found or exists(select 1 from karaoke_v13.song_practice_video_retirements r where r.song_id=song)
 then raise exception 'PRC_VIDEO_UNAVAILABLE' using errcode='P0002'; end if;

 if p_action<>'load' then
  insert into karaoke_v13.practice_settings(user_id,song_id,video_id)
  values(u,song,p_video_id) on conflict(user_id,song_id) do nothing;
  select * into strict saved from karaoke_v13.practice_settings s where s.user_id=u and s.song_id=song for update;
  if saved.video_id<>p_video_id then raise exception 'PRC_VIDEO_CHANGED' using errcode='22023'; end if;
  if saved.revision<>p_expected_revision then raise exception 'PRC_CONFLICT' using errcode='40001'; end if;
  if p_action='save_settings' then
   if not (p_payload ?& array['rate','leadSeconds','lyricId'])
    or (select count(*) from pg_catalog.jsonb_object_keys(p_payload))<>3
    or pg_catalog.jsonb_typeof(p_payload->'rate') is distinct from 'number'
    or pg_catalog.jsonb_typeof(p_payload->'leadSeconds') is distinct from 'number'
    or p_payload->>'leadSeconds' !~ '^[0-2]$'
    or pg_catalog.jsonb_typeof(p_payload->'lyricId') not in ('number','null')
   then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
   new_rate:=(p_payload->>'rate')::numeric;
   new_lead:=(p_payload->>'leadSeconds')::integer;
   if new_rate not in (0.25,0.5,0.75,1,1.25,1.5,1.75,2) then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
   if pg_catalog.jsonb_typeof(p_payload->'lyricId')='number' then
    if p_payload->>'lyricId' !~ '^[1-9][0-9]{0,15}$' or (p_payload->>'lyricId')::numeric>9007199254740991
    then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
    new_lyric:=(p_payload->>'lyricId')::bigint;
   else new_lyric:=null; end if;
   update karaoke_v13.practice_settings set playback_rate=new_rate,lead_seconds=new_lead,lyric_id=new_lyric,options_saved=true where id=saved.id;
  else
   if p_action in ('create_section','update_section') then
    if not (p_payload ?& array['startMs','endMs'])
     or pg_catalog.jsonb_typeof(p_payload->'startMs') is distinct from 'number'
     or pg_catalog.jsonb_typeof(p_payload->'endMs') is distinct from 'number'
     or p_payload->>'startMs' !~ '^[0-9]{1,10}$' or p_payload->>'endMs' !~ '^[0-9]{1,10}$'
     or (p_payload->>'startMs')::numeric>2147483647 or (p_payload->>'endMs')::numeric>2147483647
    then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
    a:=(p_payload->>'startMs')::integer; b:=(p_payload->>'endMs')::integer;
    if a>=b then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
   end if;
   if p_action='create_section' then
    if (select count(*) from pg_catalog.jsonb_object_keys(p_payload))<>2 then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
    -- Provisional bounded list. Serialized by the settings row lock.
    select count(*) into section_count from karaoke_v13.practice_sections s where s.settings_id=saved.id;
    if section_count>=100 then raise exception 'PRC_SECTION_LIMIT' using errcode='22023'; end if;
    insert into karaoke_v13.practice_sections(settings_id,start_ms,end_ms) values(saved.id,a,b);
   else
    if pg_catalog.jsonb_typeof(p_payload->'id') is distinct from 'string'
     or (p_payload->>'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or (select count(*) from pg_catalog.jsonb_object_keys(p_payload))<>(case when p_action='update_section' then 3 else 1 end)
    then raise exception 'PRC_INVALID_INPUT' using errcode='22023'; end if;
    section_id:=(p_payload->>'id')::uuid;
    if p_action='update_section' then
     update karaoke_v13.practice_sections set start_ms=a,end_ms=b,updated_at=pg_catalog.now() where id=section_id and settings_id=saved.id;
    else
     delete from karaoke_v13.practice_sections where id=section_id and settings_id=saved.id;
    end if;
    get diagnostics affected=row_count;
    if affected<>1 then raise exception 'PRC_SECTION_NOT_FOUND' using errcode='P0002'; end if;
   end if;
  end if;
  update karaoke_v13.practice_settings set revision=revision+1,updated_at=pg_catalog.now() where id=saved.id returning * into saved;
 else
  -- Lock settings when present so state and section list share one revision.
  select * into saved from karaoke_v13.practice_settings s where s.user_id=u and s.song_id=song for share;
  if found and saved.video_id<>p_video_id then raise exception 'PRC_VIDEO_CHANGED' using errcode='22023'; end if;
 end if;
 if saved.id is not null then
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',s.id,'startMs',s.start_ms,'endMs',s.end_ms) order by s.created_at,s.id),'[]'::jsonb)
  into sections from karaoke_v13.practice_sections s where s.settings_id=saved.id;
 end if;
 return pg_catalog.jsonb_build_object('videoId',p_video_id,'revision',coalesce(saved.revision,0),
  'settingsSaved',coalesce(saved.options_saved,false),'settings',pg_catalog.jsonb_build_object('rate',coalesce(saved.playback_rate,1),'leadSeconds',coalesce(saved.lead_seconds,0),'lyricId',saved.lyric_id),
  'sections',sections);
end $$;
revoke all on function karaoke_v13.prc_practice_state(uuid,text,text,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function karaoke_v13.prc_practice_state(uuid,text,text,integer,jsonb) to authenticated;
create function public.prc_practice_state(
 p_record_id uuid,p_video_id text,p_action text,p_expected_revision integer,p_payload jsonb
) returns jsonb language sql volatile security invoker set search_path='' as $$
 select karaoke_v13.prc_practice_state(p_record_id,p_video_id,p_action,p_expected_revision,p_payload)
$$;
revoke all on function public.prc_practice_state(uuid,text,text,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.prc_practice_state(uuid,text,text,integer,jsonb) to authenticated;
commit;
