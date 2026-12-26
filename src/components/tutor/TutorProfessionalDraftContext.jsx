import { createContext, useContext, useState } from 'react';
import { blankProfessionalDraft } from '@/lib/tutor-professional';
import { blankActionPlan } from '@/lib/tutor-career-action-plan';
const DraftContext=createContext(null);
export function TutorProfessionalDraftProvider({children}) {
 const [draft,setDraft]=useState(blankProfessionalDraft);
 const [checklist,setChecklist]=useState({});
 const [actionPlan,setActionPlan]=useState(blankActionPlan);
 return <DraftContext.Provider value={{draft,setDraft,checklist,setChecklist,actionPlan,setActionPlan}}>{children}</DraftContext.Provider>;
}
export function useTutorProfessionalDraft() {return useContext(DraftContext);}
