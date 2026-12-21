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
commit;
