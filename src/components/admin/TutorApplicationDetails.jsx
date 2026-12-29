import { tutorApplication } from '@/lib/tutor-application';
export default function TutorApplicationDetails({account,profile}){
 const details=tutorApplication(account,profile);
 return <section aria-label="Private tutor application details" className="mt-2 space-y-2 rounded-lg border bg-card p-3 text-sm [overflow-wrap:anywhere]">
   <h3 className="font-semibold">Submitted credentials · administrator only</h3>
   <p>Tutor category: <strong>{details.label}</strong></p>
   {details.category==='sace_tutor'?<p>SACE registration number: <strong>{details.sace||'Not supplied'}</strong></p>:details.category==='student_tutor'?<><p>University: <strong>{details.university||'Not supplied'}</strong></p><p>Student number: <strong>{details.student||'Not supplied'}</strong></p></>:<><p>SACE registration number: {details.sace||'Not supplied'}</p><p>University: {details.university||'Not supplied'}</p><p>Student number: {details.student||'Not supplied'}</p></>}
   {details.category==='sace_tutor'&&<a href="https://www.sace.org.za/pages/query-educator-professional-standing" target="_blank" rel="noopener noreferrer" className="text-primary underline">Open SACE standing enquiry</a>}
   <p className="text-muted-foreground">Applicant-supplied information is not independent evidence of enrolment or professional standing. Verify privately with the relevant institution or issuing body before approving.</p>
   {details.missing&&<p role="alert" className="font-semibold text-amber-700">{details.missing}. Approval is unavailable until resolved.</p>}
 </section>;
}
