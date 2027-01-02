-- Synthetic fixture reuses fictional verified tutor/confirmed booking from
-- test-booking-checkout.sql and fictional unrelated learner from draft fixture.
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009902","role":"authenticated"}',true);
insert into public.tutor_assessments(id,tutor_id,student_id,title,subject,grade,kind,opens_at,due_at,questions,max_marks)
values('00000000-0000-4000-8000-000000009951',auth.uid(),'00000000-0000-4000-8000-000000009901','Lab evidence','Physical Sciences',11,'assignment',now()-interval '1 minute',now()+interval '1 day','[{"type":"written","prompt":"Explain your observations","marks":5,"lab_experiment_id":"grade-11-ohms-law"}]',5);
do $$begin
 begin insert into public.tutor_assessments(tutor_id,student_id,title,subject,grade,kind,opens_at,due_at,questions,max_marks,moderation_status)
 values(auth.uid(),'00000000-0000-4000-8000-000000009901','Self approve','Physical Sciences',11,'assignment',now()-interval '1 minute',now()+interval '1 day','[{"type":"written","prompt":"Explain your observations","marks":5,"lab_experiment_id":"grade-11-ohms-law"}]',5,'approved');raise exception 'Self-approved lab';exception when insufficient_privilege then null;end;
 begin insert into public.tutor_assessments(tutor_id,student_id,title,subject,grade,kind,opens_at,due_at,questions,max_marks)
 values(auth.uid(),'00000000-0000-4000-8000-000000009901','Unknown reference','Physical Sciences',11,'assignment',now()-interval '1 minute',now()+interval '1 day','[{"type":"written","prompt":"Explain your observations","marks":5,"lab_experiment_id":"https://example.invalid"}]',5);raise exception 'Unknown lab accepted';exception when raise_exception then if sqlerrm='Unknown lab accepted' then raise;end if;end;
 if not exists(select 1 from public.tutor_assessments where id='00000000-0000-4000-8000-000000009951' and status='draft' and moderation_status='pending') then raise exception 'Draft not saved';end if;
 begin update public.tutor_assessments set status='published' where id='00000000-0000-4000-8000-000000009951';raise exception 'Unapproved lab published';exception when raise_exception then if sqlerrm='Unapproved lab published' then raise;end if;end;
 begin insert into public.tutor_assessments(tutor_id,student_id,title,subject,grade,kind,opens_at,due_at,questions,max_marks)
 values(auth.uid(),'00000000-0000-4000-8000-000000009103','Unrelated learner','Physical Sciences',11,'assignment',now()-interval '1 minute',now()+interval '1 day','[{"type":"written","prompt":"Explain your observations","marks":5,"lab_experiment_id":"grade-11-ohms-law"}]',5);raise exception 'Unbooked learner assigned';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009901","role":"authenticated"}',true);
do $$begin if exists(select 1 from public.my_tutor_assessments() where id='00000000-0000-4000-8000-000000009951') then raise exception 'Draft exposed';end if;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009904","role":"authenticated"}',true);
select public.admin_moderate_tutor_assessment('00000000-0000-4000-8000-000000009951','approved','Fictional review');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009902","role":"authenticated"}',true);
do $$begin
 begin update public.tutor_assessments set questions='[{"type":"written","prompt":"Different experiment","marks":5,"lab_experiment_id":"grade-11-population-growth"}]' where id='00000000-0000-4000-8000-000000009951';raise exception 'Approved lab changed';exception when raise_exception then if sqlerrm='Approved lab changed' then raise;end if;end;
end $$;
update public.tutor_assessments set status='published' where id='00000000-0000-4000-8000-000000009951';
do $$begin
 begin update public.tutor_assessments set instructions='Unreviewed instructions' where id='00000000-0000-4000-8000-000000009951';raise exception 'Published instructions changed';exception when raise_exception then if sqlerrm='Published instructions changed' then raise;end if;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009103","role":"authenticated"}',true);
do $$begin if exists(select 1 from public.my_tutor_assessments() where id='00000000-0000-4000-8000-000000009951') then raise exception 'Other learner sees lab';end if;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009901","role":"authenticated"}',true);
do $$begin if not exists(select 1 from public.my_tutor_assessments() where id='00000000-0000-4000-8000-000000009951' and questions->0->>'lab_experiment_id'='grade-11-ohms-law') then raise exception 'Selected lab ID missing';end if;end $$;
select public.start_tutor_assessment('00000000-0000-4000-8000-000000009951');
select public.submit_tutor_assessment('00000000-0000-4000-8000-000000009951','{"0":"6 V and 500 ohms: 12 mA model result."}',null);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009902","role":"authenticated"}',true);
do $$declare sid uuid;begin select id into sid from public.tutor_assessment_submissions where assessment_id='00000000-0000-4000-8000-000000009951' and status='submitted';
 if sid is null then raise exception 'Written evidence missing';end if;
 perform public.mark_tutor_assessment(sid,4,'Good use of units.');
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009901","role":"authenticated"}',true);
do $$begin if not exists(select 1 from public.my_tutor_assessments() where id='00000000-0000-4000-8000-000000009951' and score=4 and feedback='Good use of units.') then raise exception 'Feedback unavailable';end if;end $$;
reset role;
