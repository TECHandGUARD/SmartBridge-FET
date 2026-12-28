create or replace function smartbridge_private.approve_account(target_id uuid,approved_role text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare account public.users; event uuid;
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Active administrator required';end if;
 if approved_role not in ('student','parent','tutor_pending','student_tutor','sace_tutor') then raise exception 'Invalid approval role';end if;
 select * into account from public.users where id=target_id and is_active=true for update;
 if not found then raise exception 'Account unavailable';end if;
 if approved_role in ('student_tutor','sace_tutor') then
  if account.role not in ('tutor_pending',approved_role) or account.tutor_type is distinct from approved_role then raise exception 'Pending application category must match approval'; end if;
  if not exists(select 1 from public.tutor_profiles t where t.user_id=target_id) then raise exception 'Linked tutor profile required'; end if;
  if approved_role='student_tutor' and (nullif(btrim(account.university),'') is null or nullif(btrim(account.student_number),'') is null) then raise exception 'University and student number required'; end if;
 end if;
 if approved_role in ('student_tutor','sace_tutor','tutor_pending') then
  if approved_role='sace_tutor' and nullif(btrim(account.sace_number),'') is null then raise exception 'SACE credentials required';end if;
  if not exists(select 1 from public.tutor_profiles t where t.user_id=target_id) then
   insert into public.tutor_profiles(user_id,user_email,full_name,subjects,grades,hourly_rate,is_verified,is_active)
   values(account.id,account.email,coalesce(account.full_name,account.email),array[]::text[],array[]::text[],0,approved_role<>'tutor_pending',true);
  else
   update public.tutor_profiles set is_verified=approved_role<>'tutor_pending',is_active=true,updated_at=now() where user_id=target_id;
  end if;
 end if;
 update public.users set role=approved_role,is_verified=approved_role in ('student_tutor','sace_tutor'),onboarding_complete=true,updated_at=now() where id=target_id;
 event:=smartbridge_private.queue_notification('approval:'||target_id||':'||approved_role,target_id,auth.uid(),'account-approved',
 'Your SmartBridge FET account has been approved','Your account is approved as '||replace(approved_role,'_',' ')||'. Sign in to use your dashboard.');
 return jsonb_build_object('id',target_id,'role',approved_role,'notification_id',event);
end;$$;

-- Atomically synchronize the account and the tutor-directory identity; no other profile fields change.
create function smartbridge_private.save_tutor_name(p_first text,p_surname text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); account public.users; chosen text;
begin
 if nullif(btrim(p_first),'') is null or nullif(btrim(p_surname),'') is null or length(btrim(p_first))>100 or length(btrim(p_surname))>100 or p_first||p_surname ~ '[[:cntrl:]@<>]' then
  raise exception 'First name and surname are required';
 end if;
 select * into account from public.users where id=actor and is_active=true for update;
 if not found or account.role not in ('tutor','tutor_pending','student_tutor','sace_tutor') then raise exception 'Active tutor account required' using errcode='42501'; end if;
 chosen:=btrim(p_first)||' '||btrim(p_surname);
 update public.tutor_profiles set full_name=chosen,updated_at=now() where user_id=actor;
 if not found then raise exception 'Tutor profile unavailable';end if;
 update public.users set full_name=chosen,updated_at=now() where id=actor;
 return chosen;
end $$;
create function public.save_tutor_name(p_first text,p_surname text) returns text
language sql security invoker set search_path='' as $$select smartbridge_private.save_tutor_name($1,$2)$$;
revoke all on function public.save_tutor_name(text,text),smartbridge_private.save_tutor_name(text,text) from public,anon;
grant execute on function public.save_tutor_name(text,text),smartbridge_private.save_tutor_name(text,text) to authenticated;
