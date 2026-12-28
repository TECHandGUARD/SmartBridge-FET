// Application identity is collected by onboarding on the account, not inferred from a profile number.
export const REGISTRATION_ACCOUNT_FIELDS='id,email,full_name,role,onboarding_complete,is_verified,is_active,created_at,updated_at,tutor_type,sace_number,university,student_number';
export const REGISTRATION_TUTOR_FIELDS='id,user_id,user_email,full_name,is_verified,qualifications,subjects,created_at';
const clean=value=>typeof value==='string'?value.trim():'';
export function tutorApplication(account,profile){
  const declared=clean(account?.tutor_type);
  const category=['sace_tutor','student_tutor'].includes(declared)?declared:null;
  const sace=clean(account?.sace_number),university=clean(account?.university),student=clean(account?.student_number);
  const name=splitTutorName(account?.full_name,account?.email);
  const missing=!tutorFullName(name.first,name.surname)?'First name and surname missing or invalid':!category?'Tutor category not recorded':category==='sace_tutor'?!sace?'SACE registration number missing':null:!university||!student?'University or student number missing':null;
  const linked=!!account?.id&&profile?.user_id===account.id;
  return {category,label:category==='sace_tutor'?'SACE tutor applicant':category==='student_tutor'?'University student tutor applicant':'Tutor category unknown',sace,university,student,missing:missing||(!linked?'Tutor profile is not linked to this account':null),canApprove:linked&&account.role==='tutor_pending'&&account.is_active===true&&!missing};
}
export function splitTutorName(value,email){
 const name=clean(value);
 if(!name||name.includes('@')||name===email)return {first:'',surname:''};
 const at=name.indexOf(' ');
 return at<0?{first:name,surname:''}:{first:name.slice(0,at),surname:name.slice(at+1).trim()};
}
export function tutorFullName(first,surname){
 const a=clean(first),b=clean(surname);
 if(!a||!b||a.length>100||b.length>100||/[\x00-\x1f\x7f@<>]/.test(a+b))return null;
 return [a,b].join(' ');
}
