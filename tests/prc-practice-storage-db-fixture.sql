-- ONLY in a fresh, dedicated LOCAL PostgreSQL cluster/database named
-- prc_practice_fixture. Never point this at Supabase or an existing DB.
\set ON_ERROR_STOP on
select (current_database()='prc_practice_fixture' and inet_server_addr() is null
 and to_regnamespace('auth') is null and to_regnamespace('karaoke_v13') is null
 and not exists(select 1 from pg_roles where rolname in ('anon','authenticated','service_role'))) as fixture_safe \gset
\if :fixture_safe
\else
 \echo 'Refusing to run outside a fresh local fixture cluster'
 select 1/0; -- ON_ERROR_STOP: fail rather than report a skipped fixture as a pass.
\endif
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema karaoke_v13;
grant usage on schema karaoke_v13 to authenticated;
create table auth.users(id uuid primary key);
create table karaoke_v13.memberships(user_id uuid primary key references auth.users on delete cascade,is_active boolean not null,revoked_at timestamptz,deletion_requested_at timestamptz,feature boolean not null);
create table karaoke_v13.songs(id uuid primary key,title text,artist text);
create table karaoke_v13.singing_records(id uuid primary key,user_id uuid not null references auth.users on delete cascade,song_id uuid not null references karaoke_v13.songs,is_visible boolean not null);
create table karaoke_v13.song_practice_videos(song_id uuid primary key references karaoke_v13.songs,video_id text not null,youtube_checked_at timestamptz not null);
create table karaoke_v13.song_practice_video_retirements(song_id uuid primary key references karaoke_v13.songs);
-- Synthetic auth (not Supabase authentication or a live test).
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('prc.fixture.uid',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',coalesce(current_setting('prc.fixture.anonymous',true),'false')='true')$$;
create function karaoke_v13.require_active_member() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from karaoke_v13.memberships m where m.user_id=auth.uid() and m.is_active and m.revoked_at is null and m.deletion_requested_at is null) then raise exception 'forbidden' using errcode='42501';end if;
 return auth.uid();
end$$;
create function karaoke_v13.lock_active_member() returns uuid language plpgsql security definer set search_path='' as $$
begin
 perform 1 from karaoke_v13.memberships m where m.user_id=auth.uid() and m.is_active and m.revoked_at is null and m.deletion_requested_at is null for update;
 if not found then raise exception 'forbidden' using errcode='42501';end if;return auth.uid();
end$$;
create function karaoke_v13.can_use_feature(p_key text) returns boolean language sql stable security definer set search_path='' as $$ select p_key='singing_practice' and exists(select 1 from karaoke_v13.memberships m where m.user_id=auth.uid() and m.feature and m.is_active) $$;
create function karaoke_v13.prc_video_record_context(p_record_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid; result jsonb;
begin
 u:=karaoke_v13.require_active_member();
 if u is null or u is distinct from auth.uid() or coalesce(auth.jwt()->>'is_anonymous','false')='true'
 or not karaoke_v13.can_use_feature('singing_practice')
 or not exists(select 1 from karaoke_v13.memberships m where m.user_id=u and m.is_active and m.revoked_at is null and m.deletion_requested_at is null)
 then raise exception 'forbidden' using errcode='42501';end if;
 select jsonb_build_object('id',s.id,'title',s.title,'artist',s.artist) into result
 from karaoke_v13.singing_records r join karaoke_v13.songs s on s.id=r.song_id
 where r.id=p_record_id and r.user_id=u and r.is_visible=true;
 if result is null then raise exception 'song_not_found' using errcode='P0002';end if;return result;
end$$;
insert into auth.users values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into karaoke_v13.memberships values('00000000-0000-4000-8000-000000000001',true,null,null,true),('00000000-0000-4000-8000-000000000002',true,null,null,true);
insert into karaoke_v13.songs values('00000000-0000-4000-8000-000000000010','Synthetic track','Synthetic artist');
insert into karaoke_v13.singing_records values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',true),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010',true),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',true);
insert into karaoke_v13.song_practice_videos values('00000000-0000-4000-8000-000000000010','abcdefghijk',now());
\ir ../database-drafts/prc-practice-settings.sql
do $$
begin
 if has_table_privilege('authenticated','karaoke_v13.practice_settings','SELECT') or has_table_privilege('authenticated','karaoke_v13.practice_sections','INSERT') or has_function_privilege('anon','public.prc_practice_state(uuid,text,text,integer,jsonb)','EXECUTE') or has_function_privilege('service_role','public.prc_practice_state(uuid,text,text,integer,jsonb)','EXECUTE') then raise exception 'grant test failed';end if;
