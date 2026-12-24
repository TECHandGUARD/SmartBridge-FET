import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SUBJECTS } from '../src/lib/subjects.js';

const refs = JSON.parse(readFileSync(new URL('../src/data/dbe-curriculum-references.json',import.meta.url),'utf8'));
test('official DBE reference library covers all 15 supported subjects and grades 10–12',()=>{
 assert.equal(refs.length,SUBJECTS.length*4);
 assert.equal(new Set(refs.map(r=>r.id)).size,refs.length);
 assert.equal(new Set(refs.map(r=>r.url)).size,refs.length);
 for(const subject of SUBJECTS){
  const docs=refs.filter(r=>r.code===subject.code);
  assert.equal(docs.length,4,subject.name);
  assert.equal(docs.filter(r=>r.kind==='CAPS').length,1);
  assert.deepEqual(docs.find(r=>r.kind==='CAPS').grades,[10,11,12]);
  for(const grade of [10,11,12]){
   const selected=docs.filter(r=>r.grades.includes(grade));
   assert.equal(selected.length,2);
   assert.equal(selected.filter(r=>r.kind==='ATP').length,1);
   assert.deepEqual(selected.find(r=>r.kind==='ATP').grades,[grade]);
  }
 }
 for(const reference of refs){
  assert.equal(reference.subject,SUBJECTS.find(s=>s.code===reference.code).name);
  const url=new URL(reference.url);
  assert.equal(url.protocol,'https:');assert.equal(url.hostname,'www.education.gov.za');
  assert.equal(url.username,'');assert.equal(url.password,'');
  assert.ok(url.pathname.toLowerCase().endsWith('.pdf')||url.pathname==='/LinkClick.aspx');
 }
 assert.match(refs.find(r=>r.id==='phsc-atp-11').label,/2027/);
});
