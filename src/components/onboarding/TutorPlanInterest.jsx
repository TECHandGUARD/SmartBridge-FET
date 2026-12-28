import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import useSubscriptionPrices from '@/hooks/useSubscriptionPrices';
import {currentTutorProPrice} from '@/lib/tutor-plan-comparison';
import {Button} from '@/components/ui/button';

const METADATA_KEY='tutor_plan_interest';
const choice=value=>['basic','pro'].includes(value)?value:'';
const priceLabel=cents=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(cents/100);

// Optional preference only. Never use this user-editable metadata to grant access,
// create an order, activate Premium, charge a card or decide application approval.
export default function TutorPlanInterest({userId,disabled=false}){
 return userId?<ScopedPlanInterest key={userId} userId={userId} disabled={disabled}/>:null;
}
function ScopedPlanInterest({userId,disabled}){
 const prices=useSubscriptionPrices();
 const pro=currentTutorProPrice(prices);
 const [saved,setSaved]=useState('');
 const [draft,setDraft]=useState('');
 const [state,setState]=useState('loading');
 const [message,setMessage]=useState('');
 const busy=useRef(false),alive=useRef(true);
 useEffect(()=>{
  alive.current=true;
  let applicable=true;
  setState('loading');setMessage('');
  Promise.resolve(withTimeout(supabase.auth.getUser())).then(({data,error})=>{
   if(!applicable)return;
   if(error||data?.user?.id!==userId)throw Error('Preference unavailable');
   const value=choice(data.user.user_metadata?.[METADATA_KEY]);
   setSaved(value);setDraft(value);setState('ready');
  }).catch(()=>{if(applicable){setState('error');setMessage('Your optional preference could not be checked. You can continue without choosing a plan.');}});
  return()=>{applicable=false;alive.current=false;};
 },[userId]);
 const save=async()=>{
  if(disabled||busy.current||state!=='ready'||saved===draft)return;
  busy.current=true;setState('saving');setMessage('');
  try{
   const before=await withTimeout(supabase.auth.getUser());
   if(before.error||before.data?.user?.id!==userId)throw Error('Account unavailable');
   const result=await withTimeout(supabase.auth.updateUser({data:{[METADATA_KEY]:draft||null}}));
   if(result.data?.user&&result.data.user.id!==userId)throw Error('Account changed');
   const after=await withTimeout(supabase.auth.getUser());
   if(after.error||after.data?.user?.id!==userId||choice(after.data.user.user_metadata?.[METADATA_KEY])!==draft)throw Error('Preference unconfirmed');
   if(alive.current){setSaved(draft);setMessage(draft?'Plan interest saved. No payment or subscription has been started.':'Plan interest cleared.');}
  }catch{if(alive.current)setMessage('Could not confirm your optional preference. You can still submit without selecting it; check it later.');}
  finally{busy.current=false;if(alive.current)setState('ready');}
 };
 return <section aria-labelledby="tutor-onboarding-plan-title" className="min-w-0 rounded-2xl border bg-card p-4 space-y-3 text-base leading-relaxed">
  <h2 id="tutor-onboarding-plan-title" className="font-playfair text-xl font-bold">Choose what interests you (optional)</h2>
  <p>Basic is the free Standard subscription; Tutor Pro is an optional paid plan. This preference stays with your own account. It does not purchase, activate or reserve either plan, and it does not affect tutor application approval.</p>
  <div className="grid gap-3 sm:grid-cols-2">
   <div className="min-w-0 rounded-xl border p-3"><h3 className="font-semibold text-lg">Basic · Standard</h3><p className="font-semibold">R0 subscription</p><p>Current Standard booking fee: 10% of session price + R20, capped at the session price.</p></div>
   <div className="min-w-0 rounded-xl border p-3"><h3 className="font-semibold text-lg">Tutor Pro</h3><p className="font-semibold break-words">{pro.state==='ready'?priceLabel(pro.cents)+' for one month':pro.state==='checking'?'Checking current price…':'Current price unavailable'}</p><p>Eligible Pro accounts may have a zero platform booking fee and Premium-gated teaching tools. Actual access and fee terms must be confirmed.</p></div>
  </div>
  {state==='loading'?<p role="status">Checking optional plan interest…</p>:state==='error'?<p role="status">{message}</p>:<>
   <fieldset disabled={disabled||state==='saving'} className="min-w-0 grid gap-2">
    <legend className="font-semibold mb-1">My current interest</legend>
    {[['','No preference / decide later'],['basic','Basic (Standard)'],['pro','Tutor Pro']].map(([value,label])=><label key={value} className="flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2"><input type="radio" name="onboarding-tutor-plan-interest" value={value} checked={draft===value} onChange={()=>{setDraft(value);setMessage('');}} className="h-5 w-5 shrink-0 accent-primary"/><span className="min-w-0">{label}</span></label>)}
   </fieldset>
   <Button type="button" variant="outline" onClick={()=>void save()} disabled={disabled||state==='saving'||saved===draft} className="min-h-11 whitespace-normal">{state==='saving'?'Saving optional interest…':'Save optional plan interest'}</Button>
   <p role="status" className="text-base">{message|| (draft!==saved?'Not saved yet. Use the optional Save button to keep your interest.':'You may leave this unchanged and continue.')}</p>
  </>}
  <p>Once approved, compare current terms and costs in Business Studio. No payment is taken during this application.</p>
 </section>;
}
