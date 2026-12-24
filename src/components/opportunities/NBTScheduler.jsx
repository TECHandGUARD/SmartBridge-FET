import { uploadPrivate } from '@/lib/private-storage';
import FileLink from '@/components/operations/FileLink';
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Calendar, MapPin, Clock, CheckCircle2, Upload, FileText, ChevronDown, ChevronUp, Plus, AlertCircle, Trophy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatOpportunityDate, southAfricanDate } from '@/lib/opportunity-dates';
import { NBT_BANDS, nbtAvailableTests, nbtOfficialLink, nbtResults, nbtResultPatch, NBT_METADATA_KEY } from '@/lib/nbt-planning';
const BAND_COLORS = {
  Proficient: 'bg-green-100 text-green-700',
  Intermediate: 'bg-yellow-100 text-yellow-700',
  Basic: 'bg-red-100 text-red-700'
};
const ALLOWED_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const REG_FIELDS='id,student_id,nbt_test_date_id,test_date,venue,city,tests_registered,status,results_uploaded,results_file_url,aql_score,ql_score,mat_score,overall_band,metadata,updated_at';
const DATE_FIELDS='id,test_date,test_time,venue,city,province,registration_deadline,registration_link,results_release_date,tests_available,metadata,is_active';
function exactPlan(row,expected){return row?.id===expected.id&&row.student_id===expected.student_id&&row.nbt_test_date_id===expected.nbt_test_date_id&&JSON.stringify(row.tests_registered)===JSON.stringify(expected.tests_registered)&&row.metadata?.tracking_only===true&&row.metadata?.official_booking_confirmed===false;}
function exactResult(row,patch){return row&&Object.entries(patch).every(([key,value])=>key==='metadata'?Object.entries(value[NBT_METADATA_KEY]||{}).every(([domain,result])=>row.metadata?.[NBT_METADATA_KEY]?.[domain]?.score===result.score&&row.metadata?.[NBT_METADATA_KEY]?.[domain]?.band===result.band):(key==='ql_score'||key==='mat_score')?(value===null?row[key]===null:Number(row[key])===value):row[key]===value);}
async function verifiedIdentity(userId){const {data,error}=await supabase.auth.getUser();if(error||!data?.user||data.user.id!==userId)throw new Error('Sign in again before changing your planner.');return data.user;}
async function readRegistration(id,userId){const {data,error}=await supabase.from('nbt_registrations').select(REG_FIELDS).eq('id',id).eq('student_id',userId).maybeSingle().retry(false);if(error)throw error;return data;}
async function updateRegistration(row,userId,patch){await verifiedIdentity(userId);let query=supabase.from('nbt_registrations').update(patch).eq('id',row.id).eq('student_id',userId);query=row.updated_at?query.eq('updated_at',row.updated_at):query.is('updated_at',null);const {data,error}=await query.select(REG_FIELDS).maybeSingle().retry(false);if(!error&&exactResult(data,{id:row.id,student_id:userId,...patch}))return data;const stored=await readRegistration(row.id,userId);if(exactResult(stored,{id:row.id,student_id:userId,...patch}))return stored;throw new Error('The change could not be verified. Your draft is still here. Refresh to review newer results before retrying.');}

