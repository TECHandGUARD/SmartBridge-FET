import {useQuery} from '@tanstack/react-query';
import {supabase} from '@/lib/supabaseClient';
import {sastDate,shiftDate} from '@/lib/learner-study-activity';

export const learnerStudyActivityKey=(studentId)=>['learner-study-activity',studentId];
export function useLearnerStudyActivity(studentId){
 return useQuery({
  queryKey:learnerStudyActivityKey(studentId),
  enabled:Boolean(studentId),
  staleTime:60000,
  retry:1,
  queryFn:async({signal})=>{
   const today=sastDate();
   const {data,error}=await supabase.from('study_sessions').select('subject,date,hour').eq('student_id',studentId).eq('is_completed',true).gte('date',shiftDate(today,-29)).lte('date',today).order('date',{ascending:false}).limit(1000).abortSignal(signal);
   if(error)throw error;
   return data||[];
  }
 });
}
