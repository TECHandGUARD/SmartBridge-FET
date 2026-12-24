// Merge polling results without dropping older history or a just-acknowledged send.
export function mergeDirectMessages(previous,incoming){
 const messages=new Map(previous.map(message=>[message.id,message]));
 for(const message of incoming)messages.set(message.id,message);
 return [...messages.values()].sort((a,b)=>new Date(a.created_at).getTime()-new Date(b.created_at).getTime()||a.id.localeCompare(b.id));
}

export function verifiedMessage(row,actor,recipient){
 return !!row&&typeof row.id==='string'&&typeof row.request_id==='string'&&typeof row.body==='string'&&row.body.length<=4000&&
  typeof row.created_at==='string'&&Number.isFinite(Date.parse(row.created_at))&&
  ((row.sender_id===actor&&row.recipient_id===recipient)||(row.sender_id===recipient&&row.recipient_id===actor));
}
export function verifiedContacts(rows,actor){
 return Array.isArray(rows)&&rows.length<=300&&new Set(rows.map(r=>r?.user_id)).size===rows.length&&rows.every(r=>r&&typeof r.user_id==='string'&&r.user_id!==actor&&typeof r.full_name==='string'&&typeof r.role==='string'&&typeof r.can_send==='boolean'&&Number.isSafeInteger(Number(r.unread_count))&&Number(r.unread_count)>=0);
}
