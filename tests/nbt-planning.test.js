import test from 'node:test';import assert from 'node:assert/strict';
import {nbtAvailableTests,nbtOfficialLink,nbtScore,nbtResults,nbtResultPatch,NBT_METADATA_KEY} from '../src/lib/nbt-planning.js';
test('AQL is a test with separately recorded AL and QL scores, never reinterprets historical combined score',()=>{
 const row={tests_registered:['AQL','MAT'],aql_score:71,overall_band:'Proficient',ql_score:54,metadata:{tracking_only:true,official_booking_confirmed:false}};
 assert.equal(nbtResults(row).al,null);assert.equal(nbtResults(row).ql,54);
 const patch=nbtResultPatch(row,{al:'63.25',ql:0,mat:'80',alBand:'Intermediate Upper',matBand:'Proficient'});
 assert.deepEqual(patch.metadata[NBT_METADATA_KEY],{al:{score:63.25,band:'Intermediate Upper'},ql:{score:0,band:null},mat:{score:80,band:'Proficient'}});
 assert.equal(patch.metadata.official_booking_confirmed,false);assert.equal('aql_score' in patch,false);assert.equal('overall_band' in patch,false);
});
test('only planned domains and valid independently self-recorded scores',()=>{
 assert.deepEqual(nbtAvailableTests(['MAT','fake']),['MAT']);
 assert.equal(nbtScore('0'),0);assert.equal(nbtScore('100.00'),100);
 for(const x of ['-1','101','1e2','12.345','Infinity',' ','NaN'])assert.throws(()=>nbtScore(x));
 const patch=nbtResultPatch({tests_registered:['MAT']},{al:'99',mat:'70'});
 assert.deepEqual(patch.metadata[NBT_METADATA_KEY],{mat:{score:70,band:null}});assert.throws(()=>nbtResultPatch({tests_registered:['AQL']},{}));
});
test('only exact official HTTPS NBT sites are presented as NBT booking links',()=>{
 assert.ok(nbtOfficialLink('https://nbtests.uct.ac.za/'));assert.ok(nbtOfficialLink('https://www.nbt.ac.za/content/calendar-test-0'));
 for(const x of ['https://nbt.ac.za.example.invalid/','https://example.invalid/','http://nbt.ac.za','https://x@nbt.ac.za/','javascript:alert(1)'])assert.equal(nbtOfficialLink(x),null);
});
