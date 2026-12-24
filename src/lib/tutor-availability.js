export const WEEKDAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export function minuteOfDay(value) {
  if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(value))return null;
  return Number(value.slice(0,2))*60+Number(value.slice(3,5));
}
export function clockTime(minutes) {
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
export function validInterval(day,start,end) {
  const a=minuteOfDay(start),b=minuteOfDay(end);
  return WEEKDAYS.includes(day)&&a!==null&&b!==null&&a<b;
}
export function intervalConflict(rows,day,start,end,excludeId=null) {
  if(!validInterval(day,start,end))return true;
  const a=minuteOfDay(start),b=minuteOfDay(end);
  return rows.some(row=>row.day_of_week===day&&row.id!==excludeId&&row.is_available===true&&
    (!validInterval(row.day_of_week,row.start_time,row.end_time)||a<minuteOfDay(row.end_time)&&b>minuteOfDay(row.start_time)));
}
export function halfHourIntervals(day,start,end) {
  if(!validInterval(day,start,end))return [];
  const a=minuteOfDay(start),b=minuteOfDay(end);
  if(a%30!==0||b%30!==0)return [];
  return Array.from({length:(b-a)/30},(_,i)=>({day_of_week:day,start_time:clockTime(a+30*i),end_time:clockTime(a+30*(i+1)),notes:null,is_available:true}));
}
