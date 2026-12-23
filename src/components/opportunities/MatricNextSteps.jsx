import {ExternalLink} from 'lucide-react';
import {southAfricanDate} from '@/lib/opportunity-dates';
const reviewed='23 December 2026';
export default function MatricNextSteps(){
 const timely=southAfricanDate()<='2027-01-10';
 return <section aria-labelledby="matrix-next-steps" className="rounded-xl border bg-card p-4 space-y-3">
  <div><h2 id="matrix-next-steps" className="font-semibold">Applied for 2027 funding or study?</h2><p className="text-xs text-muted-foreground">Official guidance checked {reviewed}.</p></div>
  <div className="grid gap-3 sm:grid-cols-2">
   <article className="rounded-lg border p-3">
    <h3 className="font-medium text-sm">Check NSFAS application status</h3>
    <p className="text-sm mt-1">{timely?'If you already applied, check myNSFAS now. First-time entrants with an eligible rejection have 15 days from their individual result to appeal; the date is different for each applicant. Do not wait for matric results. If asked for documents, follow the deadline in your account.':'Check your own funding status and the current official appeal rules. Individual deadlines and eligibility apply.'}</p>
    <a className="inline-flex items-center gap-1 mt-2 text-sm font-medium underline text-primary" href="https://my.nsfas.org.za/" target="_blank" rel="noopener noreferrer">Open myNSFAS <ExternalLink className="w-3 h-3"/></a>
    <p className="text-xs mt-2"><a className="underline" href="https://www.nsfas.org.za/content/appeals.html" target="_blank" rel="noopener noreferrer">Official appeal guidance</a> · <a className="underline" href="https://nsfas.org.za/content/media-releases/NSFAS%20MEDIA%20STATEMENT%20ON%202027%20FUNDING%20APPLICATIONS%20UPDATE%2021122026.pdf" target="_blank" rel="noopener noreferrer">21 Dec update</a></p>
   </article>
   <article className="rounded-lg border p-3">
    <h3 className="font-medium text-sm">Check university or TVET options directly</h3>
    <p className="text-sm mt-1">{timely?'The linked Central Applications Service site currently describes its project as under review; an active application flow was not visible at the last check.':'Check the current Central Applications Service status.'} Contact institutions via their official admissions pages; do not assume applications or late places are open.</p>
    <p className="text-xs mt-2"><a className="underline" href="https://www.cas.ac.za/" target="_blank" rel="noopener noreferrer">CAS status</a> · <a className="underline" href="https://www.dhet.gov.za/RegionalOffices/educational-institutions/technical-vocational-education-and-training-colleges-tvet-colleges.html" target="_blank" rel="noopener noreferrer">DHET public TVET directory</a></p>
   </article>
  </div><p className="text-xs text-muted-foreground">SmartBridge provides guidance and tracking only. Submit applications, supporting documents and appeals on the official provider portal. NSFAS does not charge for applications or appeals; never share your password or one-time code.</p>
 </section>;
}
