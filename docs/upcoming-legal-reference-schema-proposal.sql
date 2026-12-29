-- REVIEW ONLY: outside migrations, never applied automatically.
-- Retain legal_documents and legal_acceptances untouched. No operative policy mutation.
create table smartbridge_private.upcoming_legal_pdf (
 doc_key text primary key check(doc_key in ('privacy_student','privacy_service_addendum','terms_service','terms_parent','refund_policy','guardian_consent','indemnity_parent','indemnity_student','indemnity_tutor')),
 pdf_bytes bytea not null,
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$' and sha256=encode(sha256(pdf_bytes),'hex'))
);
alter table smartbridge_private.upcoming_legal_pdf enable row level security;
revoke all on smartbridge_private.upcoming_legal_pdf from public,anon,authenticated,service_role;
-- Catalogue publication must be a separate reviewed transaction; this proposal intentionally seeds nothing.
create table public.upcoming_legal_references (
 doc_key text primary key references smartbridge_private.upcoming_legal_pdf(doc_key),
 title text not null,version text not null check(version='2.2'),
 publication_date date not null check(publication_date >= date '2026-12-29')
);
alter table public.upcoming_legal_references enable row level security;
revoke all on public.upcoming_legal_references from public,anon,authenticated;
grant select on public.upcoming_legal_references to anon,authenticated;
create policy upcoming_reference_audience on public.upcoming_legal_references for select to anon,authenticated
 using(publication_date <= (now() at time zone 'Africa/Johannesburg')::date and exists(
 select 1 from public.legal_documents d where d.doc_key=upcoming_legal_references.doc_key and d.is_published and not d.contains_personal_information));
-- PDF retrieval must bind to the same audience rule, and return the actual verified bytes; no raw table access.
-- Implement/test separately with the exact private pack. No native signing or acceptance RPC changes.
