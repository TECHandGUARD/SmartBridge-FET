import ClassroomSafetySupport from '@/components/safety/ClassroomSafetySupport';
import {BOOKING_UI_FIELDS,bookingRows} from '@/lib/booking-projections';
import MoneyRequestActions, {useMoneyRequestStatuses,MoneyRequestAvailability} from '@/components/finance/MoneyRequestActions';
import { bookingClassroomState, bookingDateInSouthAfrica, internalClassroomLink } from '@/lib/booking-session';
import { Link } from 'react-router-dom';
import BookingPaymentStatus from '@/components/tutor/BookingPaymentStatus';
import BookingLearnerChoice from '@/components/parent/BookingLearnerChoice';
import SponsorshipChoice from '@/components/student/SponsorshipChoice';
import { tutorRate, rateLabel, bookingEstimate } from '@/lib/tutor-pricing';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { bookingRequest as prepareRequest } from '@/lib/booking-request';
import { createBooking, cancelBooking, payForBooking, arrangeIntroduction } from '@/lib/bookings';
import React, { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/lib/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar, Clock, Plus, Loader2, XCircle, ExternalLink, Star, BookOpen } from 'lucide-react';
import { toast } from 'sonner';
import TutorReviewModal from '@/components/student/TutorReviewModal';

const SUBJECT_OPTIONS = ['Mathematics', 'Physical Sciences', 'Life Sciences', 'Accounting', 'Economics', 'History', 'Geography', 'Business Studies'];

const STATUS_STYLES = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  completed: 'bg-blue-50 text-blue-700 border-blue-200',
};

