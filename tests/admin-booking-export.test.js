import test from 'node:test';import assert from 'node:assert/strict';import {bookingSampleCSV} from '../src/lib/admin-booking-export.js';
test('CSV uses saved amounts, true zero, blank missing amounts, bounded statuses, and text-safe quoting',()=>{
 const result=bookingSampleCSV([{status:'confirmed',student_email:'fixture@example.invalid',tutor_name:'=1+2",value',subject:'Mathematics',date:'2026-12-24',time:'10:00',duration_hours:0.5,amount:0,total_amount:999},{status:'completed',tutor_name:'\t＋2',amount:null,duration_hours:null},{status:'cancelled',amount:1000}]);
 assert.equal(result.count,2);assert.match(result.csv,/"Literal: =1\+2"",value"/);assert.match(result.csv,/,"10:00",0\.50,0\.00,"confirmed"/);assert.match(result.csv,/"Literal:  ＋2"/);assert.match(result.csv,/,,,"completed"$/);assert.ok(!result.csv.includes('999'));assert.ok(!result.csv.includes('1000'));
});
test('full-width formula prefix and leading whitespace stay visibly literal',()=>{
 const r=bookingSampleCSV([{status:'confirmed',subject:'  ＠fixture',student_email:'  -2+4'}]);assert.match(r.csv,/"Literal:   ＠fixture"/);assert.match(r.csv,/"Literal:   -2\+4"/);
});
