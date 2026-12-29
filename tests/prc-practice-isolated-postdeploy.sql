-- Only after explicit deployment to karaoke-log-test. Runner verifies project
-- ref mpewcakridmkfwefcilm externally. No permanent test records or credentials.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
do $$begin
 if to_regnamespace('bcptest_private') is null
 or to_regclass('karaoke_v13.practice_settings') is null
 or to_regclass('karaoke_v13.practice_sections') is null
 or to_regprocedure('public.prc_practice_state(uuid,text,text,integer,jsonb)') is null
 or (select release_status from karaoke_v13.feature_flags where feature_key='singing_practice') is distinct from 'dev'
 or exists(select 1 from auth.users where id='d5b90000-0000-4000-8000-000000000001')
 or exists(select 1 from karaoke_v13.songs where id='d5b90000-0000-4000-8000-000000000010')
 or exists(select 1 from karaoke_v13.singing_records where registration_no=-950011)
 then raise exception 'PRC_POSTDEPLOY_PRECONDITION';end if;
end$$;
insert into auth.users(id,aud,role,email,is_anonymous)
values('d5b90000-0000-4000-8000-000000000001','authenticated','authenticated','prc-postdeploy-d5b9@example.invalid',false);
insert into karaoke_v13.memberships(user_id,role) values('d5b90000-0000-4000-8000-000000000001','admin');
insert into auth.sessions(id,user_id,created_at,updated_at,not_after)
values('d5b90000-0000-4000-8000-000000000021','d5b90000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 hour');
insert into bcptest_private.session_binding(session_id,user_id,incarnation,epoch)
select s.id,s.user_id,g.incarnation,g.epoch from auth.sessions s join bcptest_private.owner_generation g on g.user_id=s.user_id
where s.id='d5b90000-0000-4000-8000-000000000021';
insert into karaoke_v13.songs(id,title,artist)
values('d5b90000-0000-4000-8000-000000000010','PRC postdeploy d5b9','PRC synthetic artist');
insert into karaoke_v13.singing_records(id,user_id,song_id,registration_no,score,is_visible)
values('d5b90000-0000-4000-8000-000000000011','d5b90000-0000-4000-8000-000000000001','d5b90000-0000-4000-8000-000000000010',-950011,80,true);
insert into karaoke_v13.song_practice_videos(song_id,video_id,youtube_checked_at)
values('d5b90000-0000-4000-8000-000000000010','abcdefghijk',now());
set local role authenticated;
do $$
declare r uuid:='d5b90000-0000-4000-8000-000000000011'; v text:='abcdefghijk'; st jsonb; sid text;
begin
 perform set_config('request.jwt.claim.sub','d5b90000-0000-4000-8000-000000000001',true);
 perform set_config('request.jwt.claims','{"sub":"d5b90000-0000-4000-8000-000000000001","role":"authenticated","session_id":"d5b90000-0000-4000-8000-000000000021","is_anonymous":false}',true);
 st:=public.prc_practice_state(r,v,'load',null,'{}');
 if st->>'revision' is distinct from '0' then raise exception 'POSTDEPLOY_LOAD';end if;
 st:=public.prc_practice_state(r,v,'create_section',0,'{"startMs":1000,"endMs":2000}');
 sid:=st->'sections'->0->>'id';
 if sid is null or st->>'revision' is distinct from '1' then raise exception 'POSTDEPLOY_SECTION';end if;
 st:=public.prc_practice_state(r,v,'save_settings',1,'{"rate":0.75,"leadSeconds":2,"lyricId":123}');
 st:=public.prc_practice_state(r,v,'load',null,'{}');
 if st->>'revision' is distinct from '2' or st->'settings' is distinct from '{"rate":0.75,"leadSeconds":2,"lyricId":123}'::jsonb or st->'sections'->0->>'id' is distinct from sid then raise exception 'POSTDEPLOY_SAVE_READBACK';end if;
end$$;
reset role;
rollback;
select 'PRC_POSTDEPLOY_SMOKE_COMPLETE' as result,
 to_regclass('karaoke_v13.practice_settings') is not null
 and to_regclass('karaoke_v13.practice_sections') is not null
 and to_regprocedure('public.prc_practice_state(uuid,text,text,integer,jsonb)') is not null as deployed,
 not exists(select 1 from auth.users where id='d5b90000-0000-4000-8000-000000000001')
 and not exists(select 1 from karaoke_v13.songs where id='d5b90000-0000-4000-8000-000000000010')
 and not exists(select 1 from karaoke_v13.practice_settings where user_id='d5b90000-0000-4000-8000-000000000001') as fixture_removed;
