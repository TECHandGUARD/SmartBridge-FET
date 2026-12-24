const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const ADMIN_SNAPSHOT_FIELDS=Object.freeze({
 users:'id,email,full_name,role,is_premium,created_at,trial_started_at',
 tutors:'id,user_id,user_email,full_name,subjects,is_verified,hourly_rate',
 resources:'id,tutor_email,is_approved',
 subscriptions:'id,user_id,user_email,status,amount_paid,end_date',
 bookings:'id,student_email,tutor_email,tutor_name,tutor_id,subject,date,time,duration_hours,status,amount,amount_paid,payment_status,payment_mode,sponsorship_allocation_id',
 activity:'id,event_type,user_email,description,created_at',
});

export function verifiedReviewQueue(value){
 if(!Array.isArray(value)||value.length>200)throw Error('Protected review queue not verified.');
 const seen=new Set();
 for(const row of value){if(!UUID.test(row?.id||'')||seen.has(row.id)||typeof row.title!=='string'||![true,false,null].includes(row.is_approved)||![true,false,null].includes(row.is_rejected)||row.is_approved&&row.is_rejected)throw Error('Review queue contains an unverified record.');seen.add(row.id);}
 return value.map(row=>({...row,is_approved:row.is_approved===true,is_rejected:row.is_rejected===true}));
}
export function currentReviewMatches(row,expected){
 return !!row&&row.id===expected.id&&row.is_approved===expected.is_approved&&row.is_rejected===expected.is_rejected&&row.file_url===expected.file_url&&row.title===expected.title&&row.subject===expected.subject&&row.grade===expected.grade&&row.type===expected.type;
}
export function matchesReviewDecision(row,approve){return !!row&&row.is_approved===approve&&row.is_rejected===!approve;}
