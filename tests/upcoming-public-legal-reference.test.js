import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {publicUpcomingReferences} from '../src/lib/upcoming-public-reference-bytes.js';
const manifest=[{"key":"privacy_student","sha256":"91784fe38e4858a2513f6b4131ff96821091887d19c0ee814f093bebef7342f9"},{"key":"privacy_service_addendum","sha256":"41c6cd10d44bbeeabf586a16c5d9e65fff1d0d8a4b8891320bb7a54d5c3d3083"},{"key":"terms_service","sha256":"4769b58c56451041f190531a4807663433deceb91ea4b240eae64481c1238212"},{"key":"refund_policy","sha256":"c764a553e2c92915b5fef67c177c3937bb1184446fbd1ac94ffbd6cc7e00c42b"}];
test('only four already-public blank template references contain exact verified PDF bytes',()=>{
 assert.deepEqual(publicUpcomingReferences.map(x=>x.key),manifest.map(x=>x.key));
 for(const row of publicUpcomingReferences){const bytes=Buffer.from(row.pdf,'base64');assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.find(x=>x.key===row.key).sha256);}
});
test('upcoming reference rendering does not record acceptance',()=>{
 const component=readFileSync(new URL('../src/components/UpcomingLegalReferences.jsx',import.meta.url),'utf8');
 const terms=readFileSync(new URL('../src/pages/TermsOfService.jsx',import.meta.url),'utf8');
 assert.ok(component.includes('Viewing or downloading them does not accept'));
 assert.doesNotMatch(component,/accept_legal_document|supabase|type="checkbox"/);
 assert.ok(terms.includes('<UpcomingLegalReferences />'));
});
