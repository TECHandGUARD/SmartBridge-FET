import ReleaseGate from '@/components/operations/ReleaseGate';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sparkles, Loader2, Download, CheckCircle, AlertCircle } from 'lucide-react';
import { SUBJECTS } from '@/lib/subjects';
import { toast } from 'sonner';
const GRADES = ['Grade 10', 'Grade 11', 'Grade 12'];
const QUESTION_COUNTS = [{
  value: '3',
  label: '3 questions'
}, {
  value: '5',
  label: '5 questions'
}, {
  value: '8',
  label: '8 questions'
}, {
  value: '10',
  label: '10 questions'
}];
function AIQuizGeneratorImplementation({ user }) {
  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('');
  const [topic, setTopic] = useState('');
  const [questionCount, setQuestionCount] = useState('5');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const generate = async () => {
    if (loading) return;
    if (!subject) {
      toast.error('Please select a subject.');
      return;
    }
    if (!grade) {
      toast.error('Please select a grade.');
      return;
    }
    if (!topic.trim()) {
      toast.error('Please enter a topic.');
      return;
    }
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const {
        data,
        error: fnError
      } = await supabase.functions.invoke('generate-quiz', {
        body: {
          subject,
          grade,
          topic: topic.trim(),
          question_count: Number(questionCount)
        }
      });
      if (fnError) {
        const detail = await fnError.context?.json?.().catch(() => null);
        throw new Error(typeof detail?.error === 'string' ? detail.error : 'The quiz service is unavailable. Please try again.');
      }
      if (data?.error) throw new Error(data.error);
      if (data?.review_required !== true) throw new Error('The service did not return a reviewable CAPS draft. No quiz was published.');
      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('No questions were generated. Please try a different topic.');
      }
      setResult({ ...data, subject, grade, topic: topic.trim() });
      toast.success(`${data.questions.length} draft questions are ready for review.`);
      await Promise.resolve(supabase.from('activity_log').insert({
        event_type: 'quiz_generated',
        user_email: user?.email || 'system',
        user_id: user?.id || null,
        description: `Generated an AI quiz draft for ${subject} ${grade}`,
        metadata: {
          subject,
          grade,
          question_count: data.questions.length,
          resources_used: data.resources_used?.length || 0
        }
      })).catch(() => {});
    } catch (err) {
      console.error('Generation error:', err);
      setError(err.message);
      toast.error(`Generation failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };
  const downloadDraft = () => {
    if (!result) return;
    const lines = [
      'SmartBridge FET | AI quiz draft for teacher review',
      `${result.grade} · ${result.subject} · ${result.topic}`,
      'Not published. Verify scope, answers and explanations against the cited CAPS material before use.',
      '',
      ...result.questions.flatMap((question, index) => [
        `${index + 1}. ${question.question}`,
        ...question.options.map((option, n) => `   ${String.fromCharCode(65 + n)}. ${option}`),
        `   Proposed answer: ${String.fromCharCode(65 + question.correct_index)}`,
        `   Explanation: ${question.explanation}`,
        `   Source numbers: ${question.source_indices.join(', ')}`, '',
      ]),
      'Retrieved sources:',
      ...result.resources_used.map((source, index) => `${index + 1}. ${source.title}, p. ${source.page} (${source.source_type === 'caps_documents' ? 'CAPS curriculum' : 'supporting material'})`),
    ];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'smartbridge-ai-quiz-draft.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <div className="space-y-4">
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader className="pb-3">
          <CardTitle className="font-playfair flex items-center gap-2 text-base">
            <Sparkles className="w-4 h-4 text-primary" /> AI Quiz Generator
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Generate a draft from indexed CAPS sources for teacher review. Draft questions are not published to learners.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="ai-quiz-subject" className="text-xs">Subject *</Label>
              <Select value={subject} onValueChange={setSubject} disabled={loading}>
                <SelectTrigger id="ai-quiz-subject" className="min-h-11 text-xs">
                  <SelectValue placeholder="Select subject" />
                </SelectTrigger>
                <SelectContent>
                  {SUBJECTS.map(s => <SelectItem key={s.name} value={s.name}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-quiz-grade" className="text-xs">Grade *</Label>
              <Select value={grade} onValueChange={setGrade} disabled={loading}>
                <SelectTrigger id="ai-quiz-grade" className="min-h-11 text-xs">
                  <SelectValue placeholder="Grade..." />
                </SelectTrigger>
                <SelectContent>
                  {GRADES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-quiz-count" className="text-xs">Questions</Label>
              <Select value={questionCount} onValueChange={setQuestionCount} disabled={loading}>
                <SelectTrigger id="ai-quiz-count" className="min-h-11 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {QUESTION_COUNTS.map(n => <SelectItem key={n.value} value={n.value}>{n.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="ai-quiz-topic" className="text-xs">Topic / CAPS Unit *</Label>
            <Input id="ai-quiz-topic" maxLength={300} className="text-xs min-h-11" placeholder="e.g. Differentiation, Photosynthesis, The Great Trek..." value={topic} onChange={e => setTopic(e.target.value)} onKeyDown={e => e.key === 'Enter' && generate()} disabled={loading} />
          </div>

          {error && <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-red-700">{error}</p>
            </div>}

          <Button onClick={generate} disabled={loading || !subject || !grade || !topic.trim()} className="w-full bg-primary gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? 'Generating questions...' : 'Generate Quiz with AI'}
          </Button>
        </CardContent>
      </Card>

      {result && <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle className="font-playfair text-base flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-green-600" />
                {result.questions?.length || 0} draft questions
              </CardTitle>
              <Button size="sm" onClick={downloadDraft} className="gap-2 min-h-11">
                <Download className="w-4 h-4" /> Download review draft
              </Button>
            </div>

            {result.topic_summary && <p className="text-xs text-muted-foreground mt-1">{result.topic_summary}</p>}

            <p className="text-sm font-medium">{result.grade} · {result.subject} · {result.topic}</p>
            <p className="text-xs text-muted-foreground">Not published. Check the questions, answers and explanations against these sources before use.</p>
            {result.resources_used?.length > 0 && (
              <ol className="list-decimal pl-5 text-xs">
                {result.resources_used.map((source, index) => (
                  <li key={index}>{source.title}, p. {source.page} {source.source_type === 'caps_documents' ? '(CAPS curriculum)' : '(supporting material)'}</li>
                ))}
              </ol>
            )}
          </CardHeader>

          <CardContent className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
            {result.questions?.map((q, i) => <div key={i} className="p-3 rounded-xl border border-border bg-muted/20 space-y-2">
                <p className="font-semibold text-sm">{i + 1}. {q.question}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {q.options?.map((opt, j) => {
              const isCorrect = j === q.correct_index;
              return <div key={j} className={`text-xs px-2 py-1.5 rounded-lg border ${isCorrect ? 'border-green-400 bg-green-50 text-green-800 font-semibold' : 'border-border bg-background'}`}>
                        {String.fromCharCode(65 + j)}. {opt}
                        {isCorrect && ' ✓'}
                      </div>;
            })}
                </div>
                <p className="text-xs">Sources: {q.source_indices.join(', ')}</p>
                {q.explanation && <p className="text-xs text-muted-foreground bg-blue-50 border border-blue-200 rounded p-2">
                    💡 {q.explanation}
                  </p>}
              </div>)}
          </CardContent>
        </Card>}
    </div>;
}

export default function AIQuizGenerator(props) {
 return <ReleaseGate feature="externalAi"><AIQuizGeneratorImplementation {...props} /></ReleaseGate>;
}
