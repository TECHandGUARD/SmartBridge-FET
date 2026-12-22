import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { Button } from '@/components/ui/button';
import { SUBJECTS } from '@/lib/subjects';

const control = 'block w-full min-h-11 rounded-md border border-border bg-background px-3 py-2 mt-1';
const subjectLanguages = { 'isiXhosa HL': 'xh', 'isiZulu HL': 'zu', 'Afrikaans HL': 'af', 'English HL': 'en' };
const grades = ['Grade 10', 'Grade 11', 'Grade 12'];

export default function LearnerAIPractice({ initialGrade, initialSubject, onPublished }) {
  const [grade, setGrade] = useState(initialGrade || '');
  const [subject, setSubject] = useState(initialSubject || '');
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const [ownAttempt, setOwnAttempt] = useState('');
  const [showExample, setShowExample] = useState(false);
  const [paperAttempt, setPaperAttempt] = useState(false);
  const title = useRef(null);
  const questionTitle = useRef(null);
  const transferTitle = useRef(null);
  useEffect(() => { title.current?.focus(); }, []);

  async function makeQuiz(event) {
    event.preventDefault();
    if (busy || !topic.trim() || !grade || !subject) return;
    setFailure('');
    setBusy(true);
    setQuiz(null);
    setIndex(0);
    setAnswers([]);
    setOwnAttempt('');
    setShowExample(false);
    setPaperAttempt(false);
    try {
      const { data, error } = await supabase.functions.invoke('generate-quiz', {
        body: { grade, subject, topic: topic.trim(), question_count: 3, mode: 'private_practice' },
      });
      if (error) {
        const response = await error.context?.json?.().catch(() => null);
        throw new Error(response?.error || 'Practice is temporarily unavailable. You can still use published quizzes.');
      }
      if (data?.mode !== 'private_practice' || data.questions?.length !== 3 || !data.transfer_task) {
        throw new Error('No private practice quiz was returned. Try a narrower topic or use the published quizzes.');
      }
      setQuiz({ ...data, language: subjectLanguages[subject] });
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  const question = quiz?.questions[index];
  const choice = answers[index];
  const finished = Boolean(quiz && !question);
  useEffect(() => {
    if (finished) transferTitle.current?.focus();
    else if (question) questionTitle.current?.focus();
  }, [finished, question]);

  return (
    <section aria-labelledby="private-ai-practice" className="rounded-xl border p-4 space-y-4 min-w-0">
      <h2 ref={title} tabIndex={-1} id="private-ai-practice" className="font-semibold text-xl">Make a private practice quiz</h2>
      <p className="text-sm text-muted-foreground">Practise a topic from school and see an explanation after each answer. Questions and scores aren’t saved to a report or shared with other users. Enter the topic only, not names or contact details.</p>
      <form onSubmit={makeQuiz} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="ai-practice-grade">AI practice grade</label>
            <select id="ai-practice-grade" className={control} value={grade} disabled={busy} required onChange={event => setGrade(event.target.value)}>
              <option value="">Choose a grade</option>
              {grades.map(name => <option key={name}>{name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ai-practice-subject">AI practice subject</label>
            <select id="ai-practice-subject" className={control} value={subject} disabled={busy} required onChange={event => setSubject(event.target.value)}>
              <option value="">Choose a subject</option>
              {SUBJECTS.map(({ name }) => <option key={name}>{name}</option>)}
            </select>
          </div>
        </div>
        <label className="block">What did you cover in class?
          <input className={control} value={topic} onChange={event => setTopic(event.target.value)} maxLength={150} disabled={busy} required placeholder="e.g. factorising trinomials" />
        </label>
        <Button className="min-h-11" type="submit" disabled={busy || !grade || !subject || !topic.trim()}>{busy ? 'Finding sources and preparing questions…' : 'Generate private quiz'}</Button>
      </form>
      {failure && <div className="rounded-lg border p-3 space-y-2">
        <p role="alert" className="text-sm">{failure}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => onPublished({ grade, subject })}>
          Open published quizzes for this grade and subject
        </Button>
      </div>}
      {quiz && <p className="text-sm font-medium">Source: {quiz.basis === 'official_dbe_web' ? 'official DBE website (web-assisted)' : 'indexed CAPS material'}. AI practice can make mistakes; use the sources to check.</p>}
      {question && (
        <div className="space-y-2">
          <h3 ref={questionTitle} tabIndex={-1} className="font-semibold break-words">Question {index + 1}: <span lang={quiz.language}>{question.question}</span></h3>
          <fieldset className="grid gap-2" disabled={choice !== undefined}>
            <legend className="sr-only">Pick one answer</legend>
            {question.options.map((option, n) => (
              <Button type="button" key={n} variant={n === choice ? 'default' : 'outline'} className="min-h-11 h-auto whitespace-normal justify-start text-left" onClick={() => setAnswers(values => [...values, n])}><span lang={quiz.language}>{option}</span></Button>
            ))}
          </fieldset>
          {choice !== undefined && <div role="status" className="rounded-lg bg-muted p-3 text-sm break-words">
            <p className="font-semibold">{choice === question.correct_index ? 'Correct.' : 'Not quite.'} Answer: {question.options[question.correct_index]}</p>
            <p lang={quiz.language}>{question.explanation}</p>
            <p>See {question.source_indices.length === 1 ? 'source' : 'sources'} {question.source_indices.join(', ')} below.</p>
          </div>}
          {choice !== undefined && <Button type="button" className="min-h-11" onClick={() => setIndex(n => n + 1)}>{index + 1 < quiz.questions.length ? 'Next AI practice question' : 'See private quiz result'}</Button>}
        </div>
      )}
      {finished && (
        <div className="space-y-3 rounded-xl border p-4">
          <p role="status">You answered {answers.filter((choice, n) => choice === quiz.questions[n].correct_index).length} of {quiz.questions.length} correctly.</p>
          <h3 ref={transferTitle} tabIndex={-1} className="font-semibold">Try it on your own</h3>
          <p lang={quiz.language} className="break-words whitespace-pre-wrap">{quiz.transfer_task.prompt}</p>
          <label className="block text-sm">Your working or explanation
            <textarea className={control} maxLength={1500} rows={4} value={ownAttempt} onChange={e => setOwnAttempt(e.target.value)} />
          </label>
          <p className="text-sm text-muted-foreground">This answer stays on this page and is not marked or sent to AI.</p>
          <label className="flex items-center gap-2 min-h-11 text-sm">
            <input type="checkbox" checked={paperAttempt} onChange={event => setPaperAttempt(event.target.checked)} />
            I tried it on paper
          </label>
          <Button type="button" className="min-h-11" disabled={(!ownAttempt.trim() && !paperAttempt) || showExample}
            onClick={() => setShowExample(true)}>Show a worked example</Button>
          {showExample && <div role="status" className="rounded-lg bg-muted p-3 space-y-2">
            <p className="font-semibold">One possible answer</p>
            <p lang={quiz.language} className="break-words whitespace-pre-wrap">{quiz.transfer_task.sample_answer}</p>
            <p className="font-semibold">Compare your answer</p>
            <ul lang={quiz.language} className="list-disc pl-5">{quiz.transfer_task.criteria.map((criterion, n) => <li key={n}>{criterion}</li>)}</ul>
            <p className="text-sm">See {quiz.transfer_task.source_indices.length === 1 ? 'source' : 'sources'} {quiz.transfer_task.source_indices.join(', ')} below.</p>
          </div>}
        </div>
      )}
      {quiz?.resources_used?.length > 0 && (
        <ol className="list-decimal pl-5 text-sm break-words">
          {quiz.resources_used.map((source, n) => <li key={n}>{source.url ? <a className="underline" href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : <>{source.title}{source.page && ', p. ' + source.page}</>}</li>)}
        </ol>
      )}
    </section>
  );
}
