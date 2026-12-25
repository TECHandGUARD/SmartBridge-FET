import test from 'node:test';
import assert from 'node:assert/strict';
import { canPrintPublishedLegalTemplate as canPrint } from '../src/lib/legal-presentation.js';
const doc = { doc_key: 'terms_student', version: '2.1', is_published: true, contains_personal_information:false, content: '# Example policy', document_sha256: 'a'.repeat(64) };
test('layout-only approved template is eligible as reference', () => assert.equal(canPrint(doc,false,''),true));
test('not offered while loading or on error', () => {
  assert.equal(canPrint(doc,true,''),false);
  assert.equal(canPrint(doc,false,'Unavailable'),false);
});
test('unpublished, individual, personal, attached, changed-version and out-of-scope documents are not print references', () => {
  for (const bad of [{is_published:false},{owner_user_id:'fictional'},{contains_personal_information:true},{file_path:'sample.pdf'},{version:'2.2'},{doc_key:'guardian_consent'},{content:''},{document_sha256:null}]) {
    assert.equal(canPrint({...doc,...bad}, false,''),false);
  }
});
