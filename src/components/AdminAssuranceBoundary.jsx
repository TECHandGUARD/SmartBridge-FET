import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/lib/AuthContext';
import { withTimeout } from '@/lib/auth-utils.js';
import { Button } from '@/components/ui/button';

export default function AdminAssuranceBoundary({ children }) {
  const { user, isAdmin, signOut, isLoadingAuth } = useAuth();
  const { pathname } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const retry = useCallback(() => setAttempt(i => i + 1), []);
  const accountId = user?.id;
  useEffect(() => {
    if (!accountId || !isAdmin) { setResult(null); return; }
    let active = true, sequence = 0, timer;
    const refresh = async () => {
      const seq = ++sequence;
      if (active) setResult(null);
      try {
        const { data, error } = await withTimeout(supabase.rpc('admin_assurance_status'), 5000);
        if (error || typeof data?.required !== 'boolean' || typeof data?.verified !== 'boolean') throw new Error('Status unavailable');
        if (active && seq === sequence) setResult({ accountId, pathname, allowed: !data.required || data.verified });
      } catch {
        if (active && seq === sequence) setResult({ accountId, pathname, failed: true });
      }
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      // Never make the RPC inside the auth callback.
      ++sequence; if (active) setResult(null);
      clearTimeout(timer); timer = setTimeout(refresh, 0);
    });
    refresh();
    return () => { active = false; ++sequence; clearTimeout(timer); subscription.unsubscribe(); };
  }, [accountId, isAdmin, pathname, attempt]);
  if (isLoadingAuth || !isAdmin || !accountId || pathname === '/admin/security') return children;
  if (!result || result.accountId !== accountId || result.pathname !== pathname) return <main className="p-8 text-center" role="status">Checking administrator verification…</main>;
  if (result.failed) return <main className="mx-auto max-w-lg space-y-4 p-8" role="alert">
    <h1 className="text-xl font-semibold">Administrator verification unavailable</h1>
    <p>Retry before accessing protected data.</p>
    <div className="flex flex-wrap gap-2"><Button onClick={retry}>Retry</Button><Button variant="outline" asChild><Link to="/admin/security">Account security</Link></Button><Button variant="outline" onClick={signOut}>Sign out</Button></div>
  </main>;
  if (!result.allowed) return <Navigate to="/admin/security" replace />;
  return children;
}
