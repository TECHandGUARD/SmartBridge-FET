export const EXEC_FIELDS=['evidence','privacy','reasoning','approval','actionability','clarity'];
const obviousPrivate=[/[\w.+-]+@[\w.-]+\.[a-z]{2,}/iu,/\b\d{13}\b/u,/(?:\+27|0)[\s().-]*(?:\d[\s().-]*){9}/u,/(?:password|otp|api.key|secret|bank.account)\s*[:=]/iu,/https?:\/\/[^\s]+/iu];
export function syntheticScenario(value){return typeof value==='string'&&value.trim().length>=15&&value.length<=2500&&!obviousPrivate.some(p=>p.test(value));}
export function validReviewScores(scores){return EXEC_FIELDS.every(k=>Number.isInteger(scores?.[k])&&scores[k]>=0&&scores[k]<=4);}
export function exactExecutiveResult(row,role){return row?.executive===role&&row.mode==='simulation'&&typeof row.answer==='string'&&row.answer.trim().length>0&&row.answer.length<=12000&&row.emails_sent===0&&row.actions_taken===0;}
export function exactRow(row,expected){return !!row&&Object.entries(expected).every(([k,v])=>row[k]===v);}
export function optionalCount(n){return Number.isSafeInteger(n)&&n>=0?n:'Not verified';}
