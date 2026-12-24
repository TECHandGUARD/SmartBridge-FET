import FinanceApprovalInbox, {useAdminMoneyQueue} from '@/components/finance/FinanceApprovalInbox';
import MarketingPanel from '@/components/admin/MarketingPanel';
import StaffAccountsPanel from '@/components/admin/StaffAccountsPanel';
import { Link, useSearchParams } from 'react-router-dom';
import WorkspaceHeader from '@/components/dashboard/WorkspaceHeader';
import BookingActivitySummary from '@/components/tutor/BookingActivitySummary';
import {paymentOrderSummary, loadPaymentOrders} from '@/lib/payment-reporting';
import {bookingSampleCSV} from '@/lib/admin-booking-export';
import {withTimeout} from '@/lib/auth-utils';
import SponsorshipPanel from '@/components/admin/SponsorshipPanel';
import LegalDocumentsPanel from '@/components/admin/LegalDocumentsPanel';
import SubscriptionPricingPanel from '@/components/admin/SubscriptionPricingPanel';
import StudyModerationPanel from '@/components/admin/StudyModerationPanel';
import OperationsPanel from '@/components/admin/OperationsPanel';
import PaymentGatewayPanel from '@/components/admin/PaymentGatewayPanel';
import UniversityDirectoryAdmin from '@/components/admin/UniversityDirectoryAdmin';
import {getAdminNotificationEmails} from '@/lib/admin-notifications';
import {createClientReporter} from '@/lib/monitoring';
// src/pages/AdminDashboard.jsx
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/lib/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Users, FileText, DollarSign, Shield, TrendingUp,
  BookOpen, Send, Loader2, RefreshCw, Star, Cpu, CheckCircle, XCircle, Clock
} from 'lucide-react';
import { toast } from 'sonner';

// ============================================================
// 🔧 SOFT-CODED CONFIGURATION
// ============================================================

const ADMIN_TOOL_GROUPS = [
  { label: 'People and access', tools: [
    { value: 'registrations', label: 'Registrations' },
    { value: 'users', label: 'Users' },
    { value: 'user-viewer', label: 'User Viewer' },
    { value: 'staff-accounts', label: 'Staff Accounts' },
    { value: 'verification', label: 'Tutor Verification' },
    { value: 'documents', label: 'Doc Verification' },
    { value: 'tutors', label: 'Tutor Analytics' },
  ] },
  { label: 'Finance', tools: [
    { value: 'financial', label: 'Financial' },
    { value: 'earnings', label: 'Earnings' },
    { value: 'payouts', label: 'Booking Payments' },
    { value: 'subscription-pricing', label: 'Subscription Prices' },
    { value: 'payment-gateways', label: 'Payment Gateways' },
    { value: 'sponsorship', label: 'Sponsored tutoring' },
  ] },
  { label: 'Learning and content', tools: [
    { value: 'content', label: 'Content' },
    { value: 'caps', label: 'CAPS Docs' },
    { value: 'knowledge', label: 'Knowledge Base' },
    { value: 'opportunities', label: 'Opportunities' },
    { value: 'university-directory', label: 'Universities' },
    { value: 'assessment-moderation', label: 'Assessment approvals' },
  ] },
  { label: 'Community and growth', tools: [
    { value: 'reports', label: 'Parent Reports' },
    { value: 'moderation', label: 'Moderation' },
    { value: 'study-moderation', label: 'Study moderation' },
    { value: 'ratings', label: 'Ratings' },
    { value: 'leaderboard', label: 'Study Activity' },
    { value: 'announcements', label: 'Announcements' },
    { value: 'marketing', label: 'Marketing' },
  ] },
  { label: 'Platform settings', tools: [
    { value: 'operations', label: 'Operations' },
    { value: 'activity', label: 'Activity' },
    { value: 'feature-flags', label: 'Feature Flags' },
    { value: 'ai-config', label: 'AI Config' },
    { value: 'legal-documents', label: 'Legal documents' },
    { value: 'system', label: 'System Test' },
  ] },
];

