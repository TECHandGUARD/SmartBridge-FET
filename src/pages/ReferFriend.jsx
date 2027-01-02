import {useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '@/lib/AuthContext';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {validReferral} from '@/lib/marketing-integrity';
import {publicShareUrl} from '@/lib/public-share-url';
import PublicShell from '@/components/marketing/PublicShell';
import ShareLinks from '@/components/marketing/ShareLinks';
export default function ReferFriend(){const {user}=useAuth();return <PublicShell><div className="max-w-2xl space-y-6"><p className="learn-eyebrow">LEARNING IS BETTER TOGETHER</p><h1 className="text-4xl font-bold">Invite a friend</h1><p>Share free SmartBridge study guides with someone who might find them useful. Invitations do not earn cash, credits or discounts.</p><section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">Share public guides</h2><p>Use a general link without your personal referral code.</p><ShareLinks title="Explore free SmartBridge FET study guides" path="/learn"/></section>{!user?<Link className="learn-button" to="/login">Sign in to get your invitation link</Link>:<PersonalInvite key={user.id} actorId={user.id}/>}</div></PublicShell>;}
function PersonalInvite({actorId}){const [code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);
 async function create(){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{const {data:identity,error:authError}=await supabase.auth.getUser();if(authError||identity?.user?.id!==actorId)throw Error('Account changed');const {data,error}=await withTimeout(supabase.rpc('my_referral_link').retry(false));if(error||!validReferral(data))throw Error('Invitation link not verified');setCode(data);}catch{setError('Your invitation link could not be verified. Retry or share the general link.');}finally{lock.current=false;setBusy(false);}}
 return <section className="border rounded-xl p-4 space-y-3"><h2 className="font-semibold">Optional personal referral link</h2><p>Your personal link can help SmartBridge understand how new members discover the platform. It is not needed to use or share the guides.</p>{!code?<button className="learn-button" type="button" onClick={create} disabled={busy}>{busy?'Checking link…':'Get my personal invitation link'}</button>:<><p className="break-all bg-white rounded-xl border p-4">{publicShareUrl('/learn?ref='+code,window.location.origin,window.Capacitor?.isNativePlatform?.()===true)}</p><ShareLinks title="Explore free SmartBridge FET study guides" path={'/learn?ref='+code}/></>}{error&&<p role="alert">{error}</p>}</section>;
}
