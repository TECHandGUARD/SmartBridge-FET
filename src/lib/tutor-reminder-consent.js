// Live users.communication_preferences is nullable and only allows email, sms, whatsapp, all.
// NULL is no chosen optional email channel. Do not write unsupported 'none'.
export const REMINDER_PREFERENCE_FIELDS='id,communication_preferences';
export function reminderEnabled(value){return value==='email'||value==='all';}
export function desiredReminderPreference(enabled,previous=null){
 if(enabled)return 'email';
 // Preserve an existing non-email channel; neither permits optional profile reminder email.
 return previous==='sms'||previous==='whatsapp'?previous:null;
}
function validValue(v){return v===null||['email','sms','whatsapp','all'].includes(v);}
async function read(client,id){
 const {data,error}=await client.from('users').select(REMINDER_PREFERENCE_FIELDS).eq('id',id).maybeSingle().retry(false);
 if(error||data?.id!==id||!validValue(data.communication_preferences))throw Error('Email preference could not be verified.');
 return data.communication_preferences;
}
export async function readTutorReminderPreference(client,id){
 const {data,error}=await client.auth.getUser();if(error||data?.user?.id!==id)throw Error('Account could not be verified.');
 return read(client,id);
}
export async function saveTutorReminderPreference(client,id,enabled){
 const previous=await readTutorReminderPreference(client,id),desired=desiredReminderPreference(enabled,previous);
 if(previous===desired)return desired;
 const {data,error}=await client.from('users').update({communication_preferences:desired}).eq('id',id).select(REMINDER_PREFERENCE_FIELDS).maybeSingle().retry(false);
 if(!error&&data?.id===id&&data.communication_preferences===desired)return desired;
 // A lost acknowledgement or zero rows is never a successful save without exact owned read-back.
 const stored=await readTutorReminderPreference(client,id);
 if(stored!==desired)throw Error('Your email choice could not be confirmed. Retry preference check.');
 return stored;
}
