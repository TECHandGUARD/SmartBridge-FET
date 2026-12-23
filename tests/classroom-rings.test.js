import test from 'node:test';
import assert from 'node:assert/strict';
import {CLASSROOM_TONES,CLASSROOM_VOLUME_LEVELS,normalizeClassroomVolume,classroomRingAllowedOnPath,classroomRingCandidate,playClassroomTone} from '../src/lib/classroom-rings.js';

const origin='https://example.test', id='intro', start=Date.parse('2027-01-15T10:00:00Z');
const booking={id,student_id:'learner',tutor_id:'tutor',date:'2027-01-15',time:'12:00:00',duration_hours:.5,
  status:'confirmed',amount:0,subject:'Life Sciences'};
test('scheduled classroom rings use the booking clock in SAST, never the early join window',()=>{
  assert.equal(classroomRingCandidate(booking,'learner',start).starts,start);
  assert.equal(classroomRingCandidate(booking,'tutor',start).link,'/live-classroom/intro');
  assert.equal(classroomRingCandidate(booking,'parent',start),null);
  assert.equal(classroomRingCandidate(booking,'learner',start+90001),null);
  assert.equal(classroomRingCandidate({...booking,status:'pending'},'learner',start),null);
  assert.equal(classroomRingCandidate({...booking,amount:99,payment_status:'refunded'},'learner',start),null);
  assert.equal(classroomRingCandidate({...booking,session_link:'https://zoom.us/j/123'},'learner',start,origin),null);
  assert.equal(classroomRingCandidate({...booking,session_link:origin+'/live-classroom/intro'},'learner',start,origin).starts,start);
  assert.equal(classroomRingCandidate({...booking,session_link:'https://other.test/live-classroom/intro'},'learner',start,origin),null);
  assert.equal(classroomRingAllowedOnPath('/live-classroom/other'),false);
  assert.equal(classroomRingAllowedOnPath('/virtual-meetings'),false);
  assert.equal(classroomRingAllowedOnPath('/bookings'),true);
});
test('tones have distinct sequences, bounded adjustable volume and a finite end',()=>{
  assert.equal(new Set(CLASSROOM_TONES.map(x=>JSON.stringify(x.notes))).size,3);
  const volume=[],started=[],stopped=[];
  const ctx={state:'running',currentTime:0,destination:{},
    createGain:()=>({connect(){},disconnect(){},gain:{setValueAtTime(){},exponentialRampToValueAtTime(value){volume.push(value);}}}),
    createOscillator:()=>({frequency:{},connect(){},disconnect(){},start:t=>started.push(t),stop:t=>stopped.push(t)})};
  for(const level of CLASSROOM_VOLUME_LEVELS)for(const tone of CLASSROOM_TONES){
    volume.length=0;assert.ok(playClassroomTone(ctx,tone.id,level.id));
    assert.equal(Math.max(...volume),level.gain);assert.ok(volume.every(x=>x<=.55));
  }
  volume.length=0;assert.ok(playClassroomTone(ctx,'first-bell','invalid'));assert.equal(Math.max(...volume),.40);
  assert.equal(normalizeClassroomVolume(undefined),'high');
  assert.ok(stopped.every((t,index)=>t>started[index]&&t<1.4));
  assert.equal(playClassroomTone({state:'interrupted'},'first-bell'),false);
});
