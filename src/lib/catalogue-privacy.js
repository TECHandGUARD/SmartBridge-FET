// Public-facing catalogue cards do not need the uploader's email, account ID or private administration fields.
export const RESOURCE_CARD_FIELDS='id,title,subject,grade,type,description,file_url,is_premium,is_featured,download_count,view_count,tags,is_approved,is_archived';
export const ANNOUNCEMENT_CARD_FIELDS='id,title,message,type,audience,is_active,created_at,expires_at,expires_at_timestamp';
export const uuidResource=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function verifiedResourceRows(raw,limit){
 if(!Array.isArray(raw)||raw.length>limit||raw.some(r=>!r||typeof r.id!=='string'||typeof r.title!=='string'||typeof r.subject!=='string'||r.is_approved!==true||r.is_archived===true))throw Error('Unverified catalogue response');
 if(new Set(raw.map(r=>r.id)).size!==raw.length)throw Error('Duplicate resources');
 return raw.map(r=>{const {id,title,subject,grade,type,description,file_url,is_premium,is_featured,download_count,view_count,tags,is_approved,is_archived}=r;return {id,title,subject,grade,type,description,file_url,is_premium,is_featured,download_count,view_count,tags,is_approved,is_archived};});
}

export function visibleAnnouncements(raw,role,now=Date.now()){
 if(!Array.isArray(raw))throw Error('Unverified announcements');
 const day=new Date(now+2*3600000).toISOString().slice(0,10);
 return raw.filter(a=>a&&a.is_active===true&&typeof a.id==='string'&&typeof a.title==='string'&&typeof a.message==='string'&&Array.isArray(a.audience)&&a.audience.some(x=>x==='all'||x===role)&&(!a.expires_at||a.expires_at>=day)&&(!a.expires_at_timestamp||Number.isFinite(Date.parse(a.expires_at_timestamp))&&Date.parse(a.expires_at_timestamp)>now)).map(({id,title,message,type})=>({id,title,message,type}));
}
