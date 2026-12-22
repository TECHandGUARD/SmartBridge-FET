import test from 'node:test';
import assert from 'node:assert/strict';
import { validateQuizOutput } from '../supabase/shared/quiz-output.ts';

const sources = [
  { source_type: 'caps_documents', title: 'DBE FET Mathematics CAPS', page: 21 },
  { source_type: 'educational_resources', title: 'Algebra practice', page: 5 },
];
const question = {
  question: 'Factorise x² + 5x + 6.',
  options: ['(x + 2)(x + 3)', '(x + 1)(x + 6)', '(x − 2)(x − 3)', '(x + 2)(x − 3)'],
  correct_index: 0,
  explanation: 'The two numbers must add to 5 and multiply to 6. They are 2 and 3.',
  source_indices: [1, 2],
};
const wrap = (...questions) => JSON.stringify({ questions });

test('accepts the exact number of four-option, source-linked questions', () => {
  assert.deepEqual(validateQuizOutput(wrap(question), 1, sources)?.questions, [question]);
  assert.ok(validateQuizOutput('```json\n' + wrap(question) + '\n```', 1, sources));
  assert.equal(validateQuizOutput(wrap(question), 2, sources), null);
});
test('rejects bad answers, duplicates, invalid source numbers and questions with no CAPS citation', () => {
  for (const bad of [
    { correct_index: 4 }, { correct_index: '0' }, { explanation: ' ' },
    { options: ['a', 'b', 'c', ' A '] }, { options: ['a', 'b', 'c'] },
    { source_indices: [3, 1] }, { source_indices: [2] }, { source_indices: [] },
  ]) assert.equal(validateQuizOutput(wrap({ ...question, ...bad }), 1, sources), null);
  assert.equal(validateQuizOutput(wrap(question, question), 2, sources), null);
  assert.equal(validateQuizOutput('not JSON', 1, sources), null);
});
