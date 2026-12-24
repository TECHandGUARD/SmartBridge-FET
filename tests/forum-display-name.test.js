import test from 'node:test';import assert from 'node:assert/strict';import {forumDisplayName} from '../src/lib/forum-display-name.js';
test('normal member names remain visible; legacy contact-shaped names are not displayed',()=>{
 assert.equal(forumDisplayName(' Anele Qamata '),'Anele Qamata');assert.equal(forumDisplayName('Nthabiseng M.'),'Nthabiseng M.');
 for(const v of ['','someone@example.invalid','https://example.invalid','+27 82 000 0000','Name\nOther',null,'x'.repeat(121)])assert.equal(forumDisplayName(v),'');
});
