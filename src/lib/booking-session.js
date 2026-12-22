// A proposed introduction can be confirmed by the learner without a tutor-written URL.
export function bookingSessionLink(booking) {
  if (booking.status !== 'confirmed') return null;
  return booking.session_link || `/live-classroom/${encodeURIComponent(booking.id)}`;
}

// Tutors historically save an absolute URL. Resolve only this booking's in-app route.
export function internalClassroomLink(booking, origin=globalThis.location?.origin) {
  if (!booking?.id) return null;
  const link='/live-classroom/'+encodeURIComponent(booking.id);
  if (!booking.session_link || booking.session_link===link) return link;
  try {
    const room=new URL(booking.session_link);
    return origin && room.origin===origin && room.pathname===link && !room.username && !room.password && !room.search && !room.hash ? link : null;
  } catch {return null;}
}

export function hasBookingEnded(booking, now = Date.now()) {
  if (booking.end_time) return Date.parse(booking.end_time) <= now;

  // Older bookings store local South African time and a duration instead.
  const start = booking.start_time
    ? Date.parse(booking.start_time)
    : Date.parse(`${booking.date}T${booking.time}+02:00`);
  const duration = Number(booking.duration_hours ?? 1);
  return duration > 0 && Number.isFinite(duration) && start + duration * 3_600_000 <= now;
}

const minute = 60_000;
const localTime = new Intl.DateTimeFormat('en-ZA', {
  timeZone: 'Africa/Johannesburg', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const localDate = new Intl.DateTimeFormat('en', {timeZone:'Africa/Johannesburg', year:'numeric',month:'2-digit',day:'2-digit'});

export function bookingDateInSouthAfrica(now = Date.now()) {
  const parts = Object.fromEntries(localDate.formatToParts(now).map(({type,value}) => [type,value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// Display guidance only. LiveClassroom still checks server authority before joining.
export function bookingClassroomState(booking, now = Date.now()) {
  if (booking.status === 'pending') return {kind: 'pending'};
  if (booking.status !== 'confirmed') return {kind: 'unavailable'};
  if ((booking.amount == null || Number(booking.amount) !== 0) && !['paid','test_paid','sponsored'].includes(booking.payment_status)) {
    return {kind:'payment'};
  }
  const legacyStart = Date.parse(`${booking.date}T${booking.time}+02:00`);
  const start = booking.start_time ? Date.parse(booking.start_time) : legacyStart;
  const end = booking.end_time ? Date.parse(booking.end_time) : legacyStart + Number(booking.duration_hours ?? 1) * 60 * minute;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return {kind:'unknown'};
  const opens = start - 20 * minute;
  const closes = end + 30 * minute;
  if (now < opens) return {kind:'early', opensLabel:localTime.format(opens) + ' SAST'};
  if (now > closes) return {kind:'closed'};
  return {kind:'ready', link:bookingSessionLink(booking)};
}
