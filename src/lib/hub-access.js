// Navigation availability matches existing route roles; server authorization remains independent.
const tutors=new Set(['tutor','sace_tutor','student_tutor']);
const mainRoles=new Set(['student','parent','admin',...tutors]);
const meetingRoles=new Set(['admin','parent',...tutors]);
const messageRoles=new Set(['student','parent',...tutors]);
const assessmentRoles=new Set(['student',...tutors]);
export function effectiveHubRole(user){
 if(user?.is_super_admin===true||user?.role==='admin')return 'admin';
 if(user?.staff_access?.enabled===true)return 'staff';
 return user?.role||'signed_out';
}
export function hubPathAllowed(path,user){
 const role=effectiveHubRole(user);
 if(['/subjects','/learn'].includes(path))return true;
 if(path==='/stem-lab')return ['student','parent','admin','school_counselor',...tutors].includes(role);
 if(path==='/meetings')return meetingRoles.has(role);
 if(path==='/messages')return messageRoles.has(role);
 if(path==='/assessments')return assessmentRoles.has(role);
 if(['/search','/resources-library','/videos','/quiz','/study-rooms','/forum','/bursaries','/opportunities'].includes(path))return mainRoles.has(role);
 return false;
}
