-- Disposable transaction, synthetic image metadata; real Storage is exercised separately.
-- Isolate this suite from subsequent fixtures in the baseline's shared transaction.
savepoint study_image_fixture;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into auth.users(id,email) values('1b1b0000-0000-4000-8000-000000009001','image01@example.invalid'),('1b1b0000-0000-4000-8000-000000009002','image02@example.invalid'),('1b1b0000-0000-4000-8000-000000009003','image03@example.invalid'),('1b1b0000-0000-4000-8000-000000009004','image-admin@example.invalid');
update public.users set role='student',onboarding_complete=true,is_active=true where id in ('1b1b0000-0000-4000-8000-000000009001','1b1b0000-0000-4000-8000-000000009002','1b1b0000-0000-4000-8000-000000009003');
update public.users set is_super_admin=true,is_active=true where id='1b1b0000-0000-4000-8000-000000009004';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009001","role":"authenticated"}',true);
select public.join_study_room('math');
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009002","role":"authenticated"}',true);
select public.join_study_room('math');
do $$begin
 begin perform public.reserve_study_images(auth.uid(),'1b1b0000-0000-4000-8000-000000009010','posts','math',null,'[]');raise exception 'Direct reservation bypass';exception when insufficient_privilege then null;end;
end;$$;
-- The initial pilot must be text-only until a full administrator explicitly enables images.
do $$begin
 if (public.study_image_mode()->>'uploads_enabled')::boolean is distinct from false or (public.study_image_mode()->>'peer_reads_enabled')::boolean is distinct from false then raise exception 'Initial image controls must both be paused';end if;
end;$$;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009004","role":"authenticated"}',true);
select public.set_study_image_controls(true,true,'Synthetic initial image enablement');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$declare manifest jsonb;reserved jsonb;result jsonb;intent jsonb;actor uuid:='1b1b0000-0000-4000-8000-000000009001';req uuid:='1b1b0000-0000-4000-8000-000000009010';begin
 manifest:=jsonb_build_array(jsonb_build_object('size',999999,'sha256',repeat('a',64)),jsonb_build_object('size',20,'sha256',repeat('b',64)),jsonb_build_object('size',30,'sha256',repeat('c',64)));
 begin perform public.reserve_study_images(actor,req,'posts','math',null,manifest||jsonb_build_array(manifest->0));raise exception 'Four images accepted';exception when raise_exception then if sqlerrm='Four images accepted' then raise;end if;end;
 begin perform public.reserve_study_images(actor,req,'posts','math',null,jsonb_build_array(jsonb_build_object('size',1000000,'sha256',repeat('a',64))));raise exception '1 MB accepted';exception when raise_exception then if sqlerrm='1 MB accepted' then raise;end if;end;
 begin perform public.reserve_study_images('1b1b0000-0000-4000-8000-000000009003',req,'posts','math',null,manifest);raise exception 'Nonmember reserved';exception when raise_exception then if sqlerrm='Nonmember reserved' then raise;end if;end;
 reserved:=public.reserve_study_images(actor,req,'posts','math',null,manifest);
 if jsonb_array_length(reserved)<>3 or reserved<>public.reserve_study_images(actor,req,'posts','math',null,manifest) then raise exception 'Reservation not retry safe';end if;
 intent:=jsonb_build_object('room_id','math','type','Note','title','Image fixture','body','Synthetic image attachments','request_id',req,'images',manifest);
 begin perform public.submit_study_content(actor,'posts',intent);raise exception 'Published before upload';exception when raise_exception then if sqlerrm='Published before upload' then raise;end if;end;
 insert into storage.objects(bucket_id,name,metadata) select 'study-room-images',x->>'name',jsonb_build_object('size',(x->>'size')::integer,'mimetype','image/jpeg') from jsonb_array_elements(reserved)x;
 result:=public.submit_study_content(actor,'posts',intent);
 if result->>'status'<>'approved' or result->>'id'<>(public.submit_study_content(actor,'posts',intent)->>'id') then raise exception 'Image publication not atomic';end if;
end;$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009002","role":"authenticated"}',true);
do $$declare target uuid;begin select id into target from public.study_room_posts where title='Image fixture';
 if jsonb_array_length(public.study_image_paths(array[target],array[]::uuid[]))<>3 then raise exception 'Peer cannot read attached images';end if;
 if (select count(*) from storage.objects where bucket_id='study-room-images')<>3 then raise exception 'Peer storage visibility incorrect';end if;
 begin insert into storage.objects(bucket_id,name,metadata) values('study-room-images','unauthorized.jpg','{}');raise exception 'Direct upload accepted';exception when insufficient_privilege then null;end;
