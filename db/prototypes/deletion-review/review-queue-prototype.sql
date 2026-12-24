-- Disposable proof only. No execution/deletion API, no payment actions or provider calls.
create table smartbridge_private.deletion_review_cases(
 id uuid primary key default gen_random_uuid(),
 request_id uuid unique references public.account_deletion_requests(id) on delete set null,
 revision integer not null default 1 check(revision>0),
 checklist jsonb not null default '{}'::jsonb,
 stage text not null default 'reviewing' check(stage in ('reviewing','follow_up_required','review_pack_ready')),
 opened_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table smartbridge_private.deletion_review_audit(
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references smartbridge_private.deletion_review_cases(id),
 reviewer_id uuid references public.users(id) on delete set null,
 action text not null check(action in ('opened','identity_review','checklist_recorded')),
 revision integer not null,
 note text not null check(length(note) between 10 and 250),
 occurred_at timestamptz not null default now()
);
alter table smartbridge_private.deletion_review_cases enable row level security;
alter table smartbridge_private.deletion_review_audit enable row level security;
revoke all on smartbridge_private.deletion_review_cases,smartbridge_private.deletion_review_audit from public,anon,authenticated,service_role;

create function smartbridge_private.require_deletion_reviewer() returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.admin_role_matches(auth.uid()) or not smartbridge_private.verified_admin_session() then
  raise exception 'Full administrator with a verified session required' using errcode='42501';
 end if;
end;$$;
revoke all on function smartbridge_private.require_deletion_reviewer() from public,anon,authenticated,service_role;

-- Queue metadata only. Do not expose identities, request notes, finances or profile records on the listing.
create function smartbridge_private.account_deletion_queue_v1(p_limit integer default 25,p_before_at timestamptz default null,p_before_id uuid default null)
returns table(request_ref uuid,requested_at timestamptz,request_status text,case_ref uuid,review_stage text,revision integer)
language plpgsql stable security definer set search_path='' as $$
begin
 perform smartbridge_private.require_deletion_reviewer();
 if p_limit is null or p_limit not between 1 and 50 or (p_before_at is null)<>(p_before_id is null) then raise exception 'Invalid page';end if;
 return query select r.id,r.requested_at,r.status,c.id,c.stage,c.revision from public.account_deletion_requests r
 left join smartbridge_private.deletion_review_cases c on c.request_id=r.id
 where r.status in ('pending','reviewing') and (p_before_at is null or (r.requested_at,r.id)<(p_before_at,p_before_id))
 order by r.requested_at desc,r.id desc limit p_limit;
end;$$;
create function public.account_deletion_queue_v1(p_limit integer default 25,p_before_at timestamptz default null,p_before_id uuid default null)
returns table(request_ref uuid,requested_at timestamptz,request_status text,case_ref uuid,review_stage text,revision integer)
language sql stable security invoker set search_path='' as $$select * from smartbridge_private.account_deletion_queue_v1($1,$2,$3)$$;
revoke all on function smartbridge_private.account_deletion_queue_v1(integer,timestamptz,uuid),public.account_deletion_queue_v1(integer,timestamptz,uuid) from public,anon,authenticated;
grant execute on function smartbridge_private.account_deletion_queue_v1(integer,timestamptz,uuid),public.account_deletion_queue_v1(integer,timestamptz,uuid) to authenticated;

create function smartbridge_private.begin_account_deletion_review_v1(p_request uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.account_deletion_requests;c smartbridge_private.deletion_review_cases;
begin
 perform smartbridge_private.require_deletion_reviewer();
 if length(trim(coalesce(p_reason,''))) not between 10 and 250 then raise exception 'Document the review purpose';end if;
 select * into r from public.account_deletion_requests x where x.id=p_request for update;
 if r.id is null or r.status not in ('pending','reviewing') then raise exception 'Open request required' using errcode='42501';end if;
 select * into c from smartbridge_private.deletion_review_cases x where x.request_id=r.id;
 if c.id is not null then return jsonb_build_object('case_ref',c.id,'revision',c.revision,'duplicate',true);end if;
 insert into smartbridge_private.deletion_review_cases(request_id) values(r.id) returning * into c;
 update public.account_deletion_requests x set status='reviewing' where x.id=r.id;
 insert into smartbridge_private.deletion_review_audit(case_id,reviewer_id,action,revision,note) values(c.id,auth.uid(),'opened',c.revision,trim(p_reason));
 return jsonb_build_object('case_ref',c.id,'revision',c.revision,'duplicate',false);
end;$$;
create function public.begin_account_deletion_review_v1(p_request uuid,p_reason text) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.begin_account_deletion_review_v1($1,$2)$$;
revoke all on function smartbridge_private.begin_account_deletion_review_v1(uuid,text),public.begin_account_deletion_review_v1(uuid,text) from public,anon,authenticated;
grant execute on function smartbridge_private.begin_account_deletion_review_v1(uuid,text),public.begin_account_deletion_review_v1(uuid,text) to authenticated;

-- Case-specific identity access and strictly partial inventory indicators (not a complete erasure assessment).
create function smartbridge_private.inspect_account_deletion_case_v1(p_case uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c smartbridge_private.deletion_review_cases;r public.account_deletion_requests;u public.users;
begin
 perform smartbridge_private.require_deletion_reviewer();
 if length(trim(coalesce(p_reason,''))) not between 10 and 250 then raise exception 'Document the identity review purpose';end if;
 select * into c from smartbridge_private.deletion_review_cases x where x.id=p_case;
 select * into r from public.account_deletion_requests x where x.id=c.request_id and x.status='reviewing';
 select * into u from public.users x where x.id=r.user_id;
 if u.id is null then raise exception 'Review case unavailable' using errcode='42501';end if;
 insert into smartbridge_private.deletion_review_audit(case_id,reviewer_id,action,revision,note) values(c.id,auth.uid(),'identity_review',c.revision,trim(p_reason));
 return jsonb_build_object(
 'case_ref',c.id,'request_ref',r.id,'revision',c.revision,'stage',c.stage,'checklist',c.checklist,
 'identity',jsonb_build_object('account_id',u.id,'full_name',u.full_name,'email',u.email),
 'signals',jsonb_build_object(
 'study_posts',exists(select 1 from public.study_room_posts x where x.author_id=u.id),
 'study_replies',exists(select 1 from public.study_room_replies x where x.author_id=u.id),
 'study_reports',exists(select 1 from smartbridge_private.study_room_reports x where x.reported_by=u.id),
 'moderation_audit',exists(select 1 from smartbridge_private.community_review_audit x where x.reviewer_id=u.id),
 'forum_posts',exists(select 1 from public.forum_posts x where x.author_id=u.id),
 'forum_replies',exists(select 1 from public.forum_comments x where x.author_id=u.id),
 'messages',exists(select 1 from public.direct_messages x where x.sender_id=u.id or x.recipient_id=u.id),
 'parent_links',exists(select 1 from public.parent_student_links x where x.parent_id=u.id or x.student_id=u.id),
 'payment_orders',exists(select 1 from public.payment_orders x where x.user_id=u.id),
 'bookings',exists(select 1 from public.tutor_bookings x where x.student_id=u.id or x.tutor_id=u.id),
 'direct_storage_owner',exists(select 1 from storage.objects x where x.owner_id=u.id::text)),
 'inventory_complete',false,'manual_provider_storage_and_retention_review_required',true);
end;$$;
create function public.inspect_account_deletion_case_v1(p_case uuid,p_reason text) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.inspect_account_deletion_case_v1($1,$2)$$;
revoke all on function smartbridge_private.inspect_account_deletion_case_v1(uuid,text),public.inspect_account_deletion_case_v1(uuid,text) from public,anon,authenticated;
grant execute on function smartbridge_private.inspect_account_deletion_case_v1(uuid,text),public.inspect_account_deletion_case_v1(uuid,text) to authenticated;

-- Record operator attestation, not verification or approval of destruction.
create function smartbridge_private.record_account_deletion_checklist_v1(p_case uuid,p_expected_revision integer,p_checklist jsonb,p_note text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c smartbridge_private.deletion_review_cases;checked_keys text[];
 expected_keys constant text[]:=array['identity_authority','community_retention','financial_retention','records_inventory','providers_backups','decision_and_communication'];
 next_stage text;
begin
 perform smartbridge_private.require_deletion_reviewer();
 if p_expected_revision is null or p_checklist is null or jsonb_typeof(p_checklist)<>'object' or length(trim(coalesce(p_note,''))) not between 10 and 250 then raise exception 'Review checklist and reason required';end if;
 select array_agg(k order by k) into checked_keys from jsonb_object_keys(p_checklist) k;
 if checked_keys is distinct from (select array_agg(k order by k) from unnest(expected_keys) k)
 or exists(select 1 from jsonb_each_text(p_checklist) x where x.value not in ('reviewed','follow_up_required') or x.value is null) then raise exception 'Use the exact review checklist';end if;
 select * into c from smartbridge_private.deletion_review_cases x where x.id=p_case for update;
 if c.id is null or not exists(select 1 from public.account_deletion_requests r where r.id=c.request_id and r.status='reviewing') then raise exception 'Open review required' using errcode='42501';end if;
 if c.revision<>p_expected_revision then raise exception 'Review changed; reload' using errcode='40001';end if;
 next_stage:=case when exists(select 1 from jsonb_each_text(p_checklist) where value='follow_up_required') then 'follow_up_required' else 'review_pack_ready' end;
 update smartbridge_private.deletion_review_cases x set checklist=p_checklist,stage=next_stage,revision=revision+1,updated_at=now() where x.id=c.id returning * into c;
 insert into smartbridge_private.deletion_review_audit(case_id,reviewer_id,action,revision,note) values(c.id,auth.uid(),'checklist_recorded',c.revision,trim(p_note));
 -- Request remains reviewing. Nothing here deletes, deactivates, refunds, contacts anyone or marks complete.
 return jsonb_build_object('case_ref',c.id,'revision',c.revision,'stage',c.stage,'request_status','reviewing','execution_authorized',false);
end;$$;
create function public.record_account_deletion_checklist_v1(p_case uuid,p_expected_revision integer,p_checklist jsonb,p_note text) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.record_account_deletion_checklist_v1($1,$2,$3,$4)$$;
revoke all on function smartbridge_private.record_account_deletion_checklist_v1(uuid,integer,jsonb,text),public.record_account_deletion_checklist_v1(uuid,integer,jsonb,text) from public,anon,authenticated;
grant execute on function smartbridge_private.record_account_deletion_checklist_v1(uuid,integer,jsonb,text),public.record_account_deletion_checklist_v1(uuid,integer,jsonb,text) to authenticated;
