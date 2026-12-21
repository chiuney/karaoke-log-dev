-- Draft migration: review and test before applying to remote database.
begin;
alter table karaoke_v13.profiles add column share_token uuid unique;
alter table karaoke_v13.profiles drop constraint profiles_private_only;
alter table karaoke_v13.profiles add constraint profiles_public_requires_token check (not is_public or share_token is not null);
create function karaoke_v13.manage_my_share(n text,p boolean,rotate boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=karaoke_v13.lock_active_member(); result jsonb;
begin
 if n is null or length(btrim(n)) not between 1 and 50 or p is null or rotate is null then raise exception 'INVALID_INPUT'; end if;
 insert into karaoke_v13.profiles(user_id,display_name,is_public,share_token)
 values(u,btrim(n),p,case when p or rotate then pg_catalog.gen_random_uuid() else null end)
 on conflict(user_id) do update set display_name=excluded.display_name,is_public=excluded.is_public,
 share_token=case when rotate then pg_catalog.gen_random_uuid() when p then coalesce(profiles.share_token,pg_catalog.gen_random_uuid()) else profiles.share_token end,
 updated_at=now();
 select jsonb_build_object('display_name',display_name,'is_public',is_public,'share_token',share_token) into result from karaoke_v13.profiles where user_id=u;
 return result;
end $$;
create function karaoke_v13.get_my_share() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=karaoke_v13.require_active_member();
begin return (select jsonb_build_object('display_name',display_name,'is_public',is_public,'share_token',share_token) from karaoke_v13.profiles where user_id=u); end $$;
create function public.manage_my_share(n text,p boolean,rotate boolean default false) returns jsonb language sql security invoker set search_path='' as $$select karaoke_v13.manage_my_share(n,p,rotate)$$;
create function public.get_my_share() returns jsonb language sql security invoker set search_path='' as $$select karaoke_v13.get_my_share()$$;
revoke all on function karaoke_v13.manage_my_share(text,boolean,boolean),karaoke_v13.get_my_share(),public.manage_my_share(text,boolean,boolean),public.get_my_share() from public,anon,authenticated;
grant execute on function karaoke_v13.manage_my_share(text,boolean,boolean),karaoke_v13.get_my_share(),public.manage_my_share(text,boolean,boolean),public.get_my_share() to authenticated;
-- Existing profile update must not bypass token issuance.
create or replace function karaoke_v13.update_my_profile(n text,p boolean) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform karaoke_v13.manage_my_share(n,p,false); return karaoke_v13.get_my_profile(); end $$;
commit;
