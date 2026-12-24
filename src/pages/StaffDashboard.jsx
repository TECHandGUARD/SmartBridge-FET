import WorkspaceHeader from '@/components/dashboard/WorkspaceHeader';
import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {STAFF_DUTIES,staffPermissions} from '@/lib/staff-access';
import {Button} from '@/components/ui/button';

const PANELS={
 resources:lazy(()=>import('@/components/admin/StaffResourceReview')),
 assessments:lazy(()=>import('@/components/admin/AssessmentModerationPanel')),
 forum_moderation:lazy(()=>import('@/pages/CommunityForum').then(module=>({default:module.ForumModerationPanel}))),
 study_moderation:lazy(()=>import('@/components/admin/StudyModerationPanel')),
 announcements:lazy(()=>import('@/components/admin/AnnouncementManager')),
 universities:lazy(()=>import('@/components/admin/UniversityDirectoryAdmin')),
};

export default function StaffDashboard(){
 const {user,isAdmin}=useAuth();
 return <StaffWorkspace key={(user?.id||'signed-out')+':'+(isAdmin?'admin':'staff')} user={user} isAdmin={isAdmin}/>;
}

function StaffWorkspace({user,isAdmin}){
 const [snapshot,setSnapshot]=useState({status:'loading',access:null});
 const [selected,setSelected]=useState('');
 const [checking,setChecking]=useState(false);
 const generation=useRef(0),inFlight=useRef(false);
 const load=useCallback(async()=>{
  if(!user?.id||inFlight.current)return;
  inFlight.current=true;
  const version=++generation.current;
  setChecking(true);
  try{
   const {data,error}=await withTimeout(supabase.rpc('get_staff_access'));
   if(error)throw error;
   if(data!==null&&(typeof data!=='object'||Array.isArray(data)||typeof data.enabled!=='boolean'||!Array.isArray(data.permissions)))throw new Error('Invalid access response');
   if(version===generation.current)setSnapshot({status:'ready',access:data});
  }catch{
   if(version===generation.current)setSnapshot({status:'error',access:null});
  }finally{
   if(version===generation.current){inFlight.current=false;setChecking(false);}
  }
 },[user?.id]);
 useEffect(()=>{
  void load();
  const timer=setInterval(load,30000);
  window.addEventListener('focus',load);
  return()=>{++generation.current;inFlight.current=false;clearInterval(timer);window.removeEventListener('focus',load);};
 },[load]);

 // The browser only renders current known duties. Database RPCs independently enforce permissions.
 const permissions=snapshot.status==='ready'?(isAdmin?STAFF_DUTIES.map(d=>d.key):staffPermissions(snapshot.access)):[];
 const active=permissions.includes(selected)?selected:permissions[0];
 const Panel=PANELS[active];
 return <div className="mx-auto max-w-6xl space-y-6 px-3 py-4 sm:px-6 sm:py-8 lg:px-8">
  <WorkspaceHeader title="Staff workspace"
   description={`${user?.full_name || 'Staff'} · Review the duties assigned to your account.`}
   actions={<Button variant="outline" onClick={load} disabled={checking}>{checking?'Checking access…':'Refresh access'}</Button>}/>
  {snapshot.status==='loading'?<p role="status">Checking staff permissions…</p>:
   snapshot.status==='error'?<div role="alert" className="space-y-2"><p>Could not verify staff access. Your assigned tools are hidden until access can be checked.</p><Button variant="outline" onClick={load} disabled={checking}>Retry access check</Button></div>:
   !permissions.length?<p role="alert">Staff access is not enabled for this account. Ask your full administrator to assign duties.</p>:
   <>
    {checking&&<p role="status" className="text-sm text-muted-foreground">Rechecking assigned duties…</p>}
    <nav aria-label="Staff duties" className="flex flex-wrap gap-2">{STAFF_DUTIES.filter(d=>permissions.includes(d.key)).map(d=><Button key={d.key} variant={active===d.key?'default':'outline'} aria-pressed={active===d.key} onClick={()=>setSelected(d.key)}>{d.label}</Button>)}</nav>
    {Panel&&<Suspense fallback={<p role="status">Loading workspace…</p>}><Panel key={active}/></Suspense>}
   </>}
 </div>;
}
