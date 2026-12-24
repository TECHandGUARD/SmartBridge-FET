reset role;
select set_config('request.jwt.claims','{}',true);
insert into auth.users(id,email) values
('00000000-0000-4000-8000-000000009951','same-a@example.invalid'),
('00000000-0000-4000-8000-000000009952','same-b@example.invalid'),
('00000000-0000-4000-8000-000000009953','study-mod@example.invalid'),
('00000000-0000-4000-8000-000000009954','forum-mod@example.invalid'),
('00000000-0000-4000-8000-000000009955','identity-admin@example.invalid');
update public.users set role='student',is_active=true,onboarding_complete=true,full_name='Synthetic Same Name' where id in ('00000000-0000-4000-8000-000000009951','00000000-0000-4000-8000-000000009952');
update public.users set role='student',is_active=true,onboarding_complete=true where id in ('00000000-0000-4000-8000-000000009953','00000000-0000-4000-8000-000000009954');
update public.users set role='admin',is_active=true,onboarding_complete=true where id='00000000-0000-4000-8000-000000009955';
insert into auth.mfa_factors(id,user_id,status) values('00000000-0000-4000-8000-000000009956','00000000-0000-4000-8000-000000009955','verified');
insert into auth.sessions(id,user_id,factor_id,aal) values('00000000-0000-4000-8000-000000009957','00000000-0000-4000-8000-000000009955','00000000-0000-4000-8000-000000009956','aal2');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009955","role":"authenticated","aal":"aal2","session_id":"00000000-0000-4000-8000-000000009957"}',true);
select public.set_staff_account('study-mod@example.invalid',array['study_moderation'],true,0);
select public.set_staff_account('forum-mod@example.invalid',array['forum_moderation'],true,0);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009951","role":"authenticated"}',true);
select public.join_study_room('math');
select public.claim_community_username_v1('SyntheticOwl',null);
select set_config('fixture.forum_id',public.forum_create_v2('How can we learn?','Synthetic contribution','General',null,'00000000-0000-4000-8000-000000009961')->>'id',true);
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('fixture.post_id',public.submit_study_content('00000000-0000-4000-8000-000000009951','posts','{"room_id":"math","type":"Note","title":"Synthetic study","body":"Synthetic lesson","request_id":"00000000-0000-4000-8000-000000009962"}')->>'id',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009952","role":"authenticated"}',true);
do $$begin
 begin perform public.study_post_page_v1('math');raise exception 'Nonmember read';exception when insufficient_privilege then null;end;
end$$;
select public.join_study_room('math');
do $$declare a jsonb;begin
 a:=public.study_post_page_v1('math');
 if a->0->>'author_name'<>'syntheticowl' or a->0 ? 'author_id' or a::text like '%@example.invalid%' then raise exception 'Unsafe projection';end if;
 begin perform author_name from public.study_room_posts;raise exception 'Raw study name accessible';exception when insufficient_privilege then null;end;
 if (select author_name from public.forum_page_v2(p_post=>current_setting('fixture.forum_id')::uuid) limit 1)<>'syntheticowl' then raise exception 'Shared username mismatch';end if;
end$$;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$begin
 begin perform public.submit_study_content('00000000-0000-4000-8000-000000009952','replies',jsonb_build_object('post_id',current_setting('fixture.post_id'),'body','No handle','request_id','00000000-0000-4000-8000-000000009963'));raise exception 'Unclaimed post allowed';exception when raise_exception then if sqlerrm='Unclaimed post allowed' then raise;end if;end;
 begin perform public.reserve_study_images('00000000-0000-4000-8000-000000009952','00000000-0000-4000-8000-000000009964','posts','math',null,jsonb_build_array(jsonb_build_object('size',1000,'sha256',repeat('a',64))));raise exception 'Unclaimed image allowed';exception when raise_exception then if sqlerrm='Unclaimed image allowed' then raise;end if;end;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009952","role":"authenticated"}',true);
select public.claim_community_username_v1('MathStar',null);
select public.report_forum_item_v2('post',current_setting('fixture.forum_id')::uuid,'other','Synthetic report');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('fixture.report_id',public.submit_study_content('00000000-0000-4000-8000-000000009952','reports',jsonb_build_object('post_id',current_setting('fixture.post_id'),'reason','other','comment','Synthetic report'))->>'id',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009953","role":"authenticated"}',true);
do $$declare a jsonb;begin
 a:=public.study_control_centre(null,0)->'reports'->0;
 if a->>'target_username'<>'syntheticowl' or a->>'target_account_ref'='00000000-0000-4000-8000-000000009951' or a::text like '%@example.invalid%' then raise exception 'Unsafe study moderation';end if;
 perform set_config('fixture.community_ref',a->>'target_account_ref',true);
 begin perform public.forum_moderation_queue_v2();raise exception 'Study moderator forum access';exception when insufficient_privilege then null;end;
 begin perform public.reveal_study_report_identity_v1(current_setting('fixture.report_id')::uuid,'safeguarding','Synthetic case proof');raise exception 'Study moderator identity reveal';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009954","role":"authenticated"}',true);
do $$begin
 if (select target_account_ref::text from public.forum_moderation_queue_v2() limit 1)<>current_setting('fixture.community_ref') then raise exception 'Different reference across communities';end if;
 begin perform public.study_control_centre(null,0);raise exception 'Forum moderator study access';exception when raise_exception then if sqlerrm='Forum moderator study access' then raise;end if;end;
end$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009955","role":"authenticated","aal":"aal2","session_id":"00000000-0000-4000-8000-000000009957"}',true);
do $$declare a jsonb;begin
 a:=public.reveal_study_report_identity_v1(current_setting('fixture.report_id')::uuid,'safeguarding','Synthetic case proof');
 if a->>'account_id'<>'00000000-0000-4000-8000-000000009951' or a->>'email'<>'same-a@example.invalid' or a ? 'date_of_birth' then raise exception 'Unexpected identity';end if;
end$$;
select public.set_study_member_restriction('post',current_setting('fixture.post_id')::uuid,true,'Synthetic reviewed suspension');
select public.set_study_member_restriction('member',current_setting('fixture.community_ref')::uuid,false,'Synthetic reviewed restoration');
reset role;
do $$begin if (select count(*) from smartbridge_private.community_identity_reveal_events where scope='study')<>1 then raise exception 'Missing identity audit';end if;end$$;
