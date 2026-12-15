// Career exports accept only aggregate, server-verified records.
export function careerSummary(records) {
  if (!Array.isArray(records)) throw new TypeError('Career records unavailable');
  const seen = new Set();
  let minutes = 0;
  let sessions = 0;
  for (const record of records) {
    if (!record || record.status !== 'verified' || typeof record.id !== 'string' ||
        !record.id.trim() || !Number.isSafeInteger(record.minutes) ||
        record.minutes <= 0 || record.minutes > 1440) continue;
    if (seen.has(record.id)) continue;
    seen.add(record.id);
    minutes += record.minutes;
    sessions++;
  }
  return { sessions, minutes };
}

export function careerShareText(summary) {
  if (!summary || !Number.isSafeInteger(summary.sessions) || summary.sessions < 1 ||
      !Number.isSafeInteger(summary.minutes) || summary.minutes < 1) return '';
  const hours = Math.floor(summary.minutes / 60);
  const minutes = summary.minutes % 60;
  return 'Through SmartBridge FET, I have completed ' + summary.sessions +
    ' verified tutoring session(s), totalling ' + hours + ' hours and ' + minutes +
    ' minutes of tutoring. I am continuing to develop my teaching practice.';
}
