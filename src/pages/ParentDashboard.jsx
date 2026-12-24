import WorkspaceHeader from '@/components/dashboard/WorkspaceHeader';
import MessagingInbox from '@/components/messaging/MessagingInbox';
import useSubscriptionPrices from '@/hooks/useSubscriptionPrices';
import { useDashboardSection } from '@/lib/useDashboardSection';
import { useAuth } from '@/lib/AuthContext';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { SUBJECTS } from '@/lib/subjects';
import usePremiumAccess from '@/hooks/usePremiumAccess';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, BookOpen, TrendingUp, Star, ArrowRight, Crown } from 'lucide-react';
import { withTimeout } from '@/lib/auth-utils';
import ParentQuickActions from '@/components/parent/ParentQuickActions';
import DashboardPremiumGate from '@/components/ui/DashboardPremiumGate';
import ParentSummaryReport from '@/components/parent/ParentSummaryReport';
import WeeklyEmailReport from '@/components/parent/WeeklyEmailReport';
import ParentChildLink from '@/components/parent/ParentChildLink';
import ParentProgressDashboard from '@/components/parent/ParentProgressDashboard';

export default function ParentDashboard() {
  const { user } = useAuth() || {};
  const prices = useSubscriptionPrices();
  const amount = prices.data?.find(row => row.product === 'parent')?.amount_cents;
  const subscriptionLabel = Number.isInteger(amount) ? `R${(amount/100).toFixed(2)}/month` : 'View current price';
  const { isPremium, isOnTrial, trialDaysLeft, loading: premLoading,error:premError,refresh:retryPremium } = usePremiumAccess(user);
  const [directory, setDirectory] = useState({ owner: null, status: 'loading', tutors: [] });
  const requestVersion = useRef(0);
  const owner = user?.id;
  const current = directory.owner === owner ? directory : { status: 'loading', tutors: [] };
  const { tutors, status: directoryStatus } = current;
  const [activeSection, toggleSection] = useDashboardSection('parent');

  const loadTutors = useCallback(async () => {
    const version = ++requestVersion.current;
    if (!owner) return;
    setDirectory({ owner, status: 'loading', tutors: [] });
    try {
      const { data, error } = await withTimeout(supabase
        .from('tutor_directory')
        .select('id,full_name,subjects,is_verified')
        .eq('is_verified', true)
        .order('rating', { ascending: false })
        .limit(4));
      if (error || !Array.isArray(data)) throw error || new Error('Directory unavailable');
      if (version === requestVersion.current)
        setDirectory({ owner, status: 'ready', tutors: data });
    } catch {
      if (version === requestVersion.current)
        setDirectory({ owner, status: 'error', tutors: [] });
    }
  }, [owner]);

  useEffect(() => {
    void loadTutors();
    return () => { ++requestVersion.current; };
  }, [loadTutors]);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center max-w-sm">
          <Users className="w-16 h-16 text-primary mx-auto mb-4" />
          <h2 className="font-playfair text-2xl font-bold mb-2">Parent Dashboard</h2>
          <p className="text-muted-foreground mb-6">Please sign in to access the parent dashboard.</p>
          <Button onClick={() => window.location.href = '/login'} className="bg-primary">Sign In</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-w-0 bg-background py-4 sm:py-8">
      <div className="mx-auto w-full max-w-6xl min-w-0 px-3 sm:px-6 lg:px-8">

        <WorkspaceHeader
          title="Parent Dashboard"
          description="Follow your learner’s progress and connect with tutors."
          actions={<>
            {premLoading?<Badge variant="outline">Checking premium access…</Badge>:premError?<Button variant="outline" size="sm" onClick={retryPremium}>Retry premium access</Button>:isPremium && !isOnTrial ? (
              <Badge className="bg-secondary/20 text-amber-700 border-amber-200 gap-1.5 px-3 py-1.5">
                <Star className="w-4 h-4 fill-current" /> Premium Member
              </Badge>
            ) : isOnTrial ? (
              <Badge className="bg-blue-100 text-blue-700 border-blue-200 gap-1.5 px-3 py-1.5">
                <Star className="w-4 h-4" /> Free Trial — {trialDaysLeft}d left
              </Badge>
            ) : (
              <Button asChild size="sm" className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px] gap-1.5 bg-secondary text-secondary-foreground hover:bg-secondary/90">
                <Link to="/premium"><Crown className="w-[16px] h-[16px]" aria-hidden="true" /><span className="min-w-0 [overflow-wrap:anywhere]">Upgrade — {subscriptionLabel}</span></Link>
              </Button>
            )}
          </>}
        >
          <nav aria-label="Parent workspace tools" className="flex flex-wrap gap-x-4 gap-y-1"><Link to="/bookings" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Bookings & refunds</Link><Link to="/meetings" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Virtual Meetings</Link></nav>
        </WorkspaceHeader>

        {/* Quick Nav */}
        <div data-tour="dashboard-navigation" className="mb-6">
          <ParentQuickActions onAction={toggleSection} activeSection={activeSection} />
        </div>

        {/* ===== SECTIONS ===== */}

        {/* Link Child */}
        {activeSection === 'child' && (
          <div className="mb-6">
            <ParentChildLink user={user} />
          </div>
        )}

        {/* Progress */}
        {activeSection === 'progress' && (
          <div className="mb-6">
            <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="Child Progress Dashboard">
              <ParentProgressDashboard user={user} />
            </DashboardPremiumGate>
          </div>
        )}

        {activeSection === 'messages' && <div className="mb-6"><MessagingInbox user={user}/></div>}
        {/* Subjects */}
        {activeSection === 'subjects' && (
          <div className="mb-6">
            <Card className="border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-playfair">CAPS Subjects Overview</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {SUBJECTS.map((s) => (
                    <Link key={s.code} to={`/subjects/${s.code}`}
                      className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-muted transition-colors group">
                      <span className="text-lg">{s.icon}</span>
                      <div className="flex-1">
                        <p className="text-sm font-medium group-hover:text-primary transition-colors">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.category}</p>
                      </div>
                      <Badge variant="secondary" className="text-xs">Gr 10–12</Badge>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Find Tutors */}
        {activeSection === 'tutors' && (
          <div className="mb-6">
            <Card className="border-border">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-playfair">Top Tutors</CardTitle>
                  <Link to="/tutors" className="text-xs text-primary hover:underline">View all →</Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {directoryStatus === 'loading' ? (
                  <div role="status"><p className="sr-only">Loading featured tutors</p>{[1,2,3].map(i => <div aria-hidden="true" key={i} className="h-14 mb-2 bg-muted rounded-xl animate-pulse" />)}</div>
                ) : directoryStatus === 'error' ? (
                  <div role="alert" className="space-y-2"><p className="text-sm">The tutor directory is temporarily unavailable.</p><Button variant="outline" size="sm" onClick={loadTutors}>Retry loading tutors</Button></div>
                ) : tutors.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">No verified tutors are currently listed</p>
                ) : (
                  tutors.map((tutor) => (
                    <div key={tutor.id} className="flex items-center gap-3 p-3 rounded-xl bg-muted/50">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0">
                        {tutor.full_name?.[0] || 'T'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold">{tutor.full_name}</p>
                        <p className="text-xs text-muted-foreground truncate">{tutor.subjects?.slice(0, 2).join(', ')}</p>
                      </div>
                      {tutor.is_verified && <Badge className="bg-green-100 text-green-700 border-green-200 text-xs">Admin verified</Badge>}
                    </div>
                  ))
                )}
                <Link to="/tutors">
                  <Button variant="outline" size="sm" className="w-full gap-1.5 mt-2">
                    Find a Tutor <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Reports */}
        {activeSection === 'reports' && (
          <div className="mb-6">
            <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="Summary Report & Weekly Email">
              <div className="grid sm:grid-cols-2 gap-4">
                <ParentSummaryReport />
                <WeeklyEmailReport parentUser={user} />
              </div>
            </DashboardPremiumGate>
          </div>
        )}

        {/* Premium */}
        {activeSection === 'premium' && (
          <div className="mb-6">
            <div className="bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-6 max-w-md mx-auto text-center">
              <Star className="w-10 h-10 fill-amber-400 text-amber-400 mb-3 mx-auto" />
              <p className="font-playfair font-bold text-xl text-foreground mb-2">Premium for Your Child</p>
              <p className="text-sm text-muted-foreground mb-4">
                Give your child access to all premium study materials, past papers, AI tools and tutor notes — {subscriptionLabel} for parents.
              </p>
              <Button asChild className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px] bg-primary hover:bg-primary/90 w-full mb-2"><Link to="/premium">Upgrade to Parent Premium — {subscriptionLabel}</Link></Button>
              <p className="text-xs text-muted-foreground">See the available payment options on the Premium page.</p>
            </div>
          </div>
        )}

        {/* Default overview */}
        {!activeSection && (
          <div className="space-y-6">
            <ParentChildLink user={user} />
            <div className="grid sm:grid-cols-3 gap-4">
              {[
                { label: 'Subjects Available', value: SUBJECTS.length, icon: BookOpen, color: 'bg-primary/10 text-primary' },
                { label: 'Featured Verified Tutors', value: directoryStatus === 'ready' ? tutors.length : '—', icon: Users, color: 'bg-blue-100 text-blue-700' },
                { label: 'Grades Covered', value: '10 – 12', icon: TrendingUp, color: 'bg-green-100 text-green-700' },
              ].map(({ label, value, icon: Icon, color }) => (
                <Card key={label} className="border-border">
                  <CardContent className="pt-5 pb-4">
                    <div className={`w-9 h-9 rounded-xl ${color} flex items-center justify-center mb-2`}><Icon className="w-4 h-4" /></div>
                    <p className="font-playfair text-2xl font-bold">{value}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

          </div>
        )}
      </div>
    </div>
  );
}