export default function Bookings(){const {user}=useAuth();return <BookingWorkspace key={(user?.id||"signed-out")+":"+(user?.role||"")} user={user}/>;}
function BookingWorkspace({user}) {
  const [cancelId, setCancelId] = useState(null);
  const [cancelMessage, setCancelMessage] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [bookings, setBookings] = useState([]);
  const financeRequest = useMoneyRequestStatuses(bookings, user?.id);
  const [tutors, setTutors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [haveBookings, setHaveBookings] = useState(false);
  const [bookingLoadFailed, setBookingLoadFailed] = useState(false);
  const [directoryFailed, setDirectoryFailed] = useState(false);
  const bookingFetchVersion = useRef(0);
  const bookingFetchLock=useRef(false);
  const bookingRefreshPending=useRef(false);
  const mounted=useRef(true);
  const [now, setNow] = useState(Date.now);
  const [showForm, setShowForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [reviewTarget, setReviewTarget] = useState(null);

  const [form, setForm] = useState({
    tutor_profile_id: '',
    subject: 'Mathematics',
    date: '',
    time: '14:00',
    duration_hours: '1',
    message: '', learner_id: '', is_intro: false, sponsorship_allocation_id: ''
  });

  useEffect(() => {
    mounted.current=true;
    if (!user?.id) return;
    fetchBookingDashboardData();
    const visibleRefresh=()=>{if(document.visibilityState==='visible'){setNow(Date.now());void fetchBookingDashboardData(true);}};
    const timer=setInterval(visibleRefresh,15000);
    document.addEventListener('visibilitychange',visibleRefresh);
    window.addEventListener('focus',visibleRefresh);
    // Student scope only; parent bookings follow approved server links and
    // visible polling rather than consuming a broad subscription of private rows.
    const channel=user.role==='student'?supabase.channel('live_booking_mutations:'+user.id)
      .on('postgres_changes',{event:'*',schema:'public',table:'tutor_bookings',filter:'student_id=eq.'+user.id},visibleRefresh).subscribe():null;
    return()=>{mounted.current=false;++bookingFetchVersion.current;bookingRefreshPending.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',visibleRefresh);window.removeEventListener('focus',visibleRefresh);if(channel)supabase.removeChannel(channel);};
  },[user?.id,user?.role]);

  const fetchBookingDashboardData=async(quiet=false)=>{
    if(!user?.id||!mounted.current)return;
    if(bookingFetchLock.current){if(!quiet)bookingRefreshPending.current=true;return;}
    bookingFetchLock.current=true;
    const version=++bookingFetchVersion.current;
    if(!quiet)setLoading(true);
    try{
      const request=user.role==='parent'?supabase.from('tutor_bookings').select(BOOKING_UI_FIELDS):supabase.from('tutor_bookings').select(BOOKING_UI_FIELDS).eq('student_id',user.id);
      const [bookingsQuery,tutorsQuery]=await Promise.all([
        request.order('created_at',{ascending:false}).order('id').abortSignal(AbortSignal.timeout(12000)).retry(false),
        quiet?Promise.resolve(null):supabase.from('tutor_directory').select('id,user_id,full_name,subjects,hourly_rate,subject_rates,is_verified,offers_free_intro').eq('is_verified',true).abortSignal(AbortSignal.timeout(12000)).retry(false)
      ]);
      if(!mounted.current||version!==bookingFetchVersion.current)return;
      try{if(bookingsQuery.error)throw bookingsQuery.error;setBookings(bookingRows(bookingsQuery.data,user.id,user.role));setHaveBookings(true);setBookingLoadFailed(false);}catch{setBookingLoadFailed(true);}
      if(tutorsQuery){setDirectoryFailed(Boolean(tutorsQuery.error)||!Array.isArray(tutorsQuery.data));setTutors(tutorsQuery.error||!Array.isArray(tutorsQuery.data)?[]:tutorsQuery.data);}
    }catch{if(mounted.current&&version===bookingFetchVersion.current){setBookingLoadFailed(true);if(!quiet)setDirectoryFailed(true);}}
    finally{bookingFetchLock.current=false;if(mounted.current&&version===bookingFetchVersion.current){setLoading(false);if(bookingRefreshPending.current){bookingRefreshPending.current=false;void fetchBookingDashboardData();}}}
  };

  const bookingRequest = useRef(null);
  const selectedTutor = tutors.find(t => t.id === form.tutor_profile_id);
  const estimatedCost = bookingEstimate(selectedTutor, form);

  const handleCreateBooking = async () => {
    if (isSaving) return;
    if (!selectedTutor?.user_id || !form.date || (user.role === 'parent' && !form.learner_id)) {
      toast.error('Choose a tutor and session date.');
      return;
    }
    try {
      setIsSaving(true);
      bookingRequest.current = prepareRequest(bookingRequest.current, selectedTutor, form);
      const result = await createBooking(selectedTutor, form, bookingRequest.current.id);
      if (result.redirecting) return;
      bookingRequest.current = null;

      toast.success('Booking request sent. Your tutor will confirm shortly.');
      setForm({ tutor_profile_id: '', subject: 'Mathematics', date: '', time: '14:00', duration_hours: '1', message: '', learner_id: '', is_intro: false, sponsorship_allocation_id: '' });
      setShowForm(false);
      await fetchBookingDashboardData();
    } catch (err) {
      toast.error(err.message || 'Could not send your booking. Please retry.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelBooking = id => { setCancelId(id); setCancelMessage(''); };
  const confirmCancellation = async () => {
    setCancelling(true);
    try {
      const result = await cancelBooking(cancelId, cancelMessage);
      toast.success(result.refund_eligibility === 'full_booking_refund' ? 'Cancelled. A paid booking refund is eligible; settlement is separate.' : 'Cancelled. Any paid refund will be reviewed under the policy and applicable law.');
      if (result.email.status !== 'accepted') toast.info('The tutor has an in-app notice. Email is queued and needs delivery attention.');
      setCancelId(null);
      await fetchBookingDashboardData();
    } catch (err) { toast.error(err.message || 'Could not cancel.'); }
    finally { setCancelling(false); }
  };
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-2 select-none">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        <span className="text-xs font-bold text-slate-400 uppercase tracking-widest animate-pulse">Loading your bookings…</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8 font-sans select-none antialiased">
      <Dialog open={Boolean(cancelId)} onOpenChange={open => { if (!open && !cancelling) setCancelId(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Cancel your tutoring booking</DialogTitle></DialogHeader>
          <p className="text-sm">A paid booking is eligible for a full booking-fee refund when cancelled at least 24 hours before the session (South Africa time). Later cancellations require review, including your statutory rights. This does not refund a subscription.</p>
          <Label htmlFor="cancellation-message">Message to your tutor</Label>
          <Textarea id="cancellation-message" value={cancelMessage} onChange={e => setCancelMessage(e.target.value)} maxLength={2000} placeholder="Tell the tutor you are cancelling so they can rearrange their day." />
          <p className="text-xs">Your written message will be recorded and shared with the tutor. Minimum 10 characters.</p>
          <Button onClick={confirmCancellation} disabled={cancelling || cancelMessage.trim().length < 10}>{cancelling ? 'Cancelling…' : 'Confirm cancellation and notify tutor'}</Button>
        </DialogContent>
      </Dialog>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">

        {/* Dashboard Title Header Block */}
        <div className="flex items-center justify-between bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex-wrap gap-4">
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">My Lesson Registrations</h1>
            <p className="text-xs font-medium text-slate-400 mt-0.5">Book a tutor, check your session time and join your classroom.</p>
          </div>
          <Button type="button" onClick={() => setShowForm(!showForm)} className="h-9 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md gap-1.5 rounded-xl">
            <Plus className="w-4 h-4" /> Schedule New Session
          </Button>
        </div>

        {new URLSearchParams(window.location.search).has('payment') && <p role="status" className="rounded-lg border p-3 text-sm">Returning from checkout does not confirm payment. The verified payment status below updates automatically. Cancelled or failed payments can be retried while the reservation is active.</p>}
        {/* Booking Creation Accordion Form Panel Wrapper */}
        {showForm && !directoryFailed && (
          <Card className="border-slate-200 shadow-xl bg-white overflow-hidden">
<BookingLearnerChoice user={user} value={form.learner_id} onChange={value=>setForm(f=>({...f,learner_id:value}))} />
            <CardHeader className="pb-3 border-b border-slate-50 bg-slate-50/50">
              <CardTitle className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-blue-600" /> Request a tutoring session
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {/* Tutor Dropdown Node */}
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Tutor *</Label>
                  <Select value={form.tutor_profile_id} onValueChange={v => setForm({ ...form, tutor_profile_id: v, subject: tutors.find(t => t.id === v)?.subjects?.[0] || '', is_intro: false, sponsorship_allocation_id: '', duration_hours: '1' })}>
                    <SelectTrigger aria-label="Tutor" className="text-sm h-11 bg-white border-slate-200">
                      <SelectValue placeholder="Select a verified tutor..." />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {tutors.map(t => (
                        <SelectItem key={t.id} value={t.id} className="text-xs font-medium">
                          {t.full_name} ({rateLabel(tutorRate(t))})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedTutor && (
                    <p className="text-[10px] text-slate-400 font-semibold leading-none pl-0.5 mt-1.5">
                      ✓ Subjects: {selectedTutor.subjects?.join(', ')}
                    </p>
                  )}
                </div>

                {/* Subject Option Node */}
                <div className="space-y-1">
                  <Label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Curriculum Subject *</Label>
                  <Select value={form.subject} onValueChange={v => setForm({ ...form, subject: v })}>
                    <SelectTrigger className="text-xs h-8 bg-white border-slate-200">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {(selectedTutor?.subjects || SUBJECT_OPTIONS).map(s => (
                        <SelectItem key={s} value={s} className="text-xs font-medium">{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Duration Node */}
                <div className="space-y-1">
                  <Label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Session Interval</Label>
                  <Select disabled={form.is_intro} value={form.duration_hours} onValueChange={v => setForm({ ...form, duration_hours: v })}>
                    <SelectTrigger className="text-xs h-8 bg-white border-slate-200">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {(form.is_intro ? ['0.5'] : ['0.5', '1', '1.5', '2', '3', '4']).map(h => (
                        <SelectItem key={h} value={h} className="text-xs font-medium">
                          {h} Hour{parseFloat(h) !== 1 ? 's' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Date Node */}
                <div className="space-y-1">
                  <Label htmlFor="booking-date" className="text-xs font-semibold text-slate-600">Session date *</Label>
                  <Input
                    id="booking-date" type="date"
                    value={form.date}
                    onChange={e => setForm({ ...form, date: e.target.value })}
                    min={bookingDateInSouthAfrica(now)}
                    className="text-base h-11 bg-white border-slate-200 cursor-pointer"
                  />
                </div>

                {/* Time Node */}
                <div className="space-y-1">
                  <Label htmlFor="booking-time" className="text-xs font-semibold text-slate-600">Start time (SAST)</Label>
                  <Input
                    id="booking-time" type="time"
                    value={form.time}
                    onChange={e => setForm({ ...form, time: e.target.value })}
                    className="text-base h-11 bg-white border-slate-200 cursor-pointer"
                  />
                </div>

                {/* Message Node */}
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Topics / Notes</Label>
                  <Input
                    placeholder="Specify topics needing attention, e.g., Grade 12 Electrostatics exam problems..."
                    value={form.message}
                    onChange={e => setForm({ ...form, message: e.target.value })}
                    className="text-xs h-8 bg-white border-slate-200"
                  />
                </div>
              </div>

              {user?.role !== 'parent' && <SponsorshipChoice value={form.sponsorship_allocation_id || ""} onChange={v=>setForm(f=>({...f,sponsorship_allocation_id:v}))} disabled={form.is_intro || estimatedCost===0} refreshKey={String(showForm)} />}
              {selectedTutor?.offers_free_intro && <label className="flex items-start gap-3 rounded-xl border p-3 text-sm">
                <input type="checkbox" className="mt-1" checked={form.is_intro} onChange={e => setForm(f => ({...f, is_intro: e.target.checked, duration_hours: e.target.checked ? '0.5' : '1'}))} />
                <span>Free 30-minute introduction<span className="block text-xs text-muted-foreground">One per learner and tutor. Eligibility is checked when you submit.</span></span>
              </label>}
              <p className="text-xs text-muted-foreground">Session times use South African time. Prices and existing booking conflicts are checked when you submit; the tutor confirms your preferred time.</p>
              {selectedTutor && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-blue-700">Estimated cost:</span>
                  <span className="text-sm font-black text-blue-800">{estimatedCost === null ? 'Rate not set' : estimatedCost === 0 ? 'Free' : `R${estimatedCost.toFixed(2)}`}</span>
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => setShowForm(false)}
                  className="text-xs font-semibold text-slate-400 h-8"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  type="button"
                  onClick={handleCreateBooking}
                  disabled={isSaving || !selectedTutor || estimatedCost === null || !form.date || !form.subject}
                  className="h-8 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm gap-1.5 rounded-xl"
                >
                  {isSaving ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Sending...</>
                  ) : (
                    estimatedCost > 0 && !form.sponsorship_allocation_id ? 'Continue to secure payment' : 'Request Booking'
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {showForm && directoryFailed && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          The tutor list couldn’t load. Your existing bookings are separate.
          <Button variant="outline" onClick={() => fetchBookingDashboardData()} className="ml-2 min-h-11">Retry tutor list</Button>
        </div>}
        {bookingLoadFailed && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          {haveBookings ? 'We couldn’t refresh your bookings. The last loaded details are shown below.' : 'We couldn’t load your bookings.'}
          <Button variant="outline" onClick={() => fetchBookingDashboardData()} className="ml-2 min-h-11">Retry bookings</Button>
        </div>}
        <MoneyRequestAvailability request={financeRequest}/>
        <details className="rounded-lg border p-3 mb-3"><summary className="cursor-pointer font-semibold text-sm">Tutoring safety or safeguarding concern?</summary><ClassroomSafetySupport compact/></details>
        {/* Bookings Display Stack Panel Container */}
        {!haveBookings ? null : bookings.length === 0 ? (
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="text-center py-16">
              <Calendar className="w-14 h-14 text-slate-300 mx-auto mb-4" />
              <p className="font-bold text-slate-600 text-base">No active lesson reservations</p>
              <p className="text-xs text-slate-400 mt-1">Discover verified educators and schedule a session</p>
              <Button onClick={() => setShowForm(true)} className="mt-4 h-8 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm gap-1.5 rounded-xl">
                <Plus className="w-3.5 h-3.5" /> Find an Instructor
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => {
              const cleanTime = b.time?.slice(0, 5) || b.time;
              const classroom = bookingClassroomState(b, now);
              const canUseLearnerLink = user?.role !== 'parent';
              const sameTab = internalClassroomLink(b);
              return (
                <Card key={b.id} className="border-slate-200 hover:shadow-md transition-shadow bg-white">
                  <CardContent className="pt-4 pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 font-bold flex-shrink-0">
                        {b.tutor_name?.[0] || 'T'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <p className="font-bold text-sm text-slate-800">{b.tutor_name}</p>
                          <Badge className={`text-[10px] font-bold border ${STATUS_STYLES[b.status] || 'bg-slate-100 text-slate-600'}`}>
                            {b.status}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                          {user.role==='parent'&&b.student_name&&<span className="font-medium">Learner: {b.student_name}</span>}<span className="flex items-center gap-1"><BookOpen className="w-3 h-3" />{b.subject}</span>
                          <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{b.date}</span>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{cleanTime} SAST · {b.duration_hours}h</span>
                          {b.sponsorship_allocation_id && <Badge variant="outline">Sponsored · no learner payment</Badge>}
                          {b.is_intro && <Badge variant="outline">Free introduction</Badge>}
                          {b.amount === 0 && !b.is_intro && <span>Free session</span>}
                          {b.amount > 0 && <span className="flex items-center gap-1 text-blue-600 font-bold">R{b.amount}</span>}
                        </div>
                        <BookingPaymentStatus booking={b} />
                        {!bookingLoadFailed&&<MoneyRequestActions key={user?.id+':'+b.id} booking={b} status={financeRequest.statuses[b.id]} refresh={financeRequest.refresh} viewerId={user?.id}/>}
                        {canUseLearnerLink && classroom.kind === 'early' && <p className="mt-2 text-sm text-slate-700">Classroom opens {classroom.opensLabel}.</p>}
                        {canUseLearnerLink && classroom.kind === 'closed' && <p className="mt-2 text-sm text-slate-700">The classroom has closed.</p>}
                        {canUseLearnerLink && classroom.kind === 'payment' && <p className="mt-2 text-sm text-slate-700">The classroom is available only after payment is verified.</p>}
                        {canUseLearnerLink && classroom.kind === 'unknown' && <p className="mt-2 text-sm text-slate-700">The classroom time is unavailable. Refresh your bookings or contact support.</p>}
                        {canUseLearnerLink && classroom.kind === 'pending' && (Number(b.amount) === 0 || ['paid','test_paid','sponsored'].includes(b.payment_status)) && !b.proposed_date && <p className="mt-2 text-sm text-slate-700">Waiting for your tutor to confirm.</p>}
                        {!canUseLearnerLink && b.status === 'confirmed' && <p className="mt-2 text-sm text-slate-700">The learner joins from their own account.</p>}
                        {b.message && <p className="text-xs text-slate-400 mt-1 italic">"{b.message}"</p>}
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        {b.status === 'pending' && b.amount > 0 && ['pending','failed'].includes(b.payment_status) && <Button size="sm" onClick={()=>payForBooking(b).catch(error=>toast.error(error.message))} disabled={bookingLoadFailed||(!b.hold_expires_at || new Date(b.hold_expires_at)<=new Date())}>Pay R{Number(b.amount).toFixed(2)} securely</Button>}
                        {b.status === 'pending' && b.is_intro && b.proposed_date && <div className="text-sm"><p>Tutor proposes {b.proposed_date} at {b.proposed_time} (South Africa time).</p><Button size="sm" onClick={()=>arrangeIntroduction(b.id,'accept_proposal').then(fetchBookingDashboardData).catch(error=>toast.error(error.message))}>Accept proposed introduction</Button></div>}
                        {canUseLearnerLink && classroom.kind === 'ready' && classroom.link && (
                          <Button asChild size="sm" className="min-h-11 px-4 bg-emerald-700 hover:bg-emerald-800 text-white">
                            {sameTab
                              ? <Link to={sameTab}>Join classroom</Link>
                              : <a href={classroom.link} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-4 h-4" aria-hidden="true" /> Join external session</a>}
                          </Button>
                        )}
                        {b.status === 'completed' && (
                          <Button size="sm" variant="outline" className="text-xs gap-1 h-8" onClick={() => setReviewTarget(b)}>
                            <Star className="w-3.5 h-3.5" /> Review
                          </Button>
                        )}
                        {(b.status === 'pending' || b.status === 'confirmed') && (
                          <Button size="sm" variant="outline" className="text-xs text-red-600 border-red-200 hover:bg-red-50 h-8 gap-1" disabled={bookingLoadFailed} onClick={() => handleCancelBooking(b.id)}>
                            <XCircle className="w-3.5 h-3.5" /> Cancel
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Review Sub-modal injection point */}
      {reviewTarget && (
        <TutorReviewModal
          booking={reviewTarget}
          user={user}
          onClose={() => setReviewTarget(null)}
          onReviewed={fetchBookingDashboardData}
        />
      )}
    </div>
  );
}
