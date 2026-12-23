import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {publicPages, metadata} from '../src/lib/discovery.js';
import {reportSetup} from '../src/lib/setup-event.js';

test('only explicit public collection and reviewed pack paths receive canonicals',()=>{
 const packs = JSON.parse(readFileSync('src/data/study-packs.json','utf8'));
 const pages = publicPages(packs);
 assert.equal(pages.size, packs.length+2);
 for (const path of ['/admin','/','/login','/find-tutors/abc','/study-packs/unknown','/learn?email=secret','/bookings']) {
   assert.equal(metadata(pages,path),null);
 }
 for (const path of pages.keys()) {
   const page = metadata(pages,path);
   assert.equal(page.url,'https://www.smartbridge-fet.co.za'+path);
   assert.equal(page.schema.url,page.url);
 }
 assert.throws(()=>publicPages([{id:'../private'}]));
 assert.throws(()=>publicPages([packs[0],packs[0]]));
});
test('setup events use only two fixed names, exclude parents and have no detail',()=>{
 const recorded=[];
 const target={dispatchEvent:e=>recorded.push([e.type,e.detail])};
 for (const role of ['student','parent','student_tutor','sace_tutor','admin','other']) reportSetup(role,target);
 assert.deepEqual(recorded,[['sb:learner-setup-complete',undefined],['sb:tutor-setup-complete',undefined],['sb:tutor-setup-complete',undefined]]);
});
