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

test('strips redundant option labels and rejects the same mathematics product in reversed factor order', () => {
  const labelled = {...question, options:question.options.map((item, i) => String.fromCharCode(65 + i) + ': ' + item)};
  assert.deepEqual(validateQuizOutput(wrap(labelled), 1, sources, 'caps_documents', false, 'Mathematics')?.questions, [question]);
  for (const options of [
    ['A: (x + 3)(x − 3)', 'B: (x-3) × (x+3)', 'C: x² + 9', 'D: x²'],
    ['Use the difference of squares to obtain (x + 3)(x - 3)', 'Use the difference of squares to obtain (x-3)(x+3)', 'Use a sum of squares', 'No factors'],
  ]) {
    assert.equal(validateQuizOutput(wrap({...question, options}), 1, sources, 'caps_documents', false, 'Mathematics'), null);
  }
});

test('private practice rejects repeated option banks even when the choices are reordered', () => {
  const second = {...question, question:'Which factors give the stated polynomial?', options:[...question.options].reverse(), correct_index:3};
  const transfer_task = {prompt:'Check a fresh example.', sample_answer:'Expand both factors.', criteria:['Multiply first.', 'Collect like terms.'], source_indices:[1]};
  const output = JSON.stringify({questions:[question, second], transfer_task});
  assert.equal(validateQuizOutput(output, 2, sources, 'caps_documents', true), null);
  assert.ok(validateQuizOutput(output, 2, sources, 'caps_documents', false));
});
