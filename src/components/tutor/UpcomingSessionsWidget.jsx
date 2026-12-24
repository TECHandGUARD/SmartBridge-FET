import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {bookingClassroomState,hasBookingEnded,internalClassroomLink} from '@/lib/booking-session';
import {dateShift,useSastToday,useTutorSchedule} from '@/hooks/useTutorSchedule';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Bell,Clock} from 'lucide-react';
const displayDate=value=>new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Johannesburg',weekday:'short',day:'numeric',month:'short'}).format(new Date(value+'T12:00:00+02:00'));
export default function UpcomingSessionsWidget({user}){return user?.id?<Upcoming key={user.id} owner={user.id}/>:null;}
function Upcoming({owner}){
 const today=useSastToday();const end=dateShift(today,31),tomorrow=dateShift(today,1);const {rows,status,capped,reload}=useTutorSchedule(owner,today,end,{upcoming:true,limit:50});
 const [now,setNow]=useState(Date.now);useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(timer);},[]);
 const eligible=rows.filter(b=>!hasBookingEnded(b,now)),show=eligible.slice(0,5);const todayCount=eligible.filter(b=>b.date===today).length;
 return <Card className="min-w-0" role="region" aria-label="Upcoming sessions"><CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Bell className="h-4 w-4" aria-hidden="true"/> Upcoming Sessions</CardTitle><p className="text-xs text-muted-foreground">Next 31 days · South African time (SAST). A pending booking is not confirmed.</p></CardHeader><CardContent className="space-y-3 min-w-0">
 {status==='loading'&&<p role="status">Checking upcoming sessions…</p>}{status==='error'&&<div role="alert" className="space-y-2"><p>Upcoming sessions could not be verified.</p><Button variant="outline" size="sm" onClick={()=>void reload()}>Retry</Button></div>}
 {status==='ready'&&<><div className="flex justify-between items-center gap-2 flex-wrap"><p className="text-xs text-muted-foreground">{show.length} shown{todayCount?' · '+todayCount+' today':''}{capped?' · latest view capped':''}</p><Button variant="outline" size="sm" onClick={()=>void reload()}>Refresh sessions</Button></div>{!show.length&&<p className="text-sm text-muted-foreground">No upcoming sessions scheduled in the loaded date range.</p>}{show.map(b=>{const state=bookingClassroomState(b,now),internal=state.kind==='ready'?internalClassroomLink(b):null;return <div key={b.id} className="rounded-lg border p-3 min-w-0 space-y-2 break-words"><div className="flex flex-wrap items-center gap-2"><Clock className="w-4 h-4 shrink-0" aria-hidden="true"/><strong>{b.time?.slice(0,5)||'Time unavailable'}</strong><Badge variant="outline">{b.date===today?'Today':b.date===tomorrow?'Tomorrow':displayDate(b.date)}</Badge><Badge variant="outline">{b.status}</Badge></div><p className="text-sm font-medium">{b.subject||'Subject not recorded'}</p><p className="text-xs text-muted-foreground">{b.student_name||'Booked learner'} · {Number(b.duration_hours)>0?b.duration_hours+' hours':'Duration unavailable'}</p>{internal?<Button asChild size="sm"><Link to={internal}>Join</Link></Button>:state.kind==='early'?<p className="text-xs">Classroom opens {state.opensLabel}</p>:state.kind==='payment'?<p className="text-xs">Payment or funding must be verified before joining.</p>:state.kind==='ready'?<p className="text-xs">Meeting details are available through Booking Requests.</p>:null}</div>;})}{eligible.length>show.length&&<p className="text-xs">+{eligible.length-show.length} more loaded sessions</p>}</>}
 <Button asChild variant="outline" size="sm"><Link to="/tutor-dashboard/bookings">Manage booking requests</Link></Button>
 </CardContent></Card>;
}
