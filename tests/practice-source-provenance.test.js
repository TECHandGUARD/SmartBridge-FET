import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
test('historical practice remains attributable and current Grade 11 Physical Sciences ATP is linked separately', () => {
  const references = read('src/data/dbe-curriculum-references.json');
  const source = read('scripts/content/practice/atp-sources.json').find(row => row.subject === 'Physical Sciences (2024)' && row.grade === 11);
  const current = references.find(row => row.id === 'phsc-atp-11');
  assert.equal(source.current_atp_url, current.url);
  assert.equal(source.current_curriculum_year, 2027);
  assert.match(source.current_atp_url, /2027%20ATPs/);
  assert.match(source.revision_circular_url, /S19%20OF%202026/);
  assert.match(source.current_alignment_status, /review pending/);
  assert.notEqual(source.current_atp_url, source.url);
  const historical = read('db/seeds/practice-20261021/quizzes.json').filter(row => row.subject === 'Physical Sciences' && row.grade === 'Grade 11');
  assert.equal(historical.length, 6);
  for (const quiz of historical) {
    assert.equal(quiz.metadata.curriculum_year, 2026);
    assert.equal(quiz.metadata.atp_url, source.url);
    assert.equal(quiz.metadata.content_version, '2026-10-21.2');
  }
});
