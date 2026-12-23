import {useLearnerStudyActivity} from '@/hooks/useLearnerStudyActivity';
import {studyActivity} from '@/lib/learner-study-activity';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { BarChart2, Loader2, AlertCircle, TrendingUp, Shield } from 'lucide-react';
import StudyStreakTracker from './StudyStreakTracker';
const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';
const COLORS = ['#2563eb', '#16a34a', '#d97706', '#ea580c', '#7c3aed', '#db2777', '#059669', '#4f46e5', '#0891b2', '#e11d48'];
export default function ProgressCharts({
  user
}) {
  const {data=[],isLoading:loading,error:failure,refetch:fetchAnalyticsTelemetry}=useLearnerStudyActivity(user?.id);
  const error=failure?'Failed to load study activity':null;
  const logs=error?[]:data;
  const streak=studyActivity(logs).streak;
  const counts=new Map();
  for(const log of logs)if(log.subject)counts.set(log.subject,(counts.get(log.subject)||0)+1);
  const chartData=[...counts.entries()].map(([fullName,sessions],i)=>({name:fullName.length>10?fullName.slice(0,10)+'…':fullName,fullName,sessions,fill:COLORS[i%COLORS.length]})).sort((a,b)=>b.sessions-a.sessions);
  const totalSessions = chartData.reduce((sum, item) => sum + item.sessions, 0);
  const activeSubjects = chartData.length;
  if (loading) {
    return <Card className="border-border">
        <CardContent className="flex flex-col items-center justify-center py-12 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
          <span className="text-xs text-muted-foreground">Loading your progress data...</span>
        </CardContent>
      </Card>;
  }
  return <div className="space-y-4 w-full">

      {}
      {!error&&<><StudyStreakTracker streak={streak} /><p className="text-xs text-muted-foreground">Last 30 days · completed study logs, not school marks. {data.length===1000?'Up to 1,000 latest logs.':''}</p></>}

      {}
      {error && <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-semibold flex items-center gap-2 dark:bg-red-950/20 dark:border-red-800 dark:text-red-300">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
          <span>{error}</span>
          <button onClick={()=>void fetchAnalyticsTelemetry()} className="ml-auto text-primary hover:underline font-medium">
            Retry
          </button>
        </div>}

      {}
      <div className="flex items-center justify-end">
        <span className="text-[9px] text-muted-foreground flex items-center gap-1">
          <Shield className="w-3 h-3 text-green-500" /> Your private study activity
        </span>
      </div>

      {}
      {!error && chartData.length > 0 && <div className="grid grid-cols-2 gap-3">
          <Card className="border-border bg-muted/20">
            <CardContent className="pt-4 pb-3 text-center">
              <p className="text-2xl font-bold text-primary">{totalSessions}</p>
              <p className="text-xs text-muted-foreground">Completed Study Logs</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-muted/20">
            <CardContent className="pt-4 pb-3 text-center">
              <p className="text-2xl font-bold text-primary">{activeSubjects}</p>
              <p className="text-xs text-muted-foreground">Subjects Studied</p>
            </CardContent>
          </Card>
        </div>}

      {}
      {chartData.length > 0 && !error && <Card className="border-border shadow-sm">
          <CardHeader className="pb-2 border-b bg-muted/30">
            <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-primary" />
              Study Sessions by Subject
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{
              top: 5,
              right: 5,
              left: -20,
              bottom: 5
            }}>
                  <XAxis dataKey="name" tick={{
                fontSize: 10,
                fill: 'hsl(var(--muted-foreground))'
              }} axisLine={{
                stroke: 'hsl(var(--border))'
              }} tickLine={false} />
                  <YAxis tick={{
                fontSize: 10,
                fill: 'hsl(var(--muted-foreground))'
              }} allowDecimals={false} axisLine={{
                stroke: 'hsl(var(--border))'
              }} tickLine={false} />
                  <Tooltip formatter={(value, name, props) => {
                return [`${value} sessions`, props?.payload?.fullName || 'Completed logs'];
              }} contentStyle={{
                fontSize: 11,
                borderRadius: 8,
                backgroundColor: 'hsl(var(--card))',
                borderColor: 'hsl(var(--border))',
                color: 'hsl(var(--foreground))'
              }} labelStyle={{
                color: 'hsl(var(--muted-foreground))'
              }} />
                  <Bar dataKey="sessions" radius={[6, 6, 0, 0]} maxBarSize={40}>
                    {chartData.map((entry, idx) => <Cell key={`cell-${idx}`} fill={entry.fill} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>}

      {}
      {chartData.length === 0 && !error && !loading && <Card className="border-border">
          <CardContent className="text-center py-12 text-muted-foreground">
            <TrendingUp className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm font-medium">No study data yet</p>
            <p className="text-xs mt-1">
              Start logging study sessions to see your progress!
            </p>
          </CardContent>
        </Card>}
    </div>;
}
