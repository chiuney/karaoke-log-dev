-- Recovery is serialized with confirm_account_deletion using the same lock.
begin;
create table karaoke_v13.account_deletion_cancellations(token_hash bytea primary key,user_id uuid not null references auth.users(id) on delete cascade);
alter table karaoke_v13.account_deletion_cancellations enable row level security;
revoke all on karaoke_v13.account_deletion_cancellations from public,anon,authenticated;
create function karaoke_v13.recover_account_deletion(token text) returns text
language plpgsql security definer set search_path='' as $body$
declare u uuid:=auth.uid(); h bytea;
begin
 if token is null or length(token)<>64 or token ~ '[^a-f0-9]' then return 'unknown'; end if;
 h:=sha256(convert_to(token,'UTF8'));
 if not pg_try_advisory_xact_lock(812345) then return 'pending'; end if;
 if exists(select 1 from karaoke_v13.account_deletion_receipts where token_hash=h and user_id is null) then return 'completed'; end if;
 if u is null or not exists(select 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=u) then return 'unknown'; end if;
 perform karaoke_v13.lock_active_member();
 if exists(select 1 from karaoke_v13.account_deletion_cancellations where token_hash=h and user_id=u) then return 'not_deleted'; end if;
 delete from karaoke_v13.account_deletion_challenges where token_hash=h and user_id=u;
 if found then
  insert into karaoke_v13.account_deletion_cancellations(token_hash,user_id) values(h,u);
  return 'not_deleted';
 end if;
 return 'unknown';
end;
$body$;
create function public.recover_account_deletion(token text) returns text language sql security invoker set search_path='' as $body$ select karaoke_v13.recover_account_deletion(token) $body$;
revoke all on function public.recover_account_deletion(text),karaoke_v13.recover_account_deletion(text) from public,anon,authenticated;
grant execute on function public.recover_account_deletion(text),karaoke_v13.recover_account_deletion(text) to authenticated;
commit;
