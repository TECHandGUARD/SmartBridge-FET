-- Review-only, not an applied migration. No operative document/acceptance updates.
create table public.upcoming_restricted_references (
 doc_key text primary key check(doc_key in ('terms_parent','guardian_consent','indemnity_parent','indemnity_student','indemnity_tutor')),
 version text not null check(version='2.2'), title text not null,
 publication_date date not null,
 pdf_base64 text not null,
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$' and sha256 = encode(sha256(decode(pdf_base64,'base64')),'hex')),
 check(length(pdf_base64) <= 150000)
);
alter table public.upcoming_restricted_references enable row level security;
revoke all on public.upcoming_restricted_references from public,anon,authenticated;
grant select on public.upcoming_restricted_references to authenticated;
create policy upcoming_reference_read on public.upcoming_restricted_references for select to authenticated
 using(publication_date <= (now() at time zone 'Africa/Johannesburg')::date
 and exists (select 1 from public.legal_documents d where d.doc_key=upcoming_restricted_references.doc_key
 and d.is_published and not d.contains_personal_information and d.audience in ('parent','student','tutor')));
-- The existing legal_documents RLS remains authoritative. Admin-only or owner records are excluded.
-- Actual five PDF rows must be seeded by separate reviewed release after private synthetic checks.
