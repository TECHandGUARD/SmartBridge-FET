// Original SmartBridge practice modules, inspired by the DBE Digital Learning
// framework, UNESCO ICT CFT and DigCompEdu. They do not award accredited CPD.
export const PROFESSIONAL_ROLES = Object.freeze(['tutor','student_tutor','sace_tutor']);
export const canUseTutorProfessional = user => !!user?.id && user.is_active === true &&
  PROFESSIONAL_ROLES.includes(user.role) && user.is_super_admin !== true && user.staff_access?.enabled !== true;
export const SKILL_MODULES = Object.freeze([
 {id:'digital-basics',area:'Professional growth',level:'Foundation',title:'Digital organisation and safety',time:'20 min',task:'Create a fictional class folder with a lesson plan, resource and assessment. Organise names and versions; use synthetic examples. Review sharing permissions and practise safe sign-out.',evidence:'A folder structure or fictional file naming convention, with a privacy checklist.',question:'Which is appropriate to include in a public teaching portfolio?',options:['A learner attendance sheet with names','A fictional lesson-plan example with no learners identified','A screenshot of a private learner chat'],answer:1,feedback:'Use original or fictional examples; remove learner identifiers and private material.'},
 {id:'curriculum-design',area:'Curriculum focus',level:'Foundation',title:'CAPS-aligned digital lesson design',time:'30 min',task:'Choose a grade, subject and term. Check the official teaching plan, write one measurable outcome, create a short explanation and an independent practice task.',evidence:'A lesson outline with a curriculum reference, outcome, activity and assessment.',question:'What should determine the choice of an educational technology tool?',options:['The number of animations','The learning outcome and learners’ context','The tool with the highest price'],answer:1,feedback:'Start with the outcome, accessibility and available connectivity.'},
 {id:'inclusive-resources',area:'Curriculum focus',level:'Foundation',title:'Accessible, low-data learning resources',time:'25 min',task:'Transform one original learning resource into a mobile-friendly version. Add meaningful headings, descriptive image text, captions or transcript and a low-data alternative.',evidence:'An original accessible resource and a short explanation of the adaptations.',question:'Which alternative best supports a learner with limited mobile data?',options:['Only a high-resolution video','An equivalent downloadable text explanation','An automatically playing screen recording'],answer:1,feedback:'Provide an equivalent, accessible option instead of requiring streaming.'},
 {id:'online-teaching',area:'Curriculum focus',level:'Integration',title:'Interactive online lesson delivery',time:'30 min',task:'Plan a fictional 20-minute virtual lesson with an opening diagnostic, explanation, guided practice, understanding check and a connectivity fallback.',evidence:'A timed lesson outline and backup activity for a disconnected learner.',question:'A learner loses connection during a lesson. What is the best first response?',options:['Mark them absent and move on','Request their personal social-media password','Offer the agreed safe fallback and a way to catch up'],answer:2,feedback:'Keep communication in approved channels and make recovery possible.'},
 {id:'assessment-feedback',area:'Curriculum focus',level:'Integration',title:'Digital assessment and feedback',time:'30 min',task:'Write three original formative questions, an answer key and feedback for common errors. Use fictional results to identify a follow-up explanation.',evidence:'Questions, answer key and a fictional feedback example.',question:'How should an automated quiz result be treated?',options:['As a final school mark without review','As formative evidence to interpret alongside the learning context','As a reason to publish a learner ranking'],answer:1,feedback:'Use formative evidence responsibly and review important decisions.'},
 {id:'ai-literacy',area:'Professional growth',level:'Integration',title:'Responsible AI for educators',time:'25 min',task:'Draft a fictional academic prompt without personal information. Evaluate the proposed answer against a reliable curriculum source, correct errors, and note what a teacher must review.',evidence:'An anonymised prompt, verification notes and a corrected response.',question:'Which input is appropriate for a general AI study prompt?',options:['An anonymised academic question with a fictional example','A signed guardian form','A learner’s identity and grades'],answer:0,feedback:'Minimise data and verify outputs; AI cannot replace professional judgment.'},
 {id:'collaboration',area:'Leadership',level:'Integration',title:'Professional collaboration and peer learning',time:'25 min',task:'Prepare an original 10-minute peer demonstration for adult educator colleagues. Explain a digital tool, its limitations, an inclusive alternative and a question for discussion.',evidence:'An agenda and short reflection on what you would improve.',question:'How should a tutor share a useful classroom technique with peers?',options:['Upload an unredacted private classroom recording','Share an original or anonymised illustration with necessary permission','Post a learner’s account details'],answer:1,feedback:'Share useful practices, not learners’ personal information.'},
 {id:'portfolio-leadership',area:'Leadership',level:'Extension',title:'Professional digital portfolio',time:'30 min',task:'Select two pieces of original or fictional work. Explain the learning problem, your design decision, evidence of the process and improvements. Check that claims and permissions are accurate.',evidence:'Two short portfolio case studies, with no pupil identities or confidential material.',question:'What should a self-assessed skills portfolio claim?',options:['SACE-approved CPTD points without endorsement','Guaranteed employment','Accurate self-assessed achievements supported by original work'],answer:2,feedback:'Distinguish practice evidence from accredited training or verified credentials.'},
]);
export const PROFILE_PLATFORMS = Object.freeze([
 {id:'linkedin',label:'LinkedIn',hint:'https://www.linkedin.com/in/your-name',hosts:['www.linkedin.com','linkedin.com','za.linkedin.com'],path:/^\/in\/[a-zA-Z0-9_-]{2,100}\/?$/},
 {id:'indeed',label:'Indeed',hint:'https://profile.indeed.com/p/your-public-profile',hosts:['profile.indeed.com'],path:/^\/p\/[a-zA-Z0-9_-]{2,160}\/?$/},
 {id:'instagram',label:'Instagram professional profile',hint:'https://www.instagram.com/your-professional-name',hosts:['www.instagram.com','instagram.com'],path:/^\/[a-zA-Z0-9._]{2,30}\/?$/},
 {id:'facebook',label:'Facebook professional page',hint:'https://www.facebook.com/your-professional-page',hosts:['www.facebook.com','facebook.com'],path:/^\/[a-zA-Z0-9._-]{3,100}\/?$/},
]);
const reserved = new Set(['accounts','account','login','logout','settings','help','explore','direct','reels','reel','stories','share','sharer','plugins','watch','groups','events','marketplace','privacy','search','profile.php','l.php','redirect','oauth','dialog','checkpoint','messages','p']);
export function normalizeProfileLink(platformId, value) {
 const platform=PROFILE_PLATFORMS.find(p=>p.id===platformId);
 if(!platform||typeof value!=='string'||!value.trim()||value.length>400) return null;
 const raw=value.trim();
 // No fragments, tracking query, user/password credentials, encoded redirects,
 // custom ports, control chars/backslashes or non-profile URL shapes.
 if(/[\\\x00-\x20\x7f%?#]/.test(raw)) return null;
 let url;try{url=new URL(raw);}catch{return null;}
 if(url.protocol!=='https:'||url.username||url.password||url.port||!platform.hosts.includes(url.hostname)||!platform.path.test(url.pathname))return null;
 if(reserved.has(url.pathname.split('/').filter(Boolean).at(-1)?.toLowerCase()))return null;
 return 'https://'+url.hostname+url.pathname.replace(/\/$/,'');
}
const trim=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export const blankProfessionalDraft=()=>({name:'',stage:'',subjects:'',focus:'',experience:'',links:{},includeLinks:{},completed:{},responses:{},miniLesson:{},includeMiniLesson:false,attested:false});
// Original fictional Grade 10 algebra example; editable, not a verified teaching record.
export const MINI_LESSON_FIELDS=Object.freeze([
 {key:'objective',label:'Learning objective',max:160},
 {key:'activity',label:'Learner activity',max:280},
 {key:'access',label:'Low-data / printable alternative',max:200},
 {key:'check',label:'Original misconception check',max:200},
 {key:'feedback',label:'Feedback and next teaching step',max:240},
]);
export const MINI_LESSON_EXAMPLE=Object.freeze({
 objective:'Factorise a monic quadratic trinomial by finding two integers with the required sum and product.',
 activity:'Fictional Grade 10 Mathematics: begin with x² + 7x + 12. Ask learners to identify 3 and 4, then expand (x + 3)(x + 4) to check. Independently try x² + 9x + 20.',
 access:'Provide the same worked example and two original questions as plain text or a printed worksheet. No video or internet connection is required.',
 check:'A fictional learner gives (x + 2)(x + 6) for x² + 7x + 12. Which coefficient is wrong, and how can expansion help explain the mistake?',
 feedback:'Expansion gives x² + 8x + 12. Revisit the sum and product relationship; ask for a corrected factorisation and check a different example.',
});
export function normalizeMiniLesson(input) {
 const result={};
 for(const f of MINI_LESSON_FIELDS)result[f.key]=trim(input?.[f.key],f.max);
 return result;
}
export function buildMiniLesson(input) {
 const lesson=normalizeMiniLesson(input);
 if(MINI_LESSON_FIELDS.some(f=>!lesson[f.key]))return null;
 return ['Sample mini-lesson — fictional Grade 10 Mathematics','Self-authored practice artifact; not a verified teaching record.',...MINI_LESSON_FIELDS.flatMap(f=>['',f.label,lesson[f.key]])].join('\n');
}
const stages=['Final-year student teacher','Student teacher','Qualified teacher','Experienced tutor'];
export const CAREER_STAGES=Object.freeze(stages);
export function normalizeProfessionalDraft(input) {
 const draft=blankProfessionalDraft();
 if(!input||typeof input!=='object'||Array.isArray(input))return draft;
 for(const k of ['name','subjects','focus','experience'])draft[k]=trim(input[k],k==='experience'?600:120);
 draft.stage=stages.includes(input.stage)?input.stage:'';
 for(const p of PROFILE_PLATFORMS){const safe=normalizeProfileLink(p.id,input.links?.[p.id]);if(safe){draft.links[p.id]=safe;draft.includeLinks[p.id]=input.includeLinks?.[p.id]===true;}}
 for(const m of SKILL_MODULES){if(input.responses?.[m.id]===m.answer&&input.completed?.[m.id]===true){draft.completed[m.id]=true;draft.responses[m.id]=m.answer;}}
 draft.miniLesson=normalizeMiniLesson(input.miniLesson);
 draft.includeMiniLesson=input.includeMiniLesson===true&&!!buildMiniLesson(draft.miniLesson);
 // Sharing must be consciously re-approved after importing or changing a draft.
 return draft;
}
export function buildTutorPortfolio(draft) {
 const d=normalizeProfessionalDraft(draft);
 if(draft?.attested!==true||!d.name||!d.stage||!d.subjects)return null;
 const modules=SKILL_MODULES.filter(m=>d.completed[m.id]);
 const headline=[d.stage,d.subjects,d.focus||'Digital teaching and learning'].join(' | ');
 const summary=[d.name,headline,'','Professional introduction',d.experience||'I am developing practical, inclusive digital teaching and learning skills.', '', 'Self-assessed SmartBridge practice areas',...(modules.length?modules.map(m=>'• '+m.title):['No practice areas recorded yet.']), '',
  'Optional professional links (selected by me)',...PROFILE_PLATFORMS.filter(p=>d.includeLinks[p.id]&&d.links[p.id]).map(p=>p.label+': '+d.links[p.id]),
  ...(d.includeMiniLesson&&buildMiniLesson(d.miniLesson)?['',buildMiniLesson(d.miniLesson)]:[]),
  '', 'This is a self-authored career portfolio. Self-assessed practice is not a verified qualification, SACE endorsement, CPTD award or guarantee of employment.'].join('\n');
 return {headline,summary,post:'I am developing my teaching practice in '+d.subjects+' as a '+d.stage.toLowerCase()+'. '+(d.focus?('My professional focus is '+d.focus+'. '):'')+'I welcome professional learning and career connections with fellow educators and recruiters.'};
}
export function exportDraft(draft) {return JSON.stringify({format:'smartbridge-professional-draft-v1',draft:normalizeProfessionalDraft(draft)},null,2);}
export function importDraft(text) {if(typeof text!=='string'||text.length>16000)throw Error('Draft file is too large.');let data;try{data=JSON.parse(text);}catch{throw Error('Choose a valid SmartBridge draft file.');}if(data?.format!=='smartbridge-professional-draft-v1'||!data.draft||typeof data.draft!=='object'||Array.isArray(data.draft))throw Error('This is not a SmartBridge professional draft.');return normalizeProfessionalDraft(data.draft);}
