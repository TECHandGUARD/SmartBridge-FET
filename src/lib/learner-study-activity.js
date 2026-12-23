// South African study-session records already store the local calendar date/hour.
export function sastDate(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
export function shiftDate(date,days){
 const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);
}
export function studyActivity(sessions, now=new Date()){
 const today=sastDate(now),yesterday=shiftDate(today,-1),start=shiftDate(today,-29);
 const valid=sessions.filter(s=>typeof s.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&s.date>=start&&s.date<=today);
 const dates=new Set(valid.map(s=>s.date));
 let cursor=dates.has(today)?today:yesterday,streak=0;
 while(dates.has(cursor)){streak++;cursor=shiftDate(cursor,-1);}
 const heatmap={};
 for(const row of valid){
   if(row.hour===null||row.hour===undefined)continue;
   const hour=Number(row.hour);
   if(!Number.isInteger(hour)||hour<0||hour>23)continue;
   const day=new Date(row.date+'T00:00:00Z').getUTCDay();
   const key=((day+6)%7)+'-'+hour;heatmap[key]=(heatmap[key]||0)+1;
 }
 return {start,today,streak,studyDays:dates.size,completedLogs:valid.length,heatmap};
}

function csvCell(value){
 let text=String(value??'');
 if(/^[\s]*[=+\-@]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}
export function toStudyCSV(logs){
 return [['Date (SAST)','Hour (SAST)','Subject'],...logs.map(r=>[r.date,r.hour,r.subject])].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
