import { useState } from 'react';
import { SUBJECTS } from '@/lib/subjects';
import { supabase } from '@/lib/supabaseClient';
import { withTimeout } from '@/lib/auth-utils';
import { Button } from '@/components/ui/button';

const grades = ['Grade 10', 'Grade 11', 'Grade 12'];

export function readStudyProfile(value) {
  if (value?.track === 'postschool') return { track: 'postschool', grade: '', subjects: [] };
  const grade = grades.includes(value?.grade) ? value.grade : '';
  const subjects = SUBJECTS.filter(s => s.grades.includes(grade) && Array.isArray(value?.subjects) && value.subjects.includes(s.code));
  return { grade, subjects: subjects.map(s => s.code) };
}

export function hasStudyProfile(profile) {
  return profile.track === 'postschool' || Boolean(profile.grade && profile.subjects.length);
}

export async function saveStudyProfile(value) {
  const profile = readStudyProfile(value);
  if (!hasStudyProfile(profile)) throw new Error('Choose a grade and at least one subject.');
  const { error } = await withTimeout(supabase.auth.updateUser({ data: { learner_study_profile: profile } }));
  if (error) throw error;
}

export function StudyFields({ value, onChange }) {
  return <div className="space-y-4">
    <label className="block font-medium">School grade or study level
      <select className="mt-2 block min-h-11 w-full rounded-md border bg-background px-3" value={value.track || value.grade}
        onChange={e => onChange(readStudyProfile({ subjects: value.subjects, grade: e.target.value, track: e.target.value === 'postschool' ? 'postschool' : undefined }))}>
        <option value="">Choose your grade</option>
        {grades.map(grade => <option key={grade}>{grade}</option>)}
        <option value="postschool">College or university</option>
      </select>
    </label>
    {value.grade && <fieldset>
      <legend className="mb-2 font-medium">Choose at least one subject</legend>
      <p className="mb-3 text-sm text-muted-foreground">Choose the subjects you want to study on SmartBridge. This list covers the current SmartBridge catalogue. HL means Home Language.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {SUBJECTS.filter(s => s.grades.includes(value.grade)).map(s =>
          <label key={s.code} className="flex min-h-11 items-center gap-2 rounded-md border p-2 text-sm">
            <input type="checkbox" checked={value.subjects.includes(s.code)} onChange={e => onChange({
              ...value, subjects: e.target.checked ? [...value.subjects, s.code] : value.subjects.filter(code => code !== s.code)
            })} />{s.name}
          </label>)}
      </div>
    </fieldset>}
  </div>;
}

export function StudyProfileEditor({ profile, required = false }) {
  const [draft, setDraft] = useState(required ? profile : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true); setError('');
    try { await saveStudyProfile(draft); if (!required) setDraft(null); }
    catch (failure) { setError(failure.message || 'Could not save your study profile. Please retry.'); }
    finally { setBusy(false); }
  }
  return <section aria-label="Study profile" className="mb-5 rounded-xl border bg-card p-[12px] sm:p-4">
    {draft ? <fieldset disabled={busy} className="space-y-3">
      <StudyFields value={draft} onChange={setDraft} />
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]" onClick={save} disabled={busy || !hasStudyProfile(draft)}>{busy ? 'Saving…' : 'Save study profile'}</Button>
        {!required && <Button className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>}</div>
    </fieldset> : <div className="flex flex-wrap items-center justify-between gap-3">
      <p>{profile.track === 'postschool' ? 'College or university' : profile.subjects.length ? profile.grade + ' · ' + SUBJECTS.filter(s => profile.subjects.includes(s.code)).map(s => s.name).join(', ') : 'Choose your grade and subjects to personalise your dashboard.'}</p>
      <Button className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]" variant="outline" onClick={() => { setError(''); setDraft(profile); }}>{hasStudyProfile(profile) ? 'Edit study profile' : 'Set up study profile'}</Button>
    </div>}
  </section>;
}
