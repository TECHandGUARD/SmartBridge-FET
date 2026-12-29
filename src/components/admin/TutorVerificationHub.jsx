import TutorLegalEvidence from '@/components/admin/TutorLegalEvidence';
import TutorApplicationDetails from '@/components/admin/TutorApplicationDetails';
import {REGISTRATION_ACCOUNT_FIELDS,REGISTRATION_TUTOR_FIELDS,tutorApplication} from '@/lib/tutor-application';
import { approveAccount,dispatchNotifications } from '@/lib/action-notifications';

// ============================================================
// Helper Functions
// ============================================================
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { CheckCircle, Clock, Shield, RefreshCw, AlertTriangle, User, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
function timeSince(dateStr) {
  if (!dateStr) return 'Just now';
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}
export default function TutorVerificationHub() {
  const [pendingProfiles, setPendingProfiles] = useState([]);
  const [accounts,setAccounts]=useState([]);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [legalReady,setLegalReady]=useState({});
  const onLegalReady=(id,ready)=>setLegalReady(prev=>({...prev,[id]:ready}));
  const [processing, setProcessing] = useState(null);
  const [decision,setDecision]=useState(null),[reason,setReason]=useState('');
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const loadData = useCallback(async () => {
    setLoading(true);setLegalReady({});
    try {
      const {
        data: allProfiles,
        error: profilesError
      } = await supabase.from('tutor_profiles').select(REGISTRATION_TUTOR_FIELDS).order('created_at', {
        ascending: false
      });
      if (profilesError) throw profilesError;
      const {
        data: allUsers,
        error: usersError
      } = await supabase.from('users').select(REGISTRATION_ACCOUNT_FIELDS).order('created_at', {
        ascending: false
      });
      if (usersError) throw usersError;
      const pendingIds=new Set((allUsers||[]).filter(u=>u.role==='tutor_pending').map(u=>u.id));
      const unverifiedProfiles = (allProfiles || []).filter(t => !t.is_verified&&pendingIds.has(t.user_id));
      const profileIds = new Set((allProfiles || []).map(p => p.user_id));
      const orphanedPending = (allUsers || []).filter(u => u.role === 'tutor_pending' && !profileIds.has(u.id));
      setAccounts(allUsers||[]);
      setPendingProfiles(unverifiedProfiles);
      setPendingUsers(orphanedPending);
      setLastRefresh(new Date());
    } catch (error) {
      console.error('Error loading tutor data:', error);
      toast.error('Failed to load pending tutors');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 30000);
    return () => clearInterval(interval);
  }, [loadData]);
  const handleVerify = async tutor => {
    setProcessing(tutor.id);
    try {
      const account=accounts.find(u=>u.id===tutor.user_id);
      const details=tutorApplication(account,tutor);
      if(!details.canApprove||!legalReady[account?.id]) throw new Error('Application credentials or account link are incomplete.');
      const result = await approveAccount(account.id, details.category);
      toast.success(`Tutor approved. ${result.email.status === 'accepted' ? 'Email accepted by the provider.' : 'Email queued; delivery needs attention.'}`);
      setPendingProfiles(prev => prev.filter(t => t.id !== tutor.id));
    } catch (error) {
      console.error('Verification error:', error);
      toast.error('Failed to verify tutor');
    } finally {
      setProcessing(null);
    }
  };
  const review=async()=>{
    if(!decision||reason.trim().length<5||reason.trim().length>300)return;
    setProcessing(decision.id);
    try{
      const {data,error}=await supabase.rpc('review_pending_tutor',{target_id:decision.id,action:decision.action,reason:reason.trim(),expected_updated_at:decision.updatedAt});
      if(error)throw Error(error.message||'Decision unavailable; refresh before deciding.');
      if(data?.user_id!==decision.id||!data.decision_id||data.outcome!==(decision.action==='reject'?'rejected':'profile_recovered'))throw Error('Decision could not be confirmed');
      const email=data.notification_id?await dispatchNotifications([data.notification_id]):null;
      toast.success(data.outcome==='rejected'?'Application rejected. '+(email?.status==='accepted'?'Email accepted by provider.':'Email queued; delivery needs attention.'):'Exact linked pending profile recovered; approval is still required.');
      setDecision(null);setReason('');await loadData();
    }catch(error){toast.error(error.message||'Decision unavailable');}
    finally{setProcessing(null);}
  };
  const selectDecision=(id,action)=>{const selected=accounts.find(a=>a.id===id);if(!selected?.updated_at){toast.error('Application version unavailable; refresh before deciding.');return;}setDecision({id,action,updatedAt:selected.updated_at});setReason('');};
  const totalPending = pendingProfiles.length + pendingUsers.length;
  if (loading) {
    return <div className="flex items-center justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>;
  }
  return <div className="min-w-0 max-w-full space-y-4 [overflow-wrap:anywhere]">

      {}
      <div className={`rounded-xl p-[12px] border-2 flex flex-wrap items-center gap-4 ${totalPending > 0 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
        <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${totalPending > 0 ? 'bg-red-100' : 'bg-green-100'}`}>
          {totalPending > 0 ? <AlertTriangle className="w-6 h-6 text-red-600" /> : <CheckCircle className="w-6 h-6 text-green-600" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className={`font-semibold ${totalPending > 0 ? 'text-red-800' : 'text-green-800'}`}>
            {totalPending > 0 ? `${totalPending} tutor${totalPending > 1 ? 's' : ''} awaiting review` : 'All tutors reviewed — queue is clear!'}
          </p>
          <div className="flex gap-3 mt-1 flex-wrap text-xs">
            {pendingProfiles.length > 0 && <span className="text-red-700">• {pendingProfiles.length} profile{pendingProfiles.length > 1 ? 's' : ''} pending verification</span>}
            {pendingUsers.length > 0 && <span className="text-orange-700">• {pendingUsers.length} user{pendingUsers.length > 1 ? 's' : ''} stuck as tutor_pending (no profile yet)</span>}
            {totalPending === 0 && <span className="text-green-700">Last checked: {lastRefresh.toLocaleTimeString('en-ZA')}</span>}
          </div>
        </div>
        <Button size="sm" variant="outline" className="gap-1.5 min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] text-xs" onClick={loadData}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {}
      {pendingUsers.length > 0 && <Card className="border-orange-200">
          <CardHeader className="min-w-0 px-[8px] sm:px-6 pb-3">
            <CardTitle className="font-playfair text-base flex items-center gap-2">
              <User className="w-4 h-4 text-orange-600" />
              Stuck Accounts — No Profile Submitted
              <Badge className="bg-orange-100 text-orange-700 text-xs">{pendingUsers.length}</Badge>
            </CardTitle>
            <p className="text-xs text-muted-foreground">These users have role <code className="bg-muted px-1 rounded">tutor_pending</code> but haven't completed their profile form. An exact linked profile is required; these records cannot be approved until the exact account profile has been recovered.</p>
          </CardHeader>
          <CardContent className="min-w-0 px-[8px] sm:px-6">
            <div className="space-y-2">
              {pendingUsers.map(u => <div key={u.id} className="flex flex-wrap items-center gap-3 p-[12px] rounded-xl border border-orange-200 bg-orange-50/40">
                  <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center text-orange-700 font-bold text-base flex-shrink-0">
                    {u.full_name?.[0] || '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{u.full_name || '(No name)'}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                    <TutorApplicationDetails account={u} profile={null}/>
                    <Button type="button" variant="outline" className="min-h-[44px] h-auto whitespace-normal [overflow-wrap:anywhere] max-w-full" disabled={!!processing} onClick={()=>selectDecision(u.id,'recover_profile')}>Recover exact pending profile</Button>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <Badge variant="outline" className="text-xs border-orange-300 text-orange-700">tutor_pending</Badge>
                    <p className="text-xs text-muted-foreground mt-0.5">{timeSince(u.created_at)}</p>
                  </div>

                </div>)}
            </div>
          </CardContent>
        </Card>}

      {}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="font-playfair flex flex-wrap items-center gap-2">
              <Shield className="w-5 h-5 text-primary" /> Pending Tutor Verification
            </CardTitle>
            <div className="flex items-center gap-2">
              <Badge className={pendingProfiles.length > 0 ? 'bg-red-100 text-red-700 animate-pulse' : 'bg-green-100 text-green-700'}>
                {pendingProfiles.length} pending
              </Badge>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Auto-refreshes every 30s · Last: {lastRefresh.toLocaleTimeString('en-ZA')}
          </p>
        </CardHeader>
        <CardContent className="min-w-0 px-[8px] sm:px-6">

          {}
          <div className="mb-4 bg-amber-50 border border-amber-200 rounded-xl p-[12px]">
            <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5 mb-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Add / Fix Missing Tutor Profile
            </p>
            <p className="text-xs text-amber-700">Only an exact pending account can be recovered; email-only and potentially duplicate records require separate review. Recovery never approves the tutor.</p>
            <p className="text-xs text-amber-700 mt-2">Reject a pending application with a recorded reason. The account and profile are retained; the applicant can correct and resubmit.</p>
            {decision&&<section className="mt-3 space-y-2 rounded border bg-card p-[8px]" aria-label="Confirm tutor decision">
             <p>{decision.action==='reject'?'Reject application and allow a corrected resubmission':'Recover missing exact linked pending profile'}: {accounts.find(a=>a.id===decision.id)?.full_name}</p>
             <label className="block">Decision reason<Textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={300} /></label>
             <div className="flex flex-wrap gap-2"><Button type="button" className="min-h-[44px] h-auto whitespace-normal max-w-full [overflow-wrap:anywhere]" disabled={!!processing||reason.trim().length<5} onClick={review}>Confirm pending tutor decision</Button><Button type="button" variant="outline" disabled={!!processing} onClick={()=>setDecision(null)}>Cancel</Button></div>
            </section>}
          </div>

          {loading && pendingProfiles.length === 0 ? <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div> : pendingProfiles.length === 0 ? <div className="text-center py-8">
              <CheckCircle className="w-10 h-10 text-green-500 mx-auto mb-2" />
              <p className="font-medium text-sm">No profiles awaiting verification.</p>
            </div> : <div className="space-y-3">
              {pendingProfiles.map(tutor => {
            const account=accounts.find(u=>u.id===tutor.user_id);
            const details=tutorApplication(account,tutor);
            const isLoading = processing === tutor.id;
            return <div key={tutor.id} className="border-2 border-amber-200 bg-amber-50/40 rounded-xl p-[12px]">
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-lg flex-shrink-0">
                        {tutor.full_name?.[0] || 'T'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm">{tutor.full_name || '(No name)'}</p>
                          <Badge variant="outline" className="min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] text-xs">{details.label}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">{tutor.user_email}</p>
                        <div className="mt-2 space-y-1.5">
                          <TutorApplicationDetails account={account} profile={tutor}/>
                          {account&&<TutorLegalEvidence key={account.id} account={account} onReady={onLegalReady}/>}
                          {tutor.qualifications && Array.isArray(tutor.qualifications) && <div className="flex items-start gap-2">
                              <span className="text-xs font-medium flex-shrink-0">Credentials:</span>
                              <span className="text-xs text-muted-foreground">{tutor.qualifications.join(', ')}</span>
                            </div>}
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="w-3 h-3" />
                            Registered: {timeSince(tutor.created_at)}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <Button type="button" variant="outline" className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[8px]" disabled={!!processing||!account} onClick={()=>selectDecision(account.id,'reject')}>Reject pending application</Button>

                      <Button size="sm" className="flex-1 min-w-0 max-w-full min-h-[44px] h-auto whitespace-normal [overflow-wrap:anywhere] px-[8px] text-xs gap-1 bg-green-600 hover:bg-green-700 text-white" disabled={!!processing||!details.canApprove||!legalReady[account?.id]} onClick={() => handleVerify(tutor)}>
                        {isLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                        Approve profile &amp; notify
                      </Button>
                    </div>
                  </div>;
          })}
            </div>}
        </CardContent>
      </Card>
    </div>;
}