const CONFIG = {
  APP_NAME: import.meta.env.VITE_APP_NAME || 'SmartBridge FET',

// ✅ PAGINATION CONFIGURATION FOR 200,000+ USERS
  PAGINATION: {
    DEFAULT_PAGE_SIZE: Number(import.meta.env.VITE_ADMIN_PAGE_SIZE) || 50,
    MAX_PAGE_SIZE: Number(import.meta.env.VITE_ADMIN_MAX_PAGE_SIZE) || 100,
    ENABLE_VIRTUAL_SCROLL: import.meta.env.VITE_ENABLE_VIRTUAL_SCROLL !== 'false',
  },

  // ✅ DATA LOADING STRATEGY
  DATA_LOADING: {
    INITIAL_LOAD: Number(import.meta.env.VITE_ADMIN_INITIAL_LOAD) || 50,
    BATCH_SIZE: Number(import.meta.env.VITE_ADMIN_BATCH_SIZE) || 100,
    MAX_TOTAL: Number(import.meta.env.VITE_ADMIN_MAX_TOTAL) || 10000,
  },

  MESSAGES: {
    LOADING: import.meta.env.VITE_ADMIN_LOADING_MSG || 'Loading dashboard...',
    ACCESS_DENIED: import.meta.env.VITE_ADMIN_ACCESS_DENIED_MSG || 'Access Denied',
    ACCESS_DENIED_DESC: import.meta.env.VITE_ADMIN_ACCESS_DENIED_DESC || 'This area is restricted to administrators only.',
    REFRESH: import.meta.env.VITE_ADMIN_REFRESH_BTN || 'Refresh',
    REFRESHING: import.meta.env.VITE_ADMIN_REFRESHING_BTN || 'Refreshing...',
    NO_DATA: import.meta.env.VITE_ADMIN_NO_DATA_MSG || 'No data found.',
    ERROR_LOADING: import.meta.env.VITE_ADMIN_ERROR_LOADING || 'Failed to load dashboard data',
    COMPONENT_ERROR: import.meta.env.VITE_ADMIN_COMPONENT_ERROR || 'Failed to load this panel. Please try again.',
    LOADING_MORE: import.meta.env.VITE_ADMIN_LOADING_MORE || 'Loading more...',
    NO_MORE: import.meta.env.VITE_ADMIN_NO_MORE || 'No more records to load.',
  },

  FEATURES: {
    ENABLE_REAL_TIME: import.meta.env.VITE_ADMIN_ENABLE_REAL_TIME !== 'false',
    ENABLE_POLLING: import.meta.env.VITE_ADMIN_ENABLE_POLLING !== 'false',
    ENABLE_EMAIL_TEST: import.meta.env.VITE_ADMIN_ENABLE_EMAIL_TEST !== 'false',
    ENABLE_EXPORT: import.meta.env.VITE_ADMIN_ENABLE_EXPORT !== 'false',
    ENABLE_PAGINATION: import.meta.env.VITE_ADMIN_ENABLE_PAGINATION !== 'false',
  },

  REALTIME: {
    DEBOUNCE_DELAY: Number(import.meta.env.VITE_ADMIN_DEBOUNCE_DELAY) || 3000,
    POLLING_INTERVAL: Number(import.meta.env.VITE_ADMIN_POLLING_INTERVAL) || 300000,
  },

  CURRENCY: import.meta.env.VITE_PREMIUM_CURRENCY || 'R',
};

// ============================================================
// 🛡️ Error Boundary for Subcomponents
// ============================================================

class SubComponentErrorBoundary extends React.Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(){createClientReporter(supabase)('render_error');}
  render(){
    if(this.state.failed) return <Card role="alert"><CardContent className="py-6"><p>{CONFIG.MESSAGES.COMPONENT_ERROR}</p><Button type="button" onClick={()=>this.setState({failed:false})}>Retry</Button></CardContent></Card>;
    return this.props.children;
  }
}

function SafeSubComponent({ children }) {
  return (
    <SubComponentErrorBoundary>
      {children}
    </SubComponentErrorBoundary>
  );
}

// ============================================================
// 📊 Paginated Users Table Component
// ============================================================

