create role anon;
create role authenticated;
create role service_role;
create schema karaoke_v13;
create table karaoke_v13.memberships(user_id uuid primary key,is_active boolean not null,deletion_requested_at timestamptz);
create table karaoke_v13.profiles(user_id uuid primary key,display_name text not null,is_public boolean not null default false,updated_at timestamptz default now(),constraint profiles_private_only check(not is_public));
create table karaoke_v13.songs(id uuid primary key,artist text,title text);
create table karaoke_v13.singing_records(id uuid primary key,user_id uuid,song_id uuid,registration_no bigint,source_order bigint,is_visible boolean,score numeric,date_precision text,sung_date date,sung_month date,sung_at timestamptz,scoring_method text);
create table karaoke_v13.scoring_details(record_id uuid,user_id uuid,pitch numeric,stability numeric,long_tone numeric,dynamics numeric,technique numeric);
create function karaoke_v13.require_active_member() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=nullif(current_setting('test.uid',true),'')::uuid;
begin if not exists(select 1 from karaoke_v13.memberships where user_id=u and is_active and deletion_requested_at is null) then raise exception 'MEMBERSHIP_REQUIRED';end if;return u;end $$;
create function karaoke_v13.lock_active_member() returns uuid language sql as $$select karaoke_v13.require_active_member()$$;
create function karaoke_v13.get_my_profile() returns jsonb language sql as $$select '{}'::jsonb$$;
grant usage on schema karaoke_v13 to authenticated;
