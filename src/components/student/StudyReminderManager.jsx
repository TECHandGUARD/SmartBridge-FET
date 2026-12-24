import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SelectWithOther } from '@/components/ui/select-with-other';
import { Input } from '@/components/ui/input';
import { Bell, Plus, Trash2, Loader2, AlertCircle, Shield } from 'lucide-react';
import { toast } from 'sonner';
const FIELDS = 'id, subject, day_of_week, time, is_active';
const LIMIT = 100;
const initialForm = {subject: 'Mathematics', day_of_week: 'Monday', time: '16:00'};
const deadline = () => AbortSignal.timeout(15000);
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SUBJECT_OPTIONS = [{
  name: 'Mathematics',
  icon: '📐'
}, {
  name: 'Physical Sciences',
  icon: '⚗️'
}, {
  name: 'Life Sciences',
  icon: '🧬'
}, {
  name: 'Accounting',
  icon: '📊'
}, {
  name: 'Economics',
  icon: '📈'
}, {
  name: 'History',
  icon: '⏳'
}, {
  name: 'Geography',
  icon: '🌍'
}, {
  name: 'Business Studies',
  icon: '💼'
}, {
  name: 'English',
  icon: '📖'
}, {
  name: 'Afrikaans',
  icon: '📝'
}];
export default function StudyReminderManager({user}) {
  if (!user?.id || !user?.email) return null;
  return <ScopedReminders key={user.id + ':' + user.email} userId={user.id} email={user.email} />;
}
function ScopedReminders({userId, email}) {
  const [reminders, setReminders] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [verified, setVerified] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [form, setForm] = useState(initialForm);
  const busy = useRef(false);
  const generation = useRef(0);
  const fetchReminders = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    setVerified(false);
    setError(null);
    try {
      const {data, error: dbError} = await supabase.from('study_reminders')
        .select(FIELDS).eq('student_id', userId).order('created_at', {ascending: true})
        .order('id', {ascending: true}).limit(LIMIT + 1).abortSignal(deadline());
      if (dbError || !Array.isArray(data)) throw new Error('Unavailable');
      if (generation.current !== current) return;
      setReminders(data.slice(0, LIMIT));
      setTruncated(data.length > LIMIT);
      setVerified(true);
    } catch {
      if (generation.current === current) {
        setReminders([]);
        setTruncated(false);
        setError('Your reminders could not be loaded. Retry before making changes.');
      }
    } finally {
      if (generation.current === current) setLoading(false);
    }
  }, [userId]);
  useEffect(() => {
    fetchReminders();
    return () => { generation.current += 1; };
  }, [fetchReminders]);

  const begin = () => {
    if (busy.current || !verified || loading) return false;
    busy.current = true;
    setSaving(true);
    setError(null);
    return true;
  };
  const finish = () => { busy.current = false; setSaving(false); };
  const unconfirmed = () => {
    setVerified(false);
    setError('We could not confirm this change. Refresh your reminders before trying again.');
  };
  const handleAddReminder = async () => {
    const subject = form.subject?.trim();
    if (!subject || subject.length > 100 || !DAYS.includes(form.day_of_week) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(form.time)) {
      setError('Choose a subject, weekday and valid South African time.');
      return;
    }
    if (truncated || reminders.length >= LIMIT) return;
    if (reminders.some(r => r.subject === subject && r.day_of_week === form.day_of_week &&
      String(r.time).slice(0, 5) === form.time)) {
      setError('That weekly reminder already exists. You can enable it if it is off.');
      return;
    }
    if (!begin()) return;
    try {
      const {data, error: dbError} = await supabase.from('study_reminders').insert([{
        student_email: email, student_id: userId, subject, day_of_week: form.day_of_week,
        time: form.time, is_active: true
      }]).select(FIELDS).abortSignal(deadline()).single();
      if (dbError || !data?.id) throw new Error('Unconfirmed');
      setReminders(prev => [...prev, data].slice(0, LIMIT));
      
      toast.success('Study reminder saved');
      setShowForm(false);
      setForm(initialForm);
    } catch {
      unconfirmed();
    } finally { finish(); }
  };
  const handleRemoveReminder = async id => {
    if (!begin()) return;
    try {
      const {data, error: dbError} = await supabase.from('study_reminders').delete()
        .eq('id', id).eq('student_id', userId).select('id').abortSignal(deadline());
      if (dbError || data?.length !== 1 || data[0].id !== id) throw new Error('Unconfirmed');
      setReminders(prev => prev.filter(r => r.id !== id));
      toast.success('Reminder removed');
      if (truncated) await fetchReminders();
    } catch { unconfirmed(); } finally { finish(); }
  };
  const handleToggleActiveStatus = async reminder => {
    if (!begin()) return;
    const nextState = reminder.is_active !== true;
    try {
      let query = supabase.from('study_reminders').update({is_active: nextState})
        .eq('id', reminder.id).eq('student_id', userId);
      query = reminder.is_active == null ? query.is('is_active', null) : query.eq('is_active', reminder.is_active);
      const {data, error: dbError} = await query.select('id,is_active').abortSignal(deadline());
      if (dbError || data?.length !== 1 || data[0].id !== reminder.id || data[0].is_active !== nextState) throw new Error('Unconfirmed');
      setReminders(prev => prev.map(r => r.id === reminder.id ? {...r, is_active: nextState} : r));
      toast.success(nextState ? 'Reminder enabled' : 'Reminder disabled');
    } catch { unconfirmed(); } finally { finish(); }
  };
  if (loading) {
    return <Card className="border-border shadow-md w-full min-w-0 p-0 bg-card">
        <CardContent className="flex flex-col items-center justify-center py-12 gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
          <span className="text-xs text-muted-foreground">Loading reminders...</span>
        </CardContent>
      </Card>;
  }
  return <Card className="border-border shadow-md w-full min-w-0 p-0 bg-card">
      <CardHeader className="px-3 sm:px-4 pt-4 pb-3 border-b bg-muted/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
            <Bell className="w-4 h-4 text-primary shrink-0" /> Study Reminders
          </CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1">
              <Shield className="w-3 h-3 text-green-500" /> Private
            </Badge>
            <Button type="button" size="sm" variant="outline" className="gap-1 text-xs font-bold min-h-11 px-2.5" disabled={!verified || saving || truncated || reminders.length >= LIMIT} onClick={() => {
            setShowForm(!showForm);
            setError(null);
          }}>
              <Plus className="w-3.5 h-3.5" /> {showForm ? 'Cancel' : 'Add'}
            </Button>
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          Save your weekly study schedule using South African time (SAST). Email delivery depends on reminder service availability.
        </p>
      </CardHeader>

      <CardContent className="px-3 sm:px-4 pt-4 space-y-3">
        {}
        {error && <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-[11px] font-medium flex items-center gap-2 dark:bg-red-950/20 dark:border-red-800 dark:text-red-300">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
            <span>{error}</span>
            {!verified && <Button type="button" variant="outline" size="sm" disabled={saving} onClick={fetchReminders}>Refresh reminders</Button>}
          </div>}

        {}
        {showForm && verified && <div className="bg-muted/30 border border-border rounded-xl p-3.5 space-y-3">
            <div>
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide block mb-1">Subject *</label>
              <SelectWithOther
                value={form.subject}
                onValueChange={v => setForm(previous => ({ ...previous, subject: v }))}
                options={SUBJECT_OPTIONS.map(subject => subject.name)}
                placeholder="Select subject"
                inputPlaceholder="Enter subject name"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 [&>*]:min-w-0">
              <div>
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide block mb-1">Day *</label>
                <Select value={form.day_of_week} onValueChange={v => setForm(f => ({
              ...f,
              day_of_week: v
            }))}>
                  <SelectTrigger className="text-xs min-h-11 w-full min-w-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS.map(d => <SelectItem key={d} value={d} className="text-xs font-medium">{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide block mb-1">Time</label>
                <Input type="time" value={form.time} onChange={e => setForm(f => ({
              ...f,
              time: e.target.value
            }))} className="text-xs min-h-11 w-full min-w-0" />
              </div>
            </div>

            <Button size="sm" type="button" className="w-full bg-primary hover:bg-primary/90 text-white font-bold text-xs min-h-11" onClick={handleAddReminder} disabled={saving || !verified || truncated || reminders.length >= LIMIT}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
              {saving ? 'Saving...' : 'Save Reminder'}
            </Button>
          </div>}

        {}
        {(truncated || reminders.length >= LIMIT) && <p className="text-xs text-muted-foreground">{truncated ? "Showing the first 100 reminders. Remove one to see more." : "You have reached the 100-reminder display limit. Remove one before adding another."}</p>}
        {verified && reminders.length === 0 ? <p className="text-xs font-medium text-muted-foreground text-center py-6 border border-dashed border-border rounded-xl bg-muted/20">
            No reminders set. Add one to stay on track! 🎯
          </p> : <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-0.5">
            {reminders.map(r => {
          const matchedIcon = SUBJECT_OPTIONS.find(s => s.name === r.subject)?.icon || '📚';
          const cleanTimeLabel = typeof r.time === 'string' ? r.time.slice(0, 5) : 'Time unavailable';
          return <div key={r.id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-border bg-card hover:bg-muted/30 transition-all shadow-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-lg select-none shrink-0">{matchedIcon}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">{r.subject}</p>
                      <p className="text-[10px] font-semibold text-muted-foreground mt-0.5">
                        {r.day_of_week}s at {cleanTimeLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button type="button" variant="outline" size="sm" disabled={!verified || saving} aria-label={`${r.is_active ? 'Disable' : 'Enable'} reminder for ${r.subject}`} onClick={() => handleToggleActiveStatus(r)} className={`min-h-11 text-[10px] font-bold cursor-pointer px-2 py-0.5 ${r.is_active ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-950/30 dark:text-green-300' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                      {r.is_active ? 'Active' : 'Off'}
                    </Button>

                    <Button type="button" size="icon" variant="ghost" className="h-11 w-11 text-muted-foreground hover:text-destructive hover:bg-red-50 dark:hover:bg-red-950/20" disabled={!verified || saving} onClick={() => handleRemoveReminder(r.id)} title="Delete reminder" aria-label={`Delete reminder for ${r.subject}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>;
        })}
          </div>}

        {}
        {verified && reminders.length > 0 && <p className="text-[10px] text-muted-foreground text-center pt-1 border-t border-border/50">
            {reminders.filter(r => r.is_active).length} active · {reminders.filter(r => !r.is_active).length} inactive
          </p>}
      </CardContent>
    </Card>;
}
