import { createContext, useContext, useState } from 'react';
import { blankProfessionalDraft } from '@/lib/tutor-professional';
const DraftContext=createContext(null);
export function TutorProfessionalDraftProvider({children}) {
 const [draft,setDraft]=useState(blankProfessionalDraft);
 const [checklist,setChecklist]=useState({});
 return <DraftContext.Provider value={{draft,setDraft,checklist,setChecklist}}>{children}</DraftContext.Provider>;
}
export function useTutorProfessionalDraft() {return useContext(DraftContext);}
