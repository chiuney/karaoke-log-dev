-- Account deletion: eligibility and legacy endpoint guard.
-- Deploy only together with the verified replacement deletion flow.
begin;
create or replace function karaoke_v13.account_deletion_eligibility()
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=karaoke_v13.require_active_member();
begin
 return not (
 exists(select 1 from karaoke_v13.memberships where user_id=u and role='admin')
 and (select count(*) from karaoke_v13.memberships where role='admin' and is_active and deletion_requested_at is null)<=1
 );
end;
$$;
revoke all on function karaoke_v13.account_deletion_eligibility() from public,anon,authenticated;
grant execute on function karaoke_v13.account_deletion_eligibility() to authenticated;
create or replace function public.account_deletion_eligibility()
returns boolean language sql security invoker set search_path='' as $$
 select karaoke_v13.account_deletion_eligibility();
$$;
revoke all on function public.account_deletion_eligibility() from public,anon,authenticated;
grant execute on function public.account_deletion_eligibility() to authenticated;
-- Retire the old confirmation-only endpoint; it must not bypass reauthentication.
revoke execute on function public.request_account_deletion(boolean) from public,anon,authenticated;
revoke execute on function karaoke_v13.request_account_deletion(boolean) from public,anon,authenticated;
create table karaoke_v13.account_deletion_challenges (
 token_hash bytea primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 original_session uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null
);
alter table karaoke_v13.account_deletion_challenges enable row level security;
revoke all on karaoke_v13.account_deletion_challenges from public,anon,authenticated;
create function karaoke_v13.begin_account_deletion(token text)
returns void language plpgsql security definer set search_path='' as $
declare u uuid:=karaoke_v13.require_active_member(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if not karaoke_v13.account_deletion_eligibility() then raise exception 'LAST_ADMIN'; end if;
 if token is null or token !~ '^[a-f0-9]{64}
 or not exists(select 1 from auth.sessions where id=sid and user_id=u) then raise exception 'INVALID_INPUT'; end if;
 delete from karaoke_v13.account_deletion_challenges where user_id=u or expires_at<=clock_timestamp();
 insert into karaoke_v13.account_deletion_challenges(token_hash,user_id,original_session,expires_at)
 values(sha256(convert_to(token,'UTF8')),u,sid,clock_timestamp()+interval '5 minutes');
end $;
create function karaoke_v13.verify_account_deletion(token text)
returns boolean language plpgsql security definer set search_path='' as $
declare u uuid:=karaoke_v13.require_active_member(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 return exists(
 select 1 from karaoke_v13.account_deletion_challenges c join auth.sessions s on s.id=sid and s.user_id=u
 where c.token_hash=sha256(convert_to(token,'UTF8')) and c.user_id=u
 and c.original_session<>sid and s.created_at>=c.created_at and c.expires_at>clock_timestamp()
 and exists(select 1 from auth.identities i where i.user_id=u and i.provider='google')
 and auth.jwt()->'app_metadata'->>'provider'='google'
 and exists(select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) a where a->>'method'='oauth')
 );
end $;
create function public.begin_account_deletion(token text) returns void language sql security invoker set search_path='' as $ select karaoke_v13.begin_account_deletion(token) $;
create function public.verify_account_deletion(token text) returns boolean language sql security invoker set search_path='' as $ select karaoke_v13.verify_account_deletion(token) $;
revoke all on function karaoke_v13.begin_account_deletion(text),karaoke_v13.verify_account_deletion(text),public.begin_account_deletion(text),public.verify_account_deletion(text) from public,anon,authenticated;
grant execute on function karaoke_v13.begin_account_deletion(text),karaoke_v13.verify_account_deletion(text),public.begin_account_deletion(text),public.verify_account_deletion(text) to authenticated;
commit;
