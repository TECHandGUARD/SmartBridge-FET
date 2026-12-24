import { Card, CardContent } from '@/components/ui/card';
import { Users, TrendingUp, BookOpen, Mail, UserPlus, Star } from 'lucide-react';
const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';
const actions = [{key:'messages',label:'Messages',icon:Mail,color:'bg-cyan-100 text-cyan-700',activeColor:'bg-cyan-600 text-white'}, {
  key: 'child',
  label: 'Link a Learner',
  icon: UserPlus,
  color: 'bg-primary/10 text-primary',
  activeColor: 'bg-primary text-white'
}, {
  key: 'progress',
  label: 'Progress',
  icon: TrendingUp,
  color: 'bg-blue-100 text-blue-700',
  activeColor: 'bg-blue-600 text-white'
}, {
  key: 'subjects',
  label: 'Subjects',
  icon: BookOpen,
  color: 'bg-green-100 text-green-700',
  activeColor: 'bg-green-600 text-white'
}, {
  key: 'tutors',
  label: 'Find Tutors',
  icon: Users,
  color: 'bg-purple-100 text-purple-700',
  activeColor: 'bg-purple-600 text-white'
}, {
  key: 'reports',
  label: 'Reports',
  icon: Mail,
  color: 'bg-amber-100 text-amber-700',
  activeColor: 'bg-amber-600 text-white'
}, {
  key: 'premium',
  label: 'Premium',
  icon: Star,
  color: 'bg-rose-100 text-rose-700',
  activeColor: 'bg-rose-600 text-white'
}];
export default function ParentQuickActions({
  onAction,
  activeSection
}) {
  return <Card className="min-w-0 border-border bg-card/95 backdrop-blur-sm p-[8px] sm:p-6">
      <CardContent className="px-[8px] pt-[12px] pb-[8px] sm:px-6">
        <div className="grid grid-cols-2 min-[400px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {actions.map(a => {
          const isActive = activeSection === a.key;
          return <button key={a.key} aria-pressed={isActive} onClick={() => onAction(a.key)} className={`flex flex-col items-center min-h-24 min-w-0 gap-1.5 p-[8px] rounded-xl transition-all group ${isActive ? 'bg-muted ring-1 ring-primary/30' : 'hover:bg-muted/50'}`}>
                <div className={`w-[40px] h-[40px] rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${isActive ? a.activeColor : a.color}`}>
                  <a.icon className="w-5 h-5" />
                </div>
                <span className={`min-w-0 max-w-full [overflow-wrap:anywhere] text-xs font-medium text-center leading-tight ${isActive ? 'text-foreground' : 'text-muted-foreground'}`}>{a.label}</span>
              </button>;
        })}
        </div>
      </CardContent>
    </Card>;
}
