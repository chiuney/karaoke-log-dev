-- Draft: privileged input for server-side aggregation only. Never grant to browser roles.
begin;
create or replace function karaoke_v13.read_shared_analysis_input(token uuid)
returns jsonb language sql security definer set search_path='' as $$
 select case when not p.is_public then jsonb_build_object('state','private') else jsonb_build_object('display_name',p.display_name,'records',coalesce((
 select jsonb_agg(jsonb_build_object(
 'registration_no',r.registration_no,'source_order',r.source_order,
 'is_visible',true,'score',r.score,'date_precision',r.date_precision,
 'sung_date',r.sung_date,'sung_month',r.sung_month,'sung_at',r.sung_at,
 'artist',s.artist,'title',case when s.artist='RADWIMPS' and s.title in ('スパークル [original ver.]','前前前世 [original ver.]') then left(s.title,length(s.title)-length(' [original ver.]')) when s.artist='槇原敬之' and s.title='どんなときも。' then 'どんなときも' else regexp_replace(s.title,'《(本人映像|生演奏)》$','') end,
 'scoring_method',r.scoring_method,'scoring_details',case when d.record_id is null then null else jsonb_build_object('pitch',d.pitch,'stability',d.stability,'long_tone',d.long_tone,'dynamics',d.dynamics,'technique',d.technique) end
 ) order by r.registration_no)
 from karaoke_v13.singing_records r join karaoke_v13.songs s on s.id=r.song_id
 left join karaoke_v13.scoring_details d on d.record_id=r.id and d.user_id=r.user_id
 where r.user_id=p.user_id and r.is_visible
 ) ,'[]'::jsonb)) end
 from karaoke_v13.profiles p join karaoke_v13.memberships m using(user_id)
 where p.share_token=token and m.is_active and m.deletion_requested_at is null
$$;
create or replace function public.read_shared_analysis_input(token uuid) returns jsonb language sql security invoker set search_path='' as $$select karaoke_v13.read_shared_analysis_input(token)$$;
revoke all on function public.read_shared_analysis_input(uuid),karaoke_v13.read_shared_analysis_input(uuid) from public,anon,authenticated;
grant usage on schema karaoke_v13 to service_role;
grant execute on function public.read_shared_analysis_input(uuid),karaoke_v13.read_shared_analysis_input(uuid) to service_role;
commit;
