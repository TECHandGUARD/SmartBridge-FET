import { jsPDF } from 'jspdf';
const clean = (value, max = 500) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
export function portfolioFields(input = {}) {
  return { name: clean(input.name, 120), headline: clean(input.headline, 160),
    summary: clean(input.summary, 1500), qualifications: clean(input.qualifications, 1500), experience: clean(input.experience, 2000), skills: Array.isArray(input.skills) ? input.skills.map(s => clean(s, 80)).filter(Boolean).slice(0, 20) : [] };
}
export function downloadTutorCV(input, verifiedSummary) {
  const p = portfolioFields(input);
  if (!p.name) throw new Error('Add your name before exporting.');
  const doc = new jsPDF();
  let y = 20;
  const write = (value, size = 11) => {
    doc.setFontSize(size);
    for (const line of doc.splitTextToSize(value, 170)) {
      if (y > 275) { doc.addPage(); y = 20; }
      doc.text(line, 20, y); y += size * 0.48;
    }
    y += 4;
  };
  write(p.name, 22); write(p.headline, 13);
  write('Professional profile (self-reported)', 14); write(p.summary || 'Not supplied');
  if (p.qualifications) { write('Education and qualifications (self-reported)', 14); write(p.qualifications); }
  if (p.experience) { write('Professional experience (self-reported)', 14); write(p.experience); }
  write('Skills (self-reported)', 14); write(p.skills.join(', ') || 'Not supplied');
  if (verifiedSummary && Number.isSafeInteger(verifiedSummary.sessions) && verifiedSummary.sessions >= 0 &&
      Number.isSafeInteger(verifiedSummary.minutes) && verifiedSummary.minutes >= 0) {
    write('SmartBridge tutoring record', 14);
    write(verifiedSummary.sessions + ' verified sessions; ' + Math.floor(verifiedSummary.minutes / 60) + 'h ' + verifiedSummary.minutes % 60 + 'm.');
  }
  doc.save('SmartBridge-Tutor-CV.pdf');
}
export function activeCareerOpportunities(rows, now = Date.now()) {
  if (!Array.isArray(rows)) throw new TypeError('Opportunities unavailable');
  return rows.filter(row => {
    if (!row || row.status !== 'published' || !row.title || !row.organisation || !row.expires_at) return false;
    const expiry = Date.parse(row.expires_at);
    if (!Number.isFinite(expiry) || expiry <= now) return false;
    try { const url = new URL(row.source_url); return url.protocol === 'https:' && !url.username && !url.password; }
    catch { return false; }
  });
}
