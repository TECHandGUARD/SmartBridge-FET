import KnowledgeBookShelf from '@/components/resources/KnowledgeBookShelf';
import OfficialCurriculumLibrary from '@/components/resources/OfficialCurriculumLibrary';
import FileLink from '@/components/operations/FileLink';
import { readStudyProfile } from '@/components/student/LearnerStudyProfile';
import { SUBJECTS } from '@/lib/subjects';
import {StudyPackLinks} from './StudyPacks';
import { useAuth } from '@/lib/AuthContext';
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {appConfig} from '@/lib/config';
import {fetchLibraryArchive} from '@/lib/library-archive';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileText, Download, Search, BookOpen, Loader2, Archive, X, ChevronDown, ChevronUp, Clock, Sparkles, Star, Bookmark, Grid3x3, List, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import CAPSDocRating from '@/components/resources/CAPSDocRating';
const CONFIG = {
  SUBJECTS: ['All Subjects', ...new Set([...SUBJECTS.map(s=>s.name), ...(import.meta.env.VITE_CAPS_SUBJECTS || '').split(',').map(s=>s.trim()).filter(Boolean)])],
  GRADES: (import.meta.env.VITE_CAPS_GRADES || 'All Grades,Grade 10,Grade 11,Grade 12').split(',').map(g => g.trim()),
  DOC_TYPES: (import.meta.env.VITE_CAPS_DOC_TYPES || 'All Types,CAPS,ATP,Revised ATP,DBE Workbook,LTSM Catalogue,Study Guide,Guidelines').split(',').map(t => t.trim()),
  TYPE_COLORS: {
    'CAPS': import.meta.env.VITE_CAPS_COLOR_CAPS || 'bg-green-100 text-green-700 dark:bg-green-950/30 dark:text-green-400',
    'ATP': import.meta.env.VITE_CAPS_COLOR_ATP || 'bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400',
    'Revised ATP': import.meta.env.VITE_CAPS_COLOR_REVISED_ATP || 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-400',
    'DBE Workbook': import.meta.env.VITE_CAPS_COLOR_DBE || 'bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
    'LTSM Catalogue': import.meta.env.VITE_CAPS_COLOR_LTSM || 'bg-purple-100 text-purple-700 dark:bg-purple-950/30 dark:text-purple-400',
    'Study Guide': import.meta.env.VITE_CAPS_COLOR_STUDY_GUIDE || 'bg-orange-100 text-orange-700 dark:bg-orange-950/30 dark:text-orange-400',
    'Guidelines': import.meta.env.VITE_CAPS_COLOR_GUIDELINES || 'bg-pink-100 text-pink-700 dark:bg-pink-950/30 dark:text-pink-400'
  },
  RESULTS_LIMIT: Math.min(500,Math.max(1,Math.floor(Number(import.meta.env.VITE_CAPS_RESULTS_LIMIT)||500))),
  ZIP_MAX_DOCS: Math.min(20,Math.max(1,Math.floor(Number(import.meta.env.VITE_CAPS_ZIP_MAX_DOCS)||20))),
  ENABLE_ZIP_DOWNLOAD: import.meta.env.VITE_CAPS_ENABLE_ZIP_DOWNLOAD !== 'false',
  ENABLE_RATINGS: import.meta.env.VITE_CAPS_ENABLE_RATINGS !== 'false',
  MESSAGES: {
    LOAD_FAILED: import.meta.env.VITE_CAPS_LOAD_FAILED_MSG || 'Failed to load documents. Please try again.',
    ZIP_TOO_MANY: import.meta.env.VITE_CAPS_ZIP_TOO_MANY_MSG || 'Too many documents to ZIP at once. Please narrow your filters to under {max} documents.',
    ZIP_PREPARING: import.meta.env.VITE_CAPS_ZIP_PREPARING_MSG || 'Preparing ZIP file, please wait…',
    ZIP_SUCCESS: import.meta.env.VITE_CAPS_ZIP_SUCCESS_MSG || 'ZIP downloaded successfully!',
    ZIP_FAILED: import.meta.env.VITE_CAPS_ZIP_FAILED_MSG || 'ZIP download failed. Please try again.',
    NO_DOCUMENTS: import.meta.env.VITE_CAPS_NO_DOCUMENTS_MSG || 'No documents match the current filters.',
    DOWNLOAD_SUCCESS: import.meta.env.VITE_CAPS_DOWNLOAD_SUCCESS_MSG || 'Download started!',
    DOWNLOAD_FAILED: import.meta.env.VITE_CAPS_DOWNLOAD_FAILED_MSG || 'Failed to download document.',
    FREE_RESOURCES: import.meta.env.VITE_CAPS_FREE_RESOURCES_MSG || 'SmartBridge guides are original study supplements. Official DBE curriculum documents are listed separately below. Both collections are free to download.'
  }
};
const fields='id,title,description,subject,grade,document_type,year,official_doc_number,is_featured,file_url,download_count';
const validCount=value=>(typeof value==='number'||(typeof value==='string'&&/^\d+$/.test(value)))&&Number.isSafeInteger(Number(value))&&Number(value)>=0?Number(value):null;
function DocumentCard({
  doc,
  user
}) {
  const [expanded, setExpanded] = useState(false);
  const colorClass = CONFIG.TYPE_COLORS[doc.document_type] || 'bg-muted text-muted-foreground';
  return <Card className="hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 border-border">
      <CardContent className="py-4 px-5">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
            <FileText className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm leading-snug break-words">{doc.title}</p>
                {doc.description && <div className="mt-0.5">
                    <button onClick={() => setExpanded(!expanded)} className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-0.5">
                      {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      {expanded ? 'Show less' : 'Show more'}
                    </button>
                    {expanded && <p className="text-xs text-muted-foreground mt-1 leading-relaxed break-words">{doc.description}</p>}
                  </div>}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <Badge className={`text-xs border-0 ${colorClass}`}>
                    {doc.document_type}
                  </Badge>
                  <Badge variant="outline" className="text-xs">{doc.grade}</Badge>
                  {doc.year && <Badge variant="secondary" className="text-xs">{doc.year}</Badge>}
                  {doc.official_doc_number && <Badge variant="outline" className="text-xs text-muted-foreground">#{doc.official_doc_number}</Badge>}
                  {doc.is_featured && <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-[10px]">
                      <Star className="w-2.5 h-2.5 fill-current" /> Featured
                    </Badge>}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5 max-w-full">
                <FileLink reference={doc.file_url} className="inline-flex min-h-10 items-center gap-1 rounded-md border px-3 text-xs font-medium text-primary hover:bg-muted">Open document</FileLink>
                <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                  <Download className="w-2.5 h-2.5" /> {validCount(doc.download_count)===null?'Count unavailable':validCount(doc.download_count)+' recorded'}
                </span>
              </div>
            </div>
          </div>
        </div>
        {CONFIG.ENABLE_RATINGS && <CAPSDocRating docId={doc.id} user={user} />}
      </CardContent>
    </Card>;
}
export default function ResourcesLibrary() {
  const {
    user
  } = useAuth() || {};
  return <LibraryWorkspace key={user?.id||'visitor'} user={user}/>;
}
function LibraryWorkspace({user}) {
  const profile = readStudyProfile(user?.role==='student'?user?.user_metadata?.learner_study_profile:null);
  const [docs, setDocs] = useState([]);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [effectiveSearch,setEffectiveSearch]=useState('');
  useEffect(()=>{const timeout=setTimeout(()=>setEffectiveSearch(search.trim()),250);return ()=>clearTimeout(timeout);},[search]);
  const searchPending=search.trim()!==effectiveSearch;
  const [filterSubject, setFilterSubject] = useState('All Subjects');
  const [filterGrade, setFilterGrade] = useState('All Grades');
  const [filterType, setFilterType] = useState('All Types');
  const [downloading, setDownloading] = useState(false);
  const archiveController=useRef(null);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;archiveController.current?.abort();};},[]);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('list');
  const loadDocs = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    setDocs([]);
    try {
      let query = supabase.from('caps_documents').select(fields).eq('is_active',true).order('created_at', {
        ascending: false
      });
      if (filterSubject !== 'All Subjects') {
        const aliases = filterSubject.endsWith(' HL') ? [filterSubject,filterSubject.replace(' HL',' Home Language')] : [filterSubject];
        query = query.in('subject', [...aliases,'All Subjects']);
      }
      if (filterGrade !== 'All Grades') {
        query = query.in('grade', [filterGrade, 'All Grades']);
      }
      if (filterType !== 'All Types') {
        query = query.eq('document_type', filterType);
      }
      if(effectiveSearch){
        query=query.ilike('title','%'+effectiveSearch.replace(/[\\%_]/g,'\\$&')+'%');
      }
      const {
        data,
        error: fetchError
      } = await withTimeout(query.limit(CONFIG.RESULTS_LIMIT).abortSignal(signal),10000);
      if (signal.aborted) return;
      if(fetchError||!Array.isArray(data)||data.some(d=>!d?.id||typeof d.title!=='string'||typeof d.file_url!=='string')||new Set(data.map(d=>d.id)).size!==data.length)throw new Error('Library unavailable');
      setDocs(data);
    } catch (err) {
      if (signal.aborted) return;
      setError(CONFIG.MESSAGES.LOAD_FAILED);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [filterSubject, filterGrade, filterType, effectiveSearch]);
  useEffect(() => {
    const controller=new AbortController();
    void loadDocs(controller.signal);
    return ()=>controller.abort();
  }, [loadDocs,retry]);
  const handleDownloadAll = async () => {
    if(archiveController.current)return;
    if (!CONFIG.ENABLE_ZIP_DOWNLOAD || !canArchive) {
      toast.warning('ZIP is available only for exact unfiltered or document-type collections. Open individual files from filtered results.');
      return;
    }
    const subject = filterSubject === 'All Subjects' ? 'all' : filterSubject;
    const grade = filterGrade === 'All Grades' ? 'all' : filterGrade;
    const document_type = filterType === 'All Types' ? 'all' : filterType;
    if (filtered.length === 0) {
      toast.error(CONFIG.MESSAGES.NO_DOCUMENTS);
      return;
    }
    if (filtered.length > CONFIG.ZIP_MAX_DOCS) {
      toast.error(CONFIG.MESSAGES.ZIP_TOO_MANY.replace('{max}', CONFIG.ZIP_MAX_DOCS));
      return;
    }
    setDownloading(true);
    toast.info(CONFIG.MESSAGES.ZIP_PREPARING);
    const controller=new AbortController();archiveController.current=controller;
    const deadline=setTimeout(()=>controller.abort(),45000);
    try {
      const {data:{session},error:sessionError}=await withTimeout(supabase.auth.getSession(),8000);
      if(controller.signal.aborted||sessionError||session?.user?.id!==user?.id||!session?.access_token)throw new Error('Sign in to download');
      const blob=await fetchLibraryArchive({projectUrl:appConfig.supabaseUrl,publicKey:appConfig.supabaseKey,accessToken:session.access_token,filters:{subject,grade,document_type},signal:controller.signal});
      if(controller.signal.aborted)return;
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;a.download='CAPS_Documents_'+(subject==='all'?'All':subject)+'_'+new Date().toISOString().slice(0,10)+'.zip';
      a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      toast.success(CONFIG.MESSAGES.ZIP_SUCCESS);
    } catch (err) {
      if(mounted.current)toast.error(CONFIG.MESSAGES.ZIP_FAILED);
    } finally {
      clearTimeout(deadline);archiveController.current=null;if(mounted.current)setDownloading(false);
    }
  };
  const clearFilters = () => {
    setSearch('');
    setFilterSubject('All Subjects');
    setFilterGrade('All Grades');
    setFilterType('All Types');
  };
  const hasFilters = search.trim() || filterSubject !== 'All Subjects' || filterGrade !== 'All Grades' || filterType !== 'All Types';
  const busy=loading||searchPending;
  const filtered=busy||error?[]:docs;
  const capped=filtered.length===CONFIG.RESULTS_LIMIT;
  const canArchive=Boolean(user?.id)&&!busy&&!error&&!capped&&!search.trim()&&filterGrade==='All Grades'&&filterSubject==='All Subjects';
  const grouped=new Map();
  for(const doc of filtered){const key=doc.subject||'Uncategorized';if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(doc);}
  const downloadCounts=filtered.map(doc=>validCount(doc.download_count));
  const totalDownloads=downloadCounts.some(n=>n===null)?null:downloadCounts.reduce((sum,n)=>sum+n,0);
  return <div className="min-h-screen bg-background py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">

        {}
        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shadow-md">
              <BookOpen className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-playfair text-3xl font-bold">Resource Library</h1>
              <p className="text-muted-foreground text-sm">
                SmartBridge study guides and official curriculum references
              </p>
            </div>
            <Badge className="ml-auto bg-green-100 text-green-700 border-green-200 text-xs gap-1">
              <Sparkles className="w-3 h-3" /> Free learning references
            </Badge>
          </div>
          <div className="mt-4 p-3 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded-xl text-sm text-green-800 dark:text-green-400 flex items-center gap-2">
            <Bookmark className="w-4 h-4 flex-shrink-0" />
            {CONFIG.MESSAGES.FREE_RESOURCES}
          </div>
        </div>

        {}
        <StudyPackLinks grade={profile.grade ? profile.grade.replace('Grade ','') : null} subjectCodes={profile.subjects} />
        <OfficialCurriculumLibrary key={user?.id || 'visitor'} user={user}/>
        <KnowledgeBookShelf key={user?.id || 'visitor'} grade={profile.grade} subjectCodes={profile.subjects} />
        <div className="mb-5"><h2 className="font-playfair text-2xl font-bold">Additional library documents</h2><p className="text-sm text-muted-foreground mt-2">Browse administrator-managed curriculum documents and additional resources. The official DBE links above remain available even during a library connection issue.</p></div>
        <Card className="mb-6 border-border shadow-sm">
          <CardContent className="pt-4 pb-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search documents…" className="pl-9 pr-9" value={search} onChange={e => setSearch(e.target.value)} maxLength={120} onKeyDown={e=>{if(e.key==='Enter')setEffectiveSearch(search.trim());}} aria-label="Search documents" />
                {search && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                    <X className="w-4 h-4" />
                  </button>}
              </div>
              <Select value={filterSubject} onValueChange={setFilterSubject}>
                <SelectTrigger aria-label="Additional document subject"><SelectValue placeholder="Subject" /></SelectTrigger>
                <SelectContent>
                  {CONFIG.SUBJECTS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterGrade} onValueChange={setFilterGrade}>
                <SelectTrigger aria-label="Additional document grade"><SelectValue placeholder="Grade" /></SelectTrigger>
                <SelectContent>
                  {CONFIG.GRADES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger aria-label="Additional document type"><SelectValue placeholder="Type" /></SelectTrigger>
                <SelectContent>
                  {CONFIG.DOC_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <p className="text-sm text-muted-foreground" role="status">
                  {busy ? "Loading documents…" : error ? "Documents unavailable" : capped?`Showing up to ${CONFIG.RESULTS_LIMIT} documents`:`${filtered.length} document${filtered.length !== 1 ? "s" : ""} found`}
                  
                </p>
                {totalDownloads!==null&&totalDownloads > 0 && <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                    <Download className="w-3 h-3" /> {totalDownloads} recorded downloads in results
                  </span>}
                {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters} className="h-7 text-xs gap-1">
                    <X className="w-3 h-3" /> Clear
                  </Button>}
              </div>
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                <Button size="sm" variant={viewMode === 'list' ? 'default' : 'ghost'} onClick={() => setViewMode('list')} className="h-7 w-7 p-0" aria-label="List view">
                  <List className="w-3.5 h-3.5" />
                </Button>
                <Button size="sm" variant={viewMode === 'grid' ? 'default' : 'ghost'} onClick={() => setViewMode('grid')} className="h-7 w-7 p-0" aria-label="Grid view">
                  <Grid3x3 className="w-3.5 h-3.5" />
                </Button>
                {CONFIG.ENABLE_ZIP_DOWNLOAD && filtered.length > 0 && <Button variant="outline" size="sm" className="h-auto min-h-8 min-w-0 max-w-full gap-1.5 whitespace-normal text-left text-xs" onClick={handleDownloadAll} disabled={!canArchive || downloading || filtered.length === 0 || filtered.length > CONFIG.ZIP_MAX_DOCS}>
                    {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
                    {!user?.id?'Sign in to download collection':canArchive?'Download collection ('+filtered.length+')':'Open filtered files individually'}
                  </Button>}
              </div>
            </div>

            {error&&!searchPending && <div role="alert" className="mt-3 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-lg flex items-start gap-2 text-xs text-red-700 dark:text-red-400">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
                <Button variant="ghost" size="sm" onClick={()=>setRetry(n=>n+1)} className="h-6 text-xs ml-auto">
                  <RefreshCw className="w-3 h-3 mr-1" /> Retry
                </Button>
              </div>}
          </CardContent>
        </Card>

        {}
        {busy ? <div role="status" aria-label="Loading additional library documents" className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div> : error ? null : filtered.length === 0 ? <div className="text-center py-16 text-muted-foreground">
            <FileText className="w-14 h-14 mx-auto mb-4 opacity-30" />
            <p className="font-semibold text-lg">No documents found</p>
            <p className="text-sm mt-1">
              {hasFilters ? 'Try adjusting your filters or search term.' : 'Check back soon for new documents.'}
            </p>
            {hasFilters && <Button variant="outline" size="sm" onClick={clearFilters} className="mt-4">
                Clear Filters
              </Button>}
          </div> : <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-3'}>
            {[...grouped.entries()].map(([subject, subjectDocs]) => <div key={subject} className={viewMode === 'grid' ? 'col-span-full' : ''}>
                <h2 className="font-playfair text-lg font-bold mb-3 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-primary" />
                  {subject}
                  <span className="text-sm font-normal text-muted-foreground">({subjectDocs.length})</span>
                </h2>
                <div className={viewMode === 'grid' ? 'grid grid-cols-1 gap-3' : 'space-y-3'}>
                  {subjectDocs.map(doc => <DocumentCard key={doc.id} doc={doc} user={user} />)}
                </div>
              </div>)}
          </div>}

        {}
        {!busy && !error && filtered.length > 0 && <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-muted-foreground border-t border-border pt-4">
            <span className="flex items-center gap-1">
              <FileText className="w-3 h-3" />
              {filtered.length} documents
            </span>
            <span className="flex items-center gap-1">
              <BookOpen className="w-3 h-3" />
              {grouped.size} subjects
            </span>
            {totalDownloads!==null&&<span className="flex items-center gap-1">
              <Download className="w-3 h-3" />
              {totalDownloads} recorded downloads in results
            </span>}
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Documents ordered by upload date
            </span>
          </div>}
      </div>
    </div>;
}
