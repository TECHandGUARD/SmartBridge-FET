// src/pages/Login.jsx
// ============================================================
// 🔧 FULLY SOFT-CODED CONFIGURATION
// ============================================================
const CONFIG = {
  APP_NAME: import.meta.env.VITE_APP_NAME || 'SmartBridge FET',
  // Redirect destinations
  DASHBOARD_ROUTE: import.meta.env.VITE_DASHBOARD_ROUTE || '/',
  ADMIN_ROUTE: import.meta.env.VITE_ADMIN_ROUTE || '/admin',
  ONBOARDING_ROUTE: import.meta.env.VITE_ONBOARDING_ROUTE || '/onboarding',
  REGISTER_ROUTE: import.meta.env.VITE_REGISTER_ROUTE || '/register',
  FORGOT_PASSWORD_ROUTE: import.meta.env.VITE_FORGOT_PASSWORD_ROUTE || '/forgot-password',
  // Feature flags
  ENABLE_GOOGLE_SIGN_IN: import.meta.env.VITE_ENABLE_GOOGLE_SIGN_IN !== 'false',
  // System Text / Feedback Messages
  MESSAGES: {
    SUBTITLE: import.meta.env.VITE_LOGIN_SUBTITLE || 'Sign in to continue your learning journey',
    MISSING_FIELDS: import.meta.env.VITE_LOGIN_MISSING_FIELDS_MSG || 'Please enter both email and password',
    WELCOME: import.meta.env.VITE_LOGIN_WELCOME_MSG || 'Welcome back!',
    GOOGLE_DISABLED: import.meta.env.VITE_LOGIN_GOOGLE_DISABLED_MSG || 'Google sign-in is currently disabled.',
    FAILED_SIGNIN: import.meta.env.VITE_LOGIN_FAILED_MSG || 'Failed to sign in. Please try again.',
    FAILED_GOOGLE: import.meta.env.VITE_LOGIN_FAILED_GOOGLE_MSG || 'Failed to sign in with Google'
  }
};
import {meetingSignInDestination,rememberMeetingReturn,pendingMeetingReturn,meetingReturnPath} from '@/lib/meeting-navigation';
import React, { useState, useEffect } from 'react';
import { isSignInRateLimited, SIGN_IN_WAIT_MESSAGE } from '@/lib/sign-in-wait';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { GraduationCap, Loader2, Mail, Lock, Eye, EyeOff, ShieldCheck, BookOpen, Users, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
export default function Login() {
  const {
    signIn,
    signInWithGoogle,
    user,
    isLoadingAuth, signInWaitUntil
  } = useAuth();
  const navigate = useNavigate();
  const location=useLocation();
  const meetingPath=meetingReturnPath(location.state?.meetingPath);
  useEffect(()=>{if(meetingPath)rememberMeetingReturn(meetingPath);},[meetingPath]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const waiting = signInWaitUntil > Date.now();
  useEffect(() => {
    if (user && !isLoadingAuth) navigate(meetingSignInDestination(user,meetingPath||pendingMeetingReturn()), {
      replace: true
    });
  }, [user, isLoadingAuth, navigate, meetingPath]);
  const handleSubmit = async e => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedPassword = password;
    if (!trimmedEmail || !trimmedPassword) {
      toast.error(CONFIG.MESSAGES.MISSING_FIELDS);
      return;
    }
    if (loading || waiting) return;
    setLoading(true);
    try {
      const result = await signIn(trimmedEmail, trimmedPassword);
      if (result?.success) toast.success(CONFIG.MESSAGES.WELCOME);
      else setLoading(false);
    } catch (error) {
      if (!isSignInRateLimited(error)) toast.error(error.message || CONFIG.MESSAGES.FAILED_SIGNIN);
      setLoading(false);
    }
  };
  const handleGoogleSignIn = async () => {
    if (!CONFIG.ENABLE_GOOGLE_SIGN_IN) {
      toast.info(CONFIG.MESSAGES.GOOGLE_DISABLED);
      return;
    }
    if (loading || waiting) return;
    setLoading(true);
    try {
      const result = await signInWithGoogle();
      if (!result.success) setLoading(false);
    } catch (error) {
      if (!isSignInRateLimited(error)) toast.error(CONFIG.MESSAGES.FAILED_GOOGLE);
      setLoading(false);
    }
  };
  return <div className="min-h-screen flex items-center justify-center bg-[radial-gradient(ellipse_at_top_left,_rgba(15,115,78,0.16),_transparent_55%),linear-gradient(145deg,#f9faf7,#edf5ef_65%,#f9faf7)] dark:bg-[radial-gradient(ellipse_at_top_left,_rgba(15,115,78,0.22),_transparent_55%),linear-gradient(145deg,#101a17,#14231e)] px-4 py-12">
      <Card className="w-full max-w-lg border-emerald-900/10 rounded-[28px] shadow-[0_24px_80px_-35px_rgba(5,64,43,0.35)] bg-white/95 dark:bg-card/95 backdrop-blur-sm">
        <CardHeader className="text-center space-y-3 pt-8">
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-950 text-emerald-50 shadow-lg flex items-center justify-center">
              <GraduationCap className="w-8 h-8" />
            </div>
          </div>
          <CardTitle className="font-playfair text-3xl font-bold">
            Welcome to {CONFIG.APP_NAME}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{CONFIG.MESSAGES.SUBTITLE}</p>
          <p className="text-sm font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">Connect. Learn. Grow.</p>
          <div className="grid grid-cols-3 gap-2 pt-3 text-[11px] text-muted-foreground">
            <span className="flex flex-col items-center gap-1.5"><BookOpen className="h-4 w-4 text-emerald-700" /> CAPS learning</span>
            <span className="flex flex-col items-center gap-1.5"><Users className="h-4 w-4 text-emerald-700" /> Trusted tutors</span>
            <span className="flex flex-col items-center gap-1.5"><MessageCircle className="h-4 w-4 text-emerald-700" /> Free messaging</span>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pb-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input type="email" placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)} required className="pl-10 h-12" disabled={loading} />
              </div>
            </div>

            <div className="space-y-2">
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input type={showPassword ? 'text' : 'password'} placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required className="pl-10 pr-10 h-12" disabled={loading} />
                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(prev => !prev)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="text-right">
                <Link to={CONFIG.FORGOT_PASSWORD_ROUTE} className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
            </div>

            {waiting && <div role="status" className="rounded-lg border bg-muted p-3 text-sm leading-relaxed">
              {SIGN_IN_WAIT_MESSAGE} <a className="underline" href="mailto:info@techandguard.co.za">Contact support</a>.
            </div>}
            <Button type="submit" className="w-full h-12 gap-2 text-base font-semibold" disabled={loading || waiting}>
              {loading ? <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Signing in...
                </> : waiting ? 'Please wait before trying again' : 'Sign In'}
            </Button>
          </form>
<p className="mt-5 text-center text-sm"><Link to="/learn" className="font-medium text-primary underline">Explore free SmartBridge study guides before signing in</Link></p>

          {CONFIG.ENABLE_GOOGLE_SIGN_IN && <>
              <div className="relative">
                <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border" /></div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-background px-4 text-muted-foreground">Or continue with</span>
                </div>
              </div>
              <Button type="button" variant="outline" className="w-full h-12 gap-2 text-base" onClick={handleGoogleSignIn} disabled={loading || waiting}>
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                Sign in with Google
              </Button>
            </>}

          <p className="text-center text-sm text-muted-foreground">
            Don't have an account?{' '}
            <Link to={CONFIG.REGISTER_ROUTE} className="text-primary font-semibold hover:underline">Create your account</Link>
          </p>
          <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-emerald-700" /> Sign in securely through your chosen provider.</p>
        </CardContent>
      </Card>
    </div>;
}
