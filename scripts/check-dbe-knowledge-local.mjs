// Rehearse the real PostgreSQL search function against approved-source PDF copies.
// This creates a throwaway local database; it never connects to Supabase or uploads a PDF.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { SUBJECTS } from '../src/lib/subjects.js';

const pdfDir = process.argv[2];
if (!pdfDir) throw new Error('Pass a directory of verified PDFs named <code>-caps.pdf and <code>-atp-<grade>.pdf.');
const manifest = JSON.parse(readFileSync('docs/curriculum/dbe-fet-source-manifest.json', 'utf8'));
assert.deepEqual(manifest.subjects.map(item => [item.code, item.subject]), SUBJECTS.map(item => [item.code, item.name]));
const db = new PGlite();
let files = 0;
let chunks = 0;

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.caps_documents (id uuid primary key, is_active boolean not null);
    create table public.educational_resources (id uuid primary key, is_active boolean not null);
    create table public.resources (
      id uuid primary key, is_approved boolean, is_archived boolean, is_rejected boolean, is_premium boolean
    );
  `);
  await db.exec(readFileSync('supabase/migrations/20261019133000_learning_document_grounding.sql', 'utf8'));
  for (const item of manifest.subjects) {
    assert.deepEqual(item.atp.map(x => x.grade), SUBJECTS.find(s => s.code === item.code).grades);
    const docs = [
      { ...item.caps, grade: null, key: item.code + '-caps' },
      ...item.atp.map(x => ({...x, key: item.code + '-atp-' + x.grade.split(' ').at(-1)})),
    ];
    for (const source of docs) {
      const file = join(pdfDir, source.key + '.pdf');
      assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), source.sha256, source.key);
      const pages = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\f');
      const id = randomUUID();
      await db.query('insert into public.caps_documents(id,is_active) values ($1,true)', [id]);
      const rows = pages.flatMap((raw, i) => {
        const text = raw.replace(/\s+/g, ' ').trim();
        const out = [];
        for (let pos = 0, part = 0; pos < text.length; pos += 1500, part++) {
          const content = text.slice(pos, pos + 1700).trim();
          if (content.length >= 20) out.push({page: i + 1, part, content});
        }
        return out;
      });
      assert.ok(rows.length, source.key);
      await db.query(`
        insert into public.learning_knowledge_chunks
        (source_type,source_id,title,subject,grade,page_number,chunk_number,content)
        select 'caps_documents',$1,$2,$3,$4,r.page,r.part,r.content
        from jsonb_to_recordset($5::jsonb) as r(page integer,part integer,content text)
      `, [id, item.subject + (source.grade ? ' ' + source.grade + ' ATP' : ' FET CAPS reference'), item.subject, source.grade, JSON.stringify(rows)]);
      files++;
      chunks += rows.length;
    }
  }
  const coverage = (await db.query(`
    select count(*)::int as count from (
      select distinct subject,grade from public.learning_knowledge_chunks where grade is not null
    ) x
  `)).rows[0].count;
  assert.equal(coverage, 45);
  const search = async (query, subject, grade) => (await db.query(
    'select subject,grade,page_number,content from public.search_learning_knowledge($1,$2,$3,$4)',
    [query, subject, grade, 5]
  )).rows;
  for (const grade of ['Grade 10','Grade 11','Grade 12']) {
    const results = await search('algebra equations', 'Mathematics', grade);
    assert.ok(results.length, grade);
    assert.ok(results.every(row => row.subject === 'Mathematics' && row.grade === grade && row.page_number > 0));
  }
  const pilot = JSON.parse(readFileSync('tests/fixtures/private-practice-pilot.json', 'utf8'));
  for (const item of pilot) {
    const hits = await search(item.evidenceTerm, item.subject, 'Grade 10');
    assert.ok(hits.length, item.subject + ' pilot source');
    assert.ok(hits.every(hit => hit.subject === item.subject && hit.grade === 'Grade 10' && hit.page_number > 0));
    console.log(`PILOT SOURCE ${item.subject}: Grade 10 ATP, pages ${[...new Set(hits.map(hit => hit.page_number))].join(', ')}`);
  }
  const found = await search('factorisation trinomials', 'Mathematics', 'Grade 10');
  assert.ok(found.some(row => /factoris|trinom/i.test(row.content)));
  assert.deepEqual(await search('factorisation', 'Mathematics', 'Grade 9'), []);
  assert.deepEqual(await search('zzzxylophonexyz', 'Mathematics', 'Grade 10'), []);
  console.log(`PASS: ${files} official PDFs, ${chunks} excerpts, ${coverage} exact subject/grade pairs. Scoped searches passed; no hosted writes.`);
} finally { await db.close(); }
