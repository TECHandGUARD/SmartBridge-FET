import {Badge} from '@/components/ui/badge';
import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Clock, Loader2, AlertCircle, Info, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { sastDate,shiftDate,studyActivity } from '@/lib/learner-study-activity';
const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS=Array.from({length:24},(_,i)=>i);
export default function StudyHeatmap({
  user
}) {
  const [heatmap, setHeatmap] = useState({});
  const [totalLogs,setTotalLogs]=useState(0);
  const [daysStudied,setDaysStudied]=useState(0);
  const [limited,setLimited]=useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fetchStudySessionHeatmap = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);setHeatmap({});setTotalLogs(0);setDaysStudied(0);setLimited(false);
      const {
        data,
        error: dbError
      } = await supabase.from('study_sessions').select('date,hour').eq('student_id', user.id).eq('is_completed',true).gte('date',shiftDate(sastDate(),-29)).lte('date',sastDate()).order('date',{ascending:false}).limit(1000);
      if (dbError) throw dbError;
      const sessions=data||[];
      const activity=studyActivity(sessions);
      setHeatmap(activity.heatmap);setTotalLogs(activity.completedLogs);setDaysStudied(activity.studyDays);setLimited(sessions.length===1000);
    } catch (err) {
      console.error('Heatmap mapping failure:', err);
      setError(err.message || 'Failed to load study heatmap data');
      toast.error('Failed to load heatmap');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);
  useEffect(() => {
    fetchStudySessionHeatmap();
  }, [fetchStudySessionHeatmap]);
  const maxCountValue = Math.max(1, ...Object.values(heatmap));
  const getCellColorClass = count => {
    if (!count) return 'bg-muted/30 border-border dark:bg-muted/20';
    const intensity = count / maxCountValue;
    if (intensity > 0.75) return 'bg-primary border-primary shadow-sm dark:bg-primary/80';
    if (intensity > 0.5) return 'bg-primary/70 border-primary/50 dark:bg-primary/60';
    if (intensity > 0.25) return 'bg-primary/40 border-primary/30 dark:bg-primary/40';
    return 'bg-primary/20 border-primary/20 dark:bg-primary/25';
  };
  if (loading) {
    return <Card className="border-border shadow-md max-w-2xl mx-auto bg-card">
        <CardContent className="flex flex-col items-center justify-center py-12 gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
          <span className="text-xs text-muted-foreground">Loading heatmap data...</span>
        </CardContent>
      </Card>;
  }
  return <Card className="border-border shadow-md max-w-2xl mx-auto bg-card">
      <CardHeader className="pb-3 border-b bg-muted/30">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary shrink-0" /> Study Time Heatmap
          </CardTitle>
          <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1">
            <Shield className="w-3 h-3 text-green-500" /> Private
          </Badge>
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          Completed study logs in the last 30 days (South African time). Logs do not measure minutes or mastery.
        </p>
      </CardHeader>

      <CardContent className="pt-4">
        {}
        {error && <div className="p-3 mb-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-semibold flex items-center gap-2 dark:bg-red-950/20 dark:border-red-800 dark:text-red-300">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
            <span>{error}</span>
            <button onClick={fetchStudySessionHeatmap} className="ml-auto text-primary hover:underline font-medium">
              Retry
            </button>
          </div>}

        {limited&&!error&&<p role="status" className="text-xs">Showing the latest 1,000 completed logs in this period.</p>}
        <div className="min-w-0 overflow-x-auto pb-2" role="region" aria-label="Study time heatmap by hour" tabIndex={0}>
          <div className="min-w-[640px] px-1">

            {}
            <div className="flex gap-1 mb-1.5 ml-9">
              {HOURS.map(h => <div key={h} className="flex-1 text-center text-[10px] font-bold text-muted-foreground">
                  {h.toString().padStart(2, '00')}
                </div>)}
            </div>

            {}
            {DAYS.map((day, dayIdx) => <div key={day} className="flex items-center gap-1 mb-1">
                <span className="text-[11px] font-bold text-muted-foreground w-8 text-right pr-2 shrink-0">
                  {day}
                </span>

                {HOURS.map(hour => {
              const count = heatmap[`${dayIdx}-${hour}`] || 0;
              return <div key={hour} className={`flex-1 h-6 rounded-md border transition-all duration-200 ${getCellColorClass(count)}`} title={count ? `${count} session(s) on ${day} at ${hour}:00` : 'No study sessions'} />;
            })}
              </div>)}

            {}
            {totalLogs > 0 && !error && <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-border">
                <div className="text-center">
                  <p className="text-xs font-black text-foreground">
                    {daysStudied}
                  </p>
                  <p className="text-[9px] text-muted-foreground">Days Studied</p>
                </div>
                <div className="text-center">
                  <p className="text-xs font-black text-foreground">
                    {totalLogs}
                  </p>
                  <p className="text-[9px] text-muted-foreground">Completed Logs</p>
                </div>
                <div className="text-center">
                  <p className="text-xs font-black text-foreground">
                    {maxCountValue}
                  </p>
                  <p className="text-[9px] text-muted-foreground">Peak Hour Logs</p>
                </div>
              </div>}

            {}
            <div className="flex items-center justify-between gap-4 mt-3 pt-2 border-t border-border flex-wrap">
              <p className="text-[10px] text-muted-foreground flex items-center gap-1 font-medium">
                <Info className="w-3.5 h-3.5 text-muted-foreground" /> Scroll to see all 24 hours; hover for counts.
              </p>

              <div className="flex items-center gap-1.5 ml-auto">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mr-0.5">Less</span>
                {['bg-muted/30', 'bg-primary/20', 'bg-primary/40', 'bg-primary/70', 'bg-primary'].map((c, i) => <div key={i} className={`w-3.5 h-3.5 rounded border shadow-inner ${c}`} />)}
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide ml-0.5">More</span>
              </div>
            </div>

            {}
            {totalLogs === 0 && !error && <p className="text-xs font-medium text-muted-foreground text-center py-6 border border-dashed border-border bg-muted/20 rounded-xl mt-3">
                No completed study logs in the last 30 days. Use Track after studying.
              </p>}
          </div>
        </div>
      </CardContent>
    </Card>;
}
