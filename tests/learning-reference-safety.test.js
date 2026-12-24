import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {safeLessonReference,safeAtpReference} from '../src/lib/learning-reference-safety.js';
test('all curated revision link records remain usable',()=>{
 const rows=JSON.parse(fs.readFileSync(new URL('../db/seeds/practice-20261021/quizzes.json',import.meta.url),'utf8'));
 assert.equal(rows.length,270);
 for(const row of rows){const m=row.metadata||{};if(m.lesson_path)assert.equal(safeLessonReference(m.lesson_path),m.lesson_path);if(m.atp_url)assert.ok(safeAtpReference(m.atp_url));}
});
test('only expected internal lesson paths and official HTTPS DBE sources are accepted',()=>{
 for(const value of ['https://example.invalid/','//example.invalid','/study-packs/math-11?next=outside','/study-packs/math-13','/study-packs/../math-10','/study-packs/','not-a-path',null])assert.equal(safeLessonReference(value),null);
 for(const value of ['http://www.education.gov.za/','https://www.education.gov.za.example.invalid/','https://user@www.education.gov.za/','https://www.education.gov.za:8443/','https://example.invalid/','javascript:void(0)',null])assert.equal(safeAtpReference(value),null);
 assert.equal(safeLessonReference('/study-packs/math-10'),'/study-packs/math-10');
 assert.equal(safeAtpReference('https://www.education.gov.za/LinkClick.aspx?fileticket=test'),'https://www.education.gov.za/LinkClick.aspx?fileticket=test');
});
