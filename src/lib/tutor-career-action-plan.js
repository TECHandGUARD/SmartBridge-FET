// Original self-directed professional practice suggestions. No qualifications,
// recruiter contact, bookings, prices, real learner records, or invisible writes.
const task=(id,label,route,action)=>({id,label,...(route?{route,action}:{})});
const skills='/tutor-dashboard/edtech-skills',lesson='/tutor-dashboard/lesson-studio',toolkit='/tutor-dashboard/teaching-toolkit',business='/tutor-dashboard/business-studio';
export const ACTION_PATHS=[
 {id:'student-teacher',title:'Student / final-year teacher',description:'Build practical teaching samples and prepare for your next professional step.',weeks:[
  {title:'Define your direction',evidence:'One professional goal and a self-assessed baseline.',tasks:[task('s11','Choose one grade and subject focus.'),task('s12','Identify two strengths and one learning gap.'),task('s13','Complete one Skills Lab challenge.',skills,'Open Skills Lab')]},
  {title:'Build a teaching sample',evidence:'A fictional lesson packet with no learner names.',tasks:[task('s21','Draft one fictional CAPS lesson with a source.',lesson,'Open Lesson Studio'),task('s22','Write three original practice questions and answers.',toolkit,'Open Teaching Toolkit'),task('s23','Create one accessible text-only fallback.')]},
  {title:'Show your skills',evidence:'An AI correction log and self-assessed work sample.',tasks:[task('s31','Complete one responsible AI challenge.',skills,'Open Skills Lab'),task('s32','Write a 100-word professional summary.'),task('s33','Assemble one private portfolio for your own review.')]},
  {title:'Prepare your next step',evidence:'A private role shortlist and next-step checklist.',tasks:[task('s41','Review two official vacancy resources yourself.'),task('s42','Check one eligibility requirement or skill gap per role.'),task('s43','Choose two follow-up tasks for next month.')]}
 ]},
 {id:'qualified-teacher',title:'Qualified teacher',description:'Deepen digital practice and build evidence of your teaching specialism.',weeks:[
  {title:'Focus your specialism',evidence:'One growth goal and self-assessed baseline.',tasks:[task('q11','Select one teaching specialism.'),task('q12','Identify two development needs.'),task('q13','Complete one Skills Lab challenge.',skills,'Open Skills Lab')]},
  {title:'Improve digital practice',evidence:'Fictional before/after lesson and success criteria.',tasks:[task('q21','Adapt one fictional CAPS lesson.',lesson,'Open Lesson Studio'),task('q22','Add one formative check and feedback.',toolkit,'Open Teaching Toolkit'),task('q23','Design one low-data version.')]},
  {title:'Make strengths visible',evidence:'A self-authored private work sample and reflection.',tasks:[task('q31','Create a work sample using fictional material.'),task('q32','Describe two strengths with evidence.'),task('q33','Draft one private portfolio summary.')]},
  {title:'Plan professional growth',evidence:'A growth plan, not verified CPTD credit.',tasks:[task('q41','Identify two official career or development resources.'),task('q42','Check one eligibility requirement for each.'),task('q43','Choose two next-month development tasks.',skills,'Open Skills Lab')]}
 ]},
 {id:'independent-tutor',title:'Independent / experienced tutor',description:'Strengthen your service offer, practice planning and teaching quality.',weeks:[
  {title:'Define your offer',evidence:'One-page tutoring value proposition, with no promised outcomes.',tasks:[task('t11','Pick one tutoring specialism.'),task('t12','Write one realistic service promise without guaranteed marks.'),task('t13','Set one weekly teaching-hours limit.',business,'Open Business Studio')]},
  {title:'Plan sustainable costs',evidence:'A hypothetical scenario, not actual earnings.',tasks:[task('t21','Compare two hypothetical delivery scenarios.',business,'Open Business Studio'),task('t22','Include preparation time and estimated expenses.'),task('t23','Choose one feasible capacity goal.')]},
  {title:'Strengthen delivery',evidence:'A fictional teaching packet and readiness checklist.',tasks:[task('t31','Create one reusable fictional lesson packet.',lesson,'Open Lesson Studio'),task('t32','Add one progress-check template.',toolkit,'Open Teaching Toolkit'),task('t33','Create one low-data backup.')]},
  {title:'Grow with intention',evidence:'A private next-month practice plan, not a published profile.',tasks:[task('t41','Draft one private professional service profile.'),task('t42','Outline two voluntary career or networking actions.'),task('t43','Set one next-month practice goal.',business,'Open Business Studio')]}
 ]},
];
export const blankActionPlan=()=>({path:'',hours:'',budget:'',completed:{}});
const numeric=value=>typeof value==='number'?value:typeof value==='string'&&value.trim()!==''?Number(value):NaN;
export function validActionPlan(plan){
 const path=ACTION_PATHS.find(p=>p.id===plan?.path),hours=numeric(plan?.hours),budget=plan?.budget===''?0:numeric(plan?.budget);
 return !!path&&Number.isFinite(hours)&&hours>=0&&hours<=40&&Number.isFinite(budget)&&budget>=0&&budget<=10000;
}
export function buildActionPlanText(plan){
 if(!validActionPlan(plan))return null;
 const path=ACTION_PATHS.find(p=>p.id===plan.path);
 return ['SMARTBRIDGE FET — PRIVATE 30-DAY PROFESSIONAL ACTION PLAN',path.title,'Weekly development hours: '+numeric(plan.hours),'Monthly learning budget: R'+(plan.budget===''?0:numeric(plan.budget)),'Only self-recorded practice. No accreditation, job, booking or income guarantee. No recruiter contact or posting is initiated.','',...path.weeks.flatMap((week,index)=>['Week '+(index+1)+' — '+week.title,...week.tasks.map(item=>(plan.completed?.[item.id]===true?'[x] ':'[ ] ')+item.label),'Evidence idea: '+week.evidence,'']), 'Use fictional examples or your own professional work. Never add identifying learner information, confidential records, credentials or personal contact details. This file is for your own planning.'].join('\n');
}
