do $$
begin
 perform set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
 perform set_config('test.sid','00000000-0000-0000-0000-000000000022',false);
 if public.recover_account_deletion(repeat('a',64)) <> 'unknown' then raise exception 'foreign recovery'; end if;
 perform set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
 perform set_config('test.sid','00000000-0000-0000-0000-000000000011',false);
 if public.recover_account_deletion(repeat('a',64)) <> 'not_deleted' then raise exception 'recovery failed'; end if;
 if exists(select 1 from karaoke_v13.account_deletion_challenges) then raise exception 'challenge retained'; end if;
 if public.recover_account_deletion(repeat('a',64)) <> 'not_deleted' then raise exception 'retry failed'; end if;
 if public.recover_account_deletion(repeat('b',64)) <> 'unknown' then raise exception 'unknown token accepted'; end if;
 if has_function_privilege('anon','public.recover_account_deletion(text)','execute') then raise exception 'anon access'; end if;
 if has_table_privilege('authenticated','karaoke_v13.account_deletion_cancellations','select') then raise exception 'receipt exposed'; end if;
end $$;

do $$
begin
 perform set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
 perform set_config('test.sid','00000000-0000-0000-0000-000000000011',false);
 begin
  perform karaoke_v13.begin_account_deletion(repeat('a',64));
  raise exception 'cancelled token accepted';
 exception when raise_exception then
  if sqlerrm <> 'INVALID_INPUT' then raise; end if;
 end;
 perform karaoke_v13.begin_account_deletion(repeat('c',64));
 if not exists(select 1 from karaoke_v13.account_deletion_challenges where token_hash=sha256(convert_to(repeat('c',64),'UTF8'))) then raise exception 'fresh token rejected'; end if;
end $$;
