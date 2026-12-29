-- No current legal document, acceptance, or native signing changes. No real PDF data seeded.
create table public.upcoming_legal_reference_release (
 singleton boolean primary key default true check(singleton),
 ready boolean not null default false
);
alter table public.upcoming_legal_reference_release enable row level security;
revoke all on public.upcoming_legal_reference_release from public,anon,authenticated;
grant select on public.upcoming_legal_reference_release to anon,authenticated;
grant all on public.upcoming_legal_reference_release to service_role;
create policy upcoming_release_read on public.upcoming_legal_reference_release for select to anon,authenticated using(singleton);
insert into public.upcoming_legal_reference_release(singleton,ready) values(true,false);

create table public.upcoming_restricted_references (
 doc_key text primary key check(doc_key in ('terms_parent','guardian_consent','indemnity_parent','indemnity_student','indemnity_tutor')),
 version text not null check(version='2.2'), title text not null,
 publication_date date not null,
 pdf_base64 text not null check(length(pdf_base64) <= 150000),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$' and sha256 = encode(sha256(decode(pdf_base64,'base64')),'hex'))
);
alter table public.upcoming_restricted_references enable row level security;
revoke all on public.upcoming_restricted_references from public,anon,authenticated;
grant select on public.upcoming_restricted_references to authenticated;
grant all on public.upcoming_restricted_references to service_role;
create policy upcoming_reference_read on public.upcoming_restricted_references for select to authenticated
 using(exists(select 1 from public.upcoming_legal_reference_release r where r.ready)
 and publication_date <= (now() at time zone 'Africa/Johannesburg')::date
 and exists (select 1 from public.legal_documents d where d.doc_key=upcoming_restricted_references.doc_key
 and d.is_published and not d.contains_personal_information and d.audience=case upcoming_restricted_references.doc_key
 when 'indemnity_student' then 'student' when 'indemnity_tutor' then 'tutor' else 'parent' end));
-- Existing legal_documents RLS is authoritative on role membership. Release flag is service-only.

-- Recheck release readiness after every protected-reference row change. The five exact
-- owner-reviewed hashes are the release manifest; incomplete or changed sets cannot show.
create function smartbridge_private.upcoming_reference_set_matches() returns boolean
 language sql stable security definer set search_path='' as $$
 select count(*)=5 and coalesce(bool_and(sha256=case doc_key
 when 'terms_parent' then '2e3760f4a9d84aaf68a50889f051ab8ff7e1d371fc4c7328aa36ee05c8bd1d1a'
 when 'guardian_consent' then '131d6259aa61f4cd379108c10ebd478d75b0ceb1687ad1896315b565d0707faa'
 when 'indemnity_parent' then '9d3d95e8c4227b40a5922397134fd5ba1d549c59de0ae4d6bcdae12b86066956'
 when 'indemnity_student' then '6311af6a4a5434cc46a794879a20dcb7f56abcaf003c9d29589b6543436b092e'
 when 'indemnity_tutor' then 'bcb3d738c997eed6a046ab72b5f8d87ac23ceac06fd83a273ecd4e98b45267f1' end
 and publication_date <= (now() at time zone 'Africa/Johannesburg')::date),false)
 from public.upcoming_restricted_references
 having (select count(*) from public.legal_documents d where d.doc_key in ('terms_parent','guardian_consent','indemnity_parent','indemnity_student','indemnity_tutor','privacy_student','privacy_service_addendum','terms_service','refund_policy') and d.is_published and not d.contains_personal_information and d.audience=case when d.doc_key='indemnity_student' then 'student' when d.doc_key='indemnity_tutor' then 'tutor' when d.doc_key in ('terms_parent','guardian_consent','indemnity_parent') then 'parent' else 'public' end)=9;
 $$;
revoke all on function smartbridge_private.upcoming_reference_set_matches() from public,anon,authenticated,service_role;
create function smartbridge_private.check_upcoming_reference_release() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin
 if new.ready and smartbridge_private.upcoming_reference_set_matches() is distinct from true then raise exception 'Exact complete upcoming reference set required'; end if;
 return new;
 end;$$;
revoke all on function smartbridge_private.check_upcoming_reference_release() from public,anon,authenticated,service_role;
create trigger upcoming_reference_release_guard before insert or update on public.upcoming_legal_reference_release for each row execute function smartbridge_private.check_upcoming_reference_release();
create function smartbridge_private.invalidate_upcoming_reference_release() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin
 update public.upcoming_legal_reference_release set ready=false where singleton and ready;
 return null;
 end;$$;
revoke all on function smartbridge_private.invalidate_upcoming_reference_release() from public,anon,authenticated,service_role;
create trigger upcoming_reference_change_guard after insert or update or delete or truncate on public.upcoming_restricted_references for each statement execute function smartbridge_private.invalidate_upcoming_reference_release();

-- Invalidate if existing operative catalogue changes, so a mixed release cannot persist.
create trigger upcoming_catalogue_change_guard after insert or update or delete or truncate on public.legal_documents for each statement execute function smartbridge_private.invalidate_upcoming_reference_release();
