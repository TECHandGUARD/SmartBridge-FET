import { useAuth } from '@/lib/AuthContext';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { SUBJECTS as SUBJECT_REGISTRY } from '@/lib/subjects';
import LearnerAIPractice from '@/components/quiz/LearnerAIPractice';
import { isReleaseFeatureEnabled } from '@/lib/release-scope';
import { readStudyProfile } from '@/components/student/LearnerStudyProfile';
import { supabase } from '@/lib/supabaseClient';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { CheckCircle, XCircle, BookOpen, Trophy, ArrowRight, RotateCcw, TrendingUp, ChevronRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

const SUBJECTS = SUBJECT_REGISTRY.map(s => s.name);
const GRADES = ['Grade 10', 'Grade 11', 'Grade 12'];

export default function PracticeQuiz() {
  const { user } = useAuth();
  const studyProfile = readStudyProfile(user?.user_metadata?.learner_study_profile);
  const studySubjects = SUBJECT_REGISTRY.filter(item => studyProfile.subjects.includes(item.code)).map(item => item.name);

  const [stage, setStage] = useState('select'); // select | quiz | result
  const [showPrivateQuiz, setShowPrivateQuiz] = useState(false);
  const publishedHeading = useRef(null);
  const focusPublished = useRef(false);
  const privatePilotEnabled = import.meta.env.VITE_LEARNER_PRIVATE_PRACTICE_ENABLED === 'true' &&
    user?.role === 'student' && isReleaseFeatureEnabled('externalAi');
  const [subject, setSubject] = useState(() => studySubjects.length === 1 ? studySubjects[0] : '');
  const [grade, setGrade] = useState(() => studyProfile.grade);
  const [term, setTerm] = useState('2');
  const [quizSet, setQuizSet] = useState('A');
  const [quizMetadata, setQuizMetadata] = useState({ content_version: '', language: 'en', focus: '', atp_url: '', lesson_path: '', set_id: '', assessment_note: '' });
  const [questions, setQuestions] = useState([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [showExplanation, setShowExplanation] = useState(false);
  const [pastResults, setPastResults] = useState([]);
  const [startTime, setStartTime] = useState(null);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizId, setQuizId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [quizNotice, setQuizNotice] = useState(null);
  const selectionKey = JSON.stringify([subject, grade, term, quizSet]);

  const loadPastResults = useCallback(async () => {
    if (!user?.email) return;

    try {
      const { data, error } = await supabase
        .from('quiz_results')
        .select('*')
        .eq('student_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      setPastResults(data || []);
    } catch (err) {
      console.error('Error loading past results:', err);
    }
  }, [user?.email, user?.id]);

  useEffect(() => {
    loadPastResults();
  }, [loadPastResults]);

  const startQuiz = async () => {
    if (!subject || !grade) {
      toast.error('Please select a subject and grade');
      return;
    }

    setQuizNotice(null);
    setLoading(true);
    try {
      // Try to find a published quiz for this subject
      const { data, error } = await supabase
        .from('quizzes')
        .select('*')
        .eq('subject', subject)
        .eq('grade', grade)
        .eq('is_published', true)
        .eq('quiz_type', 'practice')
        .contains('metadata', { term: Number(term), set_id: quizSet })
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) throw error;

      let qs, title, qId = null;
      if (data && data.length > 0 && data[0].questions?.length > 0) {
        qs = data[0].questions;
        title = data[0].title;
        qId = data[0].id;
        setQuizMetadata(data[0].metadata || {});
      } else {
        setQuizNotice({ kind: 'missing', selectionKey });
        return;
      }

      setQuestions(qs);
      setQuizTitle(title);
      setQuizId(qId);
      setCurrentQ(0);
      setAnswers([]);
      setSelected(null);
      setShowExplanation(false);
      setStartTime(Date.now());
      setStage('quiz');
    } catch (err) {
      console.error('Error starting quiz:', err);
      setQuizNotice({ kind: 'error', selectionKey });
    } finally {
      setLoading(false);
    }
  };

  const handleAnswer = (idx) => {
    if (selected !== null) return;
    setSelected(idx);
    setShowExplanation(true);
  };

  const handleNext = () => {
    const newAnswers = [...answers, { selected, correct: questions[currentQ].correct_index }];
    if (currentQ + 1 < questions.length) {
      setAnswers(newAnswers);
      setCurrentQ(currentQ + 1);
      setSelected(null);
      setShowExplanation(false);
    } else {
      // Done — save result
      finishQuiz(newAnswers);
    }
  };

  const finishQuiz = async (finalAnswers) => {
    if (loading) return;
    setLoading(true);
    const score = finalAnswers.filter(a => a.selected === a.correct).length;
    const total = questions.length;
    const pct = Math.round((score / total) * 100);
    const timeTaken = Math.round((Date.now() - startTime) / 1000);

    if (user?.email) {
      try {
        const { data, error } = await supabase
          .from('quiz_results')
          .insert({
            student_id: user.id,
            student_email: user.email,
            quiz_id: quizId || `builtin_${subject}`,
            quiz_title: quizTitle,
            subject: subject,
            grade: grade || '',
            score: score,
            total_questions: total,
            percentage: pct,
            time_taken_seconds: timeTaken,
            metadata: { term: Number(term), set_id: quizMetadata.set_id || quizSet, content_version: quizMetadata.content_version },
            created_at: new Date().toISOString()
          })
          .select()
          .single();

        if (error) throw error;
        setPastResults(prev => [data, ...prev]);
      } catch (err) {
        console.error('Error saving quiz result:', err);
        toast.error('Your result could not be saved. Please retry.');
        setLoading(false);
        return;
      }
    }
    setAnswers(finalAnswers);
    setStage('result');
    setLoading(false);
  };

  const resetQuiz = () => {
    setStage('select');
    setQuizNotice(null);
    setQuestions([]);
    setAnswers([]);
    setSelected(null);
  };

  const backToPublished = (selection) => {
    if (selection) {
      if (selection.grade) setGrade(selection.grade);
      if (selection.subject) setSubject(selection.subject);
      setQuizNotice(null);
    }
    focusPublished.current = true;
    setShowPrivateQuiz(false);
  };
  useEffect(() => {
    if (!showPrivateQuiz && focusPublished.current) {
      publishedHeading.current?.focus();
      focusPublished.current = false;
    }
  }, [showPrivateQuiz]);

  if (stage === 'select' && showPrivateQuiz && privatePilotEnabled) return <div className="max-w-3xl mx-auto p-4 space-y-4"><Button type="button" variant="outline" onClick={() => backToPublished()}>Back to published quizzes</Button><LearnerAIPractice initialGrade={grade} initialSubject={subject} onPublished={backToPublished} /></div>;
  if (stage === 'select') return <SelectStage headingRef={publishedHeading} onPrivateQuiz={privatePilotEnabled ? () => setShowPrivateQuiz(true) : undefined} profileSubjects={grade === studyProfile.grade ? studySubjects : []} subject={subject} setSubject={setSubject} grade={grade} setGrade={setGrade} term={term} setTerm={setTerm} quizSet={quizSet} setQuizSet={setQuizSet} onStart={startQuiz} pastResults={pastResults} loading={loading} notice={quizNotice?.selectionKey === selectionKey ? quizNotice.kind : null} />;
  if (stage === 'quiz') return <QuizStage questions={questions} currentQ={currentQ} selected={selected} showExplanation={showExplanation} quizTitle={quizTitle} metadata={quizMetadata} subject={subject} onAnswer={handleAnswer} onNext={handleNext} saving={loading} />;
  if (stage === 'result') return <ResultStage answers={answers} questions={questions} quizTitle={quizTitle} metadata={quizMetadata} subject={subject} onReset={resetQuiz} />;
}

function SelectStage({ headingRef, onPrivateQuiz, profileSubjects, subject, setSubject, grade, setGrade, term, setTerm, quizSet, setQuizSet, onStart, pastResults, loading, notice }) {
  const bySubject = pastResults.reduce((acc, r) => {
    if (!acc[r.subject]) acc[r.subject] = [];
    acc[r.subject].push(r.percentage);
    return acc;
  }, {});

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="text-center mb-8">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <BookOpen className="w-7 h-7 text-primary" />
        </div>
        <h1 ref={headingRef} tabIndex={-1} className="font-playfair text-3xl font-bold mb-2">Practice Quiz</h1>
        <p className="text-muted-foreground">Five questions. A fresh perspective. Choose term practice or mixed revision, then use your feedback to plan the next step.</p>
      </div>

      {onPrivateQuiz && <div className="mb-5 flex justify-center"><Button type="button" variant="outline" className="min-h-11" onClick={onPrivateQuiz}>Make a private AI quiz</Button></div>}
      <Card className="mb-6">
        <CardContent className="p-6 space-y-4">
          {profileSubjects.length > 1 && (
            <div aria-label="Subjects from your study profile">
              <p className="text-sm font-medium mb-1">Your subjects</p>
              <div className="flex flex-wrap gap-2">
                {profileSubjects.map(name => (
                  <Button key={name} type="button" variant={name === subject ? 'default' : 'outline'} aria-pressed={name === subject}
                    className="min-h-11 whitespace-normal" disabled={loading} onClick={() => setSubject(name)}>{name}</Button>
                ))}
              </div>
            </div>
          )}
          <div>
            <label htmlFor="quiz-subject" className="text-sm font-medium mb-1.5 block">Subject *</label>
            <Select disabled={loading} value={subject} onValueChange={setSubject}>
              <SelectTrigger id="quiz-subject"><SelectValue placeholder="Choose a subject…" /></SelectTrigger>
              <SelectContent>
                {SUBJECTS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label htmlFor="quiz-grade" className="text-sm font-medium mb-1.5 block">Grade *</label>
            <Select disabled={loading} value={grade} onValueChange={setGrade}>
              <SelectTrigger id="quiz-grade"><SelectValue placeholder="Choose your grade" /></SelectTrigger>
              <SelectContent>
                {GRADES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label htmlFor="quiz-term" className="text-sm font-medium mb-1.5 block">Term *</label>
            <Select disabled={loading} value={term} onValueChange={setTerm}>
              <SelectTrigger id="quiz-term"><SelectValue /></SelectTrigger>
              <SelectContent>{['2', '3', '4'].map(t => <SelectItem key={t} value={t}>Term {t}{t === '4' ? ' · Year-end practice' : ''}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <fieldset className="space-y-3" disabled={loading}>
            <legend className="text-sm font-medium mb-2">Choose your quiz set</legend>
            {[
              { id: 'A', title: 'Term-focused practice', detail: 'Five questions on selected topics in your chosen term.' },
              { id: 'B', title: 'Mixed grade revision', detail: 'Five different questions from the other two terms, including later-term topics.' },
            ].map(set => (
              <label key={set.id} className={`flex items-start gap-3 cursor-pointer rounded-2xl border p-4 transition-colors ${quizSet === set.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/40'}`}>
                <input type="radio" name="quiz-set" value={set.id} checked={quizSet === set.id} onChange={() => setQuizSet(set.id)} className="mt-1 accent-primary" />
                <span className="min-w-0"><span className="block font-semibold text-sm">Set {set.id} · {set.title}</span><span className="block text-xs leading-5 text-muted-foreground mt-1">{set.detail}</span></span>
              </label>
            ))}
          </fieldset>
          <p className="text-xs leading-5 text-muted-foreground">Each set includes different cognitive demands using the subject’s CAPS framework. Mixed revision deliberately revisits questions from term practice; the two sets within a selection have no questions in common.</p>
          <p className="text-xs leading-5 text-muted-foreground">Original formative practice mapped to selected DBE CAPS/ATP topics. These short quizzes sample skills; they are not full examination papers. Term 4 includes revision where the ATP specifies it. Language questions use original passages rather than prescribed set works.</p>
          <Button onClick={onStart} className="w-full gap-2 mt-2" size="lg" disabled={loading || !subject || !grade || !term}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-4 h-4" />}
            {loading ? 'Loading...' : 'Start Quiz'}
          </Button>
          {notice === 'missing' && (
            <div role="status" className="rounded-xl border bg-muted/50 p-4 text-sm">
              <p className="font-semibold">No published quiz for {grade} {subject}, Term {term}, Set {quizSet}.</p>
              <p className="mt-1">Try the other set, or browse study guides. Guides cover selected topics; check the topic before you start.</p>
              <Link to="/learn" className="mt-2 inline-flex min-h-11 items-center font-medium text-primary underline">Browse study guides</Link>
            </div>
          )}
          {notice === 'error' && (
            <p role="alert" className="rounded-xl border border-destructive/50 p-4 text-sm">
              The quiz could not load. Your choices are still selected. Select Start Quiz to try again.
            </p>
          )}
        </CardContent>
      </Card>

      {pastResults.length > 0 && (
        <div>
          <h2 className="font-semibold text-lg mb-3 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" /> Your Progress
          </h2>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            {Object.entries(bySubject).map(([subj, scores]) => {
              const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
              const latest = scores[0];
              return (
                <Card key={subj} className="p-4">
                  <p className="font-medium text-sm">{subj}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <Progress value={latest} className="flex-1 h-2" />
                    <span className="text-xs font-semibold text-primary">{latest}%</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{scores.length} attempt{scores.length > 1 ? 's' : ''} · avg {avg}%</p>
                </Card>
              );
            })}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">Recent attempts</p>
            {pastResults.slice(0, 5).map((r, i) => (
              <div key={i} className="flex items-center justify-between text-sm bg-muted/40 rounded-lg px-3 py-2">
                <span className="font-medium min-w-0 break-words">{r.quiz_title || r.subject}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={r.percentage >= 70 ? 'default' : r.percentage >= 50 ? 'secondary' : 'destructive'} className="text-xs">
                    {r.percentage}%
                  </Badge>
                  <span className="text-xs text-muted-foreground">{r.score}/{r.total_questions}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function QuizStage({ questions, currentQ, selected, showExplanation, quizTitle, metadata, subject, onAnswer, onNext, saving }) {
  const q = questions[currentQ];
  const isCorrect = selected === q.correct_index;
  const progress = ((currentQ) / questions.length) * 100;

  return (
    <div lang={metadata.language || 'en'} className="max-w-2xl mx-auto px-4 py-10">
      <p className="text-sm font-semibold mb-3">{quizTitle}</p>
      {metadata.focus && <p className="text-sm text-muted-foreground mb-4">{metadata.focus}</p>}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <Badge variant="outline">{subject}</Badge>
          <span className="text-sm text-muted-foreground">{currentQ + 1} / {questions.length}</span>
        </div>
        <Progress value={progress} className="h-2" />
      </div>

      <Card>
        <CardHeader>
          {q.stimulus && <blockquote className="rounded-xl border-l-4 border-primary bg-primary/5 p-4 text-sm leading-7 whitespace-pre-line mb-3">{q.stimulus}</blockquote>}
          {q.cognitive_level && <Badge lang="en" variant="secondary" className="w-fit mb-2">{q.cognitive_level.code} · {q.cognitive_level.label}</Badge>}
          <CardTitle className="text-lg font-semibold leading-snug">{q.question}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {q.options.map((opt, i) => {
            let cls = 'w-full text-left px-4 py-3 rounded-xl border-2 text-sm font-medium transition-all ';
            if (selected === null) {
              cls += 'border-border hover:border-primary hover:bg-primary/5 cursor-pointer';
            } else if (i === q.correct_index) {
              cls += 'border-green-500 bg-green-50 text-green-800';
            } else if (i === selected && selected !== q.correct_index) {
              cls += 'border-red-400 bg-red-50 text-red-700';
            } else {
              cls += 'border-border opacity-60';
            }
            return (
              <button key={i} className={cls} onClick={() => onAnswer(i)} disabled={selected !== null}>
                <span className="inline-flex items-center gap-2">
                  {selected !== null && i === q.correct_index && <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />}
                  {selected !== null && i === selected && selected !== q.correct_index && <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />}
                  {opt}
                </span>
              </button>
            );
          })}

          {showExplanation && q.explanation && (
            <div role="status" className={`rounded-xl p-3 text-sm mt-2 ${isCorrect ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-blue-50 border border-blue-200 text-blue-800'}`}>
              <p className="font-semibold mb-0.5">{isCorrect ? '✅ Correct!' : '❌ Not quite.'}</p>
              <p>{q.explanation}</p>
            </div>
          )}

          {selected !== null && (
            <Button onClick={onNext} disabled={saving} className="w-full gap-2 mt-2">
              {currentQ + 1 < questions.length ? 'Next Question' : 'See Results'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ResultStage({ answers, questions, quizTitle, metadata, subject, onReset }) {
  const score = answers.filter(a => a.selected === a.correct).length;
  const pct = Math.round((score / questions.length) * 100);
  const cognitiveResults = questions.reduce((groups, question, index) => {
    const label = question.cognitive_level?.label;
    if (!label) return groups;
    const entry = groups[label] || { correct: 0, total: 0 };
    entry.total += 1;
    if (answers[index]?.selected === question.correct_index) entry.correct += 1;
    groups[label] = entry;
    return groups;
  }, {});
  const grade = pct >= 80 ? 'Excellent!' : pct >= 60 ? 'Good job!' : pct >= 40 ? 'Keep practising!' : 'Don\'t give up!';

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <Card className="text-center mb-6">
        <CardContent className="p-8">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <Trophy className="w-8 h-8 text-primary" />
          </div>
          <h2 className="font-playfair text-2xl font-bold mb-1">{grade}</h2>
          <p className="text-muted-foreground text-sm mb-4">{quizTitle}</p>
          <div className="text-5xl font-bold text-primary mb-2">{pct}%</div>
          <p className="text-muted-foreground">{score} out of {questions.length} correct</p>
          <Progress value={pct} className="h-3 mt-4" />
        </CardContent>
      </Card>

      {Object.keys(cognitiveResults).length > 0 && <section aria-labelledby="cognitive-feedback" className="rounded-2xl border p-5 mb-6">
        <h3 id="cognitive-feedback" className="font-semibold mb-3">Your cognitive-level feedback</h3>
        <ul className="space-y-2 text-sm">{Object.entries(cognitiveResults).map(([label, result]) => <li key={label} className="flex justify-between gap-4"><span>{label}</span><span className="font-semibold whitespace-nowrap">{result.correct} / {result.total}</span></li>)}</ul>
        <p className="text-xs text-muted-foreground leading-5 mt-3">A small practice sample, not a full measure of mastery. {metadata.assessment_note || 'Cognitive classifications are draft author judgements pending independent moderation.'}</p>
      </section>}
      {/* Review answers */}
      <div className="rounded-xl bg-primary/5 p-4 mb-6 text-sm space-y-2">
        <p className="font-semibold">Your next revision step</p>
        <p>{score === questions.length ? 'Explain your reasoning without the options, then try a longer written problem.' : 'Rework the questions you missed before retrying. Write each step and compare your reasoning with the explanation.'}</p>
        {metadata.lesson_path && <Link to={metadata.lesson_path} className="block text-primary underline">Review the illustrated {subject} lesson</Link>}
        {metadata.atp_url && <a href={metadata.atp_url} target="_blank" rel="noopener noreferrer" className="block text-primary underline">View the official grade ATP</a>}
        <p className="text-xs text-muted-foreground">Curriculum mapping checked against DBE sources. Independent teacher and language moderation is pending.</p>
      </div>
      <h3 className="font-semibold mb-3">Answer Review</h3>
      <div className="space-y-3 mb-6">
        {questions.map((q, i) => {
          const a = answers[i];
          const correct = a?.selected === q.correct_index;
          return (
            <div key={i} className={`rounded-xl border p-4 text-sm ${correct ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
              <p className="font-medium mb-1">{i + 1}. {q.question}</p>
              <p className={`text-xs ${correct ? 'text-green-700' : 'text-red-700'}`}>
                {correct ? '✅' : '❌'} Your answer: <strong>{q.options[a?.selected] ?? '—'}</strong>
                {!correct && <> · Correct: <strong>{q.options[q.correct_index]}</strong></>}
              </p>
              {q.explanation && <p className="text-xs text-muted-foreground mt-1">{q.explanation}</p>}
            </div>
          );
        })}
      </div>

      <div className="flex gap-3">
        <Button onClick={onReset} variant="outline" className="flex-1 gap-2">
          <RotateCcw className="w-4 h-4" /> Try Another
        </Button>
        <Button onClick={onReset} className="flex-1 gap-2">
          <BookOpen className="w-4 h-4" /> Back to Quiz Hub
        </Button>
      </div>
    </div>
  );
}
