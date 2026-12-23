-- Transaction rolled back by the database fixture runner; no production targets.
reset role;
select set_config('request.jwt.claims','{}',true);
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000008811','step-up-admin@example.invalid'),
 ('00000000-0000-4000-8000-000000008812','step-up-staff@example.invalid'),
 ('00000000-0000-4000-8000-000000008813','step-up-learner@example.invalid');
update public.users set role='admin',onboarding_complete=true where id='00000000-0000-4000-8000-000000008811';
update public.users set role='student',onboarding_complete=true where id in ('00000000-0000-4000-8000-000000008812','00000000-0000-4000-8000-000000008813');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000008811","role":"authenticated","aal":"aal1"}',true);
do $$begin
 if not public.is_admin(auth.uid()) then raise exception 'Pilot disabled: existing admin blocked';end if;
 if (public.admin_assurance_status()->>'required')::boolean then raise exception 'Pilot unexpectedly enabled';end if;
end $$;
select public.set_staff_account('step-up-staff@example.invalid',array['resources'],true,0);
reset role;
select set_config('request.jwt.claims','{}',true);
-- Simulate an old scoped assignment retained during a promotion.
insert into public.staff_accounts(user_id,permissions,enabled,updated_by) values
 ('00000000-0000-4000-8000-000000008811',array['resources'],true,'00000000-0000-4000-8000-000000008811');
update smartbridge_private.admin_assurance_control set required=true where singleton;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000008811","role":"authenticated","aal":"aal1","user_metadata":{"aal":"aal2"}}',true);
do $$begin
 if public.is_admin(auth.uid()) then raise exception 'Password-only admin incorrectly authorized';end if;
 if smartbridge_private.has_staff_permission('resources') then raise exception 'Stale delegated access bypassed step-up';end if;
 if public.admin_assurance_status()<>jsonb_build_object('required',true,'verified',false) then raise exception 'Recovery/setup status unavailable or spoofed';end if;
 begin perform public.staff_account_roster();raise exception 'Roster bypassed';exception when raise_exception then if sqlerrm='Roster bypassed' then raise;end if;end;
 begin perform public.set_staff_account('step-up-learner@example.invalid',array['resources'],true,0);raise exception 'Grant bypassed';exception when raise_exception then if sqlerrm='Grant bypassed' then raise;end if;end;
 begin perform public.set_payment_gateway('yoco',false,'test',1);raise exception 'Payment bypassed';exception when raise_exception then if sqlerrm='Payment bypassed' then raise;end if;end;
 begin perform smartbridge_private.set_subscription_price('student',2100,1);raise exception 'Direct price bypassed';exception when raise_exception then if sqlerrm='Direct price bypassed' then raise;end if;end;
 begin insert into public.feature_toggles(feature_key,label,is_enabled) values('mfa-test','Synthetic',false);raise exception 'Feature override bypassed';exception when insufficient_privilege then null;end;
 begin update smartbridge_private.admin_assurance_control set required=false;raise exception 'Self-service enforcement bypass';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000008812","role":"authenticated","aal":"aal1"}',true);
do $$begin
 if not smartbridge_private.has_staff_permission('resources') or public.is_admin(auth.uid()) then raise exception 'Scoped staff continuity broken';end if;
 if smartbridge_private.has_staff_permission('study_moderation') then raise exception 'Staff acquired broader access';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000008813","role":"authenticated","aal":"aal2"}',true);
do $$begin
 if public.is_admin(auth.uid()) or smartbridge_private.has_staff_permission('resources') then raise exception 'MFA elevated learner';end if;
 begin perform public.admin_assurance_status();raise exception 'Admin status exposed';exception when insufficient_privilege then null;end;
 begin perform public.set_payment_gateway('yoco',false,'test',1);raise exception 'MFA elevated payments';exception when raise_exception then if sqlerrm='MFA elevated payments' then raise;end if;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000008811","role":"authenticated","aal":"aal2"}',true);
do $$declare current_revision integer;begin
 if not public.is_admin(auth.uid()) or not smartbridge_private.has_staff_permission('study_moderation') then raise exception 'Verified admin blocked';end if;
 if public.admin_assurance_status()<>jsonb_build_object('required',true,'verified',true) then raise exception 'Verified status wrong';end if;
 perform public.staff_account_roster();
 perform public.set_payment_gateway('yoco',false,'test',1);
 select revision into current_revision from public.subscription_prices where product='student';
 perform public.set_subscription_price('student',2100,current_revision);
 insert into public.feature_toggles(feature_key,label,is_enabled) values('mfa-test','Synthetic',false);
end $$;
reset role;
select set_config('request.jwt.claims','{}',true);
update public.users set is_active=false where id='00000000-0000-4000-8000-000000008811';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000008811","role":"authenticated","aal":"aal2"}',true);
do $$begin
 if public.is_admin(auth.uid()) or smartbridge_private.has_staff_permission('resources') then raise exception 'Disabled admin retained verified access';end if;
 begin perform public.admin_assurance_status();raise exception 'Disabled admin status allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claims','{}',true);

-- Restore the inactive pilot setting before the next fixture in the shared rollback transaction.
update smartbridge_private.admin_assurance_control set required=false where singleton;
