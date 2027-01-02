import test from 'node:test';
import assert from 'node:assert/strict';
import {publicShareUrl} from '../src/lib/public-share-url.js';
const live='https://www.smartbridge-fet.co.za';
for (const origin of ['capacitor://localhost','https://localhost']) {
  test(`${origin}: public story, guide, tutor and referral links use public HTTPS`,()=>{
    for(const path of ['/news/exam-support','/learn','/find-tutors/10000000-0000-4000-8000-000000009706','/learn?ref='+'a'.repeat(32)]) assert.equal(publicShareUrl(path,origin,true),live+path);
  });
}
test('web production, staging and local development retain their own origins',()=>{
  for(const origin of [live,'https://staging.example.test','http://127.0.0.1:5198','http://localhost:5173','https://localhost']) assert.equal(publicShareUrl('/learn',origin),origin+'/learn');
});
test('reject non-relative or external path and unsupported origins',()=>{
  for(const path of ['//other.example/path','https://other.example','/\\other.example','/\n/other.example','relative']) assert.throws(()=>publicShareUrl(path,live));
  for(const origin of ['file:///tmp','http://remote.example','https://user:secret@remote.example','https://remote.example/path']) assert.throws(()=>publicShareUrl('/learn',origin));
});
