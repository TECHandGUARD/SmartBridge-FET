import { useMemo } from 'react';
import { summarizeApplications, daysUntilSast } from '@/lib/application-evidence';
import { formatOpportunityDate, southAfricanDate } from '@/lib/opportunity-dates';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';
const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';
const STAGE_COLORS = {
  Saved: '#94a3b8',
  Started: '#60a5fa',
  Submitted: '#a78bfa',
  'Pending NBT': '#fbbf24',
  Accepted: '#22c55e',
  Rejected: '#f87171',
  Waitlisted: '#fb923c'
};
const TERMINAL_STAGES = ['Submitted', 'Accepted', 'Rejected', 'Waitlisted'];
const propTypes = {
  applications: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string,
    stage: PropTypes.string,
    deadline: PropTypes.string,
    university_name: PropTypes.string
  })).isRequired
};
export default function ApplicationAnalytics({
  applications = []
}) {
  const today=southAfricanDate();
  const stats=useMemo(()=>summarizeApplications(applications,today),[applications,today]);
  if(!applications.length)return null;
  return <div className="space-y-4"><p className="text-xs text-muted-foreground">Based only on your manually recorded application stages; this is not an admission probability or verified university decision.</p>
      {}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[{
        label: "Tracked",
        value: stats.total,
        icon: <TrendingUp className="w-4 h-4 text-primary" />,
        color: "bg-primary/5"
      }, {
        label: "Submitted",
        value: stats.submitted,
        icon: <Clock className="w-4 h-4 text-purple-500" />,
        color: "bg-purple-50"
      }, {
        label: "Accepted",
        value: stats.accepted,
        icon: <CheckCircle2 className="w-4 h-4 text-green-500" />,
        color: "bg-green-50"
      }, {
        label: "Awaiting outcome",
        value: stats.awaiting,
        icon: <TrendingUp className="w-4 h-4 text-amber-500" />,
        color: "bg-amber-50"
      }].map(k => <div key={k.label} className={`${k.color} rounded-xl p-3 flex items-center gap-2`}>
            {k.icon}
            <div>
              <div className="text-lg font-bold text-foreground leading-none">{k.value}</div>
              <div className="text-xs text-muted-foreground">{k.label}</div>
            </div>
          </div>)}
      </div>

      {}
      {stats.stageData.length > 0 && <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Applications by Stage
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="sr-only" aria-label="Application stage counts">{stats.stageData.map(entry=><p key={entry.stage}>{entry.stage}: {entry.count}</p>)}</div><ResponsiveContainer width="100%" height={140}>
              <BarChart data={stats.stageData} margin={{
            top: 4,
            right: 4,
            left: -20,
            bottom: 0
          }}>
                <XAxis dataKey="stage" tick={{
              fontSize: 10
            }} tickLine={false} axisLine={false} />
                <YAxis tick={{
              fontSize: 10
            }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{
              fontSize: 12,
              borderRadius: 8,
              border: '1px solid hsl(var(--border))'
            }} cursor={{
              fill: 'hsl(var(--muted))'
            }} formatter={(value, name) => [`${value} applications`, name]} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {stats.stageData.map(entry => <Cell key={entry.stage} fill={STAGE_COLORS[entry.stage] || '#94a3b8'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>}

      {}
      {stats.overdue.length > 0 && <div className="bg-red-50 border border-red-200 rounded-xl p-3">
          <div className="flex items-center gap-1.5 mb-1.5">
            <AlertCircle className="w-4 h-4 text-red-500" />
            <span className="text-sm font-semibold text-red-700">
              ⚠️ Overdue Applications
            </span>
          </div>
          <p className="text-[10px] text-red-600 mb-2">
            These applications have passed their deadline. Please take action.
          </p>
          {stats.overdue.map(a => <div key={a.id} className="flex items-center justify-between text-xs py-0.5">
              <span className="font-medium text-red-800">{a.university_name}</span>
              <span className="text-red-600">
                {formatOpportunityDate(a.deadline)}
              </span>
            </div>)}
        </div>}

      {}
      {stats.upcoming.length > 0 && <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Clock className="w-4 h-4 text-amber-500" />
            <span className="text-sm font-semibold text-amber-800">
              Upcoming Deadlines
            </span>
          </div>
          <p className="text-[10px] text-amber-600 mb-2">
            Make sure you're prepared for these upcoming deadlines.
          </p>
          {stats.upcoming.map(a => {
        const daysLeft=daysUntilSast(a.deadline,today);
        return <div key={a.id} className="flex items-center justify-between text-xs py-0.5">
                <span className="font-medium text-amber-900">{a.university_name}</span>
                <span className={`font-semibold ${daysLeft <= 7 ? 'text-red-600' : 'text-amber-700'}`}>
                  {daysLeft===0?'Due today (SAST)':`${daysLeft} day${daysLeft!==1?'s':''} left`}
                </span>
              </div>;
      })}
        </div>}
    </div>;
}
ApplicationAnalytics.propTypes = propTypes;
