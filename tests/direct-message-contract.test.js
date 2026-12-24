import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedMessage,verifiedContacts,mergeDirectMessages} from '../src/lib/direct-messages.js';
test('only verified contact rows and thread participants are accepted',()=>{
 const contact={user_id:'tutor',full_name:'Tutor',role:'sace_tutor',can_send:true,unread_count:0};
 assert.equal(verifiedContacts([contact],'student'),true);
 assert.equal(verifiedContacts([contact,contact],'student'),false);
 assert.equal(verifiedContacts([{...contact,user_id:'student'}],'student'),false);
 assert.equal(verifiedContacts([{...contact,can_send:'true'}],'student'),false);
 const message={id:'m1',request_id:'r1',sender_id:'student',recipient_id:'tutor',body:'Question',created_at:'2026-12-24T00:00:00Z'};
 assert.equal(verifiedMessage(message,'student','tutor'),true);
 assert.equal(verifiedMessage({...message,recipient_id:'parent'},'student','tutor'),false);
 assert.equal(verifiedMessage({...message,created_at:'bad'},'student','tutor'),false);
 assert.deepEqual(mergeDirectMessages([message],[message]),[message]);
});
