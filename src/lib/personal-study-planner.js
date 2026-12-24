const FET_GRADES=['Grade 10','Grade 11','Grade 12'];
export const EXAM_TYPES=['Test','Mid-Year Exam','Trial Exam','Final Exam','Assignment','Oral'];
export function sastStudyDate(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
export function dateNumber(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const n=Date.parse(date+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===date?n/86400000:null;
}
const dayString=n=>new Date(n*86400000).toISOString().slice(0,10);
export function examDateLabel(date,today){
 const diff=dateNumber(date)-dateNumber(today);
 if(dateNumber(date)===null||dateNumber(today)===null)return 'Date unverified';
 return diff===0?'Today':diff<0?'Past date':diff===1?'Tomorrow':diff+' days';
}
export function buildPersonalStudyPlan(exams,{today=sastStudyDate(),grade='',blocksPerDay=2,startTime='16:00',lightDay=6}={}){
 const from=dateNumber(today);if(from===null||!FET_GRADES.includes(grade)||!Number.isInteger(blocksPerDay)||blocksPerDay<1||blocksPerDay>3||!Number.isInteger(lightDay)||lightDay<0||lightDay>6||!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime))throw Error('Choose a valid school grade and study availability.');
 const [h,m]=startTime.split(':').map(Number),start=h*60+m;
 if(start+(blocksPerDay-1)*55+45>22*60)throw Error('Choose an earlier start time, so study finishes by 22:00.');
 if(!Array.isArray(exams))throw Error('Exam list could not be verified.');
 const eligible=exams.filter(e=>e?.grade===grade&&e.is_completed!==true&&typeof e.subject==='string'&&e.subject.trim().length>0&&e.subject.length<=200&&dateNumber(e.exam_date)!==null&&dateNumber(e.exam_date)>=from&&dateNumber(e.exam_date)<=from+30);
 const counts=new Map(),lastSeen=new Map(),plan=[];
 const subjects=new Set();
 for(let offset=0;offset<7;offset++){
  const date=from+offset,available=eligible.filter(e=>dateNumber(e.exam_date)>date);
  // One nearest upcoming exam per subject; never schedule after that exam if there is no later exam.
  const nearest=new Map();for(const exam of available){const old=nearest.get(exam.subject);if(!old||dateNumber(exam.exam_date)<dateNumber(old.exam_date))nearest.set(exam.subject,exam);}
  const day={date:dayString(date),examsToday:[...new Set(eligible.filter(e=>dateNumber(e.exam_date)===date).map(e=>e.subject))],sessions:[],light:offset===lightDay};
  const slots=day.light?0:blocksPerDay,used=new Set();
  for(let i=0;i<slots&&nearest.size;i++){
   const all=[...nearest.values()],pool=all.filter(e=>!used.has(e.subject));if(!pool.length)break;
   pool.sort((a,b)=>{
     const score=e=>{const days=dateNumber(e.exam_date)-date,gap=offset-(lastSeen.get(e.subject)??-2);return 6/Math.max(days,1)+Math.min(gap,3)*0.5-(counts.get(e.subject)||0)*0.35;};
     return score(b)-score(a)||a.subject.localeCompare(b.subject);
   });
   const exam=pool[0],time=start+i*55,due=dateNumber(exam.exam_date)-date;
   const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
   const prior=counts.get(exam.subject)||0;
   day.sessions.push({subject:exam.subject,time:clock(time),end:clock(time+45),duration:45,priority:due<=2?'Soon':due<=7?'This week':'Upcoming',focus:prior%3===0?'Recall the key ideas without notes and identify uncertain areas.':prior%3===1?'Try a teacher-selected example, then explain each step.':'Review previous errors and redo one relevant question.'});
   used.add(exam.subject);subjects.add(exam.subject);counts.set(exam.subject,prior+1);lastSeen.set(exam.subject,offset);
  }
  plan.push(day);
 }
 return {today,grade,days:plan,subjectCount:subjects.size,upcomingCount:eligible.length,totalSessions:plan.reduce((n,d)=>n+d.sessions.length,0)};
}
