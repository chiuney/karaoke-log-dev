create or replace function karaoke_v13.import_fingerprint(j jsonb) returns text language sql stable set search_path='' set timezone='Asia/Tokyo' as $$ select encode(sha256(convert_to(array_to_json(array[j->>'title',j->>'artist',j->>'original_title',j->>'original_artist',j->>'score',case when j->>'sung_at' is null then null else to_char((j->>'sung_at')::timestamptz at time zone 'Asia/Tokyo','YYYY-MM-DD HH24:MI:SS') end,j->'scoring_details'->>'pitch',j->'scoring_details'->>'stability',j->'scoring_details'->>'long_tone',j->'scoring_details'->>'dynamics',j->'scoring_details'->>'technique',j->'scoring_details'->>'kobushi_count',j->'scoring_details'->>'shakuri_count',j->'scoring_details'->>'vibrato_count',j->'scoring_details'->>'vibrato_speed',j->'scoring_details'->>'vibrato_depth',j->'scoring_details'->>'vibrato_type'])::text,'UTF8')),'hex') $$;
create or replace function karaoke_v13.check_import_hashes(t text, hashes text[]) returns integer[] language plpgsql security definer set search_path='' as $$
declare u uuid;
begin
if t is null or t !~ '^[0-9a-f]{64}$' or hashes is null or cardinality(hashes) not between 1 and 500 or exists(select 1 from unnest(hashes) h where h is null or h !~ '^[0-9a-f]{64}$') then raise exception 'INVALID_INPUT'; end if;
select it.user_id into u from karaoke_v13.import_tokens it join karaoke_v13.memberships m on m.user_id=it.user_id where it.token_hash=sha256(convert_to(t,'UTF8')) and it.expires_at>now() and m.is_active and m.deletion_requested_at is null;
if u is null then raise exception 'INVALID_TOKEN'; end if;
return array(select ord::integer from unnest(hashes) with ordinality x(h,ord) where (select count(*) from unnest(hashes) z where z=x.h)=1 and exists(select 1 from karaoke_v13.import_items i join karaoke_v13.import_batches b on b.id=i.batch_id and b.user_id=i.user_id where i.user_id=u and b.parser_version='bookmarklet-v1' and b.status='completed' and i.status in ('inserted','updated','duplicate') and karaoke_v13.import_fingerprint(i.extracted_data)=x.h));
end $$;
create or replace function public.check_import_hashes(t text, hashes text[]) returns integer[] language sql security invoker set search_path='' as $$ select karaoke_v13.check_import_hashes(t,hashes) $$;
revoke all on function karaoke_v13.import_fingerprint(jsonb) from public,anon,authenticated;
revoke all on function karaoke_v13.check_import_hashes(text,text[]) from public,anon,authenticated;
revoke all on function public.check_import_hashes(text,text[]) from public,anon,authenticated;
grant execute on function karaoke_v13.check_import_hashes(text,text[]) to anon,authenticated;
grant execute on function public.check_import_hashes(text,text[]) to anon,authenticated;
