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
$deletion$;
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
returns void language plpgsql security definer set search_path='' as $deletion$
declare u uuid:=karaoke_v13.require_active_member(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if not karaoke_v13.account_deletion_eligibility() then raise exception 'LAST_ADMIN'; end if;
 if token is null or token !~ '^[a-f0-9]{64} not exists(select 1 from auth.sessions where id=sid and user_id=u) then raise exception 'INVALID_INPUT'; end if;
 delete from karaoke_v13.account_deletion_challenges where user_id=u or expires_at<=clock_timestamp();
 insert into karaoke_v13.account_deletion_challenges(token_hash,user_id,original_session,expires_at)
 values(sha256(convert_to(token,'UTF8')),u,sid,clock_timestamp()+interval '5 minutes');
end $deletion$;
create function karaoke_v13.verify_account_deletion(token text)
returns boolean language plpgsql security definer set search_path='' as $deletion$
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
end $deletion$;
create function public.begin_account_deletion(token text) returns void language sql security invoker set search_path='' as $deletion$ select karaoke_v13.begin_account_deletion(token) $deletion$;
create function public.verify_account_deletion(token text) returns boolean language sql security invoker set search_path='' as $deletion$ select karaoke_v13.verify_account_deletion(token) $deletion$;
revoke all on function karaoke_v13.begin_account_deletion(text),karaoke_v13.verify_account_deletion(text),public.begin_account_deletion(text),public.verify_account_deletion(text) from public,anon,authenticated;
grant execute on function karaoke_v13.begin_account_deletion(text),karaoke_v13.verify_account_deletion(text),public.begin_account_deletion(text),public.verify_account_deletion(text) to authenticated;
create table karaoke_v13.account_deletion_receipts (
 token_hash bytea primary key,
 user_id uuid unique references auth.users(id) on delete set null,
 created_at timestamptz not null default clock_timestamp()
);
alter table karaoke_v13.account_deletion_receipts enable row level security;
revoke all on karaoke_v13.account_deletion_receipts from public,anon,authenticated;
create function karaoke_v13.confirm_account_deletion(token text)
returns void language plpgsql security definer set search_path='' as $deletion$
declare u uuid:=auth.uid();
begin
 perform pg_advisory_xact_lock(812345);
 perform karaoke_v13.lock_active_member();
 if not karaoke_v13.account_deletion_eligibility() then raise exception 'LAST_ADMIN'; end if;
 if not karaoke_v13.verify_account_deletion(token) then raise exception 'REAUTH_REQUIRED'; end if;
 delete from karaoke_v13.account_deletion_challenges where user_id=u and token_hash=sha256(convert_to(token,'UTF8'));
 if not found then raise exception 'REAUTH_REQUIRED'; end if;
 insert into karaoke_v13.account_deletion_receipts(token_hash,user_id) values(sha256(convert_to(token,'UTF8')),u);
 update karaoke_v13.memberships set is_active=false,revoked_at=clock_timestamp(),deletion_requested_at=clock_timestamp() where user_id=u;
 -- Remove legacy invite references, including consumed invites (never reopen them).
 delete from karaoke_private.invites where created_by=u or used_by=u;
 -- Auth and application cascades execute in the same transaction; errors roll everything back.
 delete from auth.users where id=u;
 if not found then raise exception 'AUTH_REQUIRED'; end if;
end $deletion$;
create function public.confirm_account_deletion(token text) returns void language sql security invoker set search_path='' as $deletion$ select karaoke_v13.confirm_account_deletion(token) $deletion$;
revoke all on function karaoke_v13.confirm_account_deletion(text),public.confirm_account_deletion(text) from public,anon,authenticated;
grant execute on function karaoke_v13.confirm_account_deletion(text),public.confirm_account_deletion(text) to authenticated;
-- A receipt survives the auth deletion with no user ID.
create function public.account_deletion_status(token text)
returns text language sql security definer set search_path='' as $deletion$
 select coalesce((select case when user_id is null then 'completed' else 'pending' end from karaoke_v13.account_deletion_receipts where token_hash=sha256(convert_to(token,'UTF8'))),'unknown')
$deletion$;
revoke all on function public.account_deletion_status(text) from public,anon,authenticated;
grant execute on function public.account_deletion_status(text) to anon,authenticated,service_role;
commit;

 or not exists(select 1 from auth.sessions where id=sid and user_id=u) then raise exception 'INVALID_INPUT'; end if;
 delete from karaoke_v13.account_deletion_challenges where user_id=u or expires_at<=clock_timestamp();
 insert into karaoke_v13.account_deletion_challenges(token_hash,user_id,original_session,expires_at)
 values(sha256(convert_to(token,'UTF8')),u,sid,clock_timestamp()+interval '5 minutes');
end $deletion$;
create function karaoke_v13.verify_account_deletion(token text)
returns boolean language plpgsql security definer set search_path='' as $deletion$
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
end $deletion$;
create function public.begin_account_deletion(token text) returns void language sql security invoker set search_path='' as $deletion$ select karaoke_v13.begin_account_deletion(token) $deletion$;
create function public.verify_account_deletion(token text) returns boolean language sql security invoker set search_path='' as $deletion$ select karaoke_v13.verify_account_deletion(token) $deletion$;
revoke all on function karaoke_v13.begin_account_deletion(text),karaoke_v13.verify_account_deletion(text),public.begin_account_deletion(text),public.verify_account_deletion(text) from public,anon,authenticated;
grant execute on function karaoke_v13.begin_account_deletion(text),karaoke_v13.verify_account_deletion(text),public.begin_account_deletion(text),public.verify_account_deletion(text) to authenticated;
create table karaoke_v13.account_deletion_receipts (
 token_hash bytea primary key,
 user_id uuid unique references auth.users(id) on delete set null,
 created_at timestamptz not null default clock_timestamp()
);
alter table karaoke_v13.account_deletion_receipts enable row level security;
revoke all on karaoke_v13.account_deletion_receipts from public,anon,authenticated;
create function karaoke_v13.confirm_account_deletion(token text)
returns void language plpgsql security definer set search_path='' as $deletion$
declare u uuid:=auth.uid();
begin
 perform pg_advisory_xact_lock(812345);
 perform karaoke_v13.lock_active_member();
 if not karaoke_v13.account_deletion_eligibility() then raise exception 'LAST_ADMIN'; end if;
 if not karaoke_v13.verify_account_deletion(token) then raise exception 'REAUTH_REQUIRED'; end if;
 delete from karaoke_v13.account_deletion_challenges where user_id=u and token_hash=sha256(convert_to(token,'UTF8'));
 if not found then raise exception 'REAUTH_REQUIRED'; end if;
 insert into karaoke_v13.account_deletion_receipts(token_hash,user_id) values(sha256(convert_to(token,'UTF8')),u);
 update karaoke_v13.memberships set is_active=false,revoked_at=clock_timestamp(),deletion_requested_at=clock_timestamp() where user_id=u;
 -- Remove legacy invite references, including consumed invites (never reopen them).
 delete from karaoke_private.invites where created_by=u or used_by=u;
 -- Auth and application cascades execute in the same transaction; errors roll everything back.
 delete from auth.users where id=u;
 if not found then raise exception 'AUTH_REQUIRED'; end if;
end $deletion$;
create function public.confirm_account_deletion(token text) returns void language sql security invoker set search_path='' as $deletion$ select karaoke_v13.confirm_account_deletion(token) $deletion$;
revoke all on function karaoke_v13.confirm_account_deletion(text),public.confirm_account_deletion(text) from public,anon,authenticated;
grant execute on function karaoke_v13.confirm_account_deletion(text),public.confirm_account_deletion(text) to authenticated;
-- A receipt survives the auth deletion with no user ID.
create function public.account_deletion_status(token text)
returns text language sql security definer set search_path='' as $deletion$
 select coalesce((select case when user_id is null then 'completed' else 'pending' end from karaoke_v13.account_deletion_receipts where token_hash=sha256(convert_to(token,'UTF8'))),'unknown')
$deletion$;
revoke all on function public.account_deletion_status(text) from public,anon,authenticated;
grant execute on function public.account_deletion_status(text) to anon,authenticated,service_role;
commit;
