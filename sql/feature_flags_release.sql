-- Requires existing karaoke_v13.require_admin(), require_active_member(), lock_active_member().
-- feature_flags_core
create table karaoke_v13.feature_flags(feature_key text primary key,display_name text not null,release_status text not null default 'dev' check(release_status in ('dev','beta','public','off')),updated_at timestamptz not null default now(),updated_by uuid);
create table karaoke_v13.feature_access_grants(feature_key text not null references karaoke_v13.feature_flags(feature_key),user_id uuid not null,created_at timestamptz not null default now(),created_by uuid not null,primary key(feature_key,user_id));
alter table karaoke_v13.feature_flags enable row level security;
alter table karaoke_v13.feature_access_grants enable row level security;
revoke all on karaoke_v13.feature_flags,karaoke_v13.feature_access_grants from public,anon,authenticated;
insert into karaoke_v13.feature_flags(feature_key,display_name) values ('singing_practice','歌唱練習');
create function karaoke_v13.can_use_feature(p_key text) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from karaoke_v13.memberships m join karaoke_v13.feature_flags f on f.feature_key=p_key where m.user_id=auth.uid() and m.is_active and m.deletion_requested_at is null and f.release_status <> 'off' and (m.role='admin' or f.release_status='public' or (f.release_status='beta' and exists(select 1 from karaoke_v13.feature_access_grants g where g.feature_key=f.feature_key and g.user_id=m.user_id)))) $$;
create function karaoke_v13.get_my_features() returns text[] language plpgsql stable security definer set search_path='' as $$ begin perform karaoke_v13.require_active_member(); return array(select f.feature_key from karaoke_v13.feature_flags f where karaoke_v13.can_use_feature(f.feature_key) order by f.feature_key); end $$;
revoke all on function karaoke_v13.can_use_feature(text),karaoke_v13.get_my_features() from public,anon,authenticated;
grant execute on function karaoke_v13.get_my_features() to authenticated;

-- feature_flags_admin_rpc
create function karaoke_v13.list_feature_flags() returns setof karaoke_v13.feature_flags language plpgsql stable security definer set search_path='' as $$ begin perform karaoke_v13.require_admin(); return query select * from karaoke_v13.feature_flags order by feature_key; end $$;
create function karaoke_v13.set_feature_status(p_key text,p_status text) returns void language plpgsql security definer set search_path='' as $$ declare u uuid:=karaoke_v13.lock_active_member(); begin perform karaoke_v13.require_admin(); if p_status is null or p_status not in ('dev','beta','public','off') then raise exception 'INVALID_STATUS'; end if; update karaoke_v13.feature_flags set release_status=p_status,updated_at=now(),updated_by=u where feature_key=p_key; if not found then raise exception 'UNKNOWN_FEATURE'; end if; end $$;
create function karaoke_v13.list_feature_grants(p_key text) returns setof karaoke_v13.feature_access_grants language plpgsql stable security definer set search_path='' as $$ begin perform karaoke_v13.require_admin(); return query select * from karaoke_v13.feature_access_grants where feature_key=p_key order by user_id; end $$;
create function karaoke_v13.grant_feature_access(p_key text,p_user uuid) returns void language plpgsql security definer set search_path='' as $$ declare u uuid:=karaoke_v13.lock_active_member(); begin perform karaoke_v13.require_admin(); if not exists(select 1 from karaoke_v13.memberships where user_id=p_user and is_active and deletion_requested_at is null) then raise exception 'MEMBERSHIP_REQUIRED'; end if; insert into karaoke_v13.feature_access_grants(feature_key,user_id,created_by) values(p_key,p_user,u) on conflict do nothing; end $$;
create function karaoke_v13.revoke_feature_access(p_key text,p_user uuid) returns void language plpgsql security definer set search_path='' as $$ begin perform karaoke_v13.lock_active_member(); perform karaoke_v13.require_admin(); delete from karaoke_v13.feature_access_grants where feature_key=p_key and user_id=p_user; end $$;
revoke all on function karaoke_v13.list_feature_flags(),karaoke_v13.set_feature_status(text,text),karaoke_v13.list_feature_grants(text),karaoke_v13.grant_feature_access(text,uuid),karaoke_v13.revoke_feature_access(text,uuid) from public,anon,authenticated;
grant execute on function karaoke_v13.list_feature_flags(),karaoke_v13.set_feature_status(text,text),karaoke_v13.list_feature_grants(text),karaoke_v13.grant_feature_access(text,uuid),karaoke_v13.revoke_feature_access(text,uuid) to authenticated;

-- feature_flags_public_read_rpc
create function public.get_my_features() returns text[] language sql stable security invoker set search_path='' as $$ select karaoke_v13.get_my_features() $$; revoke all on function public.get_my_features() from public,anon,authenticated; grant execute on function public.get_my_features() to authenticated;

-- feature_flags_public_admin_rpc
create function public.list_feature_flags() returns setof karaoke_v13.feature_flags language sql stable security invoker set search_path='' as $$ select * from karaoke_v13.list_feature_flags() $$;
create function public.set_feature_status(p_key text,p_status text) returns void language sql security invoker set search_path='' as $$ select karaoke_v13.set_feature_status(p_key,p_status) $$;
create function public.list_feature_grants(p_key text) returns setof karaoke_v13.feature_access_grants language sql stable security invoker set search_path='' as $$ select * from karaoke_v13.list_feature_grants(p_key) $$;
create function public.grant_feature_access(p_key text,p_user uuid) returns void language sql security invoker set search_path='' as $$ select karaoke_v13.grant_feature_access(p_key,p_user) $$;
create function public.revoke_feature_access(p_key text,p_user uuid) returns void language sql security invoker set search_path='' as $$ select karaoke_v13.revoke_feature_access(p_key,p_user) $$;
revoke all on function public.list_feature_flags(),public.set_feature_status(text,text),public.list_feature_grants(text),public.grant_feature_access(text,uuid),public.revoke_feature_access(text,uuid) from public,anon,authenticated;
grant execute on function public.list_feature_flags(),public.set_feature_status(text,text),public.list_feature_grants(text),public.grant_feature_access(text,uuid),public.revoke_feature_access(text,uuid) to authenticated;

-- feature_flags_audit
create table karaoke_v13.feature_audit_logs(id bigint generated always as identity primary key,occurred_at timestamptz not null default now(),actor_id uuid not null,feature_key text not null,operation text not null,old_value jsonb,new_value jsonb);
alter table karaoke_v13.feature_audit_logs enable row level security;
revoke all on karaoke_v13.feature_audit_logs from public,anon,authenticated;
create function karaoke_v13.audit_feature_change() returns trigger language plpgsql security definer set search_path='' as $$ begin insert into karaoke_v13.feature_audit_logs(actor_id,feature_key,operation,old_value,new_value) values(auth.uid(),case when TG_OP='DELETE' then old.feature_key else new.feature_key end,TG_TABLE_NAME||':'||TG_OP,case when TG_OP='INSERT' then null else to_jsonb(old) end,case when TG_OP='DELETE' then null else to_jsonb(new) end); return null; end $$;
revoke all on function karaoke_v13.audit_feature_change() from public,anon,authenticated;
create trigger feature_status_audit after update on karaoke_v13.feature_flags for each row when (old.release_status is distinct from new.release_status) execute function karaoke_v13.audit_feature_change();
create trigger feature_grant_audit after insert or delete on karaoke_v13.feature_access_grants for each row execute function karaoke_v13.audit_feature_change();
