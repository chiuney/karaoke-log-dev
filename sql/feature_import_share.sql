insert into karaoke_v13.feature_flags(feature_key,display_name,release_status) values ('score_import','採点履歴の取り込み','public'),('guest_share','ゲスト共有','public') on conflict(feature_key) do nothing;
create function karaoke_v13.can_user_use_feature(p_user uuid,p_key text) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from karaoke_v13.memberships m join karaoke_v13.feature_flags f on f.feature_key=p_key where m.user_id=p_user and m.is_active and m.deletion_requested_at is null and f.release_status <> 'off' and (m.role='admin' or f.release_status='public' or (f.release_status='beta' and exists(select 1 from karaoke_v13.feature_access_grants g where g.feature_key=f.feature_key and g.user_id=m.user_id)))) $$;
revoke all on function karaoke_v13.can_user_use_feature(uuid,text) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION karaoke_v13.check_import_hashes(t text, hashes text[])
 RETURNS integer[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid;
begin
if t is null or t !~ '^[0-9a-f]{64}$' or hashes is null or cardinality(hashes) not between 1 and 500 or exists(select 1 from unnest(hashes) h where h is null or h !~ '^[0-9a-f]{64}$') then raise exception 'INVALID_INPUT'; end if;
select it.user_id into u from karaoke_v13.import_tokens it join karaoke_v13.memberships m on m.user_id=it.user_id where it.token_hash=sha256(convert_to(t,'UTF8')) and it.expires_at>now() and m.is_active and m.deletion_requested_at is null;
if u is null then raise exception 'INVALID_TOKEN'; end if;
if not karaoke_v13.can_user_use_feature(u,'score_import') then raise exception 'FEATURE_UNAVAILABLE'; end if;
return array(select ord::integer from unnest(hashes) with ordinality x(h,ord) where (select count(*) from unnest(hashes) z where z=x.h)=1 and exists(select 1 from karaoke_v13.import_items i join karaoke_v13.import_batches b on b.id=i.batch_id and b.user_id=i.user_id where i.user_id=u and b.parser_version='bookmarklet-v1' and b.status='completed' and i.status in ('inserted','updated','duplicate') and karaoke_v13.import_fingerprint(i.extracted_data)=x.h));
end $function$;
CREATE OR REPLACE FUNCTION karaoke_v13.issue_import_token()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare u uuid:=karaoke_v13.lock_active_member(); t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''); begin if not karaoke_v13.can_user_use_feature(u,'score_import') then raise exception 'FEATURE_UNAVAILABLE'; end if;  insert into karaoke_v13.import_tokens(user_id,token_hash,expires_at) values(u,sha256(convert_to(t,'UTF8')),now()+interval '30 days') on conflict(user_id) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at,created_at=now(); return t; end $function$;
CREATE OR REPLACE FUNCTION karaoke_v13.manage_my_share(n text, p boolean, rotate boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=karaoke_v13.lock_active_member(); result jsonb;
begin if (p or rotate) and not karaoke_v13.can_user_use_feature(u,'guest_share') then raise exception 'FEATURE_UNAVAILABLE'; end if; 
 if n is null or length(btrim(n)) not between 1 and 10 or p is null or rotate is null then raise exception 'INVALID_INPUT'; end if;
 insert into karaoke_v13.profiles(user_id,display_name,is_public,share_token)
 values(u,btrim(n),p,case when p or rotate then pg_catalog.gen_random_uuid() else null end)
 on conflict(user_id) do update set display_name=excluded.display_name,is_public=excluded.is_public,
 share_token=case when rotate then pg_catalog.gen_random_uuid() when p then coalesce(profiles.share_token,pg_catalog.gen_random_uuid()) else profiles.share_token end,
 updated_at=now();
 select jsonb_build_object('display_name',display_name,'is_public',is_public,'share_token',share_token) into result from karaoke_v13.profiles where user_id=u;
 return result;
end $function$;
CREATE OR REPLACE FUNCTION karaoke_v13.receive_bookmarklet(t text, request uuid, payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare u uuid; b karaoke_v13.import_batches; h bytea; begin
if t is null or t !~ '^[0-9a-f]{64}$' or request is null or payload is null or octet_length(payload::text)>1000000 or jsonb_typeof(payload->'records') is distinct from 'array' then raise exception 'INVALID_INPUT'; end if;
if jsonb_array_length(payload->'records') not between 1 and 500 then raise exception 'INVALID_INPUT'; end if;
h:=sha256(convert_to(t,'UTF8'));
select user_id into u from karaoke_v13.import_tokens where token_hash=h and expires_at>now();
if u is null then raise exception 'INVALID_TOKEN'; end if;
perform 1 from karaoke_v13.memberships where user_id=u and is_active and deletion_requested_at is null for update;
if not found then raise exception 'INVALID_TOKEN'; end if;
perform 1 from karaoke_v13.import_tokens where user_id=u and token_hash=h and expires_at>now();
if not found then raise exception 'INVALID_TOKEN'; end if;
if not karaoke_v13.can_user_use_feature(u,'score_import') then raise exception 'FEATURE_UNAVAILABLE'; end if;
h:=sha256(convert_to(payload::text,'UTF8'));
select * into b from karaoke_v13.import_batches where user_id=u and request_id=request;
if found then if b.payload_hash<>h or b.parser_version<>'bookmarklet-v1' then raise exception 'INVALID_INPUT'; end if; return b.id; end if;
if (select count(*) from karaoke_v13.import_batches where user_id=u and created_at>now()-interval '1 hour' and parser_version='bookmarklet-v1')>=10 then raise exception 'RATE_LIMIT'; end if;
if exists(select 1 from jsonb_array_elements(payload->'records') j where jsonb_typeof(j) is distinct from 'object' or nullif(btrim(j->>'title'),'') is null or nullif(btrim(j->>'artist'),'') is null or length(j->>'title')>500 or length(j->>'artist')>500 or j->>'score' is null or (j->>'score') !~ '^[0-9]{1,3}(\.[0-9]{1,3})?$' or (j->>'score')::numeric>100 or (j - array['title','artist','original_title','original_artist','score','sung_at','source_order','scoring_details']) <> '{}'::jsonb) then raise exception 'INVALID_RECORD'; end if;
insert into karaoke_v13.import_batches(user_id,source_type,request_id,payload_hash,parser_version,expected_count) values(u,'shortcut',request,h,'bookmarklet-v1',jsonb_array_length(payload->'records')) returning * into b;
insert into karaoke_v13.import_items(batch_id,user_id,item_no,extracted_data) select b.id,u,ordinality,value from jsonb_array_elements(payload->'records') with ordinality;
return b.id; end $function$;
CREATE OR REPLACE FUNCTION karaoke_v13.set_my_share_state(p boolean, rotate boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=karaoke_v13.lock_active_member();
begin if (p or rotate) and not karaoke_v13.can_user_use_feature(u,'guest_share') then raise exception 'FEATURE_UNAVAILABLE'; end if; 
 if p is null or rotate is null then raise exception 'INVALID_INPUT'; end if;
 update karaoke_v13.profiles set is_public=p,share_token=case when rotate then pg_catalog.gen_random_uuid() when p then coalesce(share_token,pg_catalog.gen_random_uuid()) else share_token end,updated_at=now() where user_id=u and length(btrim(display_name)) between 1 and 10;
 if not found then raise exception 'INVALID_INPUT'; end if;
 return karaoke_v13.get_my_share();
end $function$;
CREATE OR REPLACE FUNCTION karaoke_v13.start_import(request uuid, source text, payload jsonb, parser text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare u uuid:=karaoke_v13.lock_active_member();b karaoke_v13.import_batches;h bytea:=sha256(convert_to(payload::text,'UTF8'));begin if not karaoke_v13.can_user_use_feature(u,'score_import') then raise exception 'FEATURE_UNAVAILABLE'; end if;  if request is null or source is null or source not in ('screenshot','shortcut') or parser is null or jsonb_typeof(payload->'records') is distinct from 'array' then raise exception 'INVALID_INPUT';end if;if jsonb_array_length(payload->'records') not between 1 and 500 then raise exception 'INVALID_INPUT';end if;select * into b from karaoke_v13.import_batches where user_id=u and request_id=request;if found then if b.payload_hash<>h or b.source_type<>source then raise exception 'INVALID_INPUT';end if;return b.id;end if;insert into karaoke_v13.import_batches(user_id,source_type,request_id,payload_hash,parser_version,expected_count) values(u,source,request,h,parser,jsonb_array_length(payload->'records')) returning * into b;insert into karaoke_v13.import_items(batch_id,user_id,item_no,extracted_data) select b.id,u,ordinality,value from jsonb_array_elements(payload->'records') with ordinality;return b.id;end$function$;
