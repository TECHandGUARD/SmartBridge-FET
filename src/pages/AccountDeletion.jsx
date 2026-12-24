import { useEffect, useState, useRef, useCallback } from 'react';
import { appConfig } from '@/lib/config';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
const REQUEST_FIELDS='id,user_id,status,requested_at';
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
async function currentRequest(userId){const {data,error}=await supabase.from('account_deletion_requests').select(REQUEST_FIELDS).eq('user_id',userId).in('status',['pending','reviewing']).order('requested_at',{ascending:false}).limit(1).retry(false);if(error||!Array.isArray(data)||data.length>1||data.some(x=>x.user_id!==userId||!validId(x.id)||!['pending','reviewing'].includes(x.status)))throw Error('Request status unavailable');return data[0]||null;}
export default function AccountDeletion() {
 const address=appConfig.company.supportEmail,subject=encodeURIComponent('SmartBridge FET account and data deletion request');
 const [account,setAccount]=useState(null),[request,setRequest]=useState(null),[verified,setVerified]=useState(false),[loading,setLoading]=useState(true),[submitting,setSubmitting]=useState(false),[confirm,setConfirm]=useState(false),[error,setError]=useState('');
 const run=useRef(0),busy=useRef(false),current=useRef(null);
 const load=useCallback(async()=>{
  const seq=++run.current;current.current=null;setLoading(true);setVerified(false);setAccount(null);setRequest(null);setError('');setConfirm(false);
  try{const {data,error:identityError}=await supabase.auth.getUser();if(seq!==run.current)return;if(identityError&&!data?.user){if(identityError?.name==='AuthSessionMissingError'||identityError?.status===401||identityError?.status===403){setVerified(true);return;}throw Error('Sign-in could not be verified');}
   if(!data?.user){setVerified(true);return;}const userId=data.user.id;current.current=userId;setAccount(userId);const receipt=await currentRequest(userId);
   if(seq===run.current){setRequest(receipt);setVerified(true);}
  }catch{if(seq===run.current)setError('Your request status could not be verified. Retry or contact support below.');}
  finally{if(seq===run.current)setLoading(false);}
 },[]);
 useEffect(()=>{void load();const {data}=supabase.auth.onAuthStateChange((event)=>{if(event==='SIGNED_IN'||event==='SIGNED_OUT'||event==='USER_UPDATED'){run.current++;current.current=null;setVerified(false);setRequest(null);setConfirm(false);setTimeout(()=>void load(),0);}});return()=>{run.current++;current.current=null;data?.subscription?.unsubscribe();};},[load]);
 const requestDeletion=async()=>{
  if(!confirm||busy.current||!verified||!account||request)return;
  busy.current=true;setSubmitting(true);setError('');const owner=account,seq=run.current;
  try{const {data:identity,error:identityError}=await supabase.auth.getUser();if(identityError||identity?.user?.id!==owner||current.current!==owner)throw Error('Account changed');
   const {data:id,error:rpcError}=await supabase.rpc('request_account_deletion').retry(false);
   const receipt=await currentRequest(owner);
   if(!receipt||(!rpcError&&validId(id)&&receipt.id!==id))throw Error('Unverified request receipt');
   if(seq===run.current&&current.current===owner){setRequest(receipt);setConfirm(false);setVerified(true);}
  }catch{if(seq===run.current){setError('Request submission could not be confirmed. Check status before retrying or contact support.');setVerified(false);setConfirm(false);}}
  finally{busy.current=false;setSubmitting(false);}
 };
 return <main className="mx-auto max-w-2xl px-4 sm:px-5 py-12 space-y-5">
 <h1 className="text-3xl font-bold break-words">Request account and data deletion</h1>
 <p>SmartBridge FET is operated by TECH AND GUARD (Pty) Ltd. You can request deletion of your account and associated personal information, even if you have uninstalled the app or cannot sign in. Requests are free.</p>
 {loading&&<p role="status">Checking account and request status…</p>}
 {!loading&&error&&<div role="alert" className="border rounded p-3 space-y-2"><p>{error}</p><button className="rounded border px-3 py-2 text-sm" disabled={submitting} onClick={load}>Check request status</button></div>}
 {!loading&&verified&&account&&<section className="rounded-xl border p-4 sm:p-5 space-y-3" aria-label="In-app account deletion request">
 <h2 className="text-lg font-semibold">Request deletion from this account</h2><p className="text-sm">We will verify your request and assess information that must legally be retained, such as financial transaction records. This starts a review; it does not instantly erase data.</p>
 {request?<div role="status" className="border rounded-lg p-3 space-y-1"><p className="font-semibold">{request.status==='reviewing'?'Request under review':'Request recorded and awaiting review'}</p><p className="text-xs break-all">Reference: {request.id}</p><p className="text-sm">Keep this reference for support. We have not marked the data as deleted.</p><button className="rounded border px-3 py-2 text-sm" onClick={load}>Refresh request status</button></div>:confirm?<div role="alert" className="rounded-lg border p-3 space-y-2"><p>Confirm that you want to request deletion of this account and its associated personal information. No automatic deletion or financial action occurs.</p><div className="flex flex-wrap gap-2"><button type="button" disabled={submitting} onClick={requestDeletion} className="rounded bg-destructive px-4 py-2 font-semibold text-destructive-foreground">{submitting?'Submitting…':'Confirm deletion request'}</button><button type="button" disabled={submitting} onClick={()=>setConfirm(false)} className="rounded border px-4 py-2">Cancel</button></div></div>:<button type="button" disabled={submitting} onClick={()=>setConfirm(true)} className="rounded-lg bg-destructive px-5 py-3 font-semibold text-destructive-foreground">Request account deletion</button>}
 </section>}
 {!loading&&verified&&!account&&<p>To submit a request from within the app, <Link className="underline" to="/login">sign in</Link>. You can also request deletion by email if you cannot sign in.</p>}
 <h2 className="text-lg font-semibold">Request deletion without signing in</h2><p>Email from the address associated with your account. If you no longer have access to it, explain this so support can arrange secure identity verification. Never email your password, identity document or payment card details.</p>
 <a className="inline-flex rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground" href={`mailto:${address}?subject=${subject}`}>Email account deletion request</a><p className="text-sm">If the email button does not open, contact <a className="underline" href={`mailto:${address}`}>{address}</a> with the subject “SmartBridge FET account and data deletion request”.</p>
 <p className="text-sm">Requests require verification and review. Some information may be retained where the law requires it. <Link className="underline" to="/privacy">Read the privacy policy</Link>. For correction or deletion of specific information, see the <a className="underline" href="https://inforegulator.org.za/popia/" target="_blank" rel="noopener noreferrer">Information Regulator's data-rights guidance</a>.</p>
 </main>;
}
