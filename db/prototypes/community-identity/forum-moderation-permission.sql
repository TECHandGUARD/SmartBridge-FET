-- Test-only explicit staff capability. Existing assignments remain unchanged.
alter table public.staff_accounts drop constraint staff_permission_catalogue;
alter table public.staff_accounts add constraint staff_permission_catalogue check (
 permissions <@ array['resources','assessments','study_moderation','forum_moderation','announcements','universities']::text[]
 and array_position(permissions,null) is null
);
create or replace function smartbridge_private.set_staff_account(p_email text,p_permissions text[],p_enabled boolean,p_expected_version integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare target public.users; existing public.staff_accounts; chosen text[];
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Full administrator required';end if;
 if p_email is null or p_enabled is null or p_permissions is null or p_expected_version is null then raise exception 'Complete the staff account fields';end if;
 if not p_permissions <@ array['resources','assessments','study_moderation','forum_moderation','announcements','universities']::text[] or array_position(p_permissions,null) is not null then raise exception 'Unknown staff permission';end if;
 select array_agg(distinct x order by x) into chosen from unnest(p_permissions) x;
 chosen:=coalesce(chosen,'{}');
 if p_enabled and cardinality(chosen)=0 then raise exception 'Choose at least one duty';end if;
 -- Lock the identity to serialize concurrent first grants and changes.
 select * into target from public.users where lower(email)=lower(btrim(p_email)) for update;
 if target.id is null then raise exception 'Staff must first register their own account and confirm their email';end if;
 if target.id=auth.uid() or target.is_super_admin or target.role='admin' then raise exception 'Full administrator accounts are managed separately';end if;
 if not target.is_active then raise exception 'Choose an active registered account';end if;
 select * into existing from public.staff_accounts where user_id=target.id for update;
 if coalesce(existing.version,0)<>p_expected_version then raise exception 'Staff access changed. Refresh before saving again';end if;
 insert into public.staff_accounts(user_id,permissions,enabled,updated_by)
 values(target.id,chosen,p_enabled,auth.uid())
 on conflict(user_id) do update set permissions=excluded.permissions,enabled=excluded.enabled,
 version=public.staff_accounts.version+1,updated_by=auth.uid(),updated_at=now();
 insert into smartbridge_private.staff_audit(actor_id,target_id,area,action,detail)
 values(auth.uid(),target.id::text,'staff_accounts',case when existing.user_id is null then 'added' when not p_enabled then 'suspended' else 'permissions_updated' end,
 jsonb_build_object('previous_permissions',existing.permissions,'permissions',chosen,'enabled',p_enabled));
 return true;
end $$;
