import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const d=JSON.parse(readFileSync(new URL('../legal/review/2026-12-29-tutor-v22-canonical-reference.json',import.meta.url),'utf8'));
test('review body remains exact and non-operative',()=>{
 assert.deepEqual(d.source_pages,[34,35]);
 assert.equal(d.version,'2.2');
 assert.equal(d.effective_date,null);
 assert.equal(createHash('sha256').update(d.body).digest('hex'),'40343082204d37f5f654713b27248d661c7584e6c86273fd792a86738726f598');
 assert.ok(d.body.includes('Version read: ____________________'));
 assert.ok(d.body.includes('Signature or attributable electronic signature: ____________________'));
 assert.ok(d.body.includes('I have specifically read and understood the limited-responsibility notice:'));
 assert.ok(d.body.includes('Ordinary\nwebsite acceptance is not a completed signature'));
 assert.doesNotMatch(d.body,/Private owner review|Effective 28 December 2026/);
});
