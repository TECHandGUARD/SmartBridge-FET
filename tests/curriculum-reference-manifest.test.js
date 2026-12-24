import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const rows=JSON.parse(readFileSync(new URL('../src/data/dbe-curriculum-references.json',import.meta.url),'utf8'));
test('all 15 subjects have exactly one base policy and one official plan per grade, no copied content',()=>{
 assert.equal(rows.length,60);assert.equal(new Set(rows.map(r=>r.id)).size,60);const subjects=new Set(rows.map(r=>r.subject));assert.equal(subjects.size,15);
 for(const s of subjects){assert.equal(rows.filter(r=>r.subject===s&&r.kind==='CAPS').length,1);for(const grade of [10,11,12])assert.equal(rows.filter(r=>r.subject===s&&r.grades.includes(grade)&&r.kind==='ATP').length,1);}
 for(const r of rows){const url=new URL(r.url);assert.equal(url.protocol,'https:');assert.ok(['www.education.gov.za','education.gov.za'].includes(url.hostname));assert.ok(!url.username&&!url.password);assert.equal(r.verified_on,'2026-12-24');assert.ok(r.pages>0);assert.equal('content' in r,false);}
 assert.equal(rows.find(r=>r.id==='phsc-atp-11').label,'Grade 11 annual teaching plan (2027 listing)');
});
