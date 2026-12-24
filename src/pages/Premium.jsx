import {invokePayment} from '@/lib/payment-api';
import useSubscriptionPrices from '@/hooks/useSubscriptionPrices';
import { appConfig } from '@/lib/config';
import { useAuth } from '@/lib/AuthContext';
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Star, CheckCircle, Shield, Users, Loader2, CreditCard, GraduationCap, Briefcase, Copy } from 'lucide-react';
import { toast } from 'sonner';

const PLAN_TEMPLATES = [
{
  id: 'student',
  label: 'Student Premium',
  price: appConfig.prices.student,
  icon: GraduationCap,
  color: 'from-blue-600 to-blue-800',
  badge: 'bg-blue-100 text-blue-700',
  desc: 'For Grade 10–12 learners.',
  features: [
    'Access to published premium resources',
    'Browse available past exam papers',
    'Browse available tutor notes and summaries',
    'Browse and compare available tutors',
    'Learning dashboard access',
    'Access available memo solutions',
    'Explore available Grade 12 preparation material',
    'See newly published resources'
  ]
},
{
  id: 'parent',
  label: 'Parent Premium',
  price: appConfig.prices.parent,
  icon: Users,
  color: 'from-green-600 to-green-800',
  badge: 'bg-green-100 text-green-700',
  desc: 'For parents monitoring their child.',
  features: [
    'Full student progress dashboard',
    'View available progress reports',
    'Direct tutor communication',
    'Session history & booking records',
    'Review resources available to linked learners',
    'Access account support'
  ]
},
{
  id: 'tutor_pro',
  label: 'Tutor Pro Plan',
  price: appConfig.prices.tutor_pro,
  icon: Briefcase,
  color: 'from-primary to-green-dark',
  badge: 'bg-primary/10 text-primary',
  desc: 'For verified tutors. Review the booking-fee terms.',
  features: [
    'Review published Tutor Pro commission terms',
    'Tutor directory listing',
    'Booking notifications when available',
    'Manage tutor resources within account limits',
    'Tutor profile management'
  ]
}];

