import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabase';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';

const errors={
 invalid_username:'Choose 3–24 letters, numbers or underscores. Start with a letter, use a nickname, and avoid contact details or staff names.',
 unavailable:'That username is unavailable. Try another one.',
 stale_profile:'Your username changed elsewhere. Refresh your profile and try again.',
 rename_cooldown:'Your username can’t be changed yet. Contact support if there is a safety concern.',
 try_later:'Too many attempts. Please wait a minute and try again.',
};
export function useCommunityUsername(userId){
 const [state,setState]=useState({actor:null,loading:true,identity:null,error:''});
 const sequence=useRef(0);
 const refresh=useCallback(async()=>{const version=++sequence.current;setState({actor:userId,loading:!!userId,identity:null,error:''});if(!userId)return;try{const {data,error}=await supabase.rpc('my_community_username_v1');if(error||!data||typeof data!=='object')throw Error('Unavailable');if(version===sequence.current)setState({actor:userId,loading:false,identity:data,error:''});}catch{if(version===sequence.current)setState({actor:userId,loading:false,identity:null,error:'Your community username could not be loaded.'});}},[userId]);
 useEffect(()=>{void refresh();return()=>{++sequence.current;};},[refresh]);
 return {...(state.actor===userId?state:{loading:!!userId,identity:null,error:''}),refresh};
}
export default function CommunityUsername({identity,loading,error,onRefresh,onChanged}){
 const [value,setValue]=useState(''),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const name=identity?.username;
 if(loading)return <p role="status" className="text-sm text-muted-foreground">Loading your community username…</p>;
 if(error)return <div role="alert" className="rounded border p-3 text-sm">{error} <Button type="button" variant="outline" onClick={onRefresh}>Retry</Button></div>;
 const readyToRename=!!name&&(!identity?.can_change_after||Date.parse(identity.can_change_after)<=Date.now());
 const submit=async e=>{e.preventDefault();if(busy)return;setBusy(true);setMessage('');try{
  const {data,error}=await supabase.rpc('claim_community_username_v1',{p_username:value.trim(),p_expected_current:name||null});
  if(error||!data)throw Error('Unavailable');
  if(!data.ok){setMessage(errors[data.reason]||'Could not save username. Try again.');return;}
  setEditing(false);setValue('');onChanged();
 }catch{setMessage('Could not save your username. Please retry.');}finally{setBusy(false);}};
 return <section className="border rounded-xl bg-card p-4 space-y-2" aria-label="Community username">
  <h2 className="font-semibold">Your community username</h2>
  <p className="text-sm text-muted-foreground">Use one nickname in the Forum and Study Rooms so people can recognise you. Don’t use your full legal name, phone number, email, or school details.</p>
  {name&&!editing?<div className="flex items-center flex-wrap gap-2"><strong className="font-medium">@{name}</strong>{readyToRename&&<Button size="sm" type="button" variant="outline" onClick={()=>{setEditing(true);setValue(name);}}>Change username</Button>}</div>:
  <form onSubmit={submit} className="space-y-2"><label htmlFor="community-username" className="block font-medium text-sm">Choose a username</label><div className="flex gap-2 flex-wrap"><Input id="community-username" className="min-w-0 flex-1" placeholder="e.g. StudyOwl" value={value} maxLength={24} autoCapitalize="none" autoComplete="off" onChange={e=>setValue(e.target.value)} required/><Button type="submit" disabled={busy||!value.trim()}>{busy?'Saving…':'Save username'}</Button>{name&&<Button type="button" variant="outline" disabled={busy} onClick={()=>setEditing(false)}>Cancel</Button>}</div><p className="text-xs text-muted-foreground">Other participants see only this username. Moderators review exact accounts privately; only authorised administrators may access identifying details when needed.</p></form>}
  {message&&<p role="alert" className="text-sm text-destructive">{message}</p>}
 </section>;
}
