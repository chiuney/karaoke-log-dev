create or replace function karaoke_v13.set_my_display_name(n text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=karaoke_v13.lock_active_member(); v text:=pg_catalog.regexp_replace(n,'^[[:space:]　]+|[[:space:]　]+$','','g');
begin
 if v is null or pg_catalog.length(v) not between 1 and 10 or v ~ U&'[\+01F000-\+01FAFF\2600-\27BF\2300-\23FF\2B00-\2BFF\00A9\00AE\203C\2049\2122\2139\2194-\21AA\3030\303D\3297\3299\20E3\FE0F]' then raise exception 'INVALID_INPUT'; end if;
 insert into karaoke_v13.profiles(user_id,display_name,is_public,share_token) values(u,v,false,null)
 on conflict(user_id) do update set display_name=excluded.display_name,updated_at=now();
 return karaoke_v13.get_my_share();
end $$;
create or replace function karaoke_v13.set_my_share_state(p boolean,rotate boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=karaoke_v13.lock_active_member();
begin
 if p is null or rotate is null then raise exception 'INVALID_INPUT'; end if;
 update karaoke_v13.profiles set is_public=p,share_token=case when rotate then pg_catalog.gen_random_uuid() when p then coalesce(share_token,pg_catalog.gen_random_uuid()) else share_token end,updated_at=now() where user_id=u and length(btrim(display_name)) between 1 and 10;
 if not found then raise exception 'INVALID_INPUT'; end if;
 return karaoke_v13.get_my_share();
end $$;
create or replace function public.set_my_display_name(n text) returns jsonb language sql set search_path='' as $$select karaoke_v13.set_my_display_name(n)$$;
create or replace function public.set_my_share_state(p boolean,rotate boolean default false) returns jsonb language sql set search_path='' as $$select karaoke_v13.set_my_share_state(p,rotate)$$;
revoke all on function karaoke_v13.set_my_display_name(text),karaoke_v13.set_my_share_state(boolean,boolean),public.set_my_display_name(text),public.set_my_share_state(boolean,boolean) from public,anon;
grant execute on function karaoke_v13.set_my_display_name(text),karaoke_v13.set_my_share_state(boolean,boolean),public.set_my_display_name(text),public.set_my_share_state(boolean,boolean) to authenticated;