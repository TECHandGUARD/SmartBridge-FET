import { useState } from 'react';
import { SUBJECTS } from '@/lib/subjects';
import { supabase } from '@/lib/supabaseClient';
import { withTimeout } from '@/lib/auth-utils';
import { Button } from '@/components/ui/button';

const grades = ['Grade 10', 'Grade 11', 'Grade 12'];

export function readStudyProfile(value) {
  const grade = grades.includes(value?.grade) ? value.grade : '';
  const subjects = SUBJECTS.filter(s => s.grades.includes(grade) && Array.isArray(value?.subjects) && value.subjects.includes(s.code));
  return { grade, subjects: subjects.map(s => s.code) };
}

export async function saveStudyProfile(value) {
  const profile = readStudyProfile(value);
  if (!profile.subjects.length) throw new Error('Choose a grade and at least one subject.');
  const { error } = await withTimeout(supabase.auth.updateUser({ data: { learner_study_profile: profile } }));
  if (error) throw error;
}

export function StudyFields({ value, onChange }) {
  return <div className="space-y-4">
    <label className="block font-medium">School grade
      <select className="mt-2 block min-h-11 w-full rounded-md border bg-background px-3" value={value.grade}
        onChange={e => onChange(readStudyProfile({ ...value, grade: e.target.value }))}>
        <option value="">Choose your grade</option>
        {grades.map(grade => <option key={grade}>{grade}</option>)}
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

export function StudyProfileEditor({ profile }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true); setError('');
    try { await saveStudyProfile(draft); setDraft(null); }
    catch (failure) { setError(failure.message || 'Could not save your study profile. Please retry.'); }
    finally { setBusy(false); }
  }
  return <section aria-label="Study profile" className="mb-5 rounded-xl border bg-card p-4">
    {draft ? <fieldset disabled={busy} className="space-y-3">
      <StudyFields value={draft} onChange={setDraft} />
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2"><Button onClick={save} disabled={busy || !draft.subjects.length}>{busy ? 'Saving…' : 'Save study profile'}</Button>
        <Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button></div>
    </fieldset> : <div className="flex flex-wrap items-center justify-between gap-3">
      <p>{profile.subjects.length ? profile.grade + ' · ' + SUBJECTS.filter(s => profile.subjects.includes(s.code)).map(s => s.name).join(', ') : 'Choose your grade and subjects to personalise your dashboard.'}</p>
      <Button variant="outline" onClick={() => { setError(''); setDraft(profile); }}>{profile.subjects.length ? 'Edit study profile' : 'Set up study profile'}</Button>
    </div>}
  </section>;
}
