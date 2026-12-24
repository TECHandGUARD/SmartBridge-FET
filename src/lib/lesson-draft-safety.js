import {questionIssue} from './external-ai-safety.js';
import {curriculumCheckpoints} from './curriculum-checkpoints.js';
import {SUBJECTS} from './subjects.js';
export function lessonTopicIssue(topic,subject,grade){
 if(!SUBJECTS.some(s=>s.name===subject&&s.grades.includes(grade)))return 'Choose a supported subject and exact grade.';
 if(typeof topic!=='string'||topic.trim().length<3||topic.length>500)return 'Enter a general curriculum topic of 3–500 characters.';
 return questionIssue(topic);
}
const strings=(value,max,itemMax)=>Array.isArray(value)&&value.length<=max&&value.every(v=>typeof v==='string'&&v.length<=itemMax&&v.trim().length>0);
export function validateLessonDraft(value){
 if(!value||!strings(value.objectives,20,500)||!value.objectives.length||!strings(value.resources,20,500)||typeof value.homework!=='string'||value.homework.length>6000||typeof value.notes!=='string'||value.notes.length>10000||!Array.isArray(value.sources)||!value.sources.length||value.sources.length>5)throw Error('Draft or indexed source references not verified.');
 const sources=value.sources.map(s=>{if(typeof s?.title!=='string'||!s.title.trim()||s.title.length>500||typeof s.source_type!=='string'||s.source_type.length>80||s.page!=null&&(!Number.isSafeInteger(s.page)||s.page<=0))throw Error('Indexed source reference not verified.');return {title:s.title,page:s.page??null,type:s.source_type};});
 return {objectives:value.objectives,resources:value.resources,homework:value.homework,notes:value.notes,sources};
}
export function lessonPlanningTemplate(subject,grade,term,checkpointId){
 const code=SUBJECTS.find(s=>s.name===subject)?.code,plan=curriculumCheckpoints(code,grade,term),t=plan?.topics.find(x=>x.id===checkpointId);if(!t)return null;
 return{title:subject+' — '+t.label,objectives:['Explain or demonstrate: '+t.label,'Identify a common misconception and check understanding using a teacher-selected example.','Review mistakes and explain a next study step.'],
 resources:['Official DBE annual teaching plan, PDF page '+plan.page+': '+plan.sourceURL,'Choose a teacher-reviewed example or appropriate resource for this learner’s level.'],homework:'Select an appropriate, teacher-reviewed follow-up task from the current school plan. Give the learner feedback in the next session.',note:plan.note};
}
