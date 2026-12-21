insert into karaoke_v13.memberships values ('00000000-0000-4000-8000-000000000001',true,null),('00000000-0000-4000-8000-000000000002',true,null);
insert into karaoke_v13.songs values ('00000000-0000-4000-8000-000000000003','Artist','Song');
insert into karaoke_v13.singing_records(id,user_id,song_id,registration_no,is_visible,score) values
('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003',1,true,90),
('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003',2,false,99),
('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',1,true,98);
do $$
declare t uuid; t2 uuid; data jsonb;
begin
 if has_function_privilege('anon','public.read_shared_analysis_input(uuid)','EXECUTE') or has_function_privilege('authenticated','public.read_shared_analysis_input(uuid)','EXECUTE') then raise exception 'raw input exposed';end if;
 if not has_function_privilege('service_role','public.read_shared_analysis_input(uuid)','EXECUTE') then raise exception 'service access missing';end if;
 perform set_config('test.uid','00000000-0000-4000-8000-000000000001',true);
 begin perform public.manage_my_share('あいうえおかきくけこさ',true,false); raise exception 'long name accepted'; exception when raise_exception then if sqlerrm <> 'INVALID_INPUT' then raise; end if; end;
 perform public.manage_my_share('あいうえおかきくけこ',false,false);
 t:=(public.manage_my_share('Owner',true,false)->>'share_token')::uuid;
 if t is null then raise exception 'missing token';end if;
 data:=public.read_shared_analysis_input(t);
 if jsonb_array_length(data->'records') is distinct from 1 or (data->'records'->0->>'score')::numeric is distinct from 90 then raise exception 'record isolation failed';end if;
 perform public.manage_my_share('Owner',false,false);
 if public.read_shared_analysis_input(t) is distinct from '{"state":"private"}'::jsonb then raise exception 'private share accessible or state missing';end if;
 t2:=(public.manage_my_share('Owner',true,false)->>'share_token')::uuid;
 if t2 is distinct from t then raise exception 'token changed';end if;
 t2:=(public.manage_my_share('Owner',true,true)->>'share_token')::uuid;
 if t2 is null or t2=t or public.read_shared_analysis_input(t) is not null then raise exception 'rotation failed';end if;
 update karaoke_v13.memberships set is_active=false where user_id='00000000-0000-4000-8000-000000000001';
 if public.read_shared_analysis_input(t2) is not null then raise exception 'revoked member accessible';end if;
end $$;
