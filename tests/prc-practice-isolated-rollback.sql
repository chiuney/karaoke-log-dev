-- Transactional rehearsal template; never a migration, never production.
-- Runner MUST verify karaoke-log-test project identity and replace exactly
-- the placeholder with the reviewed draft's body (no BEGIN/COMMIT).
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $$
begin
 if current_database()<>'postgres' or to_regnamespace('bcptest_private') is null
 or to_regclass('karaoke_v13.practice_settings') is not null
 or to_regclass('karaoke_v13.practice_sections') is not null
 or to_regprocedure('public.prc_practice_state(uuid,text,text,integer,jsonb)') is not null
 or to_regprocedure('karaoke_v13.prc_practice_state(uuid,text,text,integer,jsonb)') is not null
 or (select release_status from karaoke_v13.feature_flags where feature_key='singing_practice') is distinct from 'dev'
 or exists(select 1 from auth.users where id in ('d5b80000-0000-4000-8000-000000000001','d5b80000-0000-4000-8000-000000000002','d5b80000-0000-4000-8000-000000000003'))
 or exists(select 1 from karaoke_v13.songs where id='d5b80000-0000-4000-8000-000000000010')
 or exists(select 1 from karaoke_v13.singing_records where registration_no in (-950001,-950002,-950003,-950004,-950005))
 then raise exception 'PRC_REHEARSAL_PRECONDITION'; end if;
end$$;
-- PRC_DRAFT_BODY_PLACEHOLDER
-- Synthetic accounts, no real JWT issuance/login, no existing account update.
insert into auth.users(id,aud,role,email,is_anonymous) values
 ('d5b80000-0000-4000-8000-000000000001','authenticated','authenticated','prc-rollback-a-d5b8@example.invalid',false),
 ('d5b80000-0000-4000-8000-000000000002','authenticated','authenticated','prc-rollback-b-d5b8@example.invalid',false),
 ('d5b80000-0000-4000-8000-000000000003','authenticated','authenticated','prc-rollback-c-d5b8@example.invalid',false);
-- Admin is eligible under existing dev flag; member C is denied.
insert into karaoke_v13.memberships(user_id,role) values
 ('d5b80000-0000-4000-8000-000000000001','admin'),
 ('d5b80000-0000-4000-8000-000000000002','admin'),
 ('d5b80000-0000-4000-8000-000000000003','member');
insert into auth.sessions(id,user_id,created_at,updated_at,not_after) values
 ('d5b80000-0000-4000-8000-000000000021','d5b80000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 hour'),
 ('d5b80000-0000-4000-8000-000000000022','d5b80000-0000-4000-8000-000000000002',now(),now(),now()+interval '1 hour'),
 ('d5b80000-0000-4000-8000-000000000023','d5b80000-0000-4000-8000-000000000003',now(),now(),now()+interval '1 hour'),
 ('d5b80000-0000-4000-8000-000000000024','d5b80000-0000-4000-8000-000000000001',now(),now(),now()-interval '1 hour');
-- Fixture-only binding to the generated incarnation/epoch. No hook or real
-- JWT validation claim; the existing DB authorization function is exercised.
insert into bcptest_private.session_binding(session_id,user_id,incarnation,epoch)
select s.id,s.user_id,g.incarnation,g.epoch from auth.sessions s
join bcptest_private.owner_generation g on g.user_id=s.user_id
where s.id in ('d5b80000-0000-4000-8000-000000000021','d5b80000-0000-4000-8000-000000000022','d5b80000-0000-4000-8000-000000000023','d5b80000-0000-4000-8000-000000000024');
insert into karaoke_v13.songs(id,title,artist) values('d5b80000-0000-4000-8000-000000000010','PRC rollback fixture d5b8','PRC synthetic artist');
insert into karaoke_v13.singing_records(id,user_id,song_id,registration_no,score,is_visible) values
 ('d5b80000-0000-4000-8000-000000000011','d5b80000-0000-4000-8000-000000000001','d5b80000-0000-4000-8000-000000000010',-950001,80,true),
 ('d5b80000-0000-4000-8000-000000000012','d5b80000-0000-4000-8000-000000000002','d5b80000-0000-4000-8000-000000000010',-950002,80,true),
 ('d5b80000-0000-4000-8000-000000000013','d5b80000-0000-4000-8000-000000000001','d5b80000-0000-4000-8000-000000000010',-950003,80,true),
 ('d5b80000-0000-4000-8000-000000000014','d5b80000-0000-4000-8000-000000000001','d5b80000-0000-4000-8000-000000000010',-950004,80,false),
 ('d5b80000-0000-4000-8000-000000000015','d5b80000-0000-4000-8000-000000000003','d5b80000-0000-4000-8000-000000000010',-950005,80,true);
