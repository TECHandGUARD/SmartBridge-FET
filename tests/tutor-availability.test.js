import test from 'node:test';
import assert from 'node:assert/strict';
import {minuteOfDay,validInterval,intervalConflict,halfHourIntervals} from '../src/lib/tutor-availability.js';
test('weekly availability interprets minute and zero-second times equally and treats adjacent intervals as nonoverlapping',()=>{
 const rows=[{id:'a',day_of_week:'Monday',start_time:'09:00:00',end_time:'10:00:00',is_available:true}];
 assert.equal(minuteOfDay('09:00:00'),540);
 assert.equal(validInterval('Monday','23:59','00:00'),false);
 assert.equal(intervalConflict(rows,'Monday','08:30','09:00'),false);
 assert.equal(intervalConflict(rows,'Monday','10:00','10:30'),false);
 assert.equal(intervalConflict(rows,'Monday','09:30','10:30'),true);
 assert.equal(intervalConflict(rows,'Monday','09:00','10:00','a'),false);
 assert.equal(intervalConflict(rows,'Tuesday','09:00','10:00'),false);
 assert.equal(intervalConflict([{...rows[0],start_time:'bad'}],'Monday','09:00','10:00'),true);
});
test('bulk slots are bounded to exact half-hour boundaries including off-list hours',()=>{
 assert.deepEqual(halfHourIntervals('Monday','09:10','10:00'),[]);
 assert.deepEqual(halfHourIntervals('Monday','23:00','23:30').map(r=>[r.start_time,r.end_time]),[['23:00','23:30']]);
 assert.equal(halfHourIntervals('Tuesday','06:00','21:00').length,30);
});
