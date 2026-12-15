import test from 'node:test';
import assert from 'node:assert/strict';
import { careerSummary, careerShareText } from '../src/lib/tutor-career.js';

test('counts verified sessions once and excludes invalid or pending records', () => {
  const valid = { id: 'a', status: 'verified', minutes: 90 };
  assert.deepEqual(careerSummary([valid, valid, { id: 'b', status: 'pending', minutes: 60 },
    { id: 'c', status: 'verified', minutes: -1 }, null]), { sessions: 1, minutes: 90 });
});
test('does not present unavailable records as zero experience', () => {
  assert.throws(() => careerSummary(null));
});
test('sharing excludes private data and empty achievements', () => {
  const summary = careerSummary([{ id: 'a', status: 'verified', minutes: 90, learner: 'Private Name' }]);
  assert.match(careerShareText(summary), /1 hours and 30 minutes/);
  assert.doesNotMatch(careerShareText(summary), /Private Name/);
  assert.equal(careerShareText(careerSummary([])), '');
});