const dayInSast=()=>new Date(Date.now()+2*3600000).toISOString().slice(0,10);
const validDay=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export default function Premium(){const {user}=useAuth()||{};return <PremiumWorkspace key={(user?.id||'signed-out')+':'+(user?.role||'')} user={user}/>;}
function PremiumWorkspace({user}){
  const prices = useSubscriptionPrices();
  const PLANS = PLAN_TEMPLATES.map(plan=>({...plan,price:(prices.data?.find(row=>row.product===plan.id)?.amount_cents||0)/100}));
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [membershipStatus,setMembershipStatus]=useState('loading');
  const membershipGeneration=useRef(0),checkoutLock=useRef(false),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const paymentIntent = useRef(null);
  const [gateways,setGateways]=useState([]);
  const [gateway,setGateway]=useState('');
  const [gatewayError,setGatewayError]=useState('');
  const [gatewaysLoading,setGatewaysLoading]=useState(false);
  const [checkoutActive,setCheckoutActive]=useState(false);
  const [gatewayRefresh,setGatewayRefresh]=useState(0);
  // Trust the authenticated server gateway catalog, not a stale build-time flag.
  useEffect(()=>{
    let alive=true;
    setGateways([]);setGateway('');setCheckoutActive(false);setGatewayError('');
    if(!user?.id){setGatewaysLoading(false);return()=>{alive=false;};}
    setGatewaysLoading(true);
    invokePayment(supabase,'payment-gateways',{action:'list'}).then(({data,error})=>{
      if(!alive)return;
      if(error)throw error;
      const active=data?.checkout_active===true;
      const available=Array.isArray(data?.gateways)?data.gateways.filter(item=>['yoco','paystack'].includes(item.provider)&&item.ready===true&&item.enabled===true):[];
      setCheckoutActive(active);setGateways(active?available:[]);setGateway(active?available[0]?.provider||'':'');
    }).catch(()=>{
      if(!alive)return;
      setGatewayError('Could not check online payment availability. Retry to refresh.');
      setCheckoutActive(false);setGateways([]);setGateway('');
    }).finally(()=>{if(alive)setGatewaysLoading(false);});
    return()=>{alive=false;};
  },[user?.id,gatewayRefresh]);

  const beginCheckout = async (plan) => {
    if(!user?.id) { toast.error('Please sign in first.'); return; }
    if(checkoutLock.current||membershipStatus!=='ready'||isPremium){toast.error('Verify your current membership before making another payment.');return;}
    if(!checkoutActive || !gateways.some(item=>item.provider===gateway)) { toast.error('Online checkout is unavailable. Refresh payment options.'); return; }
    if(!canBuyPlan(plan.id)) { toast.error('This plan is not available for your account.'); return; }
    checkoutLock.current=true;setCheckingOut(true);
    const storageKey = `smartbridge-checkout:${appConfig.supabaseUrl}:${user.id}:${plan.id}:${gateway}:${plan.price}`;
    if(!paymentIntent.current) {
      try { const saved=sessionStorage.getItem(storageKey); if(saved && /^[0-9a-f-]{36}$/i.test(saved)) paymentIntent.current={product:plan.id,userId:user.id,gateway,price:plan.price,id:saved}; } catch { /* In-memory retry remains available. */ }
    }
    if(paymentIntent.current?.product !== plan.id || paymentIntent.current?.userId !== user.id || paymentIntent.current?.gateway !== gateway || paymentIntent.current?.price !== plan.price) {
      paymentIntent.current = {product: plan.id, userId: user.id, gateway, price:plan.price, id: crypto.randomUUID()};
      try { sessionStorage.setItem(storageKey,paymentIntent.current.id); } catch { /* In-memory retry remains available. */ }
    }
    try {
      const {data,error} = await invokePayment(supabase,'create-checkout',{product: plan.id, request_id: paymentIntent.current.id, gateway},{timeout:30000});
      if(error) throw error;
      const current=(await supabase.auth.getSession()).data.session;
      if(!mounted.current||current?.user?.id!==user.id)return;
      if(data?.status === 'paid') { paymentIntent.current=null; try { sessionStorage.removeItem(storageKey); } catch { /* No stored intent. */ } toast.info('Payment already received. Refresh your account status.'); await loadSubscription(); return; }
      if(data?.amount_cents !== Math.round(plan.price * 100)) { await prices.refetch(); throw new Error('The plan price changed. Review the updated price before paying.'); }
      const redirect = new URL(data.redirect_url);
      if(redirect.protocol !== 'https:' || !(gateway==='paystack'?['checkout.paystack.com']:['c.yoco.com','pay.yoco.com']).includes(redirect.hostname) || redirect.username || redirect.password) throw new Error('Invalid payment redirect.');
      window.location.assign(redirect.href);
    } catch(error) { if(mounted.current){await prices.refetch();toast.error(error.message || 'Checkout unavailable. Please retry.');} }
    finally { checkoutLock.current=false;if(mounted.current)setCheckingOut(false); }
  };

  useEffect(() => {
    // Pre-select plan based on role
    if (user?.role === 'parent') {
      setSelectedPlan('parent');
    } else if (user?.role === 'sace_tutor' || user?.role === 'student_tutor' || user?.role === 'tutor') {
      setSelectedPlan('tutor_pro');
    } else {
      setSelectedPlan('student');
    }
  }, [user?.role]);

  const loadSubscription=useCallback(async()=>{
    const run=++membershipGeneration.current;
    setSubscription(null);setMembershipStatus('loading');setLoading(true);
    if(!user?.id){setMembershipStatus('ready');setLoading(false);return;}
    try{
      const {data,error}=await supabase.from('subscriptions').select('id,user_id,plan,status,start_date,end_date')
        .eq('user_id',user.id).eq('plan','premium').eq('status','active')
        .order('end_date',{ascending:false}).order('id').limit(2).abortSignal(AbortSignal.timeout(12000)).retry(false);
      if(run!==membershipGeneration.current)return;
      if(error||!Array.isArray(data)||data.length>2||data.some(r=>!r?.id||r.user_id!==user.id||r.plan!=='premium'||r.status!=='active'||!validDay(r.start_date)||!validDay(r.end_date)||r.start_date>r.end_date)||new Set(data.map(r=>r.id)).size!==data.length)throw Error('Membership status unavailable');
      if(data.length>1){setMembershipStatus('hold');return;}
      const row=data[0]||null;setSubscription(row);
      if(row&&row.start_date>dayInSast()){setMembershipStatus('future');return;}
      setMembershipStatus('ready');
    }catch{if(run===membershipGeneration.current)setMembershipStatus('error');}
    finally{if(run===membershipGeneration.current)setLoading(false);}
  },[user?.id]);
  useEffect(()=>{void loadSubscription();return()=>{membershipGeneration.current++;};},[loadSubscription]);
  const isPremium=membershipStatus==='ready'&&subscription?.start_date<=dayInSast()&&subscription?.end_date>=dayInSast();
  const plan = PLANS.find((p) => p.id === selectedPlan) || PLANS[0];
  const canBuyPlan = product => product==='student' ? user?.role==='student'
    : product==='parent' ? user?.role==='parent'
    : product==='tutor_pro' && ['tutor','sace_tutor','student_tutor'].includes(user?.role) && user?.is_verified===true;
  const onlineCheckout=checkoutActive && gateways.length>0;

  const copyRef = async (text) => {
    try { await navigator.clipboard.writeText(text); toast.success('Copied to clipboard.'); }
    catch { toast.error('Could not copy. Please select and copy the text.'); }
  };

  if (loading || prices.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if(prices.isError || !prices.data) return <div className="max-w-lg mx-auto p-8 space-y-4" role="alert"><h1 className="text-xl font-bold">Subscription prices unavailable</h1><p>Please load the current prices before making a payment.</p><Button onClick={()=>prices.refetch()}>Retry prices</Button></div>;
  return (
    <div className="min-h-screen bg-background py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-secondary/20 mb-4">
            <Star className="w-8 h-8 fill-secondary text-secondary" />
          </div>
          <h1 className="font-playfair text-4xl sm:text-5xl font-bold text-foreground mb-3">SmartBridge Premium</h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">Compare account plans and available features before making a payment.</p>
        </div>

        {membershipStatus!=='ready'?<Card role="alert" className="max-w-lg mx-auto border-amber-200"><CardContent className="pt-6 space-y-3"><h2 className="text-lg font-semibold">Verify your membership before paying</h2><p className="text-sm">{membershipStatus==='future'?'A future-dated premium record exists. Do not make another payment until the start date is confirmed.':membershipStatus==='hold'?'More than one active membership record was found. Do not make another payment until support checks your account.':'Your current membership could not be verified. No checkout is available until this check succeeds.'}</p><Button variant="outline" onClick={loadSubscription}>Retry membership status</Button><p className="text-xs text-muted-foreground">For payment support, contact <a href={'mailto:'+appConfig.company.supportEmail} className="underline break-all">{appConfig.company.supportEmail}</a>.</p></CardContent></Card>:isPremium ? (
          <div className="max-w-lg mx-auto">
            <Card className="border-green-200 bg-green-50">
              <CardContent className="pt-8 pb-8 text-center">
                <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-4" />
                <h2 className="font-playfair text-2xl font-bold text-foreground mb-2">You're Premium! 🎉</h2>
                <p className="text-muted-foreground mb-4">
                  Your premium membership is active through this South African date:{' '}
                  <strong>{subscription?.end_date}</strong>.
                </p>
                <Badge className="bg-green-100 text-green-700 border-green-200 gap-1.5 px-4 py-1.5 text-sm">
                  <Star className="w-4 h-4 fill-current" /> Premium Active
                </Badge>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Plan selector */}
            <div className="grid sm:grid-cols-3 gap-4">
              {PLANS.map((p) => {
                const Icon = p.icon;
                const isSelected = selectedPlan === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPlan(p.id)}
                    className={`text-left p-4 rounded-2xl border-2 transition-all ${
                      isSelected ? 'border-primary ring-2 ring-primary bg-primary/5' : 'border-border hover:border-primary/40 bg-card'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Icon className="w-4 h-4 text-primary" />
                      </div>
                      {isSelected && <CheckCircle className="w-4 h-4 text-primary ml-auto" />}
                    </div>
                    <p className="font-semibold text-sm">{p.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{p.desc}</p>
                    <p className="font-playfair font-bold text-xl mt-2 text-primary">R{p.price}<span className="text-xs font-normal text-muted-foreground">/mo</span></p>
                  </button>
                );
              })}
            </div>

            {/* Selected plan details + payment */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 min-w-0">
              <div className="min-w-0">
                <div className={`bg-gradient-to-br ${plan.color} rounded-3xl p-5 sm:p-8 text-primary-foreground`}>
                  <p className="font-playfair text-sm font-semibold mb-1 opacity-70">{plan.label}</p>
                  <div className="flex items-baseline gap-1 mb-4">
                    <span className="font-playfair text-5xl font-bold">R{plan.price}</span>
                    <span className="opacity-70">/month</span>
                  </div>
                  <div className="space-y-2.5">
                    {plan.features.map((f) => (
                      <div key={f} className="flex items-center gap-2.5">
                        <CheckCircle className="w-4 h-4 text-secondary flex-shrink-0" />
                        <span className="text-sm">{f}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {plan.id === 'tutor_pro' && (
                  <div className="mt-4 bg-muted rounded-xl p-4 text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground mb-1">Standard Plan (Free)</p>
                    <p>No monthly fee. The current standard booking-fee formula is <strong>10% of the session price + R20</strong>, capped at the session price. The platform records the fee and tutor net for each booking. Eligible Tutor Pro accounts may have a zero platform booking fee; this does not establish bank settlement or personal tax treatment.</p>
                  </div>
                )}
              </div>

              <div className="space-y-4 min-w-0">
                {!user && (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 text-sm">
                    <p className="font-medium text-primary mb-1">Sign in required</p>
                    <p className="text-muted-foreground">Please sign in to activate premium.</p>
                  </div>
                )}

                {/* Provider-hosted checkout (no manual payment links) */}
                <Card className="border-border shadow-md">
                  <CardContent className="pt-5 pb-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-primary" />
                      <p className="font-playfair text-lg font-bold">Pay securely online</p>
                    </div>
                    <p className="text-xs text-muted-foreground">{onlineCheckout ? `Pay R${plan.price} for one month of access. This is a one-off payment and does not renew automatically. Access updates after verified live payment.` : gatewaysLoading ? 'Checking available payment options…' : gatewayError ? 'Payment options could not be checked. Please refresh below.' : 'Online checkout is not currently available.'}</p>
                    {user && <div className="space-y-2">
                      {gatewaysLoading?<p role="status">Loading payment options…</p>:gatewayError?<p role="alert">{gatewayError}</p>:onlineCheckout?<label className="block text-sm">Payment gateway<select className="block w-full border rounded-md p-2 mt-1 bg-background" value={gateway} onChange={event=>setGateway(event.target.value)}>{gateways.map(item=><option key={item.provider} value={item.provider}>{item.name}{item.mode==='test'?' — test mode':''}</option>)}</select></label>:<p role="status">No online payment gateway is currently available.</p>}
                      {!gatewaysLoading && <Button variant="outline" size="sm" onClick={()=>setGatewayRefresh(value=>value+1)}>Refresh payment options</Button>}
                    </div>}
                    {user && !canBuyPlan(plan.id) && <p role="status" className="text-sm text-amber-800">This plan is not available for your account. Tutor Pro requires a verified tutor profile.</p>}
                    {onlineCheckout ? <Button className="w-full" disabled={!user || !canBuyPlan(plan.id) || checkingOut || !gateway || gatewaysLoading} onClick={() => beginCheckout(plan)}>{checkingOut ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CreditCard className="w-4 h-4 mr-2" />}Pay R{plan.price} securely</Button> : !gatewaysLoading && !gatewayError && <p role="status" className="text-sm text-muted-foreground">Online payment is currently unavailable. Please contact support.</p>}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800 leading-relaxed">
                      {onlineCheckout ? (gateways.find(item=>item.provider===gateway)?.mode==='test' ? 'TEST MODE: No real charge or premium activation occurs. Use only provider test cards.':'Payment returning you to this page does not confirm activation. Refresh your account after verification; contact support if it remains pending.') : gatewaysLoading ? 'Checking payment availability. No payment has been requested.' : gatewayError ? 'Payment availability is unconfirmed. Refresh the options before continuing.' : 'Online checkout is unavailable. No payment has been taken.'}
                    </div>
                  </CardContent>
                </Card>

                {/* Option 2: EFT */}
                <Card className="border-amber-200 bg-amber-50/30">
                  <CardContent className="pt-5 pb-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Shield className="w-5 h-5 text-amber-600" />
                      <p className="font-playfair text-lg font-bold">Pay via EFT</p>
                    </div>
                    <p className="text-xs text-muted-foreground">{appConfig.bank?'Use only the published account details and reference below.':'Do not transfer money using previously saved or unofficial account details.'}</p>
                    {appConfig.bank ? <div className="space-y-2 bg-white rounded-lg border border-amber-200 p-3 text-xs">
                      {[
                        ['Bank', appConfig.bank?.name],
                        ['Account Name', appConfig.bank?.accountName],
                        ['Account Number', appConfig.bank?.accountNumber],
                        ['Branch Code', appConfig.bank?.branchCode],
                        ['Reference', user?.email || 'Your email address'],
                        ['Amount', `R${plan.price}`],
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between items-center">
                          <span className="text-muted-foreground">{k}</span>
                          <div className="flex items-center gap-1">
                            <span className="font-semibold">{v}</span>
                            {k !== 'Bank' && k !== 'Amount' && (
                              <button onClick={() => copyRef(v)} className="text-primary hover:text-primary/70">
                                <Copy className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div> : <p role="status" className="text-sm text-muted-foreground">EFT is currently unavailable. Please contact support.</p>}
                    {appConfig.bank&&<div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">Manual EFT payments require separate verification. A transfer receipt alone does not confirm access.</div>}
                  </CardContent>
                </Card>

                <Card className="border-green-200"><CardContent className="pt-5 pb-5 space-y-3">
                  <p className="font-semibold text-sm">After payment</p>
                  <p className="text-xs text-muted-foreground">Keep your payment reference. Online membership updates after verified live payment; returning from checkout alone does not confirm it. Check your membership here before paying again.</p>
                  <Button onClick={loadSubscription} variant="outline">Check membership status</Button>
                </CardContent></Card>

                <p className="text-xs text-center text-muted-foreground">
                  Payments are received by Tech &amp; Guard (Pty) Ltd on behalf of SmartBridge FET. Review our privacy policy for data handling.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Legal / IP Ownership footer */}
        <div className="mt-12 pt-6 border-t border-border text-center">
          <p className="text-xs text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            SmartBridge FET is a digital platform owned and operated by <strong>Tech &amp; GUARD Pty Ltd</strong>. Payments for SmartBridge FET are received by Tech &amp; Guard (Pty) Ltd. Review the platform terms and privacy policy before making a payment. Tutor payouts follow a separate approval and settlement process.
          </p>
        </div>
      </div>
    </div>
  );
}
