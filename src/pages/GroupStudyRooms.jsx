import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {supabase} from '@/lib/supabaseClient';
import {Button} from '@/components/ui/button';
import {Card,CardContent} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {readStudyProfile} from '@/components/student/LearnerStudyProfile';
import StudyRoomBoard from '@/components/study/StudyRoomBoard';

export default function GroupStudyRooms(){
 const {user}=useAuth();
 return user?.id?<StudyRoomsForAccount key={user.id} user={user}/>:<main className="max-w-6xl mx-auto px-4 py-8"><h1 className="text-3xl font-bold">Group study rooms</h1><p role="status">Loading your account…</p></main>;
}

function StudyRoomsForAccount({user}){
 const [rooms,setRooms]=useState([]),[selectedId,setSelectedId]=useState(null),[memberships,setMemberships]=useState(new Set());
 const [restricted,setRestricted]=useState(false);
 const [loading,setLoading]=useState(true),[joining,setJoining]=useState(false),[error,setError]=useState(''),[joinError,setJoinError]=useState('');
 const request=useRef(0),joinBusy=useRef(false);
 const studyProfile=useMemo(()=>readStudyProfile(user.user_metadata?.learner_study_profile),[user.user_metadata?.learner_study_profile]);
 const mySubjects=useMemo(()=>new Set(user.role==='student'?studyProfile.subjects:[]),[user.role,studyProfile]);
 const sorted=useMemo(()=>[...rooms].sort((a,b)=>Number(mySubjects.has(b.id))-Number(mySubjects.has(a.id))||a.name.localeCompare(b.name)),[rooms,mySubjects]);
 const selected=sorted.find(room=>room.id===selectedId)||sorted[0];
 const load=useCallback(async()=>{
  const epoch=++request.current;setLoading(true);setError('');setJoinError('');
  try{
   const [catalog,membership,participation]=await Promise.all([
    supabase.from('study_rooms').select('id,name').eq('is_active',true).order('name'),
    supabase.from('study_room_memberships').select('room_id').eq('user_id',user.id),
    supabase.rpc('study_participation_status'),
   ]);
   if(epoch!==request.current)return;
   if(participation.error?.code==='PGRST202'||participation.error?.code==='42883')throw new Error('Study Rooms are temporarily unavailable while safety controls are being updated. Please retry shortly.');
   if(catalog.error||membership.error||participation.error||typeof participation.data?.restricted!=='boolean')throw new Error('Study rooms or your memberships could not be loaded. Please retry.');
   setRestricted(participation.data?.restricted===true);setRooms(catalog.data||[]);setMemberships(new Set((membership.data||[]).map(row=>row.room_id)));
  }catch(e){if(epoch===request.current){setRooms([]);setMemberships(new Set());setError(e.message);}}
  finally{if(epoch===request.current)setLoading(false);}
 },[user.id]);
 useEffect(()=>{load();return()=>{request.current++;};},[load]);
 const join=async()=>{
  if(!selected||joinBusy.current)return;
  const roomId=selected.id,epoch=request.current;
  joinBusy.current=true;setJoining(true);setJoinError('');
  try{
   const {data,error}=await supabase.rpc('join_study_room',{chosen_room:roomId});
   if(error||data!==true)throw new Error('Unable to join this room. Check your connection and account eligibility, then retry.');
   if(epoch!==request.current)return;
   setMemberships(previous=>new Set([...previous,roomId]));
  }catch(e){if(epoch===request.current)setJoinError(e.message);}
  finally{joinBusy.current=false;if(epoch===request.current)setJoining(false);}
 };
 const matching=sorted.filter(room=>mySubjects.has(room.id));
 const groups=user.role==='student'?[{title:'Your subjects',rooms:matching},{title:'Other available rooms',rooms:sorted.filter(room=>!mySubjects.has(room.id))}]:[{title:'Available rooms',rooms:sorted}];
 return <main className="max-w-6xl mx-auto px-4 py-8 space-y-6">
  <header className="space-y-2"><h1 className="font-playfair text-3xl font-bold">Group study rooms</h1><p className="text-muted-foreground">Ask questions, compare working and share useful explanations with other learners.</p></header>
  <Card><CardContent className="pt-5 space-y-2"><h2 className="font-semibold">Learn together, stay safe</h2><p className="text-sm text-muted-foreground">Rooms are grouped by subject, not grade. Include your grade, term and topic when asking a question. Posts and replies appear immediately. Moderators may remove unsafe content or restrict participation. Community explanations are not official CAPS teaching material.</p><p className="text-sm">Keep phone numbers, home addresses, school details and passwords private. Report harmful or inappropriate posts or replies.</p></CardContent></Card>
  {loading?<p role="status">Loading rooms and your memberships…</p>:error?<div role="alert" className="space-y-2"><p>{error}</p><Button type="button" onClick={load}>Retry</Button></div>:restricted?<div role="alert" className="space-y-2"><p>Your Study Room access is restricted. Contact SmartBridge support if you need to appeal.</p><Button type="button" onClick={load}>Check access again</Button></div>:<div className="grid md:grid-cols-[220px_minmax(0,1fr)] gap-6">
   <nav aria-label="Study rooms" className="min-w-0 space-y-4">{user.role==='student'&&!matching.length&&<p className="text-sm text-muted-foreground">No open rooms match your saved subjects yet. You can browse the available rooms below.</p>}{groups.filter(group=>group.rooms.length>0).map(group=><div key={group.title} className="space-y-2"><h2 className="text-sm font-semibold">{group.title}</h2>{group.rooms.map(room=><Button key={room.id} type="button" disabled={joining} className="w-full h-auto min-h-10 whitespace-normal justify-between gap-2 text-left" variant={selected?.id===room.id?'default':'outline'} aria-pressed={selected?.id===room.id} onClick={()=>{setSelectedId(room.id);setJoinError('');}}><span className="min-w-0 break-words">{room.name}</span>{memberships.has(room.id)&&<Badge variant="secondary">Joined</Badge>}</Button>)}</div>)}</nav>
   <div className="min-w-0">{selected?(memberships.has(selected.id)?<StudyRoomBoard key={selected.id} room={selected} user={user}/>:<Card><CardContent className="pt-6 space-y-3"><h2 className="font-semibold text-xl">{selected.name}</h2><p>Join this room to read community posts and submit your own notes or questions.</p>{joinError&&<p role="alert">{joinError}</p>}<Button type="button" disabled={joining} onClick={join}>{joining?'Joining…':'Join study room'}</Button>{joining&&<p role="status">Joining {selected.name}…</p>}</CardContent></Card>):<p>No rooms are currently available for your account.</p>}</div>
  </div>}
 </main>;
}
