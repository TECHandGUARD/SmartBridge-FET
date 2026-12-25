// Presentation-only pathway for the five unchanged, reviewed templates.
// These references never create a new acceptance or change an existing one.
const layoutOnlyKeys = new Set(['privacy_parent','privacy_tutor','terms_student','terms_tutor','safeguarding_policy']);
export function canPrintPublishedLegalTemplate(document, loading, error) {
  return Boolean(!loading && !error && document && layoutOnlyKeys.has(document.doc_key)
    && document.version === '2.1' && document.is_published === true
    && document.contains_personal_information === false && !document.owner_user_id
    && !document.file_path && typeof document.content === 'string' && document.content.trim()
    && typeof document.document_sha256 === 'string' && /^[a-f0-9]{64}$/.test(document.document_sha256));
}
