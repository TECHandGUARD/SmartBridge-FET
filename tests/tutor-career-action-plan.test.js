import test from 'node:test';
import assert from 'node:assert/strict';
import {ACTION_PATHS,blankActionPlan,validActionPlan,buildActionPlanText} from '../src/lib/tutor-career-action-plan.js';
test('three distinct paths contain four weeks and twelve fixed tasks with unique ids',()=>{
 assert.equal(ACTION_PATHS.length,3);
 for(const path of ACTION_PATHS){assert.equal(path.weeks.length,4);const tasks=path.weeks.flatMap(w=>w.tasks);assert.equal(tasks.length,12);assert.equal(new Set(tasks.map(t=>t.id)).size,12);assert.ok(tasks.every(t=>!t.route||t.route.startsWith('/tutor-dashboard/')));}
});
test('private plan requires bounded numeric assumptions and a supported path',()=>{
 assert.equal(validActionPlan(blankActionPlan()),false);
 const base={path:'student-teacher',hours:'2',budget:'0',completed:{}};
 assert.ok(validActionPlan(base));assert.ok(validActionPlan({...base,budget:''}));
 for(const input of [{...base,path:'unknown'},{...base,hours:'41'},{...base,hours:'Infinity'},{...base,hours:''},{...base,budget:'-1'},{...base,budget:'10001'}])assert.equal(buildActionPlanText(input),null);
});
test('export only includes selected path static tasks and validated numeric values, not arbitrary keys',()=>{
 const plan={path:'student-teacher',hours:'3',budget:'',completed:{s11:true,q11:true,unexpected:'Fictional Learner Canary'},unused:'secret'};
 const text=buildActionPlanText(plan);
 assert.match(text,/\[x\] Choose one grade and subject focus/);assert.match(text,/Monthly learning budget: R0/);assert.doesNotMatch(text,/Fictional Learner Canary|secret|Select one teaching specialism/);assert.match(text,/No accreditation/);
});