end$$;
set role authenticated;
do $$
declare ra uuid:='00000000-0000-4000-8000-000000000011'; rb uuid:='00000000-0000-4000-8000-000000000012'; ra2 uuid:='00000000-0000-4000-8000-000000000013'; v text:='abcdefghijk'; st jsonb; sid text;
begin
 perform set_config('prc.fixture.uid','00000000-0000-4000-8000-000000000001',false);
 st:=public.prc_practice_state(ra,v,'load',null,'{}');
 if st->>'revision'<>'0' or st->>'settingsSaved'<>'false' then raise exception 'initial state';end if;
 st:=public.prc_practice_state(ra,v,'create_section',0,'{"startMs":1000,"endMs":3000}');
 sid:=st->'sections'->0->>'id';
 if sid is null or st->>'revision'<>'1' or st->>'settingsSaved'<>'false' then raise exception 'create';end if;
 st:=public.prc_practice_state(ra,v,'save_settings',1,'{"rate":0.75,"leadSeconds":2,"lyricId":123}');
 if st->'settings'->>'lyricId'<>'123' or st->>'settingsSaved'<>'true' then raise exception 'settings';end if;
 st:=public.prc_practice_state(ra2,v,'load',null,'{}');
 if st->>'revision'<>'2' or st->'sections'->0->>'id'<>sid then raise exception 'same user/song reuse';end if;
 begin perform public.prc_practice_state(ra,v,'create_section',1,'{"startMs":1,"endMs":2}');raise exception 'accepted stale revision';exception when serialization_failure then null;end;
 begin perform public.prc_practice_state(ra,v,'save_settings',2,'{"rate":1,"leadSeconds":0,"lyricId":null,"lyrics":"invalid"}');raise exception 'accepted extra field';exception when invalid_parameter_value then null;end;
 begin perform public.prc_practice_state(rb,v,'load',null,'{}');raise exception 'read other history';exception when no_data_found then null;end;
 perform set_config('prc.fixture.uid','00000000-0000-4000-8000-000000000002',false);
 st:=public.prc_practice_state(rb,v,'load',null,'{}');
 if st->>'revision'<>'0' or jsonb_array_length(st->'sections')<>0 then raise exception 'cross owner leak';end if;
 begin perform public.prc_practice_state(rb,v,'delete_section',0,jsonb_build_object('id',sid));raise exception 'cross owner delete';exception when no_data_found then null;end;
 perform set_config('prc.fixture.anonymous','true',false);
 begin perform public.prc_practice_state(rb,v,'load',null,'{}');raise exception 'anonymous permitted';exception when insufficient_privilege then null;end;
 perform set_config('prc.fixture.anonymous','false',false);
 perform set_config('prc.fixture.uid','00000000-0000-4000-8000-000000000001',false);
 st:=public.prc_practice_state(ra,v,'update_section',2,jsonb_build_object('id',sid,'startMs',1200,'endMs',2900));
 if st->'sections'->0->>'startMs'<>'1200' then raise exception 'update';end if;
 st:=public.prc_practice_state(ra,v,'delete_section',3,jsonb_build_object('id',sid));
 if jsonb_array_length(st->'sections')<>0 then raise exception 'delete';end if;
 st:=public.prc_practice_state(ra,v,'create_section',4,'{"startMs":1000,"endMs":2000}');
 begin perform public.prc_practice_state(ra,'12345678901','load',null,'{}');raise exception 'wrong video permitted';exception when no_data_found then null;end;
end$$;
reset role;
update karaoke_v13.memberships set feature=false where user_id='00000000-0000-4000-8000-000000000001';
set role authenticated;
do $$begin
 begin perform public.prc_practice_state('00000000-0000-4000-8000-000000000011','abcdefghijk','load',null,'{}');raise exception 'disabled feature permitted';exception when insufficient_privilege then null;end;
end$$;
reset role;
delete from auth.users where id='00000000-0000-4000-8000-000000000001';
do $$begin
 if exists(select 1 from karaoke_v13.practice_settings) or exists(select 1 from karaoke_v13.practice_sections) then raise exception 'cascade or rolled-back other owner mutation';end if;
end$$;
\echo 'Synthetic fixture assertions completed'
