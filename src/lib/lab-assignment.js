// An optional, validated experiment ID in the existing moderated question JSON.
// It is immutable after approval via the existing assessment guard, not a URL
// or authorization grant. No extra learner data, schema or provider is needed.
import {STEM_ACTIVITIES} from './stem-lab.js';
export function labAssignmentActivity(id) {
 return STEM_ACTIVITIES.find(a=>a.id===id)||null;
}
export function labEvidenceQuestion(id,question) {
 const a=labAssignmentActivity(id);
 if(!a||question?.type!=='written'||typeof question.prompt!=='string'||question.prompt.trim().length<3)throw Error('Choose a valid lab evidence question.');
 return {...question,lab_experiment_id:a.id};
}
export function linkedLabAssignment(row) {
 if(row?.kind!=='assignment'||!Array.isArray(row.questions))return null;
 const q=row.questions[0],a=q?.type==='written'&&labAssignmentActivity(q.lab_experiment_id);
 return a&&a.grade===Number(row.grade)&&a.subject===row.subject?{id:a.id,title:a.title,path:'/stem-lab/'+a.id}:null;
}
