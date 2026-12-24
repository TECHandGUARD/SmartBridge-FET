// SmartBridge's school-week calendar is South African Standard Time.
const SAST_OFFSET_MS = 2 * 60 * 60 * 1000;
export function getWeekStartDateString(date = new Date()) {
  const monday = new Date(date.getTime() + SAST_OFFSET_MS);
  const day = monday.getUTCDay();
  monday.setUTCDate(monday.getUTCDate() + (day === 0 ? -6 : 1 - day));
  return monday.toISOString().slice(0, 10);
}
export function goalWeekBounds(weekStart) {
  const start = new Date(weekStart + 'T00:00:00+02:00');
  const end = new Date(start.getTime() + 7 * 86400000);
  return {start: start.toISOString(), end: end.toISOString(), endDate: new Date(end.getTime() + SAST_OFFSET_MS).toISOString().slice(0, 10)};
}
export function computeProgressValue(goal, quizzes, sessions, bookings) {
  const {start, end, endDate} = goalWeekBounds(goal.week_start);
  const inDateWeek = value => typeof value === 'string' && value >= goal.week_start && value < endDate;
  const inTimestampWeek = value => {
    if (typeof value !== 'string') return false;
    // PostgREST timestamps have an offset; interpret historical offsetless records in SAST.
    const time = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + '+02:00');
    return time >= Date.parse(start) && time < Date.parse(end);
  };
  const matchesSubject = item => !goal.subject || item.subject === goal.subject;
  switch (goal.goal_type) {
    case 'quizzes_completed': return quizzes.filter(item => inTimestampWeek(item.completed_at) && matchesSubject(item) && (item.status == null || item.status === 'completed')).length;
    case 'study_sessions': return sessions.filter(item => inDateWeek(item.date) && matchesSubject(item) && item.is_completed !== false).length;
    case 'subjects_studied': return new Set(sessions.filter(item => inDateWeek(item.date) && matchesSubject(item) && item.is_completed !== false && item.subject).map(item => item.subject)).size;
    case 'tutoring_sessions': return bookings.filter(item => inDateWeek(item.date) && matchesSubject(item) && item.status === 'completed').length;
    default: return null;
  }
}
