import {southAfricanDate} from './opportunity-dates.js';
const DECIDED=['Accepted','Rejected'];
const SUBMITTED=['Submitted','Pending NBT','Accepted','Rejected','Waitlisted'];
const NEEDS_ACTION=['Saved','Started'];
export function summarizeApplications(applications=[],today=southAfricanDate()){
 const byStage=applications.reduce((out,a)=>{const stage=[...new Set([...SUBMITTED,...NEEDS_ACTION])].includes(a.stage)?a.stage:'Unknown';out[stage]=(out[stage]||0)+1;return out;},{});
 const dated=applications.filter(a=>a.deadline&&/^\d{4}-\d{2}-\d{2}$/.test(a.deadline)&&NEEDS_ACTION.includes(a.stage));
 const upcoming=dated.filter(a=>a.deadline>=today).sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,4);
 const overdue=dated.filter(a=>a.deadline<today).sort((a,b)=>a.deadline.localeCompare(b.deadline));
 const submitted=applications.filter(a=>SUBMITTED.includes(a.stage)).length;
 return {total:applications.length,byStage,stageData:Object.entries(byStage).map(([stage,count])=>({stage,count})),upcoming,overdue,submitted,accepted:byStage.Accepted||0,awaiting:applications.filter(a=>SUBMITTED.includes(a.stage)&&!DECIDED.includes(a.stage)).length};
}
export function daysUntilSast(date,today=southAfricanDate()){return Math.round((Date.parse(date+'T12:00:00+02:00')-Date.parse(today+'T12:00:00+02:00'))/86400000);}
