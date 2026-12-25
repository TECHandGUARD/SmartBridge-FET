import test from 'node:test';
import assert from 'node:assert/strict';
import { canUseTutorProfessional, SKILL_MODULES, blankProfessionalDraft, normalizeProfileLink, normalizeProfessionalDraft, exportDraft, importDraft, buildTutorPortfolio } from '../src/lib/tutor-professional.js';
test('professional tools only for active approved tutor roles, never admin/pending/learner/parent/staff',()=>{
 for(const role of ['tutor','student_tutor','sace_tutor'])assert.equal(canUseTutorProfessional({id:'fictional',role,is_active:true}),true);
 for(const role of ['admin','tutor_pending','student','parent','staff','school_counselor'])assert.equal(canUseTutorProfessional({id:'fictional',role,is_active:true}),false,role);
 assert.equal(canUseTutorProfessional({id:'fictional',role:'tutor',is_active:false}),false);
 assert.equal(canUseTutorProfessional({id:'fictional',role:'tutor',is_active:true,is_super_admin:true}),false);
 assert.equal(canUseTutorProfessional({id:'fictional',role:'tutor',is_active:true,staff_access:{enabled:true}}),false);
});
test('eight original practice modules cover professional growth, curriculum focus and leadership with one correct choice each',()=>{
 assert.equal(SKILL_MODULES.length,8);
 assert.equal(new Set(SKILL_MODULES.map(m=>m.id)).size,8);
 assert.deepEqual(new Set(SKILL_MODULES.map(m=>m.area)),new Set(['Professional growth','Curriculum focus','Leadership']));
 for(const m of SKILL_MODULES){assert.equal(m.options.length,3);assert.equal(new Set(m.options).size,3);assert.ok(Number.isInteger(m.answer)&&m.answer>=0&&m.answer<m.options.length);assert.ok(m.task&&m.evidence&&m.feedback);}
});
test('allow only profile-shaped HTTPS links on selected professional platforms',()=>{
 assert.equal(normalizeProfileLink('linkedin','https://www.linkedin.com/in/fictional-tutor/'),'https://www.linkedin.com/in/fictional-tutor');
 assert.equal(normalizeProfileLink('indeed','https://profile.indeed.com/p/fictional-tutor'),'https://profile.indeed.com/p/fictional-tutor');
 assert.equal(normalizeProfileLink('instagram','https://www.instagram.com/fictional.educator'),'https://www.instagram.com/fictional.educator');
 assert.equal(normalizeProfileLink('facebook','https://www.facebook.com/FictionalEducator'),'https://www.facebook.com/FictionalEducator');
 for(const link of ['javascript:alert(1)','http://www.linkedin.com/in/example','https://www.linkedin.com.evil.invalid/in/example','https://www.linkedin.com@evil.invalid/in/example','https://foo@www.linkedin.com/in/example','https://www.linkedin.com:9999/in/example','https://www.linkedin.com/in/foo?token=123','https://www.linkedin.com/in/foo#private','https://www.linkedin.com/in/..%2fsettings','https://www.linkedin.com/login','https://www.linkedin.com\\@evil.invalid/in/foo'])assert.equal(normalizeProfileLink('linkedin',link),null,link);
 for(const link of ['https://www.instagram.com/accounts','https://www.instagram.com/p/example','https://www.facebook.com/login','https://www.facebook.com/sharer.php?u=example','https://za.indeed.com/profile'])assert.equal(normalizeProfileLink(link.includes('instagram')?'instagram':link.includes('facebook')?'facebook':'indeed',link),null);
});
test('only correct self-assessed completions survive draft export/import; no imported sharing authorization',()=>{
 const d=blankProfessionalDraft();d.completed={'digital-basics':true,'ai-literacy':true,unknown:true};d.responses={'digital-basics':1,'ai-literacy':2};d.attested=true;
 const restored=importDraft(exportDraft(d));assert.deepEqual(restored.completed,{'digital-basics':true});assert.equal(restored.attested,false);
 assert.throws(()=>importDraft('x'.repeat(16001)));assert.throws(()=>importDraft('{}'));assert.throws(()=>importDraft('{"format":"smartbridge-professional-draft-v1","draft":[]}'));
});
test('portfolio requires explicit adult accuracy and privacy attestation, minimum fields, and only selected links',()=>{
 const d={...blankProfessionalDraft(),name:'Fictional Educator',stage:'Final-year student teacher',subjects:'Mathematics',focus:'Inclusive learning',experience:'My original teaching practice.',links:{linkedin:'https://www.linkedin.com/in/fictional-tutor',facebook:'https://www.facebook.com/FictionalEducator',indeed:'https://profile.indeed.com/p/fictional-tutor'},includeLinks:{linkedin:true,facebook:false,indeed:false},completed:{'digital-basics':true},responses:{'digital-basics':1}};
 assert.equal(buildTutorPortfolio(d),null);assert.equal(buildTutorPortfolio({...d,attested:true,name:''}),null);
 const portfolio=buildTutorPortfolio({...d,attested:true});assert.match(portfolio.summary,/Fictional Educator/);assert.match(portfolio.summary,/Self-assessed SmartBridge/);assert.match(portfolio.summary,/Digital organisation and safety/);assert.match(portfolio.summary,/https:\/\/www.linkedin.com\/in\/fictional-tutor/);assert.doesNotMatch(portfolio.summary,/facebook\.com|indeed\.com|verified teacher|guaranteed employment/);assert.match(portfolio.summary,/not a verified qualification/);assert.match(portfolio.post,/final-year student teacher/);
});
test('unknown draft fields and malicious URLs are never retained on import',()=>{
 const result=normalizeProfessionalDraft({name:'Example',stage:'made-up',links:{linkedin:'https://evil.invalid/in/profile',facebook:'https://www.facebook.com/Example'},includeLinks:{linkedin:true,facebook:true},privateLearnerData:'fixture-only',token:'fictional-secret'});
 assert.equal(result.stage,'');assert.deepEqual(result.links,{facebook:'https://www.facebook.com/Example'});assert.equal(result.attested,false);assert.ok(!('privateLearnerData' in result));assert.ok(!('token' in result));
});

test('editable mini-lesson sample is fictional, opt-in and excluded until explicitly selected',async()=>{
 const {MINI_LESSON_EXAMPLE,buildMiniLesson}=await import('../src/lib/tutor-professional.js');
 assert.equal(buildMiniLesson({objective:'Incomplete'}),null);
 const example={...MINI_LESSON_EXAMPLE,objective:'Original fictional objective'};
 const sample=buildMiniLesson(example);assert.match(sample,/Original fictional objective/);assert.match(sample,/fictional Grade 10 Mathematics/);assert.match(sample,/Low-data \/ printable alternative/);assert.match(sample,/Feedback and next teaching step/);
 const d={...blankProfessionalDraft(),miniLesson:example,name:'Fictional Teacher',stage:'Qualified teacher',subjects:'Mathematics',attested:true};
 assert.doesNotMatch(buildTutorPortfolio(d).summary,/Original fictional objective/);
 const included=buildTutorPortfolio({...d,includeMiniLesson:true});assert.match(included.summary,/Original fictional objective/);
 assert.doesNotMatch(included.summary,/https:\/\//);assert.match(included.summary,/Qualified teacher/);
 const restored=importDraft(exportDraft({...d,includeMiniLesson:true}));assert.equal(restored.includeMiniLesson,true);assert.equal(restored.attested,false);
});
