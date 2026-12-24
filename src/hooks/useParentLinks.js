import { useQuery, useMutation, useQueryClient, useIsMutating } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import { withTimeout } from '@/lib/auth-utils';

export default function useParentLinks(user) {
  const client = useQueryClient();
  const eligible = !!user?.id && ['parent','student'].includes(user?.role);
  const key = ['parent-links',user?.id,user?.role];
  const mutationKey = ['parent-link-change',user?.id,user?.role];
  const busy = useIsMutating({mutationKey})>0;
  const query = useQuery({queryKey:key,enabled:eligible,retry:false,queryFn:async()=>{
    const {data,error}=await withTimeout(supabase.rpc('get_parent_links'));
    if(error||!Array.isArray(data)||data.length>=1000||data.some(link=>!link?.id||!link.student_id||!link.parent_id||
      !['pending','approved','revoked'].includes(link.status)||(user.role==='parent'?link.parent_id!==user.id:link.student_id!==user.id))){
      throw new Error('Report links unavailable');
    }
    return data;
  }});
  const mutation = useMutation({
    mutationKey,
    mutationFn: /** @param {{operation: string, args: Record<string, unknown>}} input */ async ({operation,args})=>{
      if(!eligible)throw new Error('Sign in to continue.');
      if(operation==='request_parent_link'&&user.role!=='parent')throw new Error('An active parent account is required.');
      if(operation==='respond_parent_link'){
        const linkId=args.link_id, decision=args.decision;
        const current=query.data?.find(link=>link.id===linkId);
        if(!current||query.isFetching||query.isError||current.status==='revoked'||
          (decision==='approved'&&(user.role!=='student'||current.status!=='pending'))||
          !['approved','revoked'].includes(String(decision)))throw new Error('Refresh requests before changing access.');
      }
      const {data,error}=await withTimeout(supabase.rpc(operation,args));
      if(error||data!==true)throw new Error('We could not confirm this request. Refresh and check its status before trying again.');
    },
    // A response can be lost after the database applies a change. Refresh after any outcome.
    onSettled:()=>client.invalidateQueries({queryKey:key})
  });
  const loading=eligible&&(query.isPending||query.isFetching||busy);
  const error=query.error;
  const links=eligible&&!loading&&!error&&Array.isArray(query.data)?query.data:[];
  return {links,loading,error,refresh:query.refetch,busy,
    request:email=>mutation.mutateAsync({operation:'request_parent_link',args:{learner_email:email}}),
    respond:(id,decision)=>mutation.mutateAsync({operation:'respond_parent_link',args:{link_id:id,decision}})};
}
