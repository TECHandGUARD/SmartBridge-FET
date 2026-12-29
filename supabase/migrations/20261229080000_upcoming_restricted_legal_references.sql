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
