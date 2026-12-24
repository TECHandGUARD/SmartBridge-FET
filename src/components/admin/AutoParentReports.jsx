import {Mail,ShieldCheck} from 'lucide-react';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';

// Retire client-built bulk email with an arbitrary recipient and no approved
// parent/learner link. Do not load child records on this screen.
export default function AutoParentReports(){
 return <Card className="min-w-0">
  <CardHeader><CardTitle className="font-playfair flex flex-wrap items-center gap-2"><Mail className="w-5 h-5 text-primary"/>Parent progress reports</CardTitle></CardHeader>
  <CardContent className="space-y-3 text-sm">
   <div role="status" className="rounded-lg border p-4 flex items-start gap-3"><ShieldCheck className="w-5 h-5 shrink-0 text-primary"/><div><p className="font-semibold">Legacy bulk report email is unavailable</p><p className="mt-1 text-muted-foreground">A learner's progress must only be shared with a parent or guardian whose access the learner has approved. An email address entered manually is not a verified parent relationship.</p></div></div>
   <p>Parents with approved access can open the linked learner's report in their own SmartBridge parent dashboard. A future email report must use the verified relationship and the chosen reporting period, with no arbitrary recipient or bulk override.</p>
   <p className="text-muted-foreground">This report tool does not load or send learner progress.</p>
  </CardContent>
 </Card>;
}
