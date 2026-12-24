import { tutorRate, rateLabel } from '@/lib/tutor-pricing';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Star, CheckCircle } from 'lucide-react';
import { withTimeout } from '@/lib/auth-utils';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';

export default function SubjectTutors({ subjectName }) {
  const {user}=useAuth()||{};
  return <SubjectTutorList key={(user?.id||'signed-out')+':'+subjectName} subjectName={subjectName}/>;
}
function SubjectTutorList({subjectName}) {
  const [tutors, setTutors] = useState([]);
  const [status,setStatus]=useState('loading');
  const [retry,setRetry]=useState(0);
  useEffect(() => {
    let active=true;
    if (!subjectName) return;
    setStatus('loading');
    setTutors([]);
    async function fetchTutors() {
      try {
        const {data,error}=await withTimeout(supabase.from('tutor_directory')
          .select('id,full_name,subjects,rating,is_verified,hourly_rate,subject_rates')
          .eq('is_verified',true).contains('subjects',[subjectName])
          .order('rating',{ascending:false}).limit(4));
        if(error||!Array.isArray(data))throw new Error('Unavailable');
        if(active){setTutors(data.filter(t=>Array.isArray(t.subjects)&&t.subjects.includes(subjectName)));setStatus('ready');}
      }catch{if(active)setStatus('error');}
    }
    void fetchTutors();
    return ()=>{active=false;};
  }, [subjectName,retry]);
  if(!subjectName)return null;

  return (
    <Card className="border-border mt-6">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg font-playfair flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" /> Tutors for this Subject
          </CardTitle>
          <Link to="/tutors" className="text-xs text-primary hover:underline">View all →</Link>
        </div>
      </CardHeader>
      <CardContent>
        {status==='loading'?<p role="status" className="text-sm">Loading verified tutors…</p>:status==='error'?<div role="alert" className="space-y-2"><p className="text-sm">Tutors for this subject could not load.</p><Button variant="outline" size="sm" onClick={()=>setRetry(v=>v+1)}>Retry tutors</Button></div>:tutors.length===0?<p className="text-sm text-muted-foreground">No verified tutors are currently listed for this subject.</p>:<div className="grid sm:grid-cols-2 gap-3">
          {tutors.slice(0, 4).map(tutor => (
            <div key={tutor.id} className="flex items-center gap-3 p-3 rounded-xl bg-muted/50">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold flex-shrink-0">
                {tutor.full_name?.[0]?.toUpperCase() || 'T'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-sm font-semibold truncate">{tutor.full_name}</p>
                  {tutor.is_verified && <CheckCircle className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  {tutor.rating && (
                    <span className="text-xs flex items-center gap-0.5 text-muted-foreground">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> {Number(tutor.rating).toFixed(1)}
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground">{rateLabel(tutorRate(tutor, subjectName))}</span>
                </div>
              </div>
            </div>
          ))}
        </div>}
      </CardContent>
    </Card>
  );
}
