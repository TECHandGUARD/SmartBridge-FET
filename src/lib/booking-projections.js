// Only fields used by the booking UI and current finance/read-only classroom controls.
// Private payment references, full meeting credentials and unrelated feedback are not prefetched.
export const BOOKING_UI_FIELDS='id,student_id,student_name,tutor_id,tutor_name,tutor_profile_id,booking_reference,subject,date,time,duration_hours,start_time,end_time,status,amount,payment_status,payment_mode,payout_status,refund_eligibility,hold_expires_at,proposed_date,proposed_time,is_intro,sponsorship_allocation_id,session_link,message,created_at,updated_at';
export const TUTOR_BOOKING_UI_FIELDS=BOOKING_UI_FIELDS+',tutor_net,cancellation_reason';
export function bookingRows(data,actor,role){
 if(!Array.isArray(data))throw Error('Booking list unavailable');
 const ids=new Set();
 for(const row of data){if(!row?.id||ids.has(row.id)||role==='student'&&row.student_id!==actor||role==='tutor'&&row.tutor_id!==actor)throw Error('Booking records could not be scoped');ids.add(row.id);}
 return data;
}
