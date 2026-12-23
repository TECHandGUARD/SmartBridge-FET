import {useState} from 'react';
import {Calculator,ExternalLink} from 'lucide-react';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {nscAchievement,sixSubjectPlan} from '@/lib/admission-planning';
const SOURCES=[
 ['University of Pretoria','Six recognised 20-credit subjects on the 1–7 NSC scale; LO excluded. Check your programme’s required subjects.','https://drupalwebprod-files.up.ac.za/Public/2026-03/Undergraduate%20Brochure%202027%20-%20Theology%20and%20Religion_Feb%202026.pdf?VersionId=jN5SNgQmWWHdv4wnGOFpyV0846V0dTMB#page=6'],
 ['University of Cape Town','UCT uses percentage-based and faculty-specific scores, with English and required subjects included.','https://degree.uct.ac.za/students/applications-admission-requirements/eligibility-admission'],
 ['University of the Witwatersrand','Wits uses its own points table including Life Orientation, English and required faculty subjects.','https://www.wits.ac.za/undergraduate/entry-requirements/'],
 ['Stellenbosch University','Selection can use a percentage average and programme-specific weighting. Check the faculty’s current selection rules.','https://statistics-and-actuarial-science.sun.ac.za/programmes/actuarial-science/undergraduate/']
];
const MARK_FIELDS=[['hl','Home Language'],['fal','First Additional Language'],['math','Mathematics or Mathematical Literacy'],['elective1','Elective subject 1'],['elective2','Elective subject 2'],['elective3','Elective subject 3']];
function readMark(value){if(value===undefined||value===''||!/^\d{1,3}$/.test(value))return null;const mark=Number(value);return nscAchievement(mark)===null?null:mark;}
export default function APSCalculator(){
 const [marks,setMarks]=useState({});
 const [math,setMath]=useState('Mathematics');
 const academic=MARK_FIELDS.map(([id])=>readMark(marks[id]));
 const estimate=sixSubjectPlan(academic),entered=academic.filter(v=>v!==null).length;
 const field=(id,label,counts=true)=>{
  const raw=marks[id]??'',mark=readMark(raw),invalid=raw!==''&&mark===null;
  return <div key={id} className="grid grid-cols-[minmax(0,1fr)_5rem_3rem] gap-2 items-center">
   <label htmlFor={'aps-mark-'+id} className="text-sm font-medium break-words">{label}</label>
   <input id={'aps-mark-'+id} type="number" inputMode="numeric" min="0" max="100" step="1" value={raw} onChange={e=>setMarks(p=>({...p,[id]:e.target.value}))} className="min-h-11 w-full rounded-md border bg-background px-2 text-sm" aria-invalid={invalid} placeholder="%"/>
   <span className="text-center text-xs font-medium">{mark===null?'—':counts?nscAchievement(mark):'Not counted'}</span>
   {invalid&&<p role="alert" className="col-span-full text-xs text-destructive">Enter a whole-number percentage from 0 to 100.</p>}
  </div>;
 };
 return <Card className="max-w-2xl mx-auto">
  <CardHeader><CardTitle role="heading" aria-level={3} className="flex items-center gap-2"><Calculator className="h-5 w-5 text-primary"/>SmartBridge APS & admissions planning</CardTitle><Badge variant="outline" className="w-fit">Planning estimate · not an admission decision</Badge><p className="text-sm text-muted-foreground">Enter six recognised academic subject percentages. Use the subjects required by your selected programme; if you take extra subjects, check the institution’s selection rules. Marks are not sent or saved by this calculator.</p></CardHeader>
  <CardContent className="space-y-5">
   <div className="flex flex-wrap gap-2 justify-between items-center"><p role="status" className="text-sm">{entered} of 6 academic marks entered</p><Button type="button" variant="outline" size="sm" onClick={()=>setMarks({})}>Clear marks</Button></div>
   <label className="block text-sm font-medium">Mathematics subject<select aria-label="Mathematics subject" className="mt-1 min-h-11 w-full rounded-md border bg-background px-2" value={math} onChange={e=>{setMath(e.target.value);setMarks(p=>({...p,math:''}));}}><option>Mathematics</option><option>Mathematical Literacy</option></select></label>
   <div className="grid grid-cols-[minmax(0,1fr)_5rem_3rem] gap-2 text-xs text-muted-foreground"><span>Subject</span><span>Mark %</span><span>Level</span></div>
   <div className="space-y-3">{MARK_FIELDS.map(([id,label])=>field(id,id==='math'?math:label))}{field('lo','Life Orientation (optional reference)',false)}</div>
   <div className="rounded-xl border bg-muted/30 p-4 space-y-3" aria-live="polite">
    {estimate?<><div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{[['NSC-level total',estimate.points+' / 42'],['Six-mark total',estimate.percentageTotal+' / 600'],['Six-subject average',estimate.average.toFixed(1)+'%']].map(([label,value])=><div key={label} className="rounded-lg bg-card p-3 border"><p className="text-2xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p></div>)}</div><p className="text-xs text-muted-foreground">The NSC-level total matches the arithmetic of UP’s six-subject method if your entered subjects meet the specific programme's rules. The percentage total and average are starting points only for percentage-based systems, not an institution-specific selection score.</p></>:<p className="text-sm">Enter all six valid marks to calculate an estimate. A mark of 0% is a valid entered mark at NSC level 1; it is not a blank field.</p>}
   </div>
   <p className="text-sm rounded-lg border p-3"><strong>Before applying:</strong> confirm NSC endorsement, recognised subjects, required language and mathematics type, subject minimums, selection criteria, NBT requirements and deadlines in the official programme prospectus. High scores do not guarantee an offer, and this tool does not certify NSC completion.</p>
   <section className="space-y-3"><h3 className="font-semibold">Check your university’s actual requirements</h3><p className="text-xs text-muted-foreground">Official sources reviewed 23 December 2026. Admission rules vary by faculty and year.</p>{SOURCES.map(([name,detail,url])=><article key={name} className="rounded-lg border p-3"><h4 className="font-medium text-sm">{name}</h4><p className="text-xs text-muted-foreground my-1">{detail}</p><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline">Read official requirements <ExternalLink className="h-3 w-3"/></a></article>)}<a href="https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/FAQsonExams.aspx" target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">DBE NSC requirements and FAQs</a></section>
  </CardContent>
 </Card>;
}
