// Original fictional practice only, never credentials or real learner records.
export const PRACTICE_STAGES=Object.freeze([
 {id:'verify-ai',stage:'Acquire',title:'Check an AI-assisted lesson',time:20,goal:'Verify a generated learning resource before using it.',
  scenario:'Fictional AI-style draft: factorise x² + 5x + 6 as (x + 1)(x + 6), and x² − x − 12 as (x − 4)(x + 3). Add a one-minute timed quiz with a green answer indicator.',
  steps:['Open the official DBE Mathematics FET CAPS, Grade 10 Term 1, algebraic expressions. Record the document title, relevant section, link and objective.','Expand each draft factorisation, identify the error and correct it.','Create an independent example for x² + 2x − 15, with a worked expansion. Design feedback that does not depend on colour or a strict timer.','Write one human-review step and one privacy boundary in your own notes. Use only fictional material.'],
  example:'(x + 1)(x + 6) expands to x² + 7x + 6, so x² + 5x + 6 = (x + 2)(x + 3). (x − 4)(x + 3) = x² − x − 12 is correct. x² + 2x − 15 = (x + 5)(x − 3); expand to verify. Have a teacher or peer review the correction, and never enter learner details in an AI prompt.',
  checks:['CAPS source and objective recorded.','Both draft results expanded and corrected.','Independent example and answer verified.','Human review and privacy boundary documented.'],
  evidence:'Original claim–source–check–correction log and corrected fictional mini-lesson.'},
 {id:'adapt-low-data',stage:'Deepen',title:'Make the same lesson reachable',time:25,goal:'Provide equally useful low-data and accessible learning.',
  scenario:'A learner uses a 320 px phone, has limited mobile data and cannot use sound. No real learner is involved.',
  steps:['Make a compact one-page plain-text version headed Factorising a trinomial. Teach the sum and product rule with a worked example.','Add independent questions x² + 2x − 15 and x² − 3x − 10. Put verified solutions in a separate answer key.','Use headings, useful text feedback and equivalent descriptions for any optional graphics. No mandatory video, colour-only or audio-only instructions.','Open the text version offline and check at phone width and 200% zoom. Aim for a text fallback below 100 KB; verify the actual size.'],
  example:'Worked example: x² + 5x + 6 → sum 5, product 6 → (x + 2)(x + 3). Check by expansion. Answer key: x² + 2x − 15 = (x + 5)(x − 3); x² − 3x − 10 = (x − 5)(x + 2). Expand both. Use “Correct” or “Try again: check both sum and product”, not colour alone.',
  checks:['Equivalent objective and worked example preserved.','Separate text answer key checked.','Offline fallback opened and actual file size checked.','Headings, contrast, zoom and non-colour feedback reviewed.'],
  evidence:'Original text handout and short before/after reflection with actual file size and checks.'},
 {id:'build-work-sample',stage:'Create',title:'Build a professional teaching work sample',time:30,goal:'Create evidence of reflective and thoughtful teaching.',
  scenario:'Plan a fictional ten-minute Grade 10 micro-lesson on factorising monic quadratic trinomials using the verified content and low-data fallback.',
  steps:['Plan a two-minute diagnostic: expand (x + 1)(x + 4). Model a worked correction for three minutes.','Give a three-minute independent question x² − 7x + 10; reserve two minutes for feedback and exit check x² − 2x − 8.','Check every answer and include a text fallback. Write feedback for the common wrong-sum/right-product error.','Write an 80–120 word reflection on curriculum rationale, human verification, accessibility and the next teaching step. Do not invent outcomes or use identifying material.'],
  example:'Diagnostic x² + 5x + 4. Independent (x − 5)(x − 2) expands to x² − 7x + 10. Exit (x − 4)(x + 2) expands to x² − 2x − 8. If factors have the right product but wrong sum, ask the learner to expand and check both conditions. Next step is proposed, not evidence of learner results.',
  checks:['Objective and ten-minute sequence are clear.','Diagnostic, independent and exit answers checked.','Accessible fallback and next-step feedback included.','Work labelled fictional/self-assessed; no identifying material or invented results.'],
  evidence:'Original one-page planning case study: source, activity, low-data option, assessment and reflective rationale.'}
]);
export function buildPracticeSummary(selections){
 const selected=PRACTICE_STAGES.flatMap(s=>s.checks.filter((_,i)=>selections?.[s.id]?.[i]===true));
 if(!selected.length)return null;
 return ['SMARTBRIDGE FET — PRIVATE EDTECH PRACTICE SUMMARY','Fictional/self-assessed practice; not a verified qualification, accredited CPD, SACE award or employment guarantee.','','Keep any original work separately. This summary contains fixed check selections, not work sample content or learner records.','',...PRACTICE_STAGES.flatMap(s=>[s.stage+' — '+s.title,...s.checks.map((c,i)=>(selections?.[s.id]?.[i]===true?'[x] ':'[ ] ')+c),'Suggested evidence: '+s.evidence,''])].join('\n');
}

export const blankSkillsPractice=()=>({stage:PRACTICE_STAGES[0].id,checked:{},revealed:{}});