function TestDateCard({
  testDate,
  registration,
  onRefresh,
  userEmail, userId, plannerVerified
}) {
  const [expanded, setExpanded] = useState(false);
  const [selectedTests, setSelectedTests] = useState(()=>nbtAvailableTests(testDate.tests_available));
  const [registering, setRegistering] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [results,setResults]=useState(()=>nbtResults(registration));
  const pendingPlan=useRef(null);const pendingUpload=useRef(null);
  const [savingResults, setSavingResults] = useState(false);
  const today = southAfricanDate();
  const daysUntil = Math.ceil((new Date(`${testDate.test_date}T12:00:00+02:00`).getTime() - new Date(`${today}T12:00:00+02:00`).getTime()) / 86400000);
  const registrationClosed = Boolean(testDate.registration_deadline && testDate.registration_deadline < today);
  const isPast = testDate.test_date < today;
  const isRegistered = !!registration;
  const toggleTest = t => {
    setSelectedTests(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  };
  const handleRegister = async () => {
    if (!userId || !plannerVerified || !selectedTests.length) return;
    setRegistering(true);
    try {
      const actor=await verifiedIdentity(userId);
      const chosen=nbtAvailableTests(testDate.tests_available).filter(t=>selectedTests.includes(t));
      if(!chosen.length)throw new Error('Choose an available test.');
      const prior=pendingPlan.current;
      if(prior&&JSON.stringify(prior.tests_registered)!==JSON.stringify(chosen))throw new Error('A previous planner save is unverified. Refresh before changing the selected tests.');
      const plan=prior||{id:crypto.randomUUID(),student_id:actor.id,student_email:actor.email,student_name:actor.user_metadata?.full_name||actor.email,nbt_test_date_id:testDate.id,test_date:testDate.test_date,venue:testDate.venue,city:testDate.city,tests_registered:chosen,status:'registered',metadata:{tracking_only:true,official_booking_confirmed:false}};
      pendingPlan.current=plan;
      const {data,error}=await supabase.from('nbt_registrations').insert(plan).select(REG_FIELDS).maybeSingle().retry(false);
      if(error||!exactPlan(data,plan)){const receipt=await readRegistration(plan.id,userId);if(!exactPlan(receipt,plan))throw new Error('Planner save not verified. Retry the same selection.');}
      pendingPlan.current=null;
      toast.success('Date saved to your planner. Complete your booking and payment on the official NBT website.');
      onRefresh();
    }catch(err){toast.error(err.message||'Could not verify this planner save.');}finally{setRegistering(false);}
  };
  const finishUpload=async(uploaded)=>{
    if(uploaded.actor.id!==userId)throw new Error('Account changed during upload.');
    await updateRegistration(registration,userId,{results_uploaded:true,results_file_url:uploaded.reference,status:'completed'});
    pendingUpload.current=null;toast.success('Results file linked to your private planner.');onRefresh();
  };
  const handleResultsUpload=async e=>{
    const file=e.target.files?.[0];e.target.value='';if(!file||!registration||!plannerVerified||uploading||savingResults)return;
    if(!ALLOWED_FILE_TYPES.includes(file.type)||file.size<=0||file.size>MAX_FILE_SIZE){toast.error('Choose a PDF, JPG or PNG file up to 5MB.');return;}
    setUploading(true);
    try{await verifiedIdentity(userId);if(pendingUpload.current)throw new Error('A previous uploaded file is not yet linked. Retry linking it first.');const uploaded=await uploadPrivate(supabase,'nbt_results',file);pendingUpload.current=uploaded;await finishUpload(uploaded);}
    catch(err){toast.error(err.message||'Could not verify results upload.');}finally{setUploading(false);}
  };
  const retryUpload=async()=>{if(!pendingUpload.current)return;setUploading(true);try{await finishUpload(pendingUpload.current);}catch(err){toast.error(err.message);}finally{setUploading(false);}};
  const handleSaveResults=async()=>{
    if(!registration||!plannerVerified||savingResults||uploading)return;setSavingResults(true);
    try{const patch=nbtResultPatch(registration,results);await updateRegistration(registration,userId,patch);toast.success('Self-recorded results saved.');onRefresh();}
    catch(err){toast.error(err.message||'Could not verify results save.');}finally{setSavingResults(false);}
  };
  return <Card className={`border-border overflow-hidden ${isPast ? 'opacity-60' : ''}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <p className="font-semibold text-sm">
                {formatOpportunityDate(testDate.test_date)}
              </p>
              {isRegistered && <Badge className="text-[10px] bg-primary/10 text-primary px-1.5 py-0 flex items-center gap-0.5">
                  <CheckCircle2 className="w-2.5 h-2.5" /> In your planner
                </Badge>}
              {isPast && <Badge className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0">Past</Badge>}
              {!isPast && daysUntil <= 7 && <Badge className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0 flex items-center gap-0.5">
                  <AlertCircle className="w-2.5 h-2.5" /> {daysUntil}d away
                </Badge>}
            </div>

            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <MapPin className="w-3 h-3" /> {testDate.venue}, {testDate.city}
              </span>
              {testDate.test_time && <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {testDate.test_time}
                </span>}
            </div>

            <div className="flex flex-wrap gap-1 mt-2">
              {nbtAvailableTests(testDate.tests_available).map(t => <Badge key={t} variant="outline" className="text-[10px] px-1.5 py-0">{t}</Badge>)}
            </div>

            <dl className="mt-3 grid sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <div><dt className="font-semibold">Registration closes</dt><dd>{formatOpportunityDate(testDate.registration_deadline)} {registrationClosed ? '· Closed' : '· Check availability with NBT'}</dd></div>
              <div><dt className="font-semibold">Payment due</dt><dd>{formatOpportunityDate(testDate.metadata?.payment_deadline)}</dd></div>
              <div><dt className="font-semibold">Institution results</dt><dd>{formatOpportunityDate(testDate.metadata?.institution_results_date)}</dd></div>
              <div><dt className="font-semibold">Your results</dt><dd>{formatOpportunityDate(testDate.results_release_date)}</dd></div>
            </dl>
            {nbtOfficialLink(testDate.metadata?.source_url) && <a className="inline-block mt-2 text-xs text-primary underline" href={nbtOfficialLink(testDate.metadata.source_url)} target="_blank" rel="noopener noreferrer">Official NBT calendar · checked {formatOpportunityDate(testDate.metadata.verified_on)}</a>}


            {}
            {isRegistered && (registration.results_uploaded||registration.status==='completed') && <div className="mt-2 flex flex-wrap gap-2">
                {nbtResults(registration).al!=null&&<Badge className="text-[10px] bg-blue-50 text-blue-700">AL: {nbtResults(registration).al}%</Badge>}
                {registration.aql_score!=null&&<Badge variant="outline">Legacy AQL: {registration.aql_score}% (unverified)</Badge>}
                {registration.mat_score != null && <Badge className="text-[10px] bg-purple-50 text-purple-700">MAT: {registration.mat_score}%</Badge>}
                {registration.ql_score != null && <Badge className="text-[10px] bg-green-50 text-green-700">QL: {registration.ql_score}%</Badge>}
                {registration.overall_band && <Badge className={`text-[10px] ${BAND_COLORS[registration.overall_band] || 'bg-muted text-muted-foreground'}`}>
                    <Trophy className="w-2.5 h-2.5 mr-0.5" />Legacy overall band: {registration.overall_band} (unverified)
                  </Badge>}
              </div>}
          </div>

          <button aria-label={`Details for ${formatOpportunityDate(testDate.test_date)}`} aria-expanded={expanded} onClick={() => setExpanded(e => !e)}>
            {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>
        </div>

        {expanded && <div className="mt-3 pt-3 border-t space-y-3">
            {!userEmail && !isPast && !registrationClosed && nbtOfficialLink(testDate.registration_link) && (
              <Button asChild size="sm" variant="outline"><a href={nbtOfficialLink(testDate.registration_link)} target="_blank" rel="noopener noreferrer">Book on NBT site</a></Button>
            )}
            {userEmail && plannerVerified && !isRegistered && !isPast && <div>
                <p className="text-xs font-semibold mb-2">Choose tests to track (AQL includes AL and QL):</p>
                <div className="flex gap-2 mb-3">
                  {nbtAvailableTests(testDate.tests_available).map(t => <button key={t} aria-pressed={selectedTests.includes(t)} onClick={() => toggleTest(t)} className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${selectedTests.includes(t) ? 'bg-primary text-white border-primary' : 'bg-background border-border text-muted-foreground'}`}>
                      {t}
                    </button>)}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1 h-8 text-xs" disabled={registering || selectedTests.length === 0} onClick={handleRegister}>
                    {registering ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                    {registering ? 'Saving...' : 'Save to my planner'}
                  </Button>
                  {!registrationClosed && nbtOfficialLink(testDate.registration_link) && <a href={nbtOfficialLink(testDate.registration_link)} target="_blank" rel="noopener noreferrer">
                      <Button size="sm" variant="outline" className="h-8 text-xs">Book on NBT site</Button>
                    </a>}
                </div>
              </div>}

            {isRegistered && isPast && <div className="space-y-2">
                <p className="text-xs font-semibold">Upload & Record Results</p>
                <p className="text-xs text-muted-foreground">Enter separate AL, QL and MAT results exactly as printed on your report. These are self-recorded, not verified by NBT. AQL is the combined test, not a single score. <a href="https://www.nbt.ac.za/node/65" target="_blank" rel="noopener noreferrer" className="underline">Official test information</a>.</p>
                {registration.aql_score!=null&&<p className="text-xs text-amber-700">Your earlier combined AQL entry is preserved; verify the separate AL and QL values using your official report.</p>}
                <div className="grid sm:grid-cols-3 gap-2">
                 {([...(registration.tests_registered?.includes('AQL')?['al','ql']:[]),...(registration.tests_registered?.includes('MAT')?['mat']:[])]).map(domain=><div key={domain} className="space-y-1"><label className="text-xs" htmlFor={registration.id+'-'+domain}>{domain.toUpperCase()} %</label><Input id={registration.id+'-'+domain} type="number" min="0" max="100" step="0.01" value={results[domain]??''} onChange={e=>setResults(r=>({...r,[domain]:e.target.value}))}/><select aria-label={domain.toUpperCase()+' benchmark band'} className="w-full h-8 rounded border text-xs bg-background" value={results[domain+'Band']} onChange={e=>setResults(r=>({...r,[domain+'Band']:e.target.value}))}><option value="">Band not entered</option>{NBT_BANDS.map(b=><option key={b}>{b}</option>)}</select></div>)}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1 h-8 text-xs" disabled={savingResults||uploading||!plannerVerified} onClick={handleSaveResults}>
                    {savingResults ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                    {savingResults ? 'Saving...' : 'Save Scores'}
                  </Button>
                  <label className="flex-1">
                    <Button size="sm" variant="outline" className="w-full h-8 text-xs gap-1 cursor-pointer" disabled={uploading||savingResults||!plannerVerified} asChild>
                      <span>
                        {uploading ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Upload className="w-3 h-3" />}
                        {uploading ? 'Uploading...' : 'Upload PDF'}
                      </span>
                    </Button>
                    <input aria-label="Upload NBT results file" type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" disabled={uploading||savingResults||!plannerVerified} onChange={handleResultsUpload} />
                  </label>
                </div>
                {pendingUpload.current&&<Button size="sm" variant="outline" disabled={uploading} onClick={retryUpload}>Retry linking uploaded file</Button>}
                {registration.results_file_url && <FileLink reference={registration.results_file_url} className="text-[10px] text-primary hover:underline flex items-center gap-1">
                    <FileText className="w-3 h-3" /> View uploaded results
                  </FileLink>}
              </div>}

            {isRegistered && !isPast && <div className="text-xs text-muted-foreground space-y-1">
                <p className="flex items-center gap-1 text-primary font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Planned tests: {registration.tests_registered?.join(', ')}
                </p>
                <p>Saving here does not book a test or reserve a seat. Book and pay through NBT. You can record your results after the test.</p>
                {nbtOfficialLink(testDate.registration_link) && <a href={nbtOfficialLink(testDate.registration_link)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                    Open the official NBT website →
                  </a>}
              </div>}
          </div>}
      </CardContent>
    </Card>;
}
export default function NBTScheduler({
  userEmail, userId,
  isAdmin
}) {
  const [testDates, setTestDates] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError]=useState(false);const [plannerError,setPlannerError]=useState(false);const [verifiedFor,setVerifiedFor]=useState(null);const loadSequence=useRef(0);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDate, setNewDate] = useState({
    test_date: '',
    test_time: '',
    venue: '',
    city: '',
    province: '',
    registration_deadline: '',
    registration_link: '',
    available_slots: ''
  });
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('upcoming');
  const load = useCallback(async () => {
    const sequence=++loadSequence.current;setLoading(true);setLoadError(false);setPlannerError(false);setVerifiedFor(null);setRegistrations([]);
    try{
      const {data,error}=await supabase.from('nbt_test_dates').select(DATE_FIELDS).eq('is_active',true).order('test_date',{ascending:true}).limit(200).retry(false);
      if(error)throw error;if(sequence!==loadSequence.current)return;setTestDates(data||[]);
    }catch{if(sequence===loadSequence.current){setTestDates([]);setLoadError(true);}}
    if(userId&&sequence===loadSequence.current){
      try{await verifiedIdentity(userId);const {data,error}=await supabase.from('nbt_registrations').select(REG_FIELDS).eq('student_id',userId).limit(200).retry(false);if(error)throw error;if(sequence!==loadSequence.current)return;setRegistrations((data||[]).filter(r=>r.student_id===userId));setVerifiedFor(userId);}
      catch{if(sequence===loadSequence.current)setPlannerError(true);}
    }
    if(sequence===loadSequence.current)setLoading(false);
  },[userId]);
  useEffect(()=>{load();return()=>{loadSequence.current++;};},[load]);
  const handleAddDate = async () => {
    if (!newDate.test_date || !newDate.venue || !newDate.city || (newDate.registration_link && !nbtOfficialLink(newDate.registration_link)) || (newDate.registration_deadline && newDate.registration_deadline>newDate.test_date)) {
      toast.error('Enter a date, venue, city and valid official NBT link/deadline.');
      return;
    }
    setSaving(true);
    try {
      const {
        error
      } = await supabase.from('nbt_test_dates').insert({
        test_date: newDate.test_date,
        test_time: newDate.test_time || null,
        venue: newDate.venue,
        city: newDate.city,
        province: newDate.province || null,
        registration_deadline: newDate.registration_deadline || null,
        registration_link: newDate.registration_link || null,
        available_slots: newDate.available_slots ? Number(newDate.available_slots) : null,
        tests_available: ['AQL', 'MAT'],
        is_active: true,
        created_at: new Date().toISOString()
      });
      if (error) throw error;
      toast.success('Test date added successfully');
      setShowAddForm(false);
      setNewDate({
        test_date: '',
        test_time: '',
        venue: '',
        city: '',
        province: '',
        registration_deadline: '',
        registration_link: '',
        available_slots: ''
      });
      load();
    } catch (err) {
      console.error('Error adding test date:', err);
      toast.error(`Failed to add: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };
  const today = southAfricanDate();
  const displayed = testDates.filter(d => {
    const isPast = d.test_date < today;
    if (filter === 'upcoming') return !isPast;
    if (filter === 'past') return isPast;
    return true;
  });
  if (loading) {
    return <div className="flex justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
      </div>;
  }
  return <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="font-playfair font-semibold text-base flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary" /> NBT Test Schedule
          </h3>
          <p className="text-xs text-muted-foreground">View official dates, save your plan, and record results. Bookings happen on the NBT website.</p>
        </div>
        {isAdmin && <Button size="sm" className="gap-1.5 h-8 text-xs" onClick={() => setShowAddForm(s => !s)}>
            <Plus className="w-3.5 h-3.5" /> Add Test Date
          </Button>}
      </div>

      <p className="text-xs leading-5 text-muted-foreground">The 2027 intake calendar includes tests written during 2026 and January 2027. Venues, seats and institutional deadlines vary; confirm with NBT and your university before booking. Dates use South African time.</p>
      <div className="flex gap-1.5">
        {['upcoming', 'past', 'all'].map(f => <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1 rounded-full text-xs font-medium transition-all capitalize ${filter === f ? 'bg-primary text-white' : 'bg-muted text-muted-foreground hover:bg-muted/70'}`}>
            {f}
          </button>)}
      </div>

      {}
      {isAdmin && showAddForm && <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm">Add New NBT Test Date</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 pb-4">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-muted-foreground">Test Date *</label>
                <Input type="date" value={newDate.test_date} onChange={e => setNewDate(p => ({
              ...p,
              test_date: e.target.value
            }))} className="h-8 text-xs" />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Test Time</label>
                <Input placeholder="08:00" value={newDate.test_time} onChange={e => setNewDate(p => ({
              ...p,
              test_time: e.target.value
            }))} className="h-8 text-xs" />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Venue *</label>
                <Input placeholder="e.g. UCT Upper Campus" value={newDate.venue} onChange={e => setNewDate(p => ({
              ...p,
              venue: e.target.value
            }))} className="h-8 text-xs" />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">City *</label>
                <Input placeholder="e.g. Cape Town" value={newDate.city} onChange={e => setNewDate(p => ({
              ...p,
              city: e.target.value
            }))} className="h-8 text-xs" />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Registration Deadline</label>
                <Input type="date" value={newDate.registration_deadline} onChange={e => setNewDate(p => ({
              ...p,
              registration_deadline: e.target.value
            }))} className="h-8 text-xs" />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Available Slots</label>
                <Input type="number" placeholder="e.g. 200" value={newDate.available_slots} onChange={e => setNewDate(p => ({
              ...p,
              available_slots: e.target.value
            }))} className="h-8 text-xs" />
              </div>
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground">Registration Link</label>
              <Input placeholder="https://nbt.ac.za/..." value={newDate.registration_link} onChange={e => setNewDate(p => ({
            ...p,
            registration_link: e.target.value
          }))} className="h-8 text-xs" />
            </div>
            <div className="flex gap-2">
              <Button size="sm" className="flex-1 h-8 text-xs" disabled={!newDate.test_date || !newDate.venue || !newDate.city || saving} onClick={handleAddDate}>
                {saving ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                {saving ? 'Adding...' : 'Add Date'}
              </Button>
              <Button size="sm" variant="outline" className="flex-1 h-8 text-xs" onClick={() => setShowAddForm(false)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>}

      {plannerError&&<div role="alert" className="text-sm p-2 border rounded">Your personal planner could not be verified. Date saves and results are paused. <Button size="sm" variant="outline" onClick={load}>Retry planner</Button></div>}
      {loadError?<div role="alert" className="text-sm p-2 border rounded">NBT dates could not be loaded. <Button size="sm" variant="outline" onClick={load}>Retry dates</Button></div>:displayed.length === 0 ? <div className="text-center py-10 border rounded-xl text-muted-foreground">
          <Calendar className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm">{filter === 'upcoming' ? 'No upcoming NBT test dates available.' : 'No test dates found.'}</p>
          {isAdmin && <p className="text-xs mt-1">Click "Add Test Date" to add one.</p>}
        </div> : <div className="space-y-3">
          {displayed.map(td => <TestDateCard key={td.id} testDate={td} registration={verifiedFor===userId?registrations.find(r => r.nbt_test_date_id === td.id) || null:null} onRefresh={load} userEmail={userEmail} userId={userId} plannerVerified={!!userId&&verifiedFor===userId&&!plannerError} />)}
        </div>}
    </div>;
}
