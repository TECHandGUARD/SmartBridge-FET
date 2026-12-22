import test from 'node:test';
import assert from 'node:assert/strict';
import { subjectPracticeSummary } from '../src/lib/learning-evidence.js';
import { filterPublicTutors } from '../src/lib/public-tutor-filters.js';

test('study activity never manufactures a score, and zero is a genuine score', () => {
  assert.deepEqual(subjectPracticeSummary(
    [{ subject: 'Mathematics', study_sessions: 8 }, { subject: 'History', study_sessions: 2 }],
    [{ subject: 'Mathematics', percentage: 0 }, { subject: 'Mathematics', percentage: '80' },
     { subject: 'History', percentage: null }, { subject: 'History', percentage: '' },
     { subject: 'History', percentage: 104 }, { subject: 'Tourism', percentage: 75 }],
  ), [
    { subject: 'History', sessions: 2, attempts: 0, average: null },
    { subject: 'Mathematics', sessions: 8, attempts: 2, average: 40 },
    { subject: 'Tourism', sessions: 0, attempts: 1, average: 75 },
  ]);
});

const tutors = [
  { full_name: 'Maths Tutor', subjects: ['Mathematics'], grades: [10, 'Grade 11'] },
  { full_name: 'Other Tutor', subjects: ['Mathematical Literacy'], grades: ['Grade 10'] },
  { full_name: 'Grade Twelve Tutor', subjects: ['Mathematics'], grades: ['Grade 12'] },
  { full_name: 'No metadata' },
];

test('subject filters distinguish Mathematics from Mathematical Literacy and apply grade at the same time', () => {
  assert.deepEqual(filterPublicTutors(tutors, { subject: 'Mathematics', grade: 'Grade 10' }), [tutors[0]]);
  assert.deepEqual(filterPublicTutors(tutors, { subject: 'Mathematical Literacy', grade: '10' }), [tutors[1]]);
  assert.deepEqual(filterPublicTutors(tutors, { subject: 'Mathematical Literacy', grade: '11' }), []);
});

test('search ignores case and extra whitespace without changing the exact subject filter', () => {
  assert.deepEqual(filterPublicTutors(tutors, { query: '  grade  TWELVE ', subject: 'mathematics' }), [tutors[2]]);
  assert.deepEqual(filterPublicTutors(tutors, { query: 'mathematical literacy', subject: 'Mathematics' }), []);
});

test('tutor next steps distinguish moderation, publication and work waiting for feedback', async () => {
  const { assessmentNextStep } = await import('../src/lib/assessment-workflow.js');
  const draft = { id: 'a', status: 'draft' };
  assert.match(assessmentNextStep(draft, []), /Waiting for admin review/);
  assert.match(assessmentNextStep({ ...draft, moderation_status: 'approved' }, []), /Publish when/);
  assert.match(assessmentNextStep({ ...draft, moderation_status: 'rejected' }, []), /moderator’s note/);
  const published = { ...draft, status: 'published' };
  assert.match(assessmentNextStep(published, [{ assessment_id: 'b', status: 'submitted' }]), /Published/);
  assert.equal(assessmentNextStep(published, [
    { assessment_id: 'a', status: 'in_progress' },
    { assessment_id: 'a', status: 'marked' },
    { assessment_id: 'a', status: 'submitted' },
  ]), '1 submission needs feedback.');
});
