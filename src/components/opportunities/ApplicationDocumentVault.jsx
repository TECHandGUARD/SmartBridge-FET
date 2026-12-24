import { uploadPrivate, parseStorageReference } from '@/lib/private-storage';
import FileLink from '@/components/operations/FileLink';
import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { Upload, File, Trash2, CheckCircle2, Clock, XCircle, AlertCircle, ChevronDown, ChevronUp, FolderOpen, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
const DOC_TYPES = ["ID Copy", "Matric Certificate", "Proof of Payment", "NBT Results", "Academic Transcript", "Motivation Letter", "Reference Letter", "Other"];
const STATUS_CONFIG = {
  uploaded: {
    label: "Uploaded",
    icon: <Clock className="w-3 h-3" />,
    color: "bg-blue-100 text-blue-700"
  },
  submitted: {
    label: "Submitted",
    icon: <CheckCircle2 className="w-3 h-3" />,
    color: "bg-purple-100 text-purple-700"
  },
  verified: {
    label: "Verified",
    icon: <CheckCircle2 className="w-3 h-3" />,
    color: "bg-green-100 text-green-700"
  },
  rejected: {
    label: "Rejected",
    icon: <XCircle className="w-3 h-3" />,
    color: "bg-red-100 text-red-700"
  }
};
const ALLOWED_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const DOC_FIELDS='id,student_id,application_id,doc_type,file_url,file_name,status,notes,created_at,updated_at';
const ownedReference=(reference,id)=>{try{const loc=parseStorageReference(reference);return loc?.bucket==='application_documents'&&loc.path.startsWith(id+'/')?loc:null;}catch{return null;}};
async function checkOwner(id){const {data,error}=await supabase.auth.getUser();if(error||data?.user?.id!==id)throw Error('Sign in again to change your document vault.');return data.user;}
async function docReceipt(id,appId,studentId){const {data,error}=await supabase.from('application_documents').select(DOC_FIELDS).eq('id',id).eq('application_id',appId).eq('student_id',studentId).maybeSingle().retry(false);if(error)throw error;return data;}
const exact=(row,expected)=>row&&Object.entries(expected).every(([k,v])=>row[k]===v);

function DocTypeRow({
  docType,
  doc,
  appId,
  studentId,
  universityName,
  onRefresh
}) {
  const [uploading,setUploading]=useState(false),[confirmDelete,setConfirmDelete]=useState(false),[deleting,setDeleting]=useState(false);
  const [pending,setPending]=useState(null),[cleanup,setCleanup]=useState(null);
  const fileRef=useRef(null),busy=useRef(false);
  const finishUpload=async operation=>{
    await checkOwner(studentId);
    if(operation.owner!==studentId||operation.app!==appId)throw Error('Account or application changed.');
    const fields={id:operation.id,application_id:appId,student_id:studentId,doc_type:docType,file_url:operation.uploaded.reference,file_name:operation.fileName,status:'uploaded'};
    let query;
    if(operation.existing){
      query=supabase.from('application_documents').update({file_url:fields.file_url,file_name:fields.file_name,status:'uploaded'}).eq('id',operation.id).eq('application_id',appId).eq('student_id',studentId).neq('status','verified');
      query=operation.revision?query.eq('updated_at',operation.revision):query.is('updated_at',null);
    }else query=supabase.from('application_documents').insert({...fields,student_email:operation.uploaded.actor.email,university_name:universityName});
    const {data,error}=await query.select(DOC_FIELDS).maybeSingle().retry(false);
    if(error||!exact(data,fields)){const receipt=await docReceipt(operation.id,appId,studentId);if(!exact(receipt,fields))throw Error('File uploaded, but its record could not be verified. Retry linking this same file; do not upload again.');}
    setPending(null);toast.success('Document uploaded and linked to your private tracker.');onRefresh();
  };
  const handleUpload=async e=>{
    const file=e.target.files?.[0];e.target.value='';if(!file||busy.current||doc?.status==='verified'||pending)return;
    if(!ALLOWED_FILE_TYPES.includes(file.type)||file.size<=0||file.size>MAX_FILE_SIZE){toast.error('Choose a PDF, JPG or PNG file up to 5MB.');return;}
    busy.current=true;setUploading(true);
    try{await checkOwner(studentId);const uploaded=await uploadPrivate(supabase,'application_documents',file);if(uploaded.actor.id!==studentId)throw Error('Account changed during upload.');const operation={owner:studentId,app:appId,id:doc?.id||crypto.randomUUID(),existing:!!doc,revision:doc?.updated_at,uploaded,fileName:file.name};setPending(operation);await finishUpload(operation);}
    catch(err){toast.error(err.message||'Upload could not be verified.');}
    finally{busy.current=false;setUploading(false);}
  };
  const retryLink=async()=>{if(!pending||busy.current)return;busy.current=true;setUploading(true);try{await finishUpload(pending);}catch(err){toast.error(err.message);}finally{busy.current=false;setUploading(false);}};
  const cleanupFile=async reference=>{
    await checkOwner(studentId);const loc=ownedReference(reference,studentId);if(!loc)throw Error('Legacy file requires administrator review.');
    const remaining=await supabase.from('application_documents').select('id').eq('student_id',studentId).eq('file_url',reference).limit(1).retry(false);
    if(remaining.error)throw Error('Could not verify whether the file is still referenced. No file deleted.');
    if(remaining.data?.length)throw Error('File is still linked to another document. It was not deleted.');
    const {data,error}=await supabase.storage.from(loc.bucket).remove([loc.path]);
    if(error||!Array.isArray(data)||!data.some(x=>x.name===loc.path))throw Error('File cleanup could not be confirmed.');
    setCleanup(null);toast.success('Private file removal confirmed.');onRefresh();
  };
  const handleDelete=async()=>{
    if(!doc||doc.status==='verified'||!confirmDelete||busy.current)return;
    if(!ownedReference(doc.file_url,studentId)){toast.error('Legacy file requires administrator review. Nothing was removed.');return;}
    busy.current=true;setDeleting(true);
    try{await checkOwner(studentId);let q=supabase.from('application_documents').delete().eq('id',doc.id).eq('application_id',appId).eq('student_id',studentId).neq('status','verified');q=doc.updated_at?q.eq('updated_at',doc.updated_at):q.is('updated_at',null);
      const {data,error}=await q.select('id').maybeSingle().retry(false);if(error||data?.id!==doc.id){if(await docReceipt(doc.id,appId,studentId))throw Error('Document removal could not be verified. Nothing in storage was deleted.');}
      setConfirmDelete(false);setCleanup(doc.file_url);await cleanupFile(doc.file_url);
    }catch(err){toast.error(err.message||'Removal could not be verified.');}finally{setDeleting(false);busy.current=false;}
  };
  const retryCleanup=async()=>{if(!cleanup||busy.current)return;busy.current=true;setDeleting(true);try{await cleanupFile(cleanup);}catch(err){toast.error(err.message);}finally{setDeleting(false);busy.current=false;}};
  const statusCfg = doc ? STATUS_CONFIG[doc.status] : null;
  const isRejected = doc?.status === 'rejected';
  const isVerified = doc?.status === 'verified';
  return <div className={`py-1.5 border-b border-border/50 last:border-0 ${isRejected ? 'bg-red-50/50 rounded-lg px-1' : ''}`}>
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <File className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
            <span className="text-xs font-medium text-foreground truncate">{docType}</span>
          </div>
          {doc?.file_name && <div className="text-[10px] text-muted-foreground truncate ml-5">{doc.file_name}</div>}
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {statusCfg ? <Badge className={`text-[10px] flex items-center gap-0.5 px-1.5 py-0 ${statusCfg.color}`}>
              {statusCfg.icon} {statusCfg.label}
            </Badge> : <Badge className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0">Missing</Badge>}

          {doc&&ownedReference(doc.file_url,studentId) && <FileLink reference={doc.file_url} className="text-[10px] text-primary hover:underline font-medium">View</FileLink>}

          {!isVerified && <button onClick={() => fileRef.current?.click()} disabled={uploading||deleting||!!pending||!!cleanup} className={`flex items-center gap-1 text-[10px] font-medium disabled:opacity-50 ${isRejected ? 'text-red-600 hover:text-red-800 font-semibold' : 'text-primary hover:text-primary/80'}`}>
              {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
              {uploading ? 'Uploading…' : isRejected ? 'Re-upload' : doc ? 'Replace' : 'Upload'}
            </button>}
          <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={handleUpload} />

          {doc && !isVerified && <button type="button" aria-label={`Remove ${docType}`} disabled={uploading||deleting||!!cleanup||!!pending} onClick={()=>setConfirmDelete(true)} className="text-destructive/60 hover:text-destructive">
              <Trash2 className="w-3 h-3" />
            </button>}
        </div>
      </div>
      {doc&&!ownedReference(doc.file_url,studentId)&&<p className="text-xs text-muted-foreground">Legacy reference requires secure review before opening or removing.</p>}
      {pending&&<div role="alert" className="text-xs p-2">Your uploaded file may not yet be linked. <button className="underline" disabled={uploading} onClick={retryLink}>Retry linking the same file</button></div>}
      {confirmDelete&&<div role="alert" className="text-xs p-2">Remove the selected stored copy? This does not alter a university application. <button className="underline" disabled={deleting} onClick={handleDelete}>Confirm removal</button> <button className="underline" onClick={()=>setConfirmDelete(false)}>Cancel</button></div>}
      {cleanup&&<div role="alert" className="text-xs p-2">Tracker removal confirmed; private file cleanup is unverified. <button className="underline" disabled={deleting} onClick={retryCleanup}>Retry file cleanup</button></div>}
      {isRejected && doc?.notes && <div className="ml-5 mt-1 text-[10px] text-red-600 flex items-start gap-1">
          <AlertCircle className="w-3 h-3 flex-shrink-0 mt-0.5" />
          <span>{doc.notes}</span>
        </div>}
      {isRejected && !doc?.notes && <div className="ml-5 mt-1 text-[10px] text-red-600">Please re-upload this document — it was rejected by your counselor.</div>}
    </div>;
}
export default function ApplicationDocumentVault({
  app
}) {
  const [docs, setDocs] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status,setStatus]=useState("unverified");const generation=useRef(0);
  const loadDocs=useCallback(async()=>{
    if(!app?.id||!app.student_id)return;const run=++generation.current;setLoading(true);setStatus('unverified');
    try{await checkOwner(app.student_id);const {data,error}=await supabase.from('application_documents').select(DOC_FIELDS).eq('application_id',app.id).eq('student_id',app.student_id).order('created_at',{ascending:true}).limit(101).retry(false);
      if(error||!Array.isArray(data)||data.some(d=>d?.student_id!==app.student_id||d?.application_id!==app.id))throw Error('Document scope unavailable');if(run!==generation.current)return;const owned=data;
      if(owned.length>100||DOC_TYPES.some(type=>owned.filter(d=>d.doc_type===type).length>1)){setDocs([]);setStatus('ambiguous');return;}
      setDocs(owned);setStatus('verified');
    }catch{if(run===generation.current){setDocs([]);setStatus('error');}}
    finally{if(run===generation.current)setLoading(false);}
  },[app?.id,app?.student_id]);
  useEffect(()=>{if(open)loadDocs();return()=>{generation.current++;};},[open,loadDocs]);
  const uploadedCount = DOC_TYPES.filter(dt => docs.find(d => d.doc_type === dt)).length;
  return <div className="border-t border-border/50">
      <button onClick={() => {if(open){setOpen(false);}else{setStatus('unverified');setLoading(true);setOpen(true);}}} className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/30 transition-colors">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">Document Vault</span>
          <Badge className={`text-[10px] px-1.5 py-0 ${uploadedCount === DOC_TYPES.length ? 'bg-green-100 text-green-700' : 'bg-muted text-muted-foreground'}`}>
            {status==='verified'?`${uploadedCount} saved types`:'Not checked'}
          </Badge>
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
      </button>

      {open && <div className="px-4 pb-3">
          {(loading||status==='unverified') ? <div role="status" aria-label="Checking private documents" className="flex justify-center py-4">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
            </div> : status!=='verified'?<div role="alert" className="text-xs p-2">{status==='ambiguous'?'Multiple records need secure review before changing documents.':'Document vault could not be verified.'} <button className="underline" onClick={loadDocs}>Retry vault</button></div>:<div>
              <p className="text-[10px] text-muted-foreground mb-2">
                Save only the documents requested by {app.university_name}; the university sets its own requirements. Accepted: PDF, JPG, PNG (Max 5MB).
              </p>
              {DOC_TYPES.map(dt => <DocTypeRow key={dt} docType={dt} doc={docs.find(d => d.doc_type === dt) || null} appId={app.id} studentId={app.student_id} universityName={app.university_name} onRefresh={loadDocs} />)}
            </div>}
        </div>}
    </div>;
}
