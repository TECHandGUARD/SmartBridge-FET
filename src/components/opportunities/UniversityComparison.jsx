import ReleaseGate from '@/components/operations/ReleaseGate';
import {sameUniversity,universityIdentity,safeHttps} from '@/lib/admission-planning';
import {formatOpportunityDate} from '@/lib/opportunity-dates';
import FileLink from '@/components/operations/FileLink';
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { GitCompareArrows, X, ExternalLink, CheckCircle2, AlertCircle, Info, GraduationCap, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
const VERIFIED_GUIDANCE={
 uct:{short:'UCT',province:'Western Cape',source:'https://degree.uct.ac.za/students/applications-admission-requirements/eligibility-admission',detail:'Percentage-based APS and faculty-specific scores; confirm your programme’s requirements.'},
 wits:{short:'Wits',province:'Gauteng',source:'https://www.wits.ac.za/undergraduate/entry-requirements/',detail:'Own APS points table with LO and required subjects; programme selection varies.'},
 up:{short:'UP',province:'Gauteng',source:'https://drupalwebprod-files.up.ac.za/Public/2026-03/Undergraduate%20Brochure%202027%20-%20Theology%20and%20Religion_Feb%202026.pdf?VersionId=jN5SNgQmWWHdv4wnGOFpyV0846V0dTMB#page=6',detail:'Six recognised 20-credit subjects, LO excluded; check the specific programme.'},
 su:{short:'SU',province:'Western Cape',source:'https://statistics-and-actuarial-science.sun.ac.za/programmes/actuarial-science/undergraduate/',detail:'Programme-specific percentage average and selection rules.'}
};
function getKnowledge(uniName){return VERIFIED_GUIDANCE[universityIdentity(uniName)]||null;}
function Cell({
  children,
  className = ''
}) {
  return <td className={`px-4 py-3 text-sm align-top border-b border-border ${className}`}>{children}</td>;
}
function RowLabel({
  label,
  sub = null
}) {
  return <td className="px-4 py-3 text-xs font-semibold text-muted-foreground bg-muted/40 align-top border-b border-border whitespace-nowrap w-32">
      <div>{label}</div>
      {sub && <div className="font-normal text-muted-foreground/70 mt-0.5">{sub}</div>}
    </td>;
}
function UniversityComparisonImplementation({
  userEmail
}) {
  const [trackedApps, setTrackedApps] = useState([]);
  const [deadlines, setDeadlines] = useState([]);
  const [prospectuses, setProspectuses] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,setError]=useState(false);
  const loadData = useCallback(async () => {
    setLoading(true);setError(false);
    try {
      let apps = [];
      if (userEmail) {
        const {
          data,
          error
        } = await supabase.from('university_applications').select('*').eq('student_email', userEmail);
        if (error) throw error;
        apps = data || [];
      }
      setTrackedApps(apps);
      const {
        data: dl,
        error: dlError
      } = await supabase.from('application_deadlines').select('*').eq('is_approved', true).eq('is_active', true).order('date', {
        ascending: true
      }).limit(100);
      if (dlError) throw dlError;
      setDeadlines(dl || []);
      const {
        data: pros,
        error: prosError
      } = await supabase.from('university_prospectuses').select('*').eq('is_approved', true).eq('is_active', true).order('year', {
        ascending: false
      }).limit(50);
      if (prosError) throw prosError;
      setProspectuses(pros || []);
    } catch (err) {
      setError(true);setTrackedApps([]);setDeadlines([]);setProspectuses([]);
      console.error('Error loading comparison data:', err);
      toast.error('Failed to load university data');
    } finally {
      setLoading(false);
    }
  }, [userEmail]);
  useEffect(() => {
    loadData();
  }, [loadData]);
  const toggleSelect = uniName => {
    setSelected(prev => {
      if (prev.includes(uniName)) return prev.filter(u => u !== uniName);
      if (prev.length >= 3) return prev;
      return [...prev, uniName];
    });
  };
  const trackedUniNames = [...new Set(trackedApps.map(a => a.university_name).filter(Boolean))];
  const getDeadlinesFor=uniName=>deadlines.filter(d=>sameUniversity(d.university,uniName)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const getProspectusFor=uniName=>prospectuses.find(p=>sameUniversity(p.university_name,uniName)&&!p.is_faculty_prospectus)||prospectuses.find(p=>sameUniversity(p.university_name,uniName));
  const getAppFor=uniName=>trackedApps.find(a=>a.university_name===uniName);
  const comparisonData = selected.map(uniName => ({
    uniName,
    knowledge: getKnowledge(uniName),
    deadlineList: getDeadlinesFor(uniName),
    prospectus: getProspectusFor(uniName),
    app: getAppFor(uniName)
  }));
  if (loading) {
    return <div className="flex justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>;
  }
  if(error)return <div role="alert" className="rounded-lg border p-4 text-sm">University comparison could not be loaded. <button type="button" className="underline font-medium" onClick={loadData}>Retry comparison</button></div>;
  return <div>
      <div className="flex items-center gap-2 mb-4">
        <GitCompareArrows className="w-5 h-5 text-primary" />
        <h3 className="text-lg font-semibold">Compare Universities</h3>
        <Badge variant="outline" className="text-xs ml-1">Select 2–3</Badge>
      </div>

      {trackedUniNames.length === 0 && <div className="text-center py-10 bg-muted/30 rounded-xl">
          <GraduationCap className="w-10 h-10 text-muted-foreground mx-auto mb-2" />
          <p className="font-medium text-sm">No tracked universities yet</p>
          <p className="text-xs text-muted-foreground mt-1">Add universities in the "My Applications" tab to compare them here.</p>
        </div>}

      {trackedUniNames.length > 0 && <>
          {}
          <div className="flex flex-wrap gap-2 mb-5">
            {trackedUniNames.map(name => {
          const isSelected = selected.includes(name);
          const app = getAppFor(name);
          return <button key={name} onClick={() => toggleSelect(name)} disabled={!isSelected && selected.length >= 3} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-all
                    ${isSelected ? 'bg-primary text-primary-foreground border-primary shadow-sm' : selected.length >= 3 ? 'bg-muted/30 text-muted-foreground border-border cursor-not-allowed opacity-50' : 'bg-card border-border hover:border-primary/60 hover:bg-primary/5'}`}>
                  <GraduationCap className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate max-w-[160px]">{name}</span>
                  {app && <Badge className={`text-xs px-1.5 py-0 ml-1 ${app.stage === 'Accepted' ? 'bg-green-100 text-green-700' : app.stage === 'Rejected' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>{app.stage}</Badge>}
                  {isSelected && <X className="w-3 h-3 ml-1 opacity-70" />}
                </button>;
        })}
          </div>

          {selected.length < 2 && <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/30 rounded-lg p-3 mb-4">
              <Info className="w-4 h-4 flex-shrink-0" />
              Select at least 2 universities above to see the comparison table.
            </div>}

          {}
          {selected.length >= 2 && <div className="overflow-x-auto rounded-xl border border-border shadow-sm">
              <table className="w-full border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-primary/8">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground w-32 border-b border-border">Category</th>
                    {comparisonData.map(({
                uniName,
                knowledge
              }) => <th key={uniName} className="px-4 py-3 text-left border-b border-border">
                        <div className="font-semibold text-sm text-foreground leading-tight">{knowledge?.short || uniName}</div>
                        <div className="text-xs text-muted-foreground font-normal truncate max-w-[160px]">{knowledge?.province || ''}</div>
                      </th>)}
                  </tr>
                </thead>
                <tbody>
                  {}
                  <tr className="hover:bg-muted/20">
                    <RowLabel label="My Stage" />
                    {comparisonData.map(({
                uniName,
                app
              }) => <Cell key={uniName}>
                        {app ? <Badge className={`text-xs ${app.stage === 'Accepted' ? 'bg-green-100 text-green-700' : app.stage === 'Rejected' ? 'bg-red-100 text-red-700' : app.stage === 'Submitted' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-800'}`}>{app.stage}</Badge> : <span className="text-muted-foreground text-xs">—</span>}
                        {app?.course && <div className="text-xs text-muted-foreground mt-1">{app.course}</div>}
                        {app?.faculty && <div className="text-xs text-muted-foreground">{app.faculty}</div>}
                      </Cell>)}
                  </tr>

                  {}
                  <tr className="hover:bg-muted/20">
                    <RowLabel label="Deadlines" sub="from calendar" />
                    {comparisonData.map(({
                uniName,
                app,
                deadlineList
              }) => <Cell key={uniName}>
                        {deadlineList.length > 0 ? <div className="space-y-1">
                            {deadlineList.slice(0, 3).map(d => <div key={d.id} className="flex items-start gap-1.5">
                                <AlertCircle className="w-3 h-3 text-amber-500 flex-shrink-0 mt-0.5" />
                                <div>
                                  <div className="text-xs font-medium leading-tight">{d.event_name}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {formatOpportunityDate(d.date)}
                                  </div>
                                </div>
                              </div>)}
                          </div> : <div className="space-y-1">
                            {app?.deadline ? <div className="flex items-start gap-1.5">
                                <AlertCircle className="w-3 h-3 text-amber-500 flex-shrink-0 mt-0.5" />
                                <div className="text-xs">
                                  <div className="font-medium">Custom deadline</div>
                                  <div className="text-muted-foreground">
                                    {formatOpportunityDate(app.deadline)}
                                  </div>
                                </div>
                              </div> : <span className="text-muted-foreground text-xs">No deadlines on record</span>}
                          </div>}
                      </Cell>)}
                  </tr>

                  {}
                  <tr className="hover:bg-muted/20">
                    <RowLabel label="Admissions & NBT" sub="programme-specific" />
                    {comparisonData.map(({uniName,knowledge})=><Cell key={uniName}>
                      <p className="text-xs">Check the selected programme’s subject minimums, selection score and NBT rules.</p>
                      {knowledge&&<><p className="mt-1 text-xs text-muted-foreground">{knowledge.detail}</p><a href={knowledge.source} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline">Official reference</a></>}
                    </Cell>)}
                  </tr>

                  {}
                  <tr className="hover:bg-muted/20">
                    <RowLabel label="Prospectus" />
                    {comparisonData.map(({
                uniName,
                prospectus,
                knowledge
              }) => <Cell key={uniName}>
                        {prospectus ? <FileLink reference={prospectus.file_url}>{String(prospectus.year)+' prospectus'+(prospectus.is_faculty_prospectus?' (faculty)':'')}</FileLink> : <span className="text-xs text-muted-foreground">Not in library</span>}
                      </Cell>)}
                  </tr>

                  {}
                  <tr className="hover:bg-muted/20">
                    <RowLabel label="Apply" />
                    {comparisonData.map(({
                uniName,
                app,
                knowledge,
                prospectus
              }) => {
                const url=safeHttps(prospectus?.application_link)||safeHttps(app?.application_link);
                return <Cell key={uniName}>
                          {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium">
                              Open saved application link <ExternalLink className="w-3 h-3" />
                            </a> : <span className="text-xs text-muted-foreground">—</span>}
                        </Cell>;
              })}
                  </tr>
                </tbody>
              </table>
            </div>}

          {selected.length >= 2 && <p className="text-xs text-muted-foreground mt-3 text-center">
              Programme requirements and deadlines change. Verify application links, year and exact programme on the institution’s official website, and distinguish personal tracking dates from published deadlines.
            </p>}
        </>}
    </div>;
}

export default function UniversityComparison(props) {
  return <ReleaseGate feature="universityComparison"><UniversityComparisonImplementation {...props} /></ReleaseGate>;
}
