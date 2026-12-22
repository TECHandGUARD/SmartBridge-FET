type Source = { source_type?: string; title?: string; page?: number };
const key = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
const field = (value: unknown, max: number) => typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;

export function validateQuizOutput(text: unknown, count: number, sources: Source[], requiredSourceType = 'caps_documents') {
  if (typeof text !== 'string' || text.length > 50000 || !Number.isInteger(count) || count < 1 || count > 10) return null;
  const raw = text.trim();
  let result;
  try { result = JSON.parse(raw.match(/^\x60\x60\x60(?:json)?\s*([\s\S]+?)\s*\x60\x60\x60$/i)?.[1] ?? raw); } catch { return null; }
  if (!Array.isArray(result?.questions) || result.questions.length !== count) return null;
  const questions = [];
  const seen = new Set();
  for (const item of result.questions) {
    const question = field(item?.question, 1200);
    const explanation = field(item?.explanation, 2000);
    const options = Array.isArray(item?.options) ? item.options.map((option: unknown) => field(option, 500)) : [];
    const correct = item?.correct_index;
    const refs = Array.isArray(item?.source_indices) ? [...new Set<number>(item.source_indices)] : [];
    if (!question || !explanation || seen.has(key(question)) || options.length !== 4 || options.some(option => option === null) ||
        new Set(options.map(key)).size !== 4 || !Number.isInteger(correct) || correct < 0 || correct > 3 ||
        !refs.length || refs.some(ref => !Number.isInteger(ref) || ref < 1 || ref > sources.length) ||
        !refs.some(ref => sources[ref - 1]?.source_type === requiredSourceType)) return null;
    seen.add(key(question));
    questions.push({ question, explanation, options, correct_index: correct, source_indices: refs });
  }
  return { questions, topic_summary: field(result.topic_summary, 1500) || '' };
}


export function officialDbeQuizSources(sources: Array<{title: string; url: string}>) {
  if (!sources.length) return [];
  const accepted = [];
  for (const source of sources) {
    try {
      const url = new URL(source.url);
      if (url.protocol !== 'https:' || !['education.gov.za', 'www.education.gov.za'].includes(url.hostname) ||
          url.username || url.password || url.port) return [];
      accepted.push({title: source.title, url: url.href, source_type: 'official_dbe_web'});
    } catch { return []; }
  }
  return accepted;
}
