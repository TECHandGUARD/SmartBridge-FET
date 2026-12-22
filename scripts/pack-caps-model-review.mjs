import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gemmaTrialModel } from './lib/learner-cloudflare-trial-provider.mjs';

export function buildReviewPack(groq, challenger, choose = randomInt) {
  assert.equal(groq.mode, 'real-indexed');
  assert.equal(groq.model, 'openai/gpt-oss-120b');
  assert.ok((challenger.mode === 'openai-indexed' && challenger.model === 'gpt-6-luna') ||
    (challenger.mode === 'cloudflare-indexed' && challenger.model === gemmaTrialModel), 'Unexpected challenger model');
  const expected = JSON.parse(readFileSync(new URL('../tests/fixtures/private-practice-pilot.json',import.meta.url),'utf8'));
  assert.equal(groq.results.length, expected.length);
  assert.equal(challenger.results.length, expected.length);
  const manifest = JSON.parse(readFileSync(new URL('../docs/curriculum/dbe-fet-source-manifest.json',import.meta.url),'utf8'));
  const cases = [], privateKey = [];
  for (const { subject, topic } of expected) {
    const pair = [groq,challenger].map(run => {
      const rows = run.results.filter(x => x.subject === subject && x.topic === topic && x.grade === 'Grade 10');
      assert.equal(rows.length, 1);
      return { model:run.model, row:rows[0] };
    });
    assert.match(pair[0].row.requestFingerprint, /^[a-f0-9]{64}$/);
    assert.equal(pair[0].row.requestFingerprint, pair[1].row.requestFingerprint, subject + ' prompt mismatch');
    const reverse = choose(2) === 1;
    const ordered = reverse ? pair.slice().reverse() : pair;
    const sourcePdf = manifest.subjects.find(x => x.subject === subject).atp.find(x => x.grade === 'Grade 10').url;
    for (const [{model,row},n] of ordered.map((data,n)=>[data,n])) {
      const id = 'C' + (cases.length + 1);
      const draft = row.shapeAndPageCheck ? row.draft : null;
      const check = {wrongOrAmbiguousKey:null, suitableForGradeSubjectTopic:null, sourcesSupportSkill:null,
        explanationCorrect:null, freshTaskTestsSameSkill:null, naturalSubjectLanguage:null, decision:null, reason:''};
      cases.push({id,group:n === 0 ? 'A':'B',grade:'Grade 10',subject,topic,sourcePdf,
        questions:draft?.questions ?? null,transferTask:draft?.transfer_task ?? null,
        sourcePages:draft?.resources_used?.map(x=>x.page) ?? [],review:check});
      privateKey.push({id,model,usage:row.usage ?? null,httpStatus:row.httpStatus,prompt:row.requestFingerprint});
    }
  }
  if (/\b(?:openai|groq|chatgpt|gpt-6-luna|gpt-oss-120b|gemma|cloudflare|google)\b/i.test(JSON.stringify(cases))) {
    throw new Error('Provider name in a draft. Redact that name before releasing a blind packet.');
  }
  return {cases,privateKey};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [groqPath,challengerPath,reviewPath,keyPath] = process.argv.slice(2);
  if (!groqPath || !challengerPath || !reviewPath || !keyPath || process.argv.length !== 6) {
    throw new Error('Usage: node scripts/pack-caps-model-review.mjs GROQ.json CHALLENGER.json NEW-REVIEW.json NEW-PRIVATE-KEY.json');
  }
  const {cases,privateKey} = buildReviewPack(JSON.parse(readFileSync(groqPath,'utf8')),JSON.parse(readFileSync(challengerPath,'utf8')));
  writeFileSync(keyPath,JSON.stringify(privateKey,null,2),{mode:0o600,flag:'wx'});
  writeFileSync(reviewPath,JSON.stringify(cases,null,2),{mode:0o600,flag:'wx'});
}
