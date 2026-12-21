create or replace function karaoke_v13.manage_my_share(n text,p boolean,rotate boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=karaoke_v13.lock_active_member(); result jsonb;
begin
 if n is null or length(btrim(n)) not between 1 and 10 or p is null or rotate is null then raise exception 'INVALID_INPUT'; end if;
 insert into karaoke_v13.profiles(user_id,display_name,is_public,share_token)
 values(u,btrim(n),p,case when p or rotate then pg_catalog.gen_random_uuid() else null end)
 on conflict(user_id) do update set display_name=excluded.display_name,is_public=excluded.is_public,
 share_token=case when rotate then pg_catalog.gen_random_uuid() when p then coalesce(profiles.share_token,pg_catalog.gen_random_uuid()) else profiles.share_token end,
 updated_at=now();
 select jsonb_build_object('display_name',display_name,'is_public',is_public,'share_token',share_token) into result from karaoke_v13.profiles where user_id=u;
 return result;
end $$;
