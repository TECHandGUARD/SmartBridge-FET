// The app-wide account state needs routing, display and entitlement hints only.
// User-supplied study choices are preferences, never authorization claims.
const ACCOUNT_PROFILE_COLUMNS = ['id','role','is_super_admin','onboarding_complete','is_active','is_verified','is_premium','trial_started_at','full_name','created_at'];
export const ACCOUNT_PROFILE_FIELDS = ACCOUNT_PROFILE_COLUMNS.join(',');
export function mergeProfile(authUser, profile) {
  if (!authUser?.id || profile?.id !== authUser.id) throw new Error('Your account profile could not be verified. Please retry.');
  const study = authUser.user_metadata?.learner_study_profile;
  const preference = study && typeof study === 'object' ? {
    track: typeof study.track === 'string' ? study.track : undefined,
    grade: typeof study.grade === 'string' ? study.grade : undefined,
    subjects: Array.isArray(study.subjects) ? study.subjects.filter(value => typeof value === 'string').slice(0, 50) : [],
  } : undefined;
  return { ...Object.fromEntries(ACCOUNT_PROFILE_COLUMNS.map(key => [key, profile[key]])), id: authUser.id, email: authUser.email, full_name: profile.full_name,
    user_metadata: preference ? { learner_study_profile: preference } : {},
    role: profile.is_super_admin === true ? 'admin' : profile.role || 'user',
    is_super_admin: profile.is_super_admin === true,
    onboarding_complete: profile.onboarding_complete === true };
}
const EDITABLE = ['full_name', 'display_name', 'phone', 'profile_picture_url', 'bio', 'preferred_language', 'communication_preferences'];
export function editableProfile(updates) {
  if (Object.keys(updates).some(key => !EDITABLE.includes(key))) throw new Error('This profile field requires an authorised account operation.');
  return Object.fromEntries(Object.entries(updates).filter(([key]) => EDITABLE.includes(key)));
}
export async function withTimeout(operation, ms = 15000) {
  let timer;
  try { return await Promise.race([operation, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('The request timed out. Check your connection and retry.')), ms);
  })]); } finally { clearTimeout(timer); }
}
