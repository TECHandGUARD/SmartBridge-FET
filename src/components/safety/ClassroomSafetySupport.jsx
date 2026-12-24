import {appConfig} from '@/lib/config';
import {Button} from '@/components/ui/button';
import {ShieldAlert} from 'lucide-react';
export default function ClassroomSafetySupport({canLeave=false,onLeave=undefined,compact=false}){
 return <section aria-label="Safety and support" className={compact?'rounded-lg border p-3 space-y-2 text-sm':'rounded-lg border p-4 space-y-3 text-sm'}>
 <h2 className="flex gap-2 items-center font-semibold"><ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true"/> Safety and support</h2>
 <p>If a tutoring session or contact makes you feel unsafe, you can leave immediately and speak to a trusted adult or other trusted person. Do not share your address, school details or private contact information in the classroom.</p>
 {canLeave&&<Button type="button" variant="destructive" className="min-h-11 max-w-full whitespace-normal" onClick={onLeave}>Leave the classroom now</Button>}
 <div className="rounded-lg bg-muted/60 p-3 space-y-2">
 <p><strong>Immediate danger in South Africa:</strong> call <a href="tel:112" className="underline font-semibold">112</a> from a mobile phone or SAPS on <a className="underline font-semibold" href="tel:10111">10111</a>.</p>
 <p>Children and adults concerned about a child can contact <a href="https://www.childlinesa.org.za/about/how-we-help/crisis-line/" target="_blank" rel="noopener noreferrer" className="underline">Childline South Africa</a> at <a href="tel:116" className="underline font-semibold">116</a>, free and available 24 hours.</p>
 </div>
 <p><a className="underline font-semibold break-all" href={'mailto:'+appConfig.company.supportEmail}>Contact SmartBridge support</a> for non-emergency safety concerns. Do not send sensitive documents in ordinary email; ask for a secure reporting route. This support link is not an emergency service or a guarantee of an immediate reply.</p>
 </section>;
}
