import test from 'node:test';import assert from 'node:assert/strict';import {effectiveHubRole,hubPathAllowed} from '../src/lib/hub-access.js';import {getDashboardPath} from '../src/lib/navigation.js';
test('role-aware navigation never sends counselor/staff to unauthorized signed-in resources',()=>{
 for(const user of [{role:'school_counselor'},{role:'user',staff_access:{enabled:true}}]){
  assert.equal(hubPathAllowed('/subjects',user),true);assert.equal(hubPathAllowed('/learn',user),true);
  for(const path of ['/search','/resources-library','/videos','/quiz','/assessments','/meetings','/study-rooms','/opportunities','/messages'])assert.equal(hubPathAllowed(path,user),false,path);
 }
 assert.equal(getDashboardPath({role:'school_counselor'}),'/counselor');assert.equal(getDashboardPath({role:'user',staff_access:{enabled:true}}),'/staff');
});
test('existing student, parent and tutor journeys retain allowed routes and adult-only calls',()=>{
 const student={role:'student'},parent={role:'parent'},tutor={role:'sace_tutor'},pending={role:'tutor_pending'};
 assert.equal(hubPathAllowed('/meetings',student),false);assert.equal(hubPathAllowed('/messages',student),true);assert.equal(hubPathAllowed('/study-rooms',student),true);
 assert.equal(hubPathAllowed('/meetings',parent),true);assert.equal(hubPathAllowed('/assessments',parent),false);
 assert.equal(hubPathAllowed('/meetings',tutor),true);assert.equal(hubPathAllowed('/assessments',tutor),true);assert.equal(hubPathAllowed('/quiz',pending),false);
 assert.equal(effectiveHubRole({role:'user',is_super_admin:true}),'admin');assert.equal(hubPathAllowed('/resource-library',tutor),false);
});
