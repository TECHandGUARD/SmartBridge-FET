// Client minimization only: server row/column policies remain the authority.
// Preserve the existing metadata JSON when saving a tutor profile; a separately
// reviewed server patch is needed before narrowing individual metadata keys.
export const TUTOR_PROFILE_EDITOR_FIELDS = 'id,user_id,bio,avatar_url,subjects,grades,sace_number,qualifications,specializations,teaching_languages,institution,study_field,study_year,session_price_per_hour,group_session_price,hourly_rate,subject_rates,offers_free_intro,is_verified,metadata,updated_at';
export const TUTOR_RESOURCE_FIELDS = 'id,tutor_id,title,subject,grade,type,file_url,is_premium,is_approved,is_rejected,download_count,created_at';
export const TUTOR_RESOURCE_LIMIT = 200;
export const isOwnTutorProfile = (row, actor, expectedId) => !!row && typeof row.id === 'string' && row.id.length > 0 && !!actor && row.user_id === actor && (!expectedId || row.id === expectedId);
export function ownTutorResourceSample(rows,actor) {
  if(!actor || !Array.isArray(rows) || rows.length > TUTOR_RESOURCE_LIMIT+1 || rows.some(row=>!row?.id||row.tutor_id!==actor) || new Set(rows.map(row=>row.id)).size!==rows.length) throw new Error('Resource records could not be scoped');
  return {rows:rows.slice(0,TUTOR_RESOURCE_LIMIT),capped:rows.length>TUTOR_RESOURCE_LIMIT};
}
