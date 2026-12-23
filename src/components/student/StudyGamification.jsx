import { Badge } from '@/components/ui/badge';
import { Shield } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Trophy, Flame, Loader2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { sastDate,shiftDate,studyActivity } from '@/lib/learner-study-activity';
const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';
const UserProps = {
  email: PropTypes.string.isRequired,
  id: PropTypes.string
};
const propTypes = {
  user: PropTypes.shape(UserProps).isRequired
};
const BADGES = [{
  id: 'first_quiz',
  label: 'First Quiz',
  icon: '🎯',
  desc: 'Completed your first quiz',
  colorClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-800'
}, {
  id: 'streak_3',
  label: '3-Day Streak',
  icon: '🔥',
  desc: 'Studied 3 days in a row',
  colorClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/30 dark:text-orange-300 dark:border-orange-800'
}, {
  id: 'streak_7',
  label: 'Week Warrior',
  icon: '⚡',
  desc: 'Studied 7 days in a row',
  colorClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/30 dark:text-purple-300 dark:border-purple-800'
}, {
  id: 'quiz_master',
  label: 'Quiz Master',
  icon: '🏆',
  desc: 'Scored 80%+ on 5 quizzes',
  colorClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800'
}, {
  id: 'top_scorer',
  label: 'Top Scorer',
  icon: '⭐',
  desc: 'Scored 100% on any quiz',
  colorClass: 'bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-950/30 dark:text-yellow-300 dark:border-yellow-800'
}, {
  id: 'bookworm',
  label: 'Bookworm',
  icon: '📚',
  desc: 'Logged 10 or more study sessions',
  colorClass: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/30 dark:text-green-300 dark:border-green-800'
}];
export default function StudyGamification({
  user
}) {
  const [quizResults, setQuizResults] = useState([]);
  const [earnedBadges, setEarnedBadges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [limited,setLimited]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(() => {
    if (!user?.id) {setLoading(false);return;}
    const controller=new AbortController();
    void fetchAndProcessGamificationMetrics(controller.signal);
    return ()=>controller.abort();
  }, [user?.id,retry]);
  const fetchAndProcessGamificationMetrics = async signal => {
    try {
      setLoading(true);
      setError(null);setQuizResults([]);setEarnedBadges([]);setLimited(false);
      const today=sastDate(),start=shiftDate(today,-29);
      const [quizQuery, progressQuery] = await Promise.all([supabase.from('quiz_results').select('percentage,score').eq('student_id', user.id).gte('completed_at',start+'T00:00:00+02:00').lt('completed_at',shiftDate(today,1)+'T00:00:00+02:00').order('completed_at',{ascending:false}).limit(1000).abortSignal(signal), supabase.from('study_sessions').select('date,hour').eq('student_id',user.id).eq('is_completed',true).gte('date',start).lte('date',today).order('date',{ascending:false}).limit(1000).abortSignal(signal)]);
      if(signal.aborted)return;
      if (quizQuery.error) throw quizQuery.error;
      if (progressQuery.error) throw progressQuery.error;
      const qr = quizQuery.data || [];
      const prog = progressQuery.data || [];
      setLimited(qr.length===1000||prog.length===1000);
      setQuizResults(qr);
      const badges = [];
      if (qr.length >= 1) badges.push('first_quiz');
      if (qr.some(q => q.percentage >= 100)) badges.push('top_scorer');
      if (qr.filter(q => q.percentage >= 80).length >= 5) badges.push('quiz_master');
      const activity=studyActivity(prog);
      if (activity.completedLogs >= 10) badges.push('bookworm');
      if (activity.streak >= 3) badges.push('streak_3');
      if (activity.streak >= 7) badges.push('streak_7');
      setEarnedBadges(badges);
    } catch (err) {
      if(signal.aborted)return;
      console.error('Gamification tracking failure:', err);
      setError(err.message || 'Failed to pull player reward data.');
      toast.error('Failed to load achievements');
    } finally {
      if(!signal.aborted)setLoading(false);
    }
  };
  const totalPoints = quizResults.length * 10 + quizResults.reduce((sum,q)=>sum+(Number.isFinite(Number(q.score))?Math.max(0,Number(q.score)):0),0) + earnedBadges.length * 50;
  const level = Math.floor(totalPoints / 100) + 1;
  const progressToNext = totalPoints % 100;
  if (loading) {
    return <Card className="border-border">
        <CardContent className="flex flex-col items-center justify-center py-12 gap-2 text-muted-foreground text-xs">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
          <span>Loading achievements...</span>
        </CardContent>
      </Card>;
  }
  return <Card className="border-border shadow-md max-w-sm mx-auto bg-card">
      <CardHeader className="pb-3 border-b bg-muted/30">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0" /> Study Achievements
          </CardTitle>
          <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1">
            <Shield className="w-3 h-3 text-green-500" /> Private
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">Last 30 days · motivational activity, not a school grade. Badges and XP reflect this period.</p>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {}
        {error && <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-[11px] font-medium flex items-center gap-2 dark:bg-red-950/20 dark:border-red-800 dark:text-red-300">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
            <span role="alert">{error}</span><button type="button" className="underline" onClick={()=>setRetry(n=>n+1)}>Retry achievements</button>
          </div>}

        {}
        {!error&&<><p className="text-xs text-muted-foreground">{limited?'Showing up to 1,000 recent logs/attempts.':''}</p><div className="bg-gradient-to-r from-primary/5 to-amber-500/10 border border-border rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-wider">Level {level}</p>
              <p className="text-2xl font-black text-foreground leading-none mt-0.5">
                {totalPoints} <span className="text-xs font-bold text-muted-foreground uppercase">XP</span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 bg-card px-2 py-1 rounded-lg border border-border">
              <Flame className="w-4 h-4 text-orange-500" />
              <span className="font-extrabold text-xs text-foreground">{quizResults.length} Quizzes</span>
            </div>
          </div>

          <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
            <div className="bg-primary rounded-full h-2 transition-all duration-500" style={{
            width: `${progressToNext}%`
          }} />
          </div>
          <p className="text-[10px] font-semibold text-muted-foreground mt-1.5">
            {100 - progressToNext} XP to Level {level + 1}
          </p>
        </div>

        {}
        <div>
          <p className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-wider mb-2">Unlocked Badges</p>
          <div className="grid grid-cols-3 gap-2">
            {BADGES.map(badge => {
            const earned = earnedBadges.includes(badge.id);
            return <div key={badge.id} title={badge.desc} className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all duration-300 ${earned ? `${badge.colorClass} shadow-sm` : 'bg-muted/30 border-border opacity-40 grayscale'}`}>
                  <span className="text-xl mb-1 select-none">{badge.icon}</span>
                  <p className="text-[9px] font-bold leading-tight uppercase tracking-tight truncate w-full">{badge.label}</p>
                </div>;
          })}
          </div>
        </div>

        {}
        <div className="grid grid-cols-3 gap-2 text-center pt-2.5 border-t border-border">
          <div className="bg-muted/30 rounded-xl p-2">
            <p className="font-black text-foreground text-sm">{quizResults.length}</p>
            <p className="text-[9px] font-bold text-muted-foreground uppercase mt-0.5">Quizzes</p>
          </div>
          <div className="bg-muted/30 rounded-xl p-2">
            <p className="font-black text-foreground text-sm">{earnedBadges.length}</p>
            <p className="text-[9px] font-bold text-muted-foreground uppercase mt-0.5">Badges</p>
          </div>
          <div className="bg-muted/30 rounded-xl p-2">
            <p className="font-black text-foreground text-sm">Lv.{level}</p>
            <p className="text-[9px] font-bold text-muted-foreground uppercase mt-0.5">Rank</p>
          </div>
        </div>
      </>}
      </CardContent>
    </Card>;
}
StudyGamification.propTypes = propTypes;
