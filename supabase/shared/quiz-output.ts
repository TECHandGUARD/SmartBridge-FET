type Source = { source_type?: string; title?: string; page?: number };
const key = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
const field = (value: unknown, max: number) => typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;

// Catch an observed error: the same factors in a different order presented as distinct answers.
// This is deliberately limited to explicit products of flat parenthesised factors; it is not an algebra verifier.
function optionKey(value: string, compareMathProducts: boolean) {
  const normalized = key(value).replace(/[−–]/g, '-');
  if (!compareMathProducts) return normalized;
  const product = normalized.match(/^(.*?)(\([a-z0-9^+ -]+\)(?:[ ×*·]*\([a-z0-9^+ -]+\))+)[.!]?$/u);
  if (!product) return normalized;
  const factors = product[2].match(/\([a-z0-9^+ -]+\)/gu) ?? [];
  return product[1].trim() + ' ' + factors.map(factor => factor.replace(/ /g, '')).sort().join('');
}

function optionLabel(index: number) {
  return new RegExp('^' + String.fromCharCode(65 + index) + '[.):]\\s+', 'i');
}

function cleanOptions(values: unknown[]) {
  const options = values.map(value => field(value, 500));
  const allLabelled = options.length === 4 && options.every((option, index) => option && optionLabel(index).test(option));
  return allLabelled ? options.map((option, index) => option?.replace(optionLabel(index), '').trim() || null) : options;
}

export function validateQuizOutput(text: unknown, count: number, sources: Source[], requiredSourceType = 'caps_documents', requireTransfer = false, subject = '') {
  if (typeof text !== 'string' || text.length > 50000 || !Number.isInteger(count) || count < 1 || count > 10) return null;
  const raw = text.trim();
  let result;
  try { result = JSON.parse(raw.match(/^\x60\x60\x60(?:json)?\s*([\s\S]+?)\s*\x60\x60\x60$/i)?.[1] ?? raw); } catch { return null; }
  if (!Array.isArray(result?.questions) || result.questions.length !== count) return null;
  const questions = [];
  const seen = new Set();
  const optionSets = new Set<string>();
  const compareMathProducts = key(subject) === 'mathematics';
  for (const item of result.questions) {
    const question = field(item?.question, 1200);
    const explanation = field(item?.explanation, 2000);
    const options = Array.isArray(item?.options) ? cleanOptions(item.options) : [];
    if (options.length !== 4 || options.some(option => option === null)) return null;
    const optionKeys = options.map((option: string) => optionKey(option, compareMathProducts));
    const optionSet = JSON.stringify(optionKeys.slice().sort());
    const correct = item?.correct_index;
    const refs = Array.isArray(item?.source_indices) ? [...new Set<number>(item.source_indices)] : [];
    if (!question || !explanation || seen.has(key(question)) || (requireTransfer && optionSets.has(optionSet)) ||
        new Set(optionKeys).size !== 4 || !Number.isInteger(correct) || correct < 0 || correct > 3 ||
        !refs.length || refs.some(ref => !Number.isInteger(ref) || ref < 1 || ref > sources.length) ||
        !refs.some(ref => sources[ref - 1]?.source_type === requiredSourceType)) return null;
    seen.add(key(question));
    optionSets.add(optionSet);
    questions.push({ question, explanation, options, correct_index: correct, source_indices: refs });
  }
  const base = { questions, topic_summary: field(result.topic_summary, 1500) || '' };
  if (!requireTransfer) return base;
  const transfer = result.transfer_task;
  const prompt = field(transfer?.prompt, 1800);
  const sample_answer = field(transfer?.sample_answer, 2200);
  const criteria = Array.isArray(transfer?.criteria) ? transfer.criteria.map((item: unknown) => field(item, 350)) : [];
  const refs = Array.isArray(transfer?.source_indices) ? [...new Set<number>(transfer.source_indices)] : [];
  if (!prompt || !sample_answer || key(prompt) === key(sample_answer) || seen.has(key(prompt)) ||
      criteria.length < 2 || criteria.length > 4 || criteria.some(item => item === null) ||
      new Set(criteria.map(key)).size !== criteria.length || !refs.length ||
      refs.some(ref => !Number.isInteger(ref) || ref < 1 || ref > sources.length) ||
      !refs.some(ref => sources[ref - 1]?.source_type === requiredSourceType)) return null;
  return { ...base, transfer_task: { prompt, sample_answer, criteria, source_indices: refs } };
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


export function privatePracticeTeachingGuidance(subject: string) {
  const name = key(subject);
  const teaching = {
    mathematics: 'For Mathematics, change the numbers or representation. Ask for a method and a check, not just a final number.',
    'life sciences': 'For Life Sciences, describe a new everyday example and ask for a mechanism or evidence-based prediction.',
    history: 'For History, ask for a supported inference and a limit of the evidence. Put the evidence in the question. Do not invent or attribute a quotation to a real historical source; label a constructed passage as a practice source.',
    'isixhosa hl': 'Use isiXhosa throughout the questions, options, explanations and transfer task. Ask for a defensible interpretation supported by words from a short original practice passage; do not claim it is a prescribed text.',
    'isizulu hl': 'Use isiZulu throughout the questions, options, explanations and transfer task. Use a short original passage, not a claimed prescribed text.',
    'afrikaans hl': 'Use Afrikaans throughout the questions, options, explanations and transfer task. Use a short original passage, not a claimed prescribed text.',
    'english hl': 'Ask for an interpretation supported by details from a short original passage; do not claim it is a prescribed text.',
  };
  return teaching[name as keyof typeof teaching] ??
    'Use a fresh problem suited to the selected subject and topic. Ask the learner for reasons, working or supporting evidence.';
}
