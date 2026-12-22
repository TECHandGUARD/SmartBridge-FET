// Report only recorded evidence. Missing marks are not zero marks.
export function subjectPracticeSummary(activity, results) {
  const subjects = new Map();
  const get = subject => {
    if (!subjects.has(subject)) subjects.set(subject, { subject, sessions: 0, scores: [] });
    return subjects.get(subject);
  };
  for (const row of activity) {
    const subject = row.subject?.trim();
    const count = Number(row.study_sessions);
    if (subject && Number.isInteger(count) && count > 0) get(subject).sessions += count;
  }
  for (const row of results) {
    const subject = row.subject?.trim();
    const raw = row.percentage;
    if (!subject || !['number', 'string'].includes(typeof raw) || String(raw).trim() === '') continue;
    const score = Number(raw);
    if (Number.isFinite(score) && score >= 0 && score <= 100) get(subject).scores.push(score);
  }
  return [...subjects.values()].map(({ subject, sessions, scores }) => ({
    subject, sessions, attempts: scores.length,
    average: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
  })).sort((a, b) => a.subject.localeCompare(b.subject));
}
