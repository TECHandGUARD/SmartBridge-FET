import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { opportunityStatus, southAfricanDate } from '../src/lib/opportunity-dates.js';
const read = file => JSON.parse(readFileSync(new URL(`../db/seeds/practice-20261021/${file}`, import.meta.url)));

test('every supported subject, grade and requested term has original answerable practice', () => {
  const quizzes = read('quizzes.json');
  assert.equal(quizzes.length, 270);
  assert.equal(new Set(quizzes.map(q => q.id)).size, 270);
  assert.equal(new Set(quizzes.flatMap(q => q.questions.map(x => x.question))).size, 675);
  const subjects = new Set(quizzes.map(q => q.subject));
  assert.equal(subjects.size, 15);
  for (const subject of subjects) for (const grade of [10, 11, 12]) for (const term of [2, 3, 4]) {
    const matching = quizzes.filter(q => q.subject === subject && q.grade === `Grade ${grade}` && q.metadata.term === term);
    assert.equal(matching.length, 2, `${subject}, ${grade}, term ${term}`);
    assert.deepEqual(matching.map(q => q.metadata.set_id).sort(), ['A', 'B']);
    assert.equal(new Set(matching.flatMap(q => q.questions.map(x => x.question))).size, 10, 'paired sets are distinct');
    for (const quiz of matching) {
    assert.match(quiz.metadata.atp_url, /^https:\/\/www.education.gov.za\//);
    assert.equal(quiz.questions.length, 5);
    assert.equal(quiz.is_published, true);
    assert.equal(quiz.total_questions, 5);
    assert.ok(new Set(quiz.questions.map(q => q.cognitive_level.label)).size >= 2);
    assert.ok(quiz.metadata.caps_url.startsWith('https://www.education.gov.za/'));
    assert.match(quiz.metadata.classification_status, /moderation pending/);
    for (const question of quiz.questions) {
      assert.ok(quiz.metadata.cognitive_levels.includes(question.cognitive_level.label));
      assert.equal(new Set(question.options).size, 4);
      assert.ok(Number.isInteger(question.correct_index) && question.correct_index >= 0 && question.correct_index < 4);
      assert.ok(question.explanation.length > 35);
      if (subject.endsWith('HL')) assert.ok(question.stimulus?.length > 60);
    }
    }
  }
});

test('funding closes at the end of its South African calendar date', () => {
  assert.equal(southAfricanDate(new Date('2026-10-30T21:59:00Z')), '2026-10-30');
  assert.equal(southAfricanDate(new Date('2026-10-30T22:00:00Z')), '2026-10-31');
  const bursary = { deadline: '2026-10-30', metadata: { opens_on: '2026-10-01' } };
  assert.equal(opportunityStatus(bursary, '2026-09-30'), 'Opening soon');
  assert.equal(opportunityStatus(bursary, '2026-10-30'), 'Open');
  assert.equal(opportunityStatus(bursary, '2026-10-31'), 'Closed');
  assert.equal(opportunityStatus({ metadata: {} }, '2026-10-21'), 'Dates unconfirmed');
});

test('published funding has traceable dates and separates returning applicants', () => {
  const bursaries = read('bursaries.json');
  assert.equal(bursaries.length, 8);
  assert.equal(bursaries.filter(b => opportunityStatus(b, '2026-12-30') === 'Open').length, 1);
  assert.equal(bursaries.filter(b => opportunityStatus(b, '2026-12-30') === 'Closed').length, 6);
  assert.equal(bursaries.filter(b => opportunityStatus(b, '2026-12-30') === 'Suspended').length, 1);
  const funza = bursaries.find(b => b.name.startsWith('Funza'));
  assert.equal(funza.deadline, '2027-01-31');
  assert.equal(funza.metadata.returning_deadline, '2026-11-30');
  assert.ok(bursaries.every(b => b.is_active && b.metadata.source_url.startsWith('https://') && /^2026-(10-21|12-24|12-30)$/.test(b.metadata.verified_on)));
  const nsfas=bursaries.find(b=>b.name.startsWith('NSFAS'));assert.equal(nsfas.deadline,'2026-10-31');assert.equal(nsfas.metadata.previous_announced_deadline,'2026-11-18');
});

test('NBT calendar preserves the January year rollover and independent deadlines', () => {
  const dates = read('nbt-dates.json');
  assert.equal(dates.length, 23);
  const jan = dates.find(d => d.test_date === '2027-01-09');
  assert.equal(jan.registration_deadline, '2026-12-06');
  assert.equal(jan.metadata.payment_deadline, '2026-12-14');
  assert.equal(jan.metadata.institution_results_date, '2027-02-01');
  assert.equal(jan.results_release_date, '2027-02-08');
  assert.equal(dates.filter(d => d.is_remote).length, 3);
  assert.ok(dates.every(d => !d.available_slots && !d.test_time && d.tests_available.join(',') === 'AQL,MAT'));
});

test('suspended provider status overrides stale closing dates and seed formats agree', () => {
  const bursaries = read('bursaries.json');
  const suspended = bursaries.find(b => b.name.includes('SAAFoST Foundation Undergraduate'));
  assert.equal(suspended.deadline, null);
  assert.equal(opportunityStatus({...suspended, deadline: '2027-01-29'}, '2026-12-30'), 'Suspended');
  assert.equal(opportunityStatus(suspended, '2027-01-30'), 'Suspended');
  assert.equal(opportunityStatus(bursaries.find(b => b.name.includes('SAAFoST Foundation Matriculant')), '2026-12-30'), 'Closed');
  const source = JSON.parse(readFileSync(new URL('../scripts/content/practice/funding.json', import.meta.url)));
  for (const row of source) {
    const {key, metadata, ...fields} = row;
    const published = bursaries.find(b => b.name === row.name);
    assert.ok(key && published, row.name);
    for (const [field, value] of Object.entries(fields)) assert.deepEqual(published[field], value, row.name + ': ' + field);
    for (const [field, value] of Object.entries(metadata)) assert.deepEqual(published.metadata[field], value, row.name + ': ' + field);
  }
  const sql = readFileSync(new URL('../db/seeds/practice-20261021/bursaries.sql', import.meta.url), 'utf8');
  const payload = sql.split('$smartbridge$')[1];
  assert.deepEqual(JSON.parse(payload), bursaries);
});