insert into karaoke_v13.song_practice_videos(song_id,video_id,youtube_checked_at)
values('d5b80000-0000-4000-8000-000000000010','abcdefghijk',now());
-- SQL ACL tests (direct access denied for both tables; RPC role whitelist).
do $$
declare r text; t text; f text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
  foreach t in array array['karaoke_v13.practice_settings','karaoke_v13.practice_sections'] loop
   if has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
   then raise exception 'PRC_ACL_TABLE'; end if;
  end loop;
  foreach f in array array['public.prc_practice_state(uuid,text,text,integer,jsonb)','karaoke_v13.prc_practice_state(uuid,text,text,integer,jsonb)'] loop
   if has_function_privilege(r,f,'EXECUTE') is distinct from (r='authenticated')
   then raise exception 'PRC_ACL_RPC'; end if;
  end loop;
 end loop;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='karaoke_v13' and c.relname in ('practice_settings','practice_sections') and c.relrowsecurity)<>2 then raise exception 'PRC_RLS'; end if;
end$$;
set local role authenticated;
do $$
declare
 ua text:='d5b80000-0000-4000-8000-000000000001'; ub text:='d5b80000-0000-4000-8000-000000000002'; uc text:='d5b80000-0000-4000-8000-000000000003';
 sa text:='d5b80000-0000-4000-8000-000000000021'; sb text:='d5b80000-0000-4000-8000-000000000022'; sc text:='d5b80000-0000-4000-8000-000000000023';
 ra uuid:='d5b80000-0000-4000-8000-000000000011'; rb uuid:='d5b80000-0000-4000-8000-000000000012';
 ra2 uuid:='d5b80000-0000-4000-8000-000000000013'; hidden uuid:='d5b80000-0000-4000-8000-000000000014'; rc uuid:='d5b80000-0000-4000-8000-000000000015';
 v text:='abcdefghijk'; st jsonb; sid text; rev integer; i integer;
