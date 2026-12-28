-- Name completeness required for new tutor applications and pending approvals only.
create function smartbridge_private.require_tutor_application_name() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.role in ('tutor_pending','student_tutor','sace_tutor') and new.onboarding_complete
 and (not coalesce(old.onboarding_complete,false) or old.role='tutor_pending' and new.role in ('student_tutor','sace_tutor'))
 then
  if new.full_name is null or btrim(new.full_name) !~ '^[^[:space:]]+[ ]+[^[:space:]]' or new.full_name ~ '[[:cntrl:]@<>]' or length(btrim(new.full_name))>201 or length(split_part(btrim(new.full_name),' ',1))>100 or length(btrim(substr(btrim(new.full_name),strpos(btrim(new.full_name),' ')+1)))>100
  then raise exception 'A complete first name and surname are required';end if;
 end if;
 return new;
end;$$;
revoke all on function smartbridge_private.require_tutor_application_name() from public,anon,authenticated,service_role;
create trigger tutor_application_name_gate before update of role,onboarding_complete on public.users
for each row execute function smartbridge_private.require_tutor_application_name();
