import {Button} from '@/components/ui/button';
import {publicUpcomingReferences} from '@/lib/upcoming-public-reference-bytes';
const titles={privacy_student:'Privacy Notice — Learners and All Users',privacy_service_addendum:'Service, Media and AI Privacy Addendum',terms_service:'Terms of Service',refund_policy:'Subscription and Booking Cancellation Policy'};
export default function UpcomingLegalReferences(){
 return <section aria-label="Upcoming legal references" className="mb-8 min-w-0 rounded-2xl border bg-card p-5 space-y-4">
 <h2 className="text-xl font-semibold">Upcoming legal documents · Version 2.2</h2>
 <p>These references are available for review. Viewing or downloading them does not accept a revised agreement. Existing operative documents and prior acceptance records remain unchanged. The effective date and any required new acceptance will be confirmed separately.</p>
 {publicUpcomingReferences.map(row=><article key={row.key} className="rounded-lg border p-3 break-words"><h3 className="font-medium">{titles[row.key]}</h3><p>Version 2.2 · Upcoming reference</p><Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={()=>{
 const binary=Uint8Array.from(atob(row.pdf),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([binary],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=row.key+'-v2.2-upcoming.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }}>Download upcoming reference</Button></article>)}
 </section>;
}
