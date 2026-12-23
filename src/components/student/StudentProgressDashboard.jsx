import {Badge} from '@/components/ui/badge';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer} from 'recharts';
import {TrendingUp,Download,BookOpen,AlertCircle,Loader2,Shield} from 'lucide-react';
import {useLearnerStudyActivity} from '@/hooks/useLearnerStudyActivity';
import {studyActivity,shiftDate,toStudyCSV} from '@/lib/learner-study-activity';

function exportCSV(logs,today){
 const blob=new Blob([toStudyCSV(logs)],{type:'text/csv;charset=utf-8;'});
 const url=URL.createObjectURL(blob),anchor=document.createElement('a');
 anchor.href=url;anchor.download='smartbridge-study-activity-'+today+'.csv';
 anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function StudentProgressDashboard({user}){
 const {data=[],isLoading,error,refetch}=useLearnerStudyActivity(user?.id);
 const activity=studyActivity(error?[]:data);
 const counts=new Map();
 for(const log of error?[]:data)if(log.subject)counts.set(log.subject,(counts.get(log.subject)||0)+1);
 const subjects=[...counts.entries()].sort((a,b)=>b[1]-a[1]);
 const daily=Array.from({length:14},(_,i)=>{
  const date=shiftDate(activity.today,i-13);
  return {date,label:date.slice(5),sessions:data.filter(log=>log.date===date).length};
 });
 if(isLoading)return <Card><CardContent className="py-8 text-center" role="status"><Loader2 className="mx-auto h-5 w-5 animate-spin text-primary"/>Loading study activity…</CardContent></Card>;
 if(error)return <Card><CardContent className="py-8 text-center"><AlertCircle className="mx-auto h-6 w-6 text-destructive"/><p role="alert">Study activity could not be loaded.</p><Button variant="outline" size="sm" onClick={()=>void refetch()}>Retry</Button></CardContent></Card>;
 return <section className="space-y-4 min-w-0" aria-label="My Progress Dashboard">
  <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="flex gap-2 items-start"><TrendingUp className="w-5 h-5 text-primary"/><div><h2 className="font-semibold">My Progress Dashboard</h2><p className="text-xs text-muted-foreground">Completed logs in the last 30 days, not assessment results or study duration.</p></div></div><div className="flex flex-wrap gap-2 items-center"><Badge variant="outline"><Shield className="h-3 w-3 mr-1"/>Private</Badge><Button variant="outline" size="sm" disabled={!activity.completedLogs} onClick={()=>exportCSV(data,activity.today)}><Download className="w-4 h-4 mr-1"/>Export CSV</Button></div></CardContent></Card>
  {data.length===1000&&<p role="status" className="text-xs text-muted-foreground">Showing the latest 1,000 completed logs in this period.</p>}
  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['Completed logs',activity.completedLogs],['Study days',activity.studyDays],['Study-day streak',activity.streak],['Subjects studied',subjects.length]].map(([label,value])=><Card key={label}><CardContent className="py-4"><p className="text-2xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p></CardContent></Card>)}</div>
  {!activity.completedLogs?<Card><CardContent className="py-8 text-center"><BookOpen className="h-8 w-8 mx-auto text-muted-foreground"/><p className="font-medium">No completed logs in the last 30 days</p><p className="text-sm text-muted-foreground">After studying, use Track to record a session.</p></CardContent></Card>:<>
   <Card><CardHeader><CardTitle className="text-base">Daily completed study logs · last 14 days</CardTitle></CardHeader><CardContent>
    <div className="h-48 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={daily}><XAxis dataKey="label" tick={{fontSize:10}}/><YAxis allowDecimals={false}/><Tooltip labelFormatter={label=>'Day '+label}/><Bar dataKey="sessions" name="Logs" fill="#2563eb" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div>
    <details className="text-sm"><summary>Read daily counts as text</summary><ul className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">{daily.map(d=><li key={d.date}>{d.date}: {d.sessions}</li>)}</ul></details>
   </CardContent></Card>
   <Card><CardHeader><CardTitle className="text-base">Study activity by subject</CardTitle></CardHeader><CardContent><ul className="space-y-3">{subjects.map(([name,count])=><li key={name}><div className="flex justify-between gap-2 text-sm"><span className="break-words">{name}</span><span className="shrink-0">{count} {count===1?'log':'logs'}</span></div><div className="h-2 bg-muted rounded-full overflow-hidden" aria-hidden="true"><div className="h-full bg-primary" style={{width:(count/Math.max(1,subjects[0][1])*100)+'%'}}/></div></li>)}</ul><p className="text-xs text-muted-foreground mt-3">Bars compare the number of logs, not how well you understand a subject. Sessions do not store historical grade, so the dashboard does not assign old logs to your latest grade.</p></CardContent></Card>
  </>}
 </section>;
}
