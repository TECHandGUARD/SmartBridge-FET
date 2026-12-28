import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const current=read('legal/legal-documents.json');
const candidate=read('legal/review/2026-12-28-signature-version-correction.json');
const keys=['guardian_consent','indemnity_parent','indemnity_student','indemnity_tutor'];
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
test('unpublished candidate covers exactly four signature forms',()=>{
 assert.deepEqual(candidate.map(d=>d.doc_key).sort(),keys.sort());
});
for(const row of candidate)test(row.doc_key+' exact minimal version correction and fingerprint',()=>{
 const base=current.find(d=>d.doc_key===row.doc_key);
 assert.ok(base);
 assert.equal(base.version,'2.1');
 assert.equal(row.base_version,base.version);
 assert.equal(row.title,base.title);
 assert.equal(row.audience,base.audience);
 assert.equal(row.candidate_version,'2.2');
 assert.equal(row.candidate_status,'review_only_unpublished');
 assert.equal(sha(base.content),row.base_sha256);
 assert.equal(sha(row.content),row.candidate_sha256);
 const expected=base.content.replace('Version 2.1 | Terms effective','Version 2.2 | Terms effective').replace('- Version read: 2.0','- Version read: 2.2');
 assert.equal(row.content,expected);
 assert.notEqual(row.content,base.content);
 assert.equal(row.content.replace('Version 2.2 | Terms effective','Version 2.1 | Terms effective').replace('- Version read: 2.2','- Version read: 2.0'),base.content);
});