function PaginatedUsersTable({ users, totalCount, loading, onLoadMore, hasMore }) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredUsers = useMemo(() => {
    if (!searchTerm.trim()) return users;
    return users.filter(u =>
      u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.full_name?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [users, searchTerm]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="font-playfair">
            Registered Users ({totalCount===null?'total unavailable':totalCount.toLocaleString()})
          </CardTitle>
          <div className="flex items-center gap-2">
            <Input
              placeholder="Search users..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="max-w-xs h-8 text-xs"
            />
            <Badge variant="outline" className="text-xs">
              Showing {users.length}{totalCount===null?' loaded':' of '+totalCount.toLocaleString()}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase tracking-wider">
                <th className="text-left py-2 pr-4">Name</th>
                <th className="text-left py-2 pr-4">Email</th>
                <th className="text-left py-2 pr-4">Role</th>
                <th className="text-left py-2">Subscription</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map(u => (
                <tr key={u.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                  <td className="py-2.5 pr-4 font-medium">{u.full_name || '—'}</td>
                  <td className="py-2.5 pr-4 text-muted-foreground text-xs">{u.email}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant="outline" className="text-xs capitalize">{u.role || 'user'}</Badge>
                  </td>
                  <td className="py-2.5">
                    {u.is_premium ? (
                      <Badge className="bg-amber-100 text-amber-700 text-xs gap-1">
                        <Star className="w-2.5 h-2.5 fill-current" /> Premium
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-xs">Free</Badge>
                    )}
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr><td colSpan={4} className="text-center py-8 text-muted-foreground">{CONFIG.MESSAGES.NO_DATA}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Load More Button */}
        {hasMore && !searchTerm && (
          <div className="mt-4 flex justify-center">
            <Button
              variant="outline"
              size="sm"
              onClick={onLoadMore}
              disabled={loading}
              className="gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {CONFIG.MESSAGES.LOADING_MORE}
                </>
              ) : (
                <>
                  <Users className="w-3.5 h-3.5" />
                  Load More Users
                </>
              )}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================
// Sub-Panel Component Imports
// ============================================================

import TutorEarningsTable from '@/components/admin/TutorEarningsTable';
import StudentLeaderboard from '@/components/admin/StudentLeaderboard';
import AutoParentReports from '@/components/admin/AutoParentReports';
import TutorVerificationHub from '@/components/admin/TutorVerificationHub';
import TutorPayoutDashboard from '@/components/admin/TutorPayoutDashboard';
import CAPSDocumentManager from '@/components/admin/CAPSDocumentManager';
import ResourceRatingsPanel from '@/components/admin/ResourceRatingsPanel';
import OpportunitiesContentReview from '@/components/admin/OpportunitiesContentReview';
import DocumentVerificationPanel from '@/components/admin/DocumentVerificationPanel';
import UserRegistrationsPanel from '@/components/admin/UserRegistrationsPanel';
import AdminUserViewer from '@/components/admin/AdminUserViewer';
import FeatureFlagPanel from '@/components/admin/FeatureFlagPanel';
import ContentModerationPanel from '@/components/admin/ContentModerationPanel';
import AssessmentModerationPanel from '@/components/admin/AssessmentModerationPanel';
import AnnouncementManager from '@/components/admin/AnnouncementManager';
import KnowledgeBaseManager from '@/components/admin/KnowledgeBaseManager';
import SystemConfigPanel from '@/components/admin/SystemConfigPanel';

// ============================================================
// Main Component
// ============================================================

export default function AdminDashboard() {
  const {user,isAdmin}=useAuth();
  return <AdminWorkspace key={(user?.id||'signed-out')+':'+(isAdmin?'admin':'other')} user={user} isAdmin={isAdmin}/>;
}
function AdminWorkspace({user,isAdmin}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTool = searchParams.get('section');
  const activeAdminTab = ADMIN_TOOL_GROUPS.some(group => group.tools.some(tool => tool.value === requestedTool))
    ? requestedTool
    : 'registrations';
  const setActiveAdminTab = value => setSearchParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('section', value);
    return next;
  });
  const financeQueue = useAdminMoneyQueue(user?.id,isAdmin);

  // ---------- State ----------
  const [users, setUsers] = useState([]);
  const [totalUserCount, setTotalUserCount] = useState(null);
  const [dataFailures,setDataFailures]=useState([]);
  const datasetVersion=useRef(0);
  const [hasMoreUsers, setHasMoreUsers] = useState(true);
  const [usersPage, setUsersPage] = useState(0);

  const [tutors, setTutors] = useState([]);
  const [resources, setResources] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [paymentOrders, setPaymentOrders] = useState([]);
  const [paymentError, setPaymentError] = useState(false);
  const [logs, setLogs] = useState([]);
  const [bannerClicks, setBannerClicks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Email test state
  const [testEmailTarget, setTestEmailTarget] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [emailLogs, setEmailLogs] = useState([]);

  // ---------- Architectural Guard Rails ----------
  const isFetchingRef = useRef(false);
  const abortControllerRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const isMountedRef = useRef(true);

  // Aggregate values distinguish unavailable data from empty or bounded samples.
  const loadDashboardData=useCallback(async(isManualRefresh=false)=>{
    if(!user?.id||!isAdmin||isFetchingRef.current)return;
    isFetchingRef.current=true;
    const version=++datasetVersion.current;
    setLoadingMore(false);
    if(isManualRefresh)setRefreshing(true);
    abortControllerRef.current?.abort();
    const controller=new AbortController();
    abortControllerRef.current=controller;
    const signal=controller.signal;
    const bounded=query=>withTimeout(query.abortSignal(signal)).catch(error=>({error,data:null}));
    const names=['user count','users','tutors','resources','subscriptions','bookings','activity','banner clicks','payment receipts'];
    try{
      const result=await Promise.all([
        bounded(supabase.from('users').select('id',{count:'exact',head:true})),
        bounded(supabase.from('users').select('*').order('created_at',{ascending:false}).order('id').range(0,CONFIG.PAGINATION.DEFAULT_PAGE_SIZE-1)),
        bounded(supabase.from('tutor_profiles').select('*').order('created_at',{ascending:false}).limit(200)),
        bounded(supabase.from('resources').select('*').order('created_at',{ascending:false}).limit(200)),
        bounded(supabase.from('subscriptions').select('*').eq('status','active').limit(200)),
        bounded(supabase.from('tutor_bookings').select('*').order('created_at',{ascending:false}).limit(200)),
        bounded(supabase.from('activity_log').select('*').order('created_at',{ascending:false}).limit(100)),
        bounded(supabase.from('banner_clicks').select('id').order('click_timestamp',{ascending:false}).limit(1000)),
        withTimeout(loadPaymentOrders(supabase,signal)).then(data=>({data,error:null})).catch(error=>({data:null,error}))
      ]);
      if(!isMountedRef.current||version!==datasetVersion.current)return;
      const failed=result.map((item,i)=>item.error||(i===0?typeof item.count!=='number':!Array.isArray(item.data))?names[i]:null).filter(Boolean);
      const rows=index=>failed.includes(names[index])?[]:result[index].data;
      setDataFailures(failed);
      setTotalUserCount(failed.includes('user count')?null:result[0].count);
      setUsers(rows(1));setHasMoreUsers(rows(1).length>=CONFIG.PAGINATION.DEFAULT_PAGE_SIZE);setUsersPage(1);
      setTutors(rows(2));setResources(rows(3));setSubscriptions(rows(4));setBookings(rows(5));setLogs(rows(6));setBannerClicks(rows(7));
      setPaymentOrders(rows(8));setPaymentError(failed.includes('payment receipts'));
    }catch{
      if(isMountedRef.current&&version===datasetVersion.current){setDataFailures(names);setTotalUserCount(null);setUsers([]);setHasMoreUsers(false);setTutors([]);setResources([]);setSubscriptions([]);setBookings([]);setLogs([]);setBannerClicks([]);setPaymentOrders([]);setPaymentError(true);}
    }finally{
      controller.abort();
      if(isMountedRef.current&&version===datasetVersion.current){isFetchingRef.current=false;setLoading(false);setRefreshing(false);}
    }
  },[user?.id,isAdmin]);

  // ---------- Load More Users (Pagination) ----------
  const loadMoreUsers = useCallback(async () => {
    if (loadingMore || !hasMoreUsers || isFetchingRef.current || !isAdmin) return;
    const version=datasetVersion.current;

    setLoadingMore(true);
    const PAGE_SIZE = CONFIG.PAGINATION.DEFAULT_PAGE_SIZE;
    const start = users.length;
    const end = start + PAGE_SIZE - 1;

    try {
      const {data,error}=await withTimeout(supabase.from('users').select('*').order('created_at',{ascending:false}).order('id').range(start,end));

      if (error) throw error;

      if (isMountedRef.current&&version===datasetVersion.current) {
        setUsers(prev => [...prev, ...(data || []).filter(row=>!prev.some(old=>old.id===row.id))]);
        setHasMoreUsers((data?.length || 0) >= PAGE_SIZE);
        setUsersPage(prev => prev + 1);
      }
    } catch (err) {
      console.error('Error loading more users:', err);
      toast.error('Failed to load more users');
    } finally {
      if (isMountedRef.current&&version===datasetVersion.current) {
        setLoadingMore(false);
      }
    }
  }, [users.length, hasMoreUsers, loadingMore,isAdmin]);

  // ---------- Real-time Subscriptions (Debounced) ----------
  useEffect(() => {
    isMountedRef.current = true;

    if (!user?.id || !isAdmin) {
      setLoading(false);
      return;
    }

    // Initial load
    loadDashboardData(false);

    const handleRealtimeUpdate = () => {
      if (!CONFIG.FEATURES.ENABLE_REAL_TIME) return;

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      debounceTimerRef.current = setTimeout(() => {
        if (isMountedRef.current && !isFetchingRef.current) {
          loadDashboardData(false);
        }
        debounceTimerRef.current = null;
      }, CONFIG.REALTIME.DEBOUNCE_DELAY);
    };

    const channels = [
      supabase
        .channel('admin-resources')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'resources' }, handleRealtimeUpdate)
        .subscribe(),

      supabase
        .channel('admin-bookings')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tutor_bookings' }, handleRealtimeUpdate)
        .subscribe(),

      supabase
        .channel('admin-payments')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_orders' }, handleRealtimeUpdate)
        .subscribe(),

      supabase
        .channel('admin-users')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, handleRealtimeUpdate)
        .subscribe()
    ];

    let fallbackInterval = null;
    if (CONFIG.FEATURES.ENABLE_POLLING) {
      fallbackInterval = setInterval(() => {
        if (isMountedRef.current && !isFetchingRef.current) {
          loadDashboardData(false);
        }
      }, CONFIG.REALTIME.POLLING_INTERVAL);
    }

    return () => {
      isMountedRef.current = false;
      ++datasetVersion.current;
      isFetchingRef.current=false;

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (fallbackInterval) {
        clearInterval(fallbackInterval);
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      channels.forEach(channel => {
        try {
          supabase.removeChannel(channel);
        } catch (e) {}
      });
    };
  }, [user?.id,isAdmin,loadDashboardData]);

  // ---------- Resource Approval/Rejection ----------
  const handleApproveResource = async (resource) => {
    try {
      const { error } = await supabase
        .from('resources')
        .update({
          is_approved: true,
          is_rejected: false,
          approved_at: new Date().toISOString(),
          approved_by: user?.email
        })
        .eq('id', resource.id);

      if (error) throw error;

      await supabase
        .from('activity_log')
        .insert({
          event_type: 'resource_approved',
          user_email: user?.email,
          description: `Approved: "${resource.title}" by ${user?.email}`
        });

      setResources(prev =>
        prev.map(r => r.id === resource.id ? { ...r, is_approved: true, is_rejected: false } : r)
      );

      toast.success(`✅ "${resource.title}" approved`);
    } catch (err) {
      console.error('Error approving resource:', err);
      toast.error('Failed to approve resource');
    }
  };

  const handleRejectResource = async (resource) => {
    const reason = prompt('Please provide a reason for rejection:');
    if (reason === null) return;

    try {
      const { error } = await supabase
        .from('resources')
        .update({
          is_approved: false,
          is_rejected: true,
          rejected_at: new Date().toISOString(),
          rejected_by: user?.email,
          rejection_reason: reason || 'Not specified'
        })
        .eq('id', resource.id);

      if (error) throw error;

      await supabase
        .from('activity_log')
        .insert({
          event_type: 'resource_rejected',
          user_email: user?.email,
          description: `Rejected: "${resource.title}" by ${user?.email}`
        });

      setResources(prev =>
        prev.map(r => r.id === resource.id ? { ...r, is_approved: false, is_rejected: true } : r)
      );

      toast.warning(`❌ "${resource.title}" rejected`);
    } catch (err) {
      console.error('Error rejecting resource:', err);
      toast.error('Failed to reject resource');
    }
  };

  // ---------- Email Test ----------
  const sendTestEmail = async () => {
    if (!CONFIG.FEATURES.ENABLE_EMAIL_TEST) {
      toast.info('Email testing is disabled.');
      return;
    }

    if (!testEmailTarget.trim()) {
      toast.error('Enter an email address.');
      return;
    }

    setTestEmailSending(true);
    const logEntry = {
      to: testEmailTarget,
      time: new Date().toLocaleTimeString('en-ZA'),
      status: 'sending'
    };
    setEmailLogs(prev => [logEntry, ...prev]);

    try {
      const { error } = await supabase.functions.invoke('send-email', {
        body: {
          to: testEmailTarget,
          subject: `✅ ${CONFIG.APP_NAME} — Email System Test`,
          text: `This is a test email from the ${CONFIG.APP_NAME} Admin Dashboard.\n\nIf you received this, the email notification system is working correctly.\n\nTime: ${new Date().toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' })} SAST\n\n— ${CONFIG.APP_NAME} System`,
          from_name: CONFIG.APP_NAME
        }
      });

      if (error) throw error;

      setEmailLogs(prev => prev.map((e, i) =>
        i === 0 ? { ...e, status: 'sent ✅' } : e
      ));

      toast.success(`Test email sent to ${testEmailTarget}`);
      setTestEmailTarget('');
    } catch (err) {
      setEmailLogs(prev => prev.map((e, i) =>
        i === 0 ? { ...e, status: `failed ❌: ${err.message}` } : e
      ));
      toast.error(`Failed: ${err.message}`);
    } finally {
      setTestEmailSending(false);
    }
  };

  const sendBothAdminTestEmails = async () => {
    if (!CONFIG.FEATURES.ENABLE_EMAIL_TEST) {
      toast.info('Email testing is disabled.');
      return;
    }

    setTestEmailSending(true);
    try {
      const adminEmails = await getAdminNotificationEmails(supabase);
      await Promise.all(adminEmails.map(async email => {
        const {error} = await supabase.functions.invoke('send-email', {
          body: {
            to: email,
            subject: `🔔 ${CONFIG.APP_NAME} — Admin Notification Test`,
            text: `This is a test of the admin notification system.\n\nYou are receiving this because you are a Super Admin on ${CONFIG.APP_NAME}.\n\nSystem: ONLINE ✅\nTime: ${new Date().toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' })} SAST\n\n— ${CONFIG.APP_NAME} Admin System`,
            from_name: CONFIG.APP_NAME
          }
        });
        if(error) throw error;
      }));

      toast.success('Test emails sent to all admin addresses!');
      setEmailLogs(prev => [
        { to: adminEmails.join(' & '), time: new Date().toLocaleTimeString('en-ZA'), status: 'sent ✅' },
        ...prev
      ]);
    } catch (err) {
      toast.error(`Failed: ${err.message}`);
    } finally {
      setTestEmailSending(false);
    }
  };

  // ---------- Export Bookings ----------
  const exportBookingsCSV = () => {
    if (!CONFIG.FEATURES.ENABLE_EXPORT) {
      toast.info('Export is disabled.');
      return;
    }

    if(dataFailures.includes('bookings')){toast.error('Bookings are unavailable. Refresh before exporting.');return;}
    const {count,csv}=bookingSampleCSV(bookings);
    if(!count){toast.info('No confirmed or completed bookings in the loaded sample');return;}
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bookings-export-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success(`Exported ${count} bookings from the latest 200-record sample`);
  };

  // ---------- Metrics Calculations ----------
  const paymentSummary = paymentOrderSummary(paymentOrders);
  const premiumRevenue = paymentSummary.liveSubscriptionReceipts;
  const bookingRevenue = paymentSummary.liveBookingReceipts;
  const totalRevenue = paymentSummary.liveReceipts;

  const tutorLeaderboard = tutors.map(t => ({
    ...t,
    uploads: resources.filter(r => r.tutor_email === t.user_email).length,
    bookingCount: bookings.filter(b => b.tutor_email === t.user_email).length,
  })).sort((a, b) => (b.uploads + b.bookingCount) - (a.uploads + a.bookingCount));

  // ---------- Access Control Check ----------
  const isSuperAdmin = user?.is_super_admin === true;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground animate-pulse">{CONFIG.MESSAGES.LOADING}</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center max-w-sm">
          <Shield className="w-16 h-16 text-destructive mx-auto mb-4" />
          <h2 className="font-playfair text-2xl font-bold mb-2">{CONFIG.MESSAGES.ACCESS_DENIED}</h2>
          <p className="text-muted-foreground">{CONFIG.MESSAGES.ACCESS_DENIED_DESC}</p>
          {user && <p className="text-xs text-muted-foreground mt-2">Your role: {user.role || 'none'}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-w-0 bg-background py-4 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <WorkspaceHeader
          title="Admin workspace"
          description={`Manage ${CONFIG.APP_NAME} accounts, content, payments, and platform settings.`}
          actions={<Button size="sm" variant="outline" className="gap-1.5" onClick={() => loadDashboardData(true)} disabled={refreshing}>
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? CONFIG.MESSAGES.REFRESHING : CONFIG.MESSAGES.REFRESH}
          </Button>}
        >
          <nav aria-label="Admin workspace shortcuts" className="flex flex-wrap gap-x-5 gap-y-1">
            <Link to="/admin/security" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">Account security</Link>
            <Link to="/meetings" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">Virtual Meetings</Link>
            <Link to="/presentations" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">Presentation Studio</Link>
          </nav>
        </WorkspaceHeader>
        <FinanceApprovalInbox queue={financeQueue} userId={user?.id}/>

        {dataFailures.length>0&&<section role="alert" className="mb-4 space-y-2 rounded-xl border p-3 text-sm"><p>Some dashboard data could not be verified: {dataFailures.join(', ')}. Other tools remain available.</p><Button size="sm" variant="outline" onClick={()=>loadDashboardData(true)} disabled={refreshing}>Retry dashboard data</Button></section>}
        {/* Summary stats */}
        <dl data-tour="dashboard-stats" className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-5">
          {[
            { label: 'Total Users', value: totalUserCount===null?'Unavailable':totalUserCount.toLocaleString(), icon: Users, color: 'bg-blue-100 text-blue-700' },
            { label: 'Active subscriptions (≤200 loaded)', value: dataFailures.includes('subscriptions')?'Unavailable':subscriptions.length, icon: TrendingUp, color: 'bg-amber-100 text-amber-700' },
            { label: 'Recent resources (≤200)', value: dataFailures.includes('resources')?'Unavailable':resources.length, icon: BookOpen, color: 'bg-primary/10 text-primary' },
            { label: `Live payment receipts (${CONFIG.CURRENCY})`, value: paymentError ? 'Unavailable' : `${CONFIG.CURRENCY}${totalRevenue.toFixed(2)}`, icon: DollarSign, color: 'bg-green-100 text-green-700' },
            { label: 'Recent banner clicks (≤1,000)', value: dataFailures.includes('banner clicks')?'Unavailable':bannerClicks.length, icon: TrendingUp, color: 'bg-purple-100 text-purple-700' }
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-4">
              <div className={`mb-2 flex h-7 w-7 items-center justify-center rounded-lg ${color}`}>
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 break-words font-playfair text-lg font-bold sm:text-xl">{value}</dd>
            </div>
          ))}
        </dl>

        <div data-tour="dashboard-navigation">
          <Tabs value={activeAdminTab} onValueChange={setActiveAdminTab} orientation="vertical" activationMode="manual" className="min-w-0 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="lg:sticky lg:top-6">
              <div className="mb-4 lg:hidden">
                <label htmlFor="admin-mobile-section" className="mb-2 block text-sm font-semibold">Admin tools</label>
                <select id="admin-mobile-section" className="min-h-12 w-full rounded-xl border border-input bg-card px-3 py-2 text-base text-foreground" value={activeAdminTab} onChange={e => setActiveAdminTab(e.target.value)}>
                  {ADMIN_TOOL_GROUPS.map(group => <optgroup key={group.label} label={group.label}>
                    {group.tools.map(tool => <option key={tool.value} value={tool.value}>{tool.label}</option>)}
                  </optgroup>)}
                </select>
              </div>
              <TabsList aria-label="Admin workspace navigation" className="hidden h-auto max-h-[calc(100dvh-3rem)] w-full flex-col items-stretch justify-start gap-4 overflow-y-auto overscroll-contain rounded-xl border bg-card p-3 lg:flex">
                {ADMIN_TOOL_GROUPS.map(group => (
                  <div key={group.label} role="group" aria-label={group.label} className="flex shrink-0 flex-col gap-0.5">
                    <div aria-hidden="true" className="px-2 pb-1 text-xs font-semibold text-muted-foreground">{group.label}</div>
                    {group.tools.map(tool => (
                      <TabsTrigger key={tool.value} value={tool.value} className="min-h-9 justify-start whitespace-normal px-2 text-left data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none">
                        {tool.label}
                      </TabsTrigger>
                    ))}
                  </div>
                ))}
              </TabsList>
            </div>
            <div className="min-w-0">
          {/* ============================================================
              TAB CONTENT WITH ERROR BOUNDARIES
              ============================================================ */}

          <TabsContent value="registrations">
            <SafeSubComponent>
              <UserRegistrationsPanel />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="verification">
            <SafeSubComponent>
              <TutorVerificationHub />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="users">
            <SafeSubComponent>
              {dataFailures.includes('users')?<p role="alert">User list could not load. Retry dashboard data.</p>:<PaginatedUsersTable
                users={users}
                totalCount={totalUserCount}
                loading={loadingMore}
                onLoadMore={loadMoreUsers}
                hasMore={hasMoreUsers}
              />}
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="tutors">
            <SafeSubComponent>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="font-playfair">Tutor activity (loaded samples)</CardTitle>
                </CardHeader>
                <CardContent>
                  {dataFailures.some(name=>['tutors','resources','bookings'].includes(name)) ? <p role="alert">Tutor activity sample unavailable. Retry dashboard data.</p> : tutorLeaderboard.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8 text-sm">{CONFIG.MESSAGES.NO_DATA}</p>
                  ) : (
                    <div className="space-y-3">
                      {tutorLeaderboard.map((t, i) => (
                        <div key={t.id} className="flex items-center gap-4 p-3 rounded-xl bg-muted/50">
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                            i === 0 ? 'bg-amber-400 text-white' :
                            i === 1 ? 'bg-gray-300 text-gray-700' :
                            i === 2 ? 'bg-orange-300 text-white' :
                            'bg-muted text-muted-foreground'
                          }`}>
                            {i + 1}
                          </span>
                          <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold flex-shrink-0">
                            {t.full_name?.[0] || 'T'}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-sm">{t.full_name}</p>
                            <p className="text-xs text-muted-foreground">{t.subjects?.slice(0, 2).join(', ')}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold">{t.uploads} uploads</p>
                            <p className="text-xs text-muted-foreground">{t.bookingCount} bookings</p>
                          </div>
                          {t.is_verified && (
                            <Badge className="bg-green-100 text-green-700 text-xs gap-1">
                              <CheckCircle className="w-3 h-3" /> Admin verified
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="earnings">
            <SafeSubComponent>
              <div className="space-y-4">
                {dataFailures.includes('bookings')?<p role="alert">Booking activity unavailable. Retry dashboard data.</p>:<BookingActivitySummary bookings={bookings} recent />}
                {dataFailures.some(name=>['bookings','tutors'].includes(name))?<p role="alert">Tutor value summary unavailable. Retry dashboard data.</p>:<><p className="text-sm text-muted-foreground">Tutor values reflect the latest 200 tutor and booking rows, not an accounting ledger.</p><TutorEarningsTable tutors={tutors} bookings={bookings} /></>}

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="font-playfair text-base flex items-center justify-between">
                      Bulk Booking Export
                      <Button size="sm" className="bg-primary gap-1.5 text-xs" disabled={dataFailures.includes('bookings')} onClick={exportBookingsCSV}>
                        <FileText className="w-3.5 h-3.5" /> Export CSV
                      </Button>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      Exports confirmed and completed bookings from the latest 200 loaded records, not the full ledger. The export contains learner contact information; keep it private.
                    </p>
                    <p className="text-sm font-medium mt-1">
                      {dataFailures.includes('bookings')?'Booking sample unavailable':bookings.filter(b => b.status === 'confirmed' || b.status === 'completed').length+' bookings ready to export.'}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="payouts">
        <div className="mb-6 rounded-xl border p-4 space-y-1">
          {paymentError ? <p role="alert">Payment totals could not load. Refresh to retry.</p> : <>
            <p className="font-semibold">Test payments: {CONFIG.CURRENCY}{paymentSummary.testPaymentValue.toFixed(2)} · {paymentSummary.testPayments} verified</p>
            <p className="text-sm">Test refunds confirmed: {CONFIG.CURRENCY}{paymentSummary.testRefundedValue.toFixed(2)} · {paymentSummary.testRefundsAwaitingConfirmation} awaiting provider confirmation</p>
          </>}
          <p className="text-xs text-muted-foreground">This is a snapshot of recorded live receipts less confirmed full refunds, including payments for canceled bookings awaiting refunds. It is not bank reconciliation or platform profit. Test amounts are simulated and excluded. Yoco refunds require live payments; test payments cannot be refunded.</p>
        </div>
            <SafeSubComponent>
              <TutorPayoutDashboard financeQueue={financeQueue}/>
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="leaderboard">
            <SafeSubComponent>
              <StudentLeaderboard />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="reports">
            <SafeSubComponent>
              <AutoParentReports />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="content">
            <SafeSubComponent>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="font-playfair">Study Materials ({dataFailures.includes('resources')?'unavailable':resources.length+' recent'})</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {resources.map(r => (
                      <div key={r.id} className="flex items-center gap-3 p-3 rounded-xl border border-border hover:bg-muted/30 transition-colors">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{r.title}</p>
                          <p className="text-xs text-muted-foreground">{r.subject} • {r.grade} • {r.type}</p>
                        </div>
                        <div className="flex-shrink-0">
                          {r.is_approved && !r.is_rejected && (
                            <Badge className="bg-green-100 text-green-700 text-xs gap-1">
                              <CheckCircle className="w-3 h-3" /> Approved
                            </Badge>
                          )}
                          {r.is_rejected && (
                            <Badge className="bg-red-100 text-red-700 text-xs gap-1">
                              <XCircle className="w-3 h-3" /> Rejected
                            </Badge>
                          )}
                          {!r.is_approved && !r.is_rejected && (
                            <Badge variant="outline" className="text-xs gap-1">
                              <Clock className="w-3 h-3" /> Pending
                            </Badge>
                          )}
                        </div>
                        <div className="flex gap-1.5 flex-shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 gap-1 text-xs text-green-700 border-green-200 hover:bg-green-50"
                            onClick={() => handleApproveResource(r)}
                            disabled={r.is_approved}
                          >
                            <CheckCircle className="w-3 h-3" /> Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 gap-1 text-xs text-red-700 border-red-200 hover:bg-red-50"
                            onClick={() => handleRejectResource(r)}
                            disabled={r.is_rejected}
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </Button>
                        </div>
                      </div>
                    ))}
                    {dataFailures.includes('resources') ? <p role="alert">Study materials could not be loaded. Retry dashboard data.</p> : resources.length === 0 && (
                      <p className="text-center text-muted-foreground py-8 text-sm">{CONFIG.MESSAGES.NO_DATA}</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="marketing"><SafeSubComponent><MarketingPanel /></SafeSubComponent></TabsContent>
          <TabsContent value="staff-accounts"><SafeSubComponent><StaffAccountsPanel /></SafeSubComponent></TabsContent>
          <TabsContent value="sponsorship"><SafeSubComponent><SponsorshipPanel /></SafeSubComponent></TabsContent>
          <TabsContent value="subscription-pricing"><SafeSubComponent><SubscriptionPricingPanel /></SafeSubComponent></TabsContent>
          <TabsContent value="legal-documents"><SafeSubComponent><LegalDocumentsPanel /></SafeSubComponent></TabsContent>
          <TabsContent value="payment-gateways"><SafeSubComponent><PaymentGatewayPanel /></SafeSubComponent></TabsContent>
          <TabsContent value="study-moderation"><SafeSubComponent><StudyModerationPanel /></SafeSubComponent></TabsContent>
          <TabsContent value="operations"><SafeSubComponent><OperationsPanel /></SafeSubComponent></TabsContent>
          <TabsContent value="university-directory"><SafeSubComponent><UniversityDirectoryAdmin /></SafeSubComponent></TabsContent>
          <TabsContent value="financial">
            <SafeSubComponent>
              {dataFailures.includes('bookings')?<p role="alert">Booking activity unavailable. Retry dashboard data.</p>:<BookingActivitySummary bookings={bookings} recent />}
              <div className="grid sm:grid-cols-2 gap-6 mt-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="font-playfair text-lg">Live subscription receipts</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="font-playfair text-4xl font-bold text-primary">{paymentError?'Unavailable':CONFIG.CURRENCY+premiumRevenue.toFixed(2)}</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {dataFailures.includes('subscriptions')?'Subscription sample unavailable':subscriptions.length+' active subscriptions in loaded sample (up to 200)'}
                    </p>
                    <div className="mt-4 space-y-2">
                      {subscriptions.filter(s => s.status === 'active').slice(0, 8).map(s => (
                        <div key={s.id} className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground text-xs truncate">{s.user_email}</span>
                          <span className="font-medium text-xs">{CONFIG.CURRENCY}{s.amount_paid || '?'} • {s.end_date}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="font-playfair text-lg">Live booking receipts</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="font-playfair text-4xl font-bold text-primary">{paymentError?'Unavailable':CONFIG.CURRENCY+bookingRevenue.toFixed(2)}</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {dataFailures.includes('bookings')?'Booking sample unavailable':bookings.filter(b=>b.status==='confirmed').length+' confirmed · '+bookings.filter(b=>b.status==='completed').length+' completed (latest 200)'}
                    </p>
                    <div className="mt-4 space-y-2">
                      {bookings.slice(0, 8).map(b => (
                        <div key={b.id} className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground text-xs truncate">{b.student_email} → {b.tutor_email}</span>
                          <Badge className={`text-xs ${
                            b.status === 'confirmed' ? 'bg-green-100 text-green-700' :
                            b.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                            'bg-muted text-muted-foreground'
                          }`}>
                            {b.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="activity">
            <SafeSubComponent>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="font-playfair">Recent Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  {dataFailures.includes('activity') ? <p role="alert">Activity records could not be loaded. Retry dashboard data.</p> : logs.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8 text-sm">{CONFIG.MESSAGES.NO_DATA}</p>
                  ) : (
                    <div className="space-y-2">
                      {logs.map(log => (
                        <div key={log.id} className="flex items-start gap-3 p-3 rounded-xl bg-muted/50">
                          <span className="text-xl flex-shrink-0">
                            {log.event_type === 'user_joined' ? '🧑‍🎓' :
                             log.event_type === 'payment_made' ? '💳' :
                             log.event_type === 'resource_uploaded' ? '📄' :
                             log.event_type === 'resource_approved' ? '✅' :
                             log.event_type === 'resource_rejected' ? '❌' : '📌'}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium">{log.description}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {log.user_email} • {log.created_at ? new Date(log.created_at).toLocaleString('en-ZA') : ''}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="ratings">
            <SafeSubComponent>
              <ResourceRatingsPanel />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="caps">
            <SafeSubComponent>
              <CAPSDocumentManager />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="documents">
            <SafeSubComponent>
              <DocumentVerificationPanel />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="opportunities">
            <SafeSubComponent>
              <OpportunitiesContentReview />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="user-viewer">
            <SafeSubComponent>
              {dataFailures.some(name=>['users','subscriptions'].includes(name))?<p role="alert">User or subscription sample unavailable. Retry dashboard data.</p>:<AdminUserViewer users={users} subscriptions={subscriptions} />}
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="knowledge">
            <a href="/learning-index-admin" className="mb-4 inline-flex rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-muted">Index approved learning PDFs for the AI assistant</a>
            <SafeSubComponent>
              <KnowledgeBaseManager user={user} />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="announcements">
            <SafeSubComponent>
              <AnnouncementManager />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="assessment-moderation">
            <SafeSubComponent><AssessmentModerationPanel /></SafeSubComponent>
          </TabsContent>

          <TabsContent value="moderation">
            <SafeSubComponent>
              <ContentModerationPanel />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="feature-flags">
            <SafeSubComponent>
              <FeatureFlagPanel />
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="ai-config">
            <SafeSubComponent>
              <Card>
                <CardHeader>
                  <CardTitle className="font-playfair flex items-center gap-2">
                    <Cpu className="w-5 h-5 text-primary" />
                    AI Model Configurations
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">Configure global AI endpoints and context windows.</p>
                </CardContent>
              </Card>
            </SafeSubComponent>
          </TabsContent>

          <TabsContent value="system">
            <SafeSubComponent>
              <div className="space-y-6">
                <SystemConfigPanel />

                <Card>
                  <CardHeader>
                    <CardTitle className="font-playfair">Email Gateway Integration</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex gap-2">
                      <Input
                        placeholder="test@example.com"
                        value={testEmailTarget}
                        onChange={(e) => setTestEmailTarget(e.target.value)}
                        className="max-w-xs"
                      />
                      <Button onClick={sendTestEmail} disabled={testEmailSending} className="gap-1.5">
                        {testEmailSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        Send Test
                      </Button>
                    </div>

                    <div className="flex gap-2">
                      <Button variant="outline" onClick={sendBothAdminTestEmails} disabled={testEmailSending} className="gap-1.5">
                        Send to Super Admins
                      </Button>
                    </div>

                    <div className="rounded-xl border border-border p-4 bg-muted/30">
                      <h4 className="text-xs font-semibold uppercase tracking-wider mb-2 text-muted-foreground">Test Logs</h4>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {emailLogs.map((log, i) => (
                          <div key={i} className="text-xs flex justify-between items-center border-b border-border/40 pb-1">
                            <span className="font-mono text-muted-foreground">To: {log.to}</span>
                            <span className="text-[10px] text-muted-foreground">{log.time}</span>
                            <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">{log.status}</Badge>
                          </div>
                        ))}
                        {emailLogs.length === 0 && <p className="text-xs text-muted-foreground italic">No logs yet.</p>}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </SafeSubComponent>
          </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
