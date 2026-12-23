import useParentLinks from '@/hooks/useParentLinks';
import ParentChildLink from './ParentChildLink';
import { useState, useRef, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { summarisePracticeResults } from '@/lib/parent-report-evidence';
import { withTimeout } from '@/lib/auth-utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TrendingUp, BookOpen, Star, Calendar, Trophy, Loader2, RefreshCw, Link2, Download } from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  LineChart, Line, CartesianGrid
} from 'recharts';
import { SUBJECTS } from '@/lib/subjects';

export default function ParentProgressDashboard({ user, onLinked = undefined }) {
  const { links, loading: linksLoading, error: linksError, refresh: refreshLinks } = useParentLinks(user);
  const [selectedId, setSelectedId] = useState('');
  const approved = linksError ? [] : links.filter(link => link.status === 'approved');
  const activeLink = approved.find(link => link.student_id === selectedId) || approved[0];
  const linked = activeLink?.student_email || '';
  const learnerId = activeLink?.student_id;
  const scope = user?.id && learnerId ? user.id+':'+learnerId : '';
  const requestGeneration = useRef(0);
  const activeScope = useRef('');
  const [report, setReport] = useState({scope:'',status:'loading',progress:[],quizResults:[],bookings:[]});
  const snapshot = report.scope === scope ? report : {status:'loading',progress:[],quizResults:[],bookings:[]};
  const {progress,quizResults,bookings,status} = snapshot;
  const loading = status === 'loading';

  const loadChildData = useCallback(async () => {
    if (!learnerId || activeScope.current !== scope) return;
    const request = ++requestGeneration.current;
    setReport({scope,status:'loading',progress:[],quizResults:[],bookings:[]});
    try {
      const [prog,quiz,book] = await withTimeout(Promise.all([
        supabase.from('study_progress').select('id,subject,grade,study_sessions,last_access').eq('student_id', learnerId),
        supabase.from('quiz_results').select('id,subject,quiz_title,percentage,score,total_questions,created_at').eq('student_id', learnerId).eq('status','completed').order('created_at',{ascending:false}).limit(20),
        supabase.from('tutor_bookings').select('id,tutor_name,subject,date,status').eq('student_id', learnerId).order('created_at',{ascending:false}).limit(10)
      ]));
      if ([prog,quiz,book].some(result=>result.error||!Array.isArray(result.data))) throw new Error('Report unavailable');
      if(request===requestGeneration.current&&activeScope.current===scope)
        setReport({scope,status:'ready',progress:prog.data,quizResults:quiz.data,bookings:book.data});
    }catch{
      if(request===requestGeneration.current&&activeScope.current===scope)
        setReport({scope,status:'error',progress:[],quizResults:[],bookings:[]});
    }
  }, [learnerId,scope]);

  useEffect(() => {
    activeScope.current=scope;
    ++requestGeneration.current;
    if(scope) void loadChildData();
    else setReport({scope:'',status:'loading',progress:[],quizResults:[],bookings:[]});
    return () => { ++requestGeneration.current; activeScope.current=''; };
  }, [scope,loadChildData]);

  useEffect(() => {
    if (!learnerId) return;
    const channel = supabase.channel(`parent-report:${learnerId}`);
    for (const table of ['student_progress', 'study_sessions', 'quiz_results', 'tutor_bookings']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `student_id=eq.${learnerId}` }, loadChildData);
    }
    channel.subscribe();
    const timer=setInterval(()=>void refreshLinks(),30000);
    return () => {clearInterval(timer);supabase.removeChannel(channel);};
  }, [learnerId,loadChildData,refreshLinks]);

  const chartData = progress.map(p => ({
    subject: SUBJECTS.find(s => s.name === p.subject)?.icon + ' ' + (p.subject?.substring(0, 8) || p.subject),
    sessions: p.study_sessions || 0,
  })).filter(d => d.sessions > 0);

  const practice = summarisePracticeResults(quizResults);
  const avgQuizScore = practice.average;
  const totalStudySessions = progress.reduce((s, p) => s + (p.study_sessions || 0), 0);
  const completedRecentBookings = bookings.filter(b => b.status === 'completed').length;

  const downloadPDF = () => {
    if(status!=='ready'||!scope||activeScope.current!==scope)return;
    const doc = new jsPDF();
    const now = new Date();
    const monthYear = now.toLocaleString('en-ZA', { month: 'long', year: 'numeric' });
    let y = 20;

    // Header
    doc.setFontSize(20); doc.setFont('helvetica', 'bold');
    doc.text('SmartBridge FET - Learning Activity Snapshot', 14, y); y += 8;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(`Student: ${linked}`, 14, y); y += 5;
    doc.text('Cumulative activity; latest 20 completed quiz attempts and 10 bookings', 14, y); y += 5;
    doc.text(`Generated: ${now.toLocaleDateString('en-ZA')}`, 14, y); y += 10;
    doc.setDrawColor(200); doc.line(14, y, 196, y); y += 8;

    // Summary stats
    doc.setFontSize(13); doc.setFont('helvetica', 'bold'); doc.setTextColor(0);
    doc.text('Summary', 14, y); y += 7;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal');
    doc.text(`Total Study Sessions: ${totalStudySessions}`, 14, y); y += 5;
    doc.text(`Active Subjects: ${progress.length}`, 14, y); y += 5;
    doc.text(`Practice quiz average: ${avgQuizScore !== null ? avgQuizScore + '%' : 'No scored attempts'} (n=${practice.attemptCount})`, 14, y); y += 5;
    doc.text(`Completed among latest bookings: ${completedRecentBookings}/${bookings.length}`, 14, y); y += 5;
    doc.text('Practice scores and activity are not school marks or mastery.',14,y); y += 10;
    doc.setDrawColor(200); doc.line(14, y, 196, y); y += 8;

    // Subject progress
    doc.setFontSize(13); doc.setFont('helvetica', 'bold');
    doc.text('Subject Progress', 14, y); y += 7;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal');

    progress.forEach(p => {
      if (y > 260) { doc.addPage(); y = 20; }
      const subjectEvidence=practice.subjects.find(q=>q.subject===p.subject);
      const avgScore=subjectEvidence?.average??null;
      doc.setFont('helvetica', 'bold');
      doc.text(`${p.subject} (${p.grade})`, 14, y); y += 5;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80);
      doc.text(`  Study Sessions: ${p.study_sessions || 0}`, 14, y); y += 4;
      if (avgScore !== null) { doc.text(`  Practice Average: ${avgScore}% (n=${subjectEvidence.attemptCount})`, 14, y); y += 4; }
      if (p.last_access) { doc.text(`  Last Studied: ${p.last_access}`, 14, y); y += 4; }
      doc.setTextColor(0);
      y += 3;
    });

    if (progress.length === 0) { doc.text('No subject progress recorded yet.', 14, y); y += 8; }

    // Recent quiz results
    if (practice.valid.length > 0) {
      if (y > 240) { doc.addPage(); y = 20; }
      doc.setDrawColor(200); doc.line(14, y, 196, y); y += 8;
      doc.setFontSize(13); doc.setFont('helvetica', 'bold'); doc.setTextColor(0);
      doc.text('Recent Quiz Results', 14, y); y += 7;
      doc.setFontSize(10); doc.setFont('helvetica', 'normal');
      practice.valid.slice(0, 10).forEach(q => {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.text(`${q.quiz_title || q.subject}: ${q.score}/${q.total_questions} — ${Math.round(q.practiceScore)}%`, 14, y); y += 5;
      });
    }

    // Footer
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8); doc.setTextColor(150);
      doc.text(`SmartBridge FET • Tech & GUARD Pty Ltd • Page ${i} of ${pageCount}`, 14, 290);
    }

    doc.save(`SmartBridge-Learning-Activity-${monthYear.replace(' ', '-')}.pdf`);
  };

  // Quiz score trend over time (last 10 results, sorted oldest first)
  const quizTrend = [...practice.valid]
    .sort((a, b) => (new Date(a.created_at)).getTime() - (new Date(b.created_at)).getTime())
    .slice(-10)
    .map((q, i) => ({
      attempt: `#${i + 1}`,
      score: Math.round(q.practiceScore),
      subject: q.subject,
    }));

  return (
    <div className="space-y-4">
      {/* Link control */}
      <ParentChildLink user={user} />
      {approved.length > 1 && <select className="w-full max-w-md rounded border bg-background p-2" aria-label="Learner report" value={learnerId} onChange={event => setSelectedId(event.target.value)}>
        {approved.map(link => <option key={link.id} value={link.student_id}>{link.student_email}</option>)}
      </select>}
      {linksLoading ? <p role="status">Checking learner links…</p> : linksError ? <div role="alert"><p>Could not verify learner access.</p><Button variant="outline" onClick={()=>refreshLinks()}>Retry access check</Button></div> : !linked ? <p className="text-sm text-muted-foreground">Reports become available after the learner approves your request.</p> : (
        <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <Badge className="bg-green-100 text-green-700 gap-1 whitespace-normal break-all"><Link2 className="w-3 h-3" /> Linked: {linked}</Badge>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="min-h-11 text-xs gap-1" onClick={loadChildData} disabled={loading}>
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
            <Button size="sm" className="min-h-11 text-xs gap-1 bg-primary" onClick={downloadPDF} disabled={status!=='ready' || (!progress.length && !practice.valid.length && !bookings.length)}>
              <Download className="w-3 h-3" /> Download PDF
            </Button>
          </div>
        </div>
      )}

      {linked && loading && (
        <div role="status" aria-label="Loading learner report" className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      )}

      {linked && status==='error' && <div role="alert" className="space-y-2"><p>The learner report could not be loaded. No activity values are shown until it is verified.</p><Button variant="outline" onClick={loadChildData}>Retry report</Button></div>}
      {status==='ready' && linked && (
        <>
          <p className="text-sm text-muted-foreground">Cumulative study activity, latest 20 completed quiz attempts and latest 10 bookings. Recorded practice scores are not independently moderated school marks or proof of subject mastery.</p>
          {/* Summary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Study Sessions', value: totalStudySessions, icon: BookOpen, color: 'bg-primary/10 text-primary' },
              { label: 'Subjects Active', value: progress.length, icon: TrendingUp, color: 'bg-blue-100 text-blue-700' },
              { label: 'Practice Quiz Avg', value: avgQuizScore !== null ? `${avgQuizScore}% (n=${practice.attemptCount})` : 'No scores', icon: Trophy, color: 'bg-amber-100 text-amber-700' },
              { label: 'Completed Recent Bookings', value: completedRecentBookings, icon: Calendar, color: 'bg-green-100 text-green-700' },
            ].map(({ label, value, icon: Icon, color }) => (
              <Card key={label} className="border-border">
                <CardContent className="pt-4 pb-3">
                  <div className={`w-8 h-8 rounded-xl ${color} flex items-center justify-center mb-2`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <p className="font-playfair font-bold text-xl">{value}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Subject activity chart */}
          {chartData.length > 0 && (
            <Card className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-playfair">Subject Activity</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={chartData} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
                    <XAxis dataKey="subject" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="sessions" radius={[4, 4, 0, 0]}>
                      {chartData.map((_, i) => <Cell key={i} fill={`hsl(152, 60%, ${28 + i * 5}%)`} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Practice results: never blend engagement with assessment scores. */}
          {practice.subjects.length > 0 && (
            <Card className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-playfair flex items-center gap-2"><Star className="w-4 h-4 text-primary" /> Practice results by subject</CardTitle>
                <p className="text-xs text-muted-foreground">Average of valid scores in the recent quiz sample. Subjects without scored attempts have no score shown.</p>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {practice.subjects.map(row=><div key={row.subject} className="rounded-lg bg-muted/50 p-3"><p className="text-sm font-medium">{row.subject}</p><p className="text-lg font-semibold">{row.average}%</p><p className="text-xs text-muted-foreground">{row.attemptCount} scored attempt{row.attemptCount===1?'':'s'}</p></div>)}
              </CardContent>
            </Card>
          )}

          {/* Practice Quiz Results Over Time */}
          {quizTrend.length > 1 && (
            <Card className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-playfair flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-primary" /> Practice Quiz Results Over Time
                </CardTitle>
                <p className="text-xs text-muted-foreground">Last {quizTrend.length} scored attempts across subjects; task difficulty and subject mix may differ.</p>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={quizTrend} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="attempt" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v, n, p) => [`${v}%`, p.payload.subject || 'Score']} />
                    <Line type="linear" dataKey="score" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 4, fill: 'hsl(var(--primary))' }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Recent quiz results */}
          {practice.valid.length > 0 && (
            <Card className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-playfair flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" /> Recent Quiz Results
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {practice.valid.slice(0, 6).map(q => (
                    <div key={q.id} className="flex items-center justify-between text-sm py-1.5 border-b border-border/50 last:border-0">
                      <span className="text-muted-foreground text-xs">{q.quiz_title || q.subject}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{q.score}/{q.total_questions}</span>
                        <Badge className={`text-xs ${q.practiceScore >= 70 ? 'bg-green-100 text-green-700' : q.practiceScore >= 50 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                          {Math.round(q.practiceScore)}%
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Recent bookings */}
          {bookings.length > 0 && (
            <Card className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-playfair flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary" /> Tutor Bookings
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {bookings.slice(0, 5).map(b => (
                    <div key={b.id} className="flex items-center justify-between text-xs py-1.5 border-b border-border/50 last:border-0">
                      <div>
                        <span className="font-medium">{b.tutor_name}</span>
                        <span className="text-muted-foreground"> · {b.subject} · {b.date}</span>
                      </div>
                      <Badge className={`text-xs ${b.status === 'confirmed' ? 'bg-green-100 text-green-700' : b.status === 'completed' ? 'bg-blue-100 text-blue-700' : b.status === 'cancelled' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                        {b.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {progress.length === 0 && quizResults.length === 0 && bookings.length === 0 && (
            <Card className="border-border">
              <CardContent className="text-center py-10 text-muted-foreground">
                <TrendingUp className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p className="font-medium">No activity yet</p>
                <p className="text-sm">Your child's study data will appear here once they start using SmartBridge FET.</p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