begin
 perform set_config('request.jwt.claim.sub',ua,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','authenticated','session_id',sa,'is_anonymous',false)::text,true);
 -- T01 default values; no settings row persisted by load.
 st:=public.prc_practice_state(ra,v,'load',null,'{}');
 if st is distinct from '{"videoId":"abcdefghijk","revision":0,"settingsSaved":false,"settings":{"rate":1,"leadSeconds":0,"lyricId":null},"sections":[]}'::jsonb then raise exception 'T01_INITIAL';end if;
 -- T02 create; no fictional saved settings.
 st:=public.prc_practice_state(ra,v,'create_section',0,'{"startMs":1000,"endMs":3000}');sid:=st->'sections'->0->>'id';
 if sid is null or st->>'revision' is distinct from '1' or st->>'settingsSaved' is distinct from 'false' then raise exception 'T02_CREATE';end if;
 -- T03 save options with ID only.
 st:=public.prc_practice_state(ra,v,'save_settings',1,'{"rate":0.75,"leadSeconds":2,"lyricId":123}');
 if st->'settings' is distinct from '{"rate":0.75,"leadSeconds":2,"lyricId":123}'::jsonb or st->>'settingsSaved' is distinct from 'true' then raise exception 'T03_SETTINGS';end if;
 -- T04 same owner/song, different history record.
 st:=public.prc_practice_state(ra2,v,'load',null,'{}');
 if st->>'revision' is distinct from '2' or st->'sections'->0->>'id' is distinct from sid then raise exception 'T04_REUSE';end if;
 -- T05 revision conflict; T06 extra lyrics field; T07 invalid range.
 begin perform public.prc_practice_state(ra,v,'create_section',1,'{"startMs":1,"endMs":2}');raise exception 'T05_STALE_ACCEPTED';exception when serialization_failure then null;end;
 begin perform public.prc_practice_state(ra,v,'save_settings',2,'{"rate":1,"leadSeconds":0,"lyricId":null,"lyrics":"synthetic"}');raise exception 'T06_TEXT_ACCEPTED';exception when invalid_parameter_value then null;end;
 begin perform public.prc_practice_state(ra,v,'create_section',2,'{"startMs":3,"endMs":2}');raise exception 'T07_INVALID_RANGE';exception when invalid_parameter_value then null;end;
 -- T08 other user's record; T09 hidden record; T10 wrong video.
 begin perform public.prc_practice_state(rb,v,'load',null,'{}');raise exception 'T08_OTHER_RECORD';exception when no_data_found then null;end;
 begin perform public.prc_practice_state(hidden,v,'load',null,'{}');raise exception 'T09_HIDDEN_RECORD';exception when no_data_found then null;end;
 begin perform public.prc_practice_state(ra,'12345678901','load',null,'{}');raise exception 'T10_WRONG_VIDEO';exception when no_data_found then null;end;
 -- T11 different user same song starts empty; T12 cannot mutate another section.
 perform set_config('request.jwt.claim.sub',ub,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',ub,'role','authenticated','session_id',sb,'is_anonymous',false)::text,true);
 st:=public.prc_practice_state(rb,v,'load',null,'{}');
 if st->>'revision' is distinct from '0' or jsonb_array_length(st->'sections')<>0 then raise exception 'T11_CROSS_USER_LEAK';end if;
 begin perform public.prc_practice_state(rb,v,'delete_section',0,jsonb_build_object('id',sid));raise exception 'T12_CROSS_USER_DELETE';exception when no_data_found then null;end;
 -- T13 anonymous; T14 session owned by another; T15 member not eligible in dev.
 perform set_config('request.jwt.claims',jsonb_build_object('sub',ub,'role','authenticated','session_id',sb,'is_anonymous',true)::text,true);
 begin perform public.prc_practice_state(rb,v,'load',null,'{}');raise exception 'T13_ANON';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',ub,'role','authenticated','session_id',sa,'is_anonymous',false)::text,true);
 begin perform public.prc_practice_state(rb,v,'load',null,'{}');raise exception 'T14_OTHER_SESSION';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',uc,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uc,'role','authenticated','session_id',sc,'is_anonymous',false)::text,true);
 begin perform public.prc_practice_state(rc,v,'load',null,'{}');raise exception 'T15_FEATURE_DENIED';exception when insufficient_privilege then null;end;
 -- T16 expired session.
 perform set_config('request.jwt.claim.sub',ua,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','authenticated','session_id','d5b80000-0000-4000-8000-000000000024','is_anonymous',false)::text,true);
 begin perform public.prc_practice_state(ra,v,'load',null,'{}');raise exception 'T16_EXPIRED_SESSION';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','authenticated','session_id',sa,'is_anonymous',false)::text,true);
 -- T17 update; T18 delete; T19 section cap and rejection does not change revision.
 st:=public.prc_practice_state(ra,v,'update_section',2,jsonb_build_object('id',sid,'startMs',1200,'endMs',2900));
 if st->'sections'->0->>'startMs' is distinct from '1200' then raise exception 'T17_UPDATE';end if;
 st:=public.prc_practice_state(ra,v,'delete_section',3,jsonb_build_object('id',sid));
 if jsonb_array_length(st->'sections')<>0 then raise exception 'T18_DELETE';end if;
 rev:=4;
 for i in 1..100 loop
  st:=public.prc_practice_state(ra,v,'create_section',rev,jsonb_build_object('startMs',i*1000,'endMs',i*1000+500));rev:=rev+1;
 end loop;
 if jsonb_array_length(st->'sections')<>100 then raise exception 'T19_CAP_SETUP';end if;
 begin perform public.prc_practice_state(ra,v,'create_section',rev,'{"startMs":1,"endMs":2}');raise exception 'T19_CAP_ACCEPTED';exception when invalid_parameter_value then null;end;
 st:=public.prc_practice_state(ra,v,'load',null,'{}');
 if (st->>'revision')::integer<>rev or jsonb_array_length(st->'sections')<>100 then raise exception 'T19_CAP_STATE';end if;
end$$;
reset role;
-- T20 stale mapping; T21 changed mapping refuses previous timestamps;
-- T22 retired mapping. Only the fixture's own song is touched.
update karaoke_v13.song_practice_videos set youtube_checked_at=now()-interval '721 hours' where song_id='d5b80000-0000-4000-8000-000000000010';
set local role authenticated;
do $$begin
 begin perform public.prc_practice_state('d5b80000-0000-4000-8000-000000000011','abcdefghijk','load',null,'{}');raise exception 'T20_EXPIRED_MAPPING';exception when no_data_found then null;end;
end$$;
reset role;
update karaoke_v13.song_practice_videos set youtube_checked_at=now(),video_id='12345678901' where song_id='d5b80000-0000-4000-8000-000000000010';
set local role authenticated;
do $$begin
 begin perform public.prc_practice_state('d5b80000-0000-4000-8000-000000000011','12345678901','load',null,'{}');raise exception 'T21_CHANGED_MAPPING';exception when invalid_parameter_value then null;end;
end$$;
reset role;
delete from karaoke_v13.song_practice_videos where song_id='d5b80000-0000-4000-8000-000000000010';
insert into karaoke_v13.song_practice_video_retirements(song_id) values('d5b80000-0000-4000-8000-000000000010');
set local role authenticated;
do $$begin
 begin perform public.prc_practice_state('d5b80000-0000-4000-8000-000000000011','12345678901','load',null,'{}');raise exception 'T22_RETIRED';exception when no_data_found then null;end;
end$$;
reset role;
-- T23 revoked member; T24 FK cascade on actual auth-user deletion.
update karaoke_v13.memberships set is_active=false,revoked_at=now() where user_id='d5b80000-0000-4000-8000-000000000001';
set local role authenticated;
do $$begin
 begin perform public.prc_practice_state('d5b80000-0000-4000-8000-000000000011','12345678901','load',null,'{}');raise exception 'T23_REVOKED';exception when insufficient_privilege then null;end;
end$$;
reset role;
delete from auth.users where id='d5b80000-0000-4000-8000-000000000001';
do $$begin
 if exists(select 1 from karaoke_v13.practice_settings) or exists(select 1 from karaoke_v13.practice_sections) then raise exception 'T24_CASCADE';end if;
end$$;
rollback;
-- The response is returned only after all assertions and ROLLBACK succeed.
select 'PRC_ROLLBACK_REHEARSAL_COMPLETE' as result,24 as scenario_count,
 to_regclass('karaoke_v13.practice_settings') is null and to_regclass('karaoke_v13.practice_sections') is null
 and to_regprocedure('public.prc_practice_state(uuid,text,text,integer,jsonb)') is null
 and to_regprocedure('karaoke_v13.prc_practice_state(uuid,text,text,integer,jsonb)') is null as draft_removed,
 not exists(select 1 from auth.users where id in ('d5b80000-0000-4000-8000-000000000001','d5b80000-0000-4000-8000-000000000003','d5b80000-0000-4000-8000-000000000002'))
 and not exists(select 1 from karaoke_v13.songs where id='d5b80000-0000-4000-8000-000000000010') as fixture_removed;
