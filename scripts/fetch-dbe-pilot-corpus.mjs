// Downloads only the pinned public DBE PDFs referenced by the reviewed manifest.
// This utility never uses app credentials, Supabase, or any production write.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const [destination, subset] = process.argv.slice(2);
if (!destination || (subset && subset !== '--pilot')) throw new Error('Usage: node scripts/fetch-dbe-pilot-corpus.mjs <local-dir> [--pilot]');
const directory = resolve(destination);
await mkdir(directory, { recursive: true });
const manifest = JSON.parse(await readFile(new URL('../docs/curriculum/dbe-fet-source-manifest.json', import.meta.url), 'utf8'));
const pilotSubjects = new Set(['Mathematics', 'Life Sciences', 'History', 'isiXhosa HL']);
const all = manifest.subjects.flatMap(row => [
  { key: row.code + '-caps', ...row.caps },
  ...row.atp.map(source => ({ key: row.code + '-atp-' + source.grade.split(' ').at(-1), subject: row.subject, ...source })),
]);
const sources = subset === '--pilot' ? all.filter(row => row.grade === 'Grade 10' && pilotSubjects.has(row.subject)) : all;

const allowed = new Set(['www.education.gov.za', 'education.gov.za']);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pdfHeader = bytes => bytes.subarray(0, 5).toString('ascii') === '%PDF-';
const maxSize = 12 * 1024 * 1024;
const assertOfficial = url => {
  if (url.protocol !== 'https:' || !allowed.has(url.hostname) || url.port || url.username || url.password) {
    throw new Error('Non-DBE URL or redirect');
  }
};
async function getPdf(start) {
  let url = new URL(start);
  const signal = AbortSignal.timeout(30000);
  for (let redirects = 0; redirects <= 4; redirects++) {
    assertOfficial(url);
    const response = await fetch(url, { redirect: 'manual', signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const next = response.headers.get('location');
      await response.body?.cancel();
      if (!next) throw new Error('DBE redirect missing a destination');
      url = new URL(next, url);
      continue;
    }
    if (!response.ok || !response.body) throw new Error('DBE download HTTP ' + response.status);
    const reader = response.body.getReader(), chunks = [];
    let size = 0;
    try {
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxSize) throw new Error('PDF exceeds the 12 MB staging limit');
        chunks.push(Buffer.from(value));
      }
    } finally { await reader.cancel().catch(() => {}); }
    return Buffer.concat(chunks);
  }
  throw new Error('Too many DBE redirects');
}
let verified = 0;
const failures = [];
for (let index = 0; index < sources.length; index += 4) {
  await Promise.all(sources.slice(index, index + 4).map(async source => {
    try {
      if (!/^[a-z0-9]+-(caps|atp-(10|11|12))$/.test(source.key) || !/^[0-9a-f]{64}$/.test(source.sha256)) {
        throw new Error('Unexpected manifest entry');
      }
      const file = join(directory, source.key + '.pdf');
      const existing = await readFile(file).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
      if (existing && pdfHeader(existing) && digest(existing) === source.sha256) { verified++; return; }
      const bytes = await getPdf(source.url);
      if (!pdfHeader(bytes) || digest(bytes) !== source.sha256) {
        throw new Error('Not the reviewed PDF. Check for a DBE revision before updating the manifest.');
      }
      const temporary = file + '.tmp-' + process.pid;
      await writeFile(temporary, bytes, { flag: 'wx' });
      await rename(temporary, file);
      verified++;
    } catch (error) { failures.push([source.key, error.message]); }
  }));
}
for (const [key, message] of failures) console.error(key + ': ' + message);
console.log(`Verified ${verified}/${sources.length} official DBE PDFs locally. No hosted writes.`);
if (failures.length) process.exitCode = 1;
