import {Link,useSearchParams} from 'react-router-dom';
import {useAuth} from '@/lib/AuthContext';
import {useFeatureFlags} from '@/hooks/useFeatureFlags';
import {getDashboardPath,TUTOR_ROLES} from '@/lib/navigation';
import {hubPathAllowed} from '@/lib/hub-access';
import {Button} from '@/components/ui/button';
const tiles={
 learning:{title:'Learning Hub',intro:'Find CAPS subjects, study guides, resources and original learning models in one place.',items:[['Subjects','/subjects','Browse CAPS subjects'],['Study guides','/learn','Read free focused study guides'],['Resources','/search','Search learning materials'],['CAPS documents','/resources-library','Open the document library and official references'],['Video lessons','/videos','Watch learning videos'],['Virtual STEM Lab','/stem-lab','Explore original browser-local models and downloadable worksheets']]},
 practice:{title:'Practice & Assessments',intro:'Practise your knowledge and review assigned assessments.',items:[['Practice quizzes','/quiz','Answer practice questions'],['Assessments','/assessments','View the assessment centre']]},
 communication:{title:'Communication Hub',intro:'Your conversations, calls, meetings and learning communities in one place.',items:[['Messages','/messages','Open your account messaging'],['Calls','/meetings','Make or receive eligible adult calls, never an automatic connection'],['Meetings','/meetings','Schedule or manage eligible virtual meetings'],['Study Rooms','/study-rooms','Join moderated learning discussions'],['Community Forum','/forum','Ask questions and build your network with learners, parents and tutors. Participation is voluntary.']]},
 career:{title:'Career Opportunities',intro:'Explore funding and education opportunities for your next step.',items:[['Bursaries','/bursaries','Find funding opportunities'],['Student opportunities','/opportunities','Explore career and study opportunities']]}
};
export default function FeatureHub({kind}){
 const {user}=useAuth();const [params,setParams]=useSearchParams();const hub=tiles[kind]||tiles.learning;
 const tutor=TUTOR_ROLES.includes(user?.role),intro=kind==='practice'&&tutor?'Create, assign and review assessments in your teaching workspace.':kind==='practice'&&user?.role==='admin'?'Review the assessment tools available to authorized accounts.':hub.intro;
 const careerEligible=kind==='career'&&hubPathAllowed('/opportunities',user);
 const {isEnabled,loading,error,retry,getLockedMessage}=useFeatureFlags(careerEligible);
 const dashboard=getDashboardPath(user);
 const messagesPath=dashboard==='/tutor-dashboard'?dashboard+'/messages':dashboard+'?section=messages';
 // The route-level role checks still apply. This is an early navigation aid, not a permission grant.
 const items=hub.items.filter(([,path])=>hubPathAllowed(path,user)).filter(([,path])=>path!=='/opportunities'||isEnabled('opportunities')).map(([name,path,description])=>[name,path==='/messages'?messagesPath:path==='/meetings'?path+(name==='Calls'?'#instant-calls':'#scheduled-meetings'):path,description]);
 const selected=kind==='communication'?items.find(([name])=>name.toLowerCase().replaceAll(' ','-')===params.get('tab'))?.[0]||items[0]?.[0]:null;
 const visible=kind==='communication'?items.filter(([name])=>name===selected):items;
 return <main className="mx-auto w-full min-w-0 max-w-5xl px-4 py-8 space-y-6">
 <header className="space-y-2"><Link to={dashboard} className="underline text-sm">Back to your dashboard</Link><h1 className="text-3xl font-bold">{hub.title}</h1><p className="text-muted-foreground">{intro}</p></header>
 {kind==='communication'&&items.length>0&&<nav aria-label="Communication sections" className="flex flex-wrap gap-2">{items.map(([name])=><button key={name} type="button" aria-current={selected===name?'page':undefined} onClick={()=>setParams({tab:name.toLowerCase().replaceAll(' ','-')})} className={`rounded-full border px-4 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selected===name?'bg-primary text-primary-foreground':'bg-card hover:bg-muted'}`}>{name}</button>)}</nav>}
 {careerEligible&&!isEnabled('opportunities')&&<div className="rounded-lg border p-3 text-sm" role={error?'alert':'status'}>{loading?'Checking student opportunities access…':error?'Student opportunities access could not be verified.':getLockedMessage('opportunities')}{error&&<Button size="sm" variant="outline" className="ml-2" onClick={()=>void retry()}>Retry opportunities access</Button>}</div>}
 {visible.length===0&&!(careerEligible&&loading)&&<section className="rounded-xl border p-4"><p>No tools in this hub are available for your account role right now.</p><Link to={dashboard} className="underline">Return to your dashboard</Link></section>}
 <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{visible.map(([name,path,description])=><Link key={name} to={path} className="rounded-2xl border bg-card min-w-0 p-5 transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><h2 className="text-lg font-semibold">{name}</h2><p className="mt-1 text-sm text-muted-foreground">{description}</p><span className="mt-3 inline-block text-sm font-medium text-primary">Open →</span></Link>)}</div></main>;
}
