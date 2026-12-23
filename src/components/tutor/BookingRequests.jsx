import { bookingClassroomState, bookingDateInSouthAfrica, bookingSessionLink, hasBookingEnded, internalClassroomLink } from '@/lib/booking-session';
import { Link } from 'react-router-dom';
import BookingActivitySummary from './BookingActivitySummary';
import BookingPaymentStatus, {bookingFundingReady} from './BookingPaymentStatus';
import { cancelBooking, arrangeIntroduction } from '@/lib/bookings';
import { dispatchBookingNotifications } from '@/lib/action-notifications';
import { Shield } from 'lucide-react';
import { isReleaseFeatureEnabled } from '@/lib/release-scope';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CalendarDays, Clock, CheckCircle, XCircle, User, BookOpen, ExternalLink, Search, Loader2, AlertCircle, Bell } from 'lucide-react';
import { toast } from 'sonner';
const STATUS_STYLES = {
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300',
  confirmed: 'bg-green-100 text-green-700 dark:bg-green-950/30 dark:text-green-300',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-300',
  completed: 'bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
};
const ATTENDANCE_STATUS = {
  attended: {
    label: 'Attended',
    color: 'bg-green-100 text-green-700 dark:bg-green-950/30 dark:text-green-300',
    icon: CheckCircle
  },
  no_show_student: {
    label: 'Student No-Show',
    color: 'bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-300',
    icon: XCircle
  },
  no_show_tutor: {
    label: 'Tutor No-Show',
    color: 'bg-orange-100 text-orange-700 dark:bg-orange-950/30 dark:text-orange-300',
    icon: AlertCircle
  },
  late: {
    label: 'Late',
    color: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-950/30 dark:text-yellow-300',
    icon: Clock
  }
};
const formatDateTime = (dateStr, timeStr) => {
  if (!dateStr || !timeStr) return 'Date TBD';
  try {
    const date = new Date(`${dateStr}T${timeStr.length === 5 ? timeStr + ':00' : timeStr}+02:00`);
    return new Intl.DateTimeFormat('en-ZA', { timeZone: 'Africa/Johannesburg', weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date) + ' SAST';
  } catch (e) {
    return `${dateStr} at ${timeStr}`;
  }
};
const hasOverlap = (booking1, booking2) => {
  const start1 = new Date(`${booking1.date}T${booking1.time}`);
  const end1 = new Date(start1.getTime() + booking1.duration_hours * 60 * 60 * 1000);
  const start2 = new Date(`${booking2.date}T${booking2.time}`);
  const end2 = new Date(start2.getTime() + booking2.duration_hours * 60 * 60 * 1000);
  const buffer = 15 * 60 * 1000;
  return start1.getTime() < end2.getTime() + buffer && end1.getTime() > start2.getTime() - buffer;
};
export default function BookingRequests({
  user,
  onBookingUpdate = undefined
}) {
  const [introTimes, setIntroTimes] = useState({});
  const [meetingChoices, setMeetingChoices] = useState({});
  const [bookings, setBookings] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refreshClock = () => setNow(Date.now());
    const timer = window.setInterval(refreshClock, 15000);
    window.addEventListener('focus', refreshClock);
    document.addEventListener('visibilitychange', refreshClock);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshClock);
      document.removeEventListener('visibilitychange', refreshClock);
    };
  }, []);
  const [tutorProfile, setTutorProfile] = useState(null);
  const [processing, setProcessing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBookings, setSelectedBookings] = useState(new Set());
  const [rescheduleRequests, setRescheduleRequests] = useState({});
  const loadData = useCallback(async () => {
    if (!user?.email) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const {
        data: bookingsData,
        error: bookingsError
      } = await supabase.from('tutor_bookings').select('*').eq('tutor_email', user.email).order('created_at', {
        ascending: false
      }).limit(50);
      if (bookingsError) throw bookingsError;
      const {
        data: profileData,
        error: profileError
      } = await supabase.from('users').select('zoom_link, teams_link').eq('id', user.id).maybeSingle();
      if (profileError) throw profileError;
      setBookings(bookingsData || []);
      setTutorProfile(profileData);
      const { data: rescheduleData } = isReleaseFeatureEnabled('bookingReschedule')
        ? await supabase.from('booking_reschedule_requests').select('*').eq('tutor_email', user.email).eq('status', 'pending')
        : { data: [] };
      if (rescheduleData) {
        const requestMap = {};
        rescheduleData.forEach(r => {
          requestMap[r.booking_id] = r;
        });
        setRescheduleRequests(requestMap);
      }
    } catch (err) {
      console.error('Error loading bookings:', err);
      setError('Failed to load booking requests');
      toast.error('Failed to load booking requests');
    } finally {
      setLoading(false);
    }
  }, [user?.email,user?.id]);
  useEffect(() => {
    loadData();
    if (!user?.email) return;
    const channel = supabase.channel('tutor_booking_requests').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'tutor_bookings',
      filter: `tutor_email=eq.${user.email}`
    }, payload => {
      if (payload.eventType === 'INSERT') {
        setBookings(prev => [payload.new, ...prev]);
        toast.info(`New booking request from ${payload.new.student_email}`);
      } else if (payload.eventType === 'UPDATE') {
        setBookings(prev => prev.map(b => b.id === payload.new.id ? payload.new : b));
      }
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.email, loadData]);

  const accept = async booking => {
    if (!bookingFundingReady(booking) || booking.proposed_date) { toast.error('Verified payment or acceptance of the proposed time is required.'); return; }
    setProcessing(booking.id);
    const selectedPlatform = meetingChoices[booking.id] || 'smartbridge';
    const sessionLink = selectedPlatform === 'smartbridge' ? `${window.location.origin}/live-classroom/${booking.id}` : selectedPlatform === 'zoom' ? tutorProfile?.zoom_link : tutorProfile?.teams_link;
    if (!sessionLink) { toast.error('Add your '+selectedPlatform+' meeting link in Live Session Links first.'); setProcessing(null); return; }
    const overlapping = checkOverlap(booking);
    if (overlapping) {
      toast.error(`This time overlaps with another session (${overlapping.time} - ${overlapping.subject})`);
      setProcessing(null);
      return;
    }
    try {
      const { error } = await supabase.from('tutor_bookings').update({
        status: 'confirmed',
        session_link: sessionLink,
        updated_at: new Date().toISOString()
      }).eq('id', booking.id).eq('tutor_id', user.id).eq('status', booking.status).select('id').single();
      if (error) throw error;
      setBookings(prev => prev.map(b => b.id === booking.id ? {
        ...b,
        status: 'confirmed',
        session_link: sessionLink
      } : b));
      await dispatchBookingNotifications(booking.id);
      toast.success(booking.status === 'confirmed' ? 'Classroom updated. Learners can use the updated Join Session link.' : 'Booking confirmed.');
      if (onBookingUpdate) onBookingUpdate();
    } catch (err) {
      console.error('Error accepting booking:', err);
      toast.error('Failed to accept booking');
    } finally {
      setProcessing(null);
    }
  };
  const decline = async (booking, reason = null) => {
    setProcessing(booking.id);
    try {
      const updated = await cancelBooking(booking.id, reason || 'The tutor is cancelling this session and cannot attend. Please contact support about a paid booking refund.');
      setBookings(prev => prev.map(b => b.id === booking.id ? { ...b, ...updated } : b));
      toast.info('Booking declined.');
      if (onBookingUpdate) onBookingUpdate();
    } catch (err) {
      console.error('Error declining booking:', err);
      toast.error('Failed to decline booking');
    } finally {
      setProcessing(null);
    }
  };
  const markComplete = async booking => {
    setProcessing(booking.id);
    try {
      const { data, error } = await supabase.from('tutor_bookings').update({
        status: 'completed',
        updated_at: new Date().toISOString()
      }).eq('id', booking.id).eq('tutor_id', user.id).eq('status', 'confirmed').select('id, status').maybeSingle();
      if (error) throw error;
      if (!data) {
        await loadData();
        toast.info('This booking could not be completed. Check its current status.');
        return;
      }
      setBookings(prev => prev.map(b => b.id === data.id ? { ...b, status: data.status } : b));
      await logActivity('session_completed', booking);
      toast.success('Session marked as completed.');
      if (onBookingUpdate) onBookingUpdate();
    } catch (err) {
      console.error('Error completing session:', err);
      toast.error('Failed to mark session as completed');
    } finally {
      setProcessing(null);
    }
  };
  const markAttendance = async (booking, attendance) => {
    setProcessing(booking.id);
    try {
      const {
        error
      } = await supabase.from('tutor_bookings').update({
        attendance_status: attendance,
        updated_at: new Date().toISOString()
      }).eq('id', booking.id);
      if (error) throw error;
      setBookings(prev => prev.map(b => b.id === booking.id ? {
        ...b,
        attendance_status: attendance
      } : b));
      await logActivity('attendance_marked', booking, {
        attendance
      });
      toast.success(`Marked as ${ATTENDANCE_STATUS[attendance]?.label}`);
      if (onBookingUpdate) onBookingUpdate();
    } catch (err) {
      console.error('Error marking attendance:', err);
      toast.error('Failed to mark attendance');
    } finally {
      setProcessing(null);
    }
  };
  const logActivity = async (eventType, booking, metadata = {}) => {
    try {
      await supabase.from('activity_log').insert({
        event_type: eventType,
        user_email: user.email,
        user_id: user.id || null,
        description: `${eventType.replace(/_/g, ' ')}: ${booking.subject} with ${booking.student_email}`,
        metadata: {
          booking_id: booking.id,
          student_email: booking.student_email,
          subject: booking.subject,
          date: booking.date,
          time: booking.time,
          ...metadata
        }
      });
    } catch (err) {
      console.warn('Activity log error:', err);
    }
  };
  const checkOverlap = newBooking => {
    const otherBookings = bookings.filter(b => b.id !== newBooking.id && b.status === 'confirmed' && b.date === newBooking.date);
    for (const existing of otherBookings) {
      if (hasOverlap(newBooking, existing)) {
        return existing;
      }
    }
    return null;
  };
  const batchAccept = async () => {
    const pendingSelected = Array.from(selectedBookings).filter(id => bookings.find(b => b.id === id && b.status === 'pending'));
    if (pendingSelected.length === 0) {
      toast.error('No pending bookings selected');
      return;
    }
    let accepted = 0;
    let failed = 0;
    for (const id of pendingSelected) {
      const booking = bookings.find(b => b.id === id);
      if (booking) {
        try {
          await accept(booking);
          accepted++;
        } catch {
          failed++;
        }
      }
    }
    setSelectedBookings(new Set());
    toast.success(`${accepted} bookings accepted${failed > 0 ? `, ${failed} failed` : ''}`);
  };
  const acceptReschedule = async (booking, request) => {
    setProcessing(booking.id);
    try {
      const {
        error
      } = await supabase.from('tutor_bookings').update({
        date: request.requested_date,
        time: request.requested_time,
        updated_at: new Date().toISOString()
      }).eq('id', booking.id);
      if (error) throw error;
      await supabase.from('booking_reschedule_requests').update({
        status: 'accepted'
      }).eq('id', request.id);
      setBookings(prev => prev.map(b => b.id === booking.id ? {
        ...b,
        date: request.requested_date,
        time: request.requested_time
      } : b));
      setRescheduleRequests(prev => {
        const newMap = {
          ...prev
        };
        delete newMap[booking.id];
        return newMap;
      });
      await logActivity('reschedule_accepted', booking, {
        old_date: booking.date,
        old_time: booking.time,
        new_date: request.requested_date,
        new_time: request.requested_time
      });
      toast.success('Reschedule accepted!');
      if (onBookingUpdate) onBookingUpdate();
    } catch (err) {
      console.error('Error accepting reschedule:', err);
      toast.error('Failed to accept reschedule');
    } finally {
      setProcessing(null);
    }
  };
  const declineReschedule = async (booking, request) => {
    setProcessing(booking.id);
    try {
      await supabase.from('booking_reschedule_requests').update({
        status: 'declined'
      }).eq('id', request.id);
      setRescheduleRequests(prev => {
        const newMap = {
          ...prev
        };
        delete newMap[booking.id];
        return newMap;
      });
      toast.info('Reschedule declined.');
      if (onBookingUpdate) onBookingUpdate();
    } catch (err) {
      console.error('Error declining reschedule:', err);
      toast.error('Failed to decline reschedule');
    } finally {
      setProcessing(null);
    }
  };
  const toggleSelect = id => {
    const newSet = new Set(selectedBookings);
    if (newSet.has(id)) newSet.delete(id);else newSet.add(id);
    setSelectedBookings(newSet);
  };
  const filteredBookings = useMemo(() => {
    let filtered = bookings;
    if (filter !== 'all') {
      filtered = filtered.filter(b => b.status === filter);
    }
    if (searchTerm) {
      filtered = filtered.filter(b => b.student_email.toLowerCase().includes(searchTerm.toLowerCase()) || b.subject.toLowerCase().includes(searchTerm.toLowerCase()));
    }
    return filtered;
  }, [bookings, filter, searchTerm]);
  const sessionLink = tutorProfile?.zoom_link || tutorProfile?.teams_link || null;
  const pendingCount = bookings.filter(b => b.status === 'pending').length;
  if (loading) {
    return <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="font-playfair text-lg flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-primary" /> Booking Requests
          </CardTitle>
        </CardHeader>
        <CardContent className="flex justify-center py-8">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
        </CardContent>
      </Card>;
  }
  if (error) {
    return <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="font-playfair text-lg flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-primary" /> Booking Requests
          </CardTitle>
        </CardHeader>
        <CardContent className="py-8 text-center">
          <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={loadData}>Retry</Button>
        </CardContent>
      </Card>;
  }
  return <div className="space-y-4"><BookingActivitySummary bookings={bookings} /><Card className="border-border">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="font-playfair text-lg flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-primary" /> Booking Requests
            {pendingCount > 0 && <Badge className="bg-red-100 text-red-700 animate-pulse text-xs ml-1 dark:bg-red-950/30 dark:text-red-300">
                {pendingCount} pending
              </Badge>}
          </CardTitle>
          <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1">
            <Shield className="w-3 h-3 text-green-500" /> Private
          </Badge>
        </div>

        {}
        <div className="flex gap-2 mt-2">
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-32 h-8 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>

          <div className="relative flex-1">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input placeholder="Search student or subject..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-7 h-8 text-xs" />
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {bookings.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">No booking requests yet. Students will appear here when they book you.</p> : filteredBookings.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">No bookings match your filters.</p> : <>
            {}
            {selectedBookings.size > 0 && <div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 bg-primary text-white rounded-lg px-4 py-2 shadow-lg flex gap-2 z-50">
                <span className="text-sm">{selectedBookings.size} selected</span>
                <Button size="sm" className="bg-white text-primary hover:bg-gray-100" onClick={batchAccept}>
                  Accept All
                </Button>
                <Button size="sm" variant="outline" className="border-white text-white hover:bg-white/20" onClick={() => setSelectedBookings(new Set())}>
                  Clear
                </Button>
              </div>}

            <div className="space-y-3">
              {filteredBookings.map(b => {
            const isProcessing = processing === b.id;
            const today = bookingDateInSouthAfrica(now);
             const isPast = b.date < today;
            const isToday = b.date === today;
             const internalLink = internalClassroomLink(b);
             const classroom = bookingClassroomState(b, now);
            const hasRescheduleRequest = rescheduleRequests[b.id];
            const AttendanceIcon = ATTENDANCE_STATUS[b.attendance_status]?.icon || null;
            return <div key={b.id} className={`p-4 rounded-xl border ${b.status === 'pending' ? 'border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/20' : b.status === 'confirmed' && isToday ? 'border-green-300 bg-green-50/50 dark:border-green-800 dark:bg-green-950/20' : 'border-border bg-muted/30'}`}>
                    <div className="grid min-w-0 grid-cols-[auto_auto_minmax(0,1fr)] items-start gap-3">
                      {}
                      <input type="checkbox" aria-label={`Select booking for ${b.student_email}`} checked={selectedBookings.has(b.id)} onChange={() => toggleSelect(b.id)} className="mt-1 w-4 h-4 rounded border-gray-300" disabled={b.status !== 'pending'} />

                      <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0">
                        <User className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <p className="font-semibold text-sm">{b.student_email}</p>
                          <Badge className={`text-xs ${STATUS_STYLES[b.status]}`}>{b.status}</Badge>
                          {hasRescheduleRequest && <Badge className="bg-purple-100 text-purple-700 text-xs dark:bg-purple-950/30 dark:text-purple-300">Reschedule requested</Badge>}
                          {isPast && b.status !== 'completed' && b.status !== 'cancelled' && <Badge className="bg-gray-100 text-gray-600 text-xs dark:bg-gray-800 dark:text-gray-400">Past</Badge>}
                          {isToday && b.status === 'confirmed' && <Badge className="bg-green-100 text-green-700 text-xs animate-pulse dark:bg-green-950/30 dark:text-green-300">Today</Badge>}
                          {b.attendance_status && AttendanceIcon && <Badge className={`text-xs ${ATTENDANCE_STATUS[b.attendance_status]?.color}`}>
                              <AttendanceIcon className="w-3 h-3 inline mr-0.5" />
                              {ATTENDANCE_STATUS[b.attendance_status]?.label}
                            </Badge>}
                        </div>

                        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><BookOpen className="w-3 h-3" />{b.subject}</span>
                          <span className="flex items-center gap-1"><CalendarDays className="w-3 h-3" />{formatDateTime(b.date, b.time)}</span>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{b.duration_hours}h</span>
                        </div>

                        {b.sponsorship_allocation_id && <Badge variant="outline">Sponsored · grant settlement separate</Badge>}
                        {b.is_intro && <Badge variant="outline">Free introduction · 30 minutes</Badge>}
                        {b.amount === 0 && !b.is_intro && <span className="text-xs">Free session</span>}
                        {b.amount > 0 && <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs font-medium text-primary">R{b.amount}</span>
                            <span className="text-[10px] text-muted-foreground">
                              (net: R{Number(b.tutor_net || 0).toFixed(2)})
                            </span>
                          </div>}

                        <BookingPaymentStatus booking={b} />
                         {internalLink && classroom.kind === 'early' && <p className="mt-2 text-sm">Classroom opens {classroom.opensLabel}.</p>}
                         {internalLink && classroom.kind === 'closed' && <p className="mt-2 text-sm">The classroom has closed.</p>}
                         {internalLink && classroom.kind === 'payment' && <p className="mt-2 text-sm">The classroom is available only after payment is verified.</p>}
                         {internalLink && classroom.kind === 'unknown' && <p className="mt-2 text-sm">The classroom time is unavailable. Refresh your bookings or contact support.</p>}
                        {b.is_intro && b.status === 'pending' && <div className="flex flex-wrap gap-2 mt-2"><label className="text-xs">Propose date<input type="date" className="block border rounded p-1 bg-background" value={introTimes[b.id]?.date || ''} onChange={e=>setIntroTimes(v=>({...v,[b.id]:{...v[b.id],date:e.target.value}}))}/></label><label className="text-xs">Propose time<input type="time" className="block border rounded p-1 bg-background" value={introTimes[b.id]?.time || ''} onChange={e=>setIntroTimes(v=>({...v,[b.id]:{...v[b.id],time:e.target.value}}))}/></label><Button size="sm" variant="outline" onClick={()=>arrangeIntroduction(b.id,'propose',introTimes[b.id]?.date,introTimes[b.id]?.time).then(loadData).catch(error=>toast.error(error.message))}>Propose introduction time</Button>{b.proposed_date && <p>Awaiting learner approval: {b.proposed_date} at {b.proposed_time}</p>}</div>}
                        {b.message && <p className="text-xs text-muted-foreground mt-1 italic">"{b.message}"</p>}
                        {b.cancellation_reason && <p className="text-xs text-red-600 mt-1 dark:text-red-400">Cancelled: {b.cancellation_reason}</p>}

                        {}
                        {hasRescheduleRequest && <div className="mt-2 p-2 bg-purple-50 border border-purple-200 rounded-lg dark:bg-purple-950/20 dark:border-purple-800">
                            <p className="text-[10px] text-purple-700 dark:text-purple-300">
                              Student requests reschedule to: {formatDateTime(hasRescheduleRequest.requested_date, hasRescheduleRequest.requested_time)}
                            </p>
                            <div className="flex gap-2 mt-1">
                              <Button size="sm" className="h-6 text-[10px] bg-purple-600 hover:bg-purple-700" onClick={() => acceptReschedule(b, hasRescheduleRequest)} disabled={isProcessing}>
                                {isProcessing ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Accept'}
                              </Button>
                              <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={() => declineReschedule(b, hasRescheduleRequest)} disabled={isProcessing}>
                                Decline
                              </Button>
                            </div>
                          </div>}
                      </div>

                      <div className="col-span-3 flex min-w-0 flex-wrap items-end gap-2 sm:col-start-3 sm:col-span-1">
                        {}
                        {internalLink && classroom.kind === 'ready' && <Button asChild size="sm" className="min-h-11 px-4 bg-emerald-700 hover:bg-emerald-800 text-white"><Link to={internalLink}>Join classroom</Link></Button>}
                         {!internalLink && bookingSessionLink(b) && (!isPast || isToday) && <Button asChild size="sm" className="min-h-11 gap-1 bg-emerald-700 hover:bg-emerald-800 text-white"><a href={bookingSessionLink(b)} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-3.5 h-3.5" aria-hidden="true" /> Join external session</a></Button>}

                        {}
                        {b.status === 'confirmed' && hasBookingEnded(b, now) && <Button size="sm" variant="outline" className="text-xs gap-1 h-8" disabled={isProcessing} onClick={() => markComplete(b)}>
                            {isProcessing ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                            Complete
                          </Button>}

                        {}
                        {isReleaseFeatureEnabled('attendance') && b.status === 'completed' && !b.attendance_status && <div className="flex gap-1">
                            <Button size="sm" variant="outline" className="text-xs h-7" onClick={() => markAttendance(b, 'attended')}>
                              Attended
                            </Button>
                            <Button size="sm" variant="outline" className="text-xs h-7 text-red-600" onClick={() => markAttendance(b, 'no_show_student')}>
                              No-Show
                            </Button>
                          </div>}

                        {}
                        {['pending','confirmed'].includes(b.status) && <>
                            <label className="flex flex-col gap-1 text-xs font-semibold">Classroom platform
                              <select aria-label="Choose session platform" className="h-8 max-w-full rounded-lg border bg-background px-2 text-xs" value={meetingChoices[b.id] || 'smartbridge'} onChange={e=>setMeetingChoices(v=>({...v,[b.id]:e.target.value}))}>
                                <option value="smartbridge">SmartBridge Live (pilot)</option>
                                <option value="zoom" disabled={!tutorProfile?.zoom_link}>Zoom {!tutorProfile?.zoom_link ? '(add link first)' : ''}</option>
                                <option value="teams" disabled={!tutorProfile?.teams_link}>Microsoft Teams {!tutorProfile?.teams_link ? '(add link first)' : ''}</option>
                              </select>
                            </label>
                            {b.status === 'confirmed' && <Button size="sm" variant="outline" disabled={isProcessing || !meetingChoices[b.id]} onClick={()=>accept(b)}>Update classroom</Button>}
                          </>}
                        {b.status === 'pending' && <>
                            <Button size="sm" variant="outline" className="text-xs gap-1 h-8 text-red-700 border-red-200 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/20" disabled={isProcessing} onClick={() => decline(b)}>
                              {isProcessing ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                              Decline
                            </Button>
                            <Button size="sm" className="text-xs gap-1 h-8 bg-green-600 hover:bg-green-700 text-white" disabled={isProcessing} onClick={() => accept(b)}>
                              {isProcessing ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                              Accept
                            </Button>
                          </>}
                      </div>
                    </div>

                    {}
                    {b.status === 'pending' && !isPast && <div className="mt-2 pt-2 border-t border-amber-200 dark:border-amber-800">
                        <p className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                          <Bell className="w-3 h-3" /> Respond within 24 hours to confirm this session.
                        </p>
                      </div>}

                    {}
                    {isReleaseFeatureEnabled('attendance') && b.status === 'completed' && !b.attendance_status && <div className="mt-2 pt-2 border-t border-blue-200 dark:border-blue-800">
                        <p className="text-[10px] text-blue-600 dark:text-blue-400 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> Please mark student attendance for this session.
                        </p>
                      </div>}
                  </div>;
          })}
            </div>
          </>}
      </CardContent>
    </Card></div>;
}
