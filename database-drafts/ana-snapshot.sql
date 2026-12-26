-- D42 candidate only; do not apply without separate approval.
begin;
create function karaoke_v13.list_my_analysis_snapshot() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare u uuid:=karaoke_v13.require_active_member(); result jsonb;
begin
 with member as (select user_id from karaoke_v13.memberships where user_id=u and is_active and deletion_requested_at is null),
 originals as (select r.* from karaoke_v13.singing_records r join member m on m.user_id=r.user_id),
 raw as (select r.id,r.song_id,r.is_visible,r.score,r.scoring_method,r.detail_status,r.date_precision,r.sung_at,r.sung_date,r.sung_month,r.source_order,r.order_confidence,r.registration_no,
 case when s.artist='RADWIMPS' and s.title in ('スパークル [original ver.]','前前前世 [original ver.]') then left(s.title,length(s.title)-length(' [original ver.]')) when s.artist='槇原敬之' and s.title='どんなときも。' then 'どんなときも' else regexp_replace(s.title,'《(本人映像|生演奏)》$','') end as title,s.artist,
 case when d.record_id is null then null else jsonb_build_object('pitch',d.pitch,'stability',d.stability,'long_tone',d.long_tone,'dynamics',d.dynamics,'technique',d.technique) end as scoring_details
 from originals r join karaoke_v13.songs s on s.id=r.song_id left join karaoke_v13.scoring_details d on d.record_id=r.id and d.user_id=r.user_id),
 bounded as (select * from raw order by registration_no limit 5001),
 packed as (select count(*) as total,count(distinct id) as unique_ids,coalesce(jsonb_agg(to_jsonb(b) order by registration_no),'[]'::jsonb) as rows from bounded b)
 select case when not exists(select 1 from member) then null when total>5000 or total<>(select count(*) from originals) or unique_ids<>total or octet_length(rows::text)>1048576 then jsonb_build_object('complete',false,'rows',null,'total',null) else jsonb_build_object('complete',true,'rows',rows,'total',total) end into result from packed;
 if result is null then raise exception 'MEMBERSHIP_REQUIRED'; end if;
 return result;
end $$;
alter function karaoke_v13.list_my_analysis_snapshot() owner to postgres;
revoke all on function karaoke_v13.list_my_analysis_snapshot() from public,anon,service_role;
grant execute on function karaoke_v13.list_my_analysis_snapshot() to authenticated;
create function public.list_my_analysis_snapshot() returns jsonb language sql set search_path to '' as $$select karaoke_v13.list_my_analysis_snapshot()$$;
alter function public.list_my_analysis_snapshot() owner to postgres;
revoke all on function public.list_my_analysis_snapshot() from public,anon,service_role;
grant execute on function public.list_my_analysis_snapshot() to authenticated;
commit;