end;$$;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009003","role":"authenticated"}',true);
do $$begin if exists(select 1 from storage.objects where bucket_id='study-room-images') then raise exception 'Nonmember read image';end if;end;$$;
-- Exercise image-only controls while text stays available and private evidence is retained.
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$declare held jsonb;manifest jsonb:=jsonb_build_array(jsonb_build_object('size',20,'sha256',repeat('e',64)));begin
 held:=public.reserve_study_images('1b1b0000-0000-4000-8000-000000009002','1b1b0000-0000-4000-8000-000000009012','posts','math',null,manifest);
 insert into storage.objects(bucket_id,name,metadata) select 'study-room-images',x->>'name',jsonb_build_object('size',20,'mimetype','image/jpeg') from jsonb_array_elements(held)x;
end;$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009004","role":"authenticated"}',true);
select public.set_study_image_controls(false,true,'Synthetic upload pause');
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009002","role":"authenticated"}',true);
do $$begin
 if (public.study_image_mode()->>'uploads_enabled')::boolean or not (public.study_image_mode()->>'peer_reads_enabled')::boolean then raise exception 'Upload-only pause incorrect';end if;
 if (select count(*) from storage.objects where bucket_id='study-room-images')<>3 then raise exception 'Upload pause blocked existing peer images';end if;
 begin perform public.set_study_image_controls(true,true,'Bypass');raise exception 'Learner changed controls';exception when raise_exception then if sqlerrm='Learner changed controls' then raise;end if;end;
end;$$;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$declare actor uuid:='1b1b0000-0000-4000-8000-000000009002';manifest jsonb:=jsonb_build_array(jsonb_build_object('size',20,'sha256',repeat('e',64)));begin
 begin perform public.reserve_study_images(actor,'1b1b0000-0000-4000-8000-000000009013','posts','math',null,manifest);raise exception 'New reserve bypassed pause';exception when raise_exception then if sqlerrm='New reserve bypassed pause' or sqlerrm<>'New Study Room images are paused' then raise;end if;end;
 begin perform public.submit_study_content(actor,'posts',jsonb_build_object('room_id','math','type','Note','body','In-flight image','request_id','1b1b0000-0000-4000-8000-000000009012','images',manifest));raise exception 'In-flight image bypassed pause';exception when raise_exception then if sqlerrm='In-flight image bypassed pause' or sqlerrm<>'New Study Room images are paused' then raise;end if;end;
 if public.submit_study_content(actor,'posts','{"room_id":"math","type":"Note","body":"Text stays available","request_id":"1b1b0000-0000-4000-8000-000000009014"}')->>'status'<>'approved' then raise exception 'Image pause blocked text';end if;
end;$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009004","role":"authenticated"}',true);
select public.set_study_image_controls(false,false,'Synthetic peer delivery pause');
do $$begin if (select count(*) from storage.objects where bucket_id='study-room-images')<>3 then raise exception 'Moderator lost evidence during peer pause';end if;end;$$;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009002","role":"authenticated"}',true);
do $$begin if exists(select 1 from storage.objects where bucket_id='study-room-images') then raise exception 'Peer delivery pause bypassed';end if;end;$$;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009004","role":"authenticated"}',true);
select public.set_study_image_controls(true,true,'Synthetic restore');
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009002","role":"authenticated"}',true);
do $$begin if (select count(*) from storage.objects where bucket_id='study-room-images')<>3 then raise exception 'Peer delivery restore failed';end if;end;$$;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009004","role":"authenticated"}',true);
do $$declare target uuid;begin select id into target from public.study_room_posts where title='Image fixture';perform public.review_study_content('post',target,'hidden');
 if (select count(*) from storage.objects where bucket_id='study-room-images')<>3 then raise exception 'Moderator lost image evidence';end if;
end;$$;
select set_config('request.jwt.claims','{"sub":"1b1b0000-0000-4000-8000-000000009002","role":"authenticated"}',true);
do $$begin if exists(select 1 from storage.objects where bucket_id='study-room-images') then raise exception 'Hidden image still visible';end if;end;$$;
-- Synthetic reservation metadata only: prove the bounded pilot refuses more bytes without partial reservation.
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into smartbridge_private.study_image_uploads(actor_id,request_id,action,room_id,position,byte_size,sha256)
select '1b1b0000-0000-4000-8000-000000009001',gen_random_uuid(),'posts','math',1,999999,repeat('d',64) from generate_series(1,100);
do $$declare n bigint;begin
 select count(*) into n from smartbridge_private.study_image_uploads;
 begin
  perform public.reserve_study_images('1b1b0000-0000-4000-8000-000000009002','1b1b0000-0000-4000-8000-000000009011','posts','math',null,jsonb_build_array(jsonb_build_object('size',20,'sha256',repeat('a',64))));
  raise exception 'Capacity limit bypassed';
 exception when raise_exception then if sqlerrm='Capacity limit bypassed' or sqlerrm<>'Study image capacity reached' then raise;end if;end;
 if (select count(*) from smartbridge_private.study_image_uploads)<>n then raise exception 'Failed reservation retained a partial allocation';end if;
end;$$;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$begin if exists(select 1 from storage.objects where bucket_id='study-room-images') then raise exception 'Anonymous image access';end if;end;$$;
reset role;
select set_config('request.jwt.claims','{}',true);

rollback to savepoint study_image_fixture;
release savepoint study_image_fixture;
